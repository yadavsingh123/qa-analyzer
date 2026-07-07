from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func
from datetime import datetime, timezone
import io
from backend.db.database import get_db, JiraIssue, User
from backend.services.auth_service import get_current_user
from backend.services.jira_service import fetch_all_types, fetch_sprints, normalise_issue
from backend.services.export_service import issues_to_excel, issues_to_csv
from backend.config import settings

router = APIRouter(prefix="/api/jira", tags=["jira"])


@router.get("/config")
async def get_config(current_user: User = Depends(get_current_user)):
    return {
        "jira_url":      settings.JIRA_BASE_URL,
        "email":         settings.JIRA_EMAIL,
        "project_key":   settings.JIRA_PROJECT_KEY,
        "token_set":     bool(settings.JIRA_API_TOKEN),
        "gemini_set":    bool(settings.GEMINI_API_KEY),
    }


@router.get("/sprints")
async def get_sprints(current_user: User = Depends(get_current_user)):
    if not settings.JIRA_BASE_URL or not settings.JIRA_API_TOKEN:
        raise HTTPException(400, "Jira credentials not configured in .env")
    try:
        sprints = await fetch_sprints(settings.JIRA_PROJECT_KEY)
    except Exception as e:
        raise HTTPException(502, f"Jira API error: {str(e)}")
    return sprints


@router.post("/sync")
async def sync_jira(
    max_each:  int = Query(50, le=200),
    sprint_id: int = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not settings.JIRA_BASE_URL or not settings.JIRA_API_TOKEN:
        raise HTTPException(400, "Jira credentials not configured in .env")
    try:
        raw = await fetch_all_types(settings.JIRA_PROJECT_KEY, max_each, sprint_id=sprint_id)
    except Exception as e:
        raise HTTPException(502, f"Jira API error: {str(e)}")

    # Keys returned by Jira for this sync — anything else in DB is stale (wrong type/excluded)
    valid_keys = set()
    all_normalised = []
    for issue_type, issues in [("Story", raw["stories"]), ("Bug", raw["bugs"]), ("Technical Debt", raw["tech_debt"])]:
        for raw_issue in issues:
            n = normalise_issue(raw_issue)
            n["issue_type"] = issue_type
            all_normalised.append(n)
            valid_keys.add(n["key"])

    # Remove previously synced issues that are no longer in any valid category
    if not sprint_id:  # only purge on full sync, not sprint-filtered syncs
        stale = await db.execute(
            select(JiraIssue).where(JiraIssue.key.not_in(valid_keys))
        )
        for obj in stale.scalars().all():
            await db.delete(obj)


    def _parse_dt(s):
        if not s:
            return None
        try:
            return datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception:
            return None

    # Upsert into DB
    upserted = 0
    for n in all_normalised:
        existing = await db.execute(select(JiraIssue).where(JiraIssue.key == n["key"]))
        obj = existing.scalar_one_or_none()
        scalar_fields = {k: v for k, v in n.items() if k not in ("created_at", "updated_at")}
        if obj:
            for k, v in scalar_fields.items():
                setattr(obj, k, v)
            obj.created_at = _parse_dt(n.get("created_at"))
            obj.updated_at = _parse_dt(n.get("updated_at"))
            obj.synced_at  = datetime.now(timezone.utc)
        else:
            obj = JiraIssue(
                **scalar_fields,
                created_at=_parse_dt(n.get("created_at")),
                updated_at=_parse_dt(n.get("updated_at")),
            )
            db.add(obj)
        upserted += 1
    await db.commit()

    return {
        "synced": upserted,
        "stories": len(raw["stories"]),
        "bugs": len(raw["bugs"]),
        "tech_debt": len(raw["tech_debt"]),
        "synced_at": datetime.now(timezone.utc).isoformat(),
    }


_SORTABLE = {
    "key":        JiraIssue.key,
    "summary":    JiraIssue.summary,
    "issue_type": JiraIssue.issue_type,
    "status":     JiraIssue.status,
    "priority":   JiraIssue.priority,
    "assignee":   JiraIssue.assignee,
    "sprint":     JiraIssue.sprint,
    "updated_at": JiraIssue.updated_at,
}

@router.get("/issues")
async def get_issues(
    issue_type: str = Query(None),
    sprint:     str = Query(None),
    status:     str = Query(None),
    priority:   str = Query(None),
    search:     str = Query(None),
    sort_by:    str = Query("updated_at"),
    sort_dir:   str = Query("desc"),
    page:       int = Query(1, ge=1),
    page_size:  int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(JiraIssue)
    if issue_type: q = q.where(JiraIssue.issue_type == issue_type)
    if sprint:     q = q.where(JiraIssue.sprint == sprint)
    if status:     q = q.where(JiraIssue.status == status)
    if priority:   q = q.where(JiraIssue.priority == priority)
    if search:     q = q.where(JiraIssue.summary.ilike(f"%{search}%"))

    sort_col = _SORTABLE.get(sort_by, JiraIssue.updated_at)
    q = q.order_by(sort_col.asc() if sort_dir == "asc" else sort_col.desc())

    # Count filtered total efficiently
    count_q = select(func.count()).select_from(q.subquery())
    total_result = await db.execute(count_q)
    total = total_result.scalar_one()

    q = q.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(q)
    issues = result.scalars().all()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "issues": [_issue_dict(i) for i in issues],
    }


@router.get("/stats")
async def get_stats(
    sprint: str = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(JiraIssue)
    if sprint:
        q = q.where(JiraIssue.sprint == sprint)
    result = await db.execute(q)
    all_issues = result.scalars().all()
    stats = {"total": len(all_issues), "by_type": {}, "by_status": {}, "by_priority": {}}
    for i in all_issues:
        stats["by_type"][i.issue_type]   = stats["by_type"].get(i.issue_type, 0) + 1
        stats["by_status"][i.status]     = stats["by_status"].get(i.status, 0) + 1
        stats["by_priority"][i.priority] = stats["by_priority"].get(i.priority, 0) + 1
    return stats


@router.get("/export/excel")
async def export_excel(
    issue_type: str = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(JiraIssue)
    if issue_type: q = q.where(JiraIssue.issue_type == issue_type)
    result = await db.execute(q)
    issues = [_issue_dict(i) for i in result.scalars().all()]
    data   = issues_to_excel(issues)
    return Response(content=data, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": "attachment; filename=jira_issues.xlsx"})


@router.get("/export/csv")
async def export_csv(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(JiraIssue))
    issues = [_issue_dict(i) for i in result.scalars().all()]
    csv    = issues_to_csv(issues)
    return Response(content=csv, media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=jira_issues.csv"})


def _issue_dict(i: JiraIssue) -> dict:
    return {
        "id": i.id, "key": i.key, "issue_type": i.issue_type, "summary": i.summary,
        "description": i.description, "status": i.status, "priority": i.priority,
        "assignee": i.assignee, "reporter": i.reporter, "labels": i.labels or [],
        "components": i.components or [], "fix_versions": i.fix_versions or [],
        "sprint": i.sprint, "story_points": i.story_points,
        "created_at": i.created_at.isoformat() if i.created_at else None,
        "updated_at": i.updated_at.isoformat() if i.updated_at else None,
        "synced_at":  i.synced_at.isoformat()  if i.synced_at  else None,
        "project_key": i.project_key,
    }
