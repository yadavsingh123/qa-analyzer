from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timezone
from backend.db.database import get_db, JiraIssue, AnalysisSession, AnalysisResult, TraceabilityRow, RiskItem, User
from backend.services.auth_service import get_current_user
from backend.services.gemini_service import run_analysis
from backend.services.export_service import traceability_to_excel, risk_to_excel
from backend.config import settings

router = APIRouter(prefix="/api/analysis", tags=["analysis"])


class AnalyzeRequest(BaseModel):
    issue_keys: Optional[List[str]] = None   # None = analyze all in DB
    name: Optional[str] = None


@router.post("/run")
async def analyze(
    req: AnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not settings.GEMINI_API_KEY and not settings.OPENROUTER_API_KEY and not settings.GROQ_API_KEY:
        raise HTTPException(400, "No AI API key configured — set GROQ_API_KEY, OPENROUTER_API_KEY, or GEMINI_API_KEY in .env")

    # Load issues from DB
    q = select(JiraIssue)
    if req.issue_keys:
        q = q.where(JiraIssue.key.in_(req.issue_keys))
    result  = await db.execute(q)
    issues  = result.scalars().all()
    if not issues:
        raise HTTPException(404, "No issues found to analyze")

    issues_data = [{
        "key": i.key, "issue_type": i.issue_type, "summary": i.summary,
        "description": i.description, "status": i.status, "priority": i.priority,
        "assignee": i.assignee, "labels": i.labels or [], "components": i.components or [],
    } for i in issues]

    # Create session record
    session = AnalysisSession(
        user_id      = current_user.id,
        name         = req.name or f"Analysis {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}",
        issue_keys   = [i.key for i in issues],
        total_issues = len(issues),
        model_used   = settings.GEMINI_MODEL,
        status       = "running",
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)

    try:
        ai_result = await run_analysis(issues_data)
    except Exception as e:
        session.status = "error"
        await db.commit()
        raise HTTPException(502, f"AI analysis failed: {str(e)}")

    # Persist AnalysisResult
    ar = AnalysisResult(
        session_id      = session.id,
        summary         = ai_result.get("summary", ""),
        ambiguities     = ai_result.get("ambiguities", []),
        functional      = ai_result.get("functional", []),
        nonfunctional   = ai_result.get("nonfunctional", []),
        risks           = ai_result.get("risks", []),
        test_scenarios  = ai_result.get("test_scenarios", []),
        gap_analysis    = ai_result.get("gap_analysis", []),
        cross_module    = ai_result.get("cross_module", []),
        recommendations = ai_result.get("recommendations", []),
    )
    db.add(ar)

    # Persist TraceabilityRows
    for row in ai_result.get("traceability_matrix", []):
        tc_list = [tc for tc in (row.get("test_cases") or []) if tc and "TC-N" not in tc and "truncate" not in tc.lower()]
        db.add(TraceabilityRow(
            session_id   = session.id,
            issue_key    = row.get("issue_key", ""),
            summary      = row.get("summary", ""),
            issue_type   = row.get("issue_type", ""),
            test_count   = len(tc_list),           # always derived from actual array
            coverage_pct = row.get("coverage_pct", 0),
            risk_level   = row.get("risk_level", ""),
            priority     = row.get("priority", ""),
            module       = row.get("module", ""),
            test_cases   = tc_list,
        ))

    # Persist RiskItems
    for item in ai_result.get("risk_items", []):
        db.add(RiskItem(
            session_id       = session.id,
            issue_key        = item.get("issue_key", ""),
            summary          = item.get("summary", ""),
            issue_type       = item.get("issue_type", ""),
            risk_level       = item.get("risk_level", ""),
            risk_description = item.get("risk_description", ""),
            impact           = item.get("impact", ""),
            probability      = item.get("probability", ""),
            mitigation       = item.get("mitigation", ""),
        ))

    session.status       = "done"
    session.completed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(session)

    return {
        "session_id":    session.id,
        "name":          session.name,
        "total_issues":  session.total_issues,
        "model_used":    session.model_used,
        "status":        session.status,
        "result":        ai_result,
    }


@router.get("/sessions")
async def list_sessions(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result   = await db.execute(select(AnalysisSession).order_by(AnalysisSession.created_at.desc()))
    sessions = result.scalars().all()
    return [{"id": s.id, "name": s.name, "total_issues": s.total_issues, "status": s.status,
             "model_used": s.model_used, "created_at": s.created_at.isoformat() if s.created_at else None} for s in sessions]


@router.get("/sessions/{session_id}")
async def get_session(session_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    s = await db.get(AnalysisSession, session_id)
    if not s: raise HTTPException(404, "Session not found")
    ar_r = await db.execute(select(AnalysisResult).where(AnalysisResult.session_id == session_id))
    ar   = ar_r.scalar_one_or_none()
    tr_r = await db.execute(select(TraceabilityRow).where(TraceabilityRow.session_id == session_id))
    ri_r = await db.execute(select(RiskItem).where(RiskItem.session_id == session_id))
    return {
        "session": {"id": s.id, "name": s.name, "status": s.status, "total_issues": s.total_issues,
                    "model_used": s.model_used, "created_at": s.created_at.isoformat() if s.created_at else None},
        "result":  _ar_dict(ar) if ar else None,
        "traceability": [_tr_dict(t) for t in tr_r.scalars().all()],
        "risk_items":   [_ri_dict(r) for r in ri_r.scalars().all()],
    }


@router.get("/sessions/{session_id}/export/traceability")
async def export_trace(session_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    tr_r = await db.execute(select(TraceabilityRow).where(TraceabilityRow.session_id == session_id))
    rows = [_tr_dict(t) for t in tr_r.scalars().all()]
    data = traceability_to_excel(rows)
    return Response(content=data, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f"attachment; filename=traceability_{session_id}.xlsx"})


@router.get("/sessions/{session_id}/export/risk")
async def export_risk(session_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    ri_r = await db.execute(select(RiskItem).where(RiskItem.session_id == session_id))
    items = [_ri_dict(r) for r in ri_r.scalars().all()]
    data  = risk_to_excel(items)
    return Response(content=data, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f"attachment; filename=risk_matrix_{session_id}.xlsx"})


def _ar_dict(ar: AnalysisResult) -> dict:
    return {"summary": ar.summary, "ambiguities": ar.ambiguities, "functional": ar.functional,
            "nonfunctional": ar.nonfunctional, "risks": ar.risks, "test_scenarios": ar.test_scenarios,
            "gap_analysis": ar.gap_analysis, "cross_module": ar.cross_module, "recommendations": ar.recommendations}

def _tr_dict(t: TraceabilityRow) -> dict:
    tc = t.test_cases or []
    return {"id": t.id, "issue_key": t.issue_key, "summary": t.summary, "issue_type": t.issue_type,
            "test_count": len(tc), "coverage_pct": t.coverage_pct, "risk_level": t.risk_level,
            "priority": t.priority, "module": t.module, "test_cases": tc}

def _ri_dict(r: RiskItem) -> dict:
    return {"id": r.id, "issue_key": r.issue_key, "summary": r.summary, "issue_type": r.issue_type,
            "risk_level": r.risk_level, "risk_description": r.risk_description,
            "impact": r.impact, "probability": r.probability, "mitigation": r.mitigation}
