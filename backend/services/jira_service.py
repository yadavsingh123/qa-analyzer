import httpx
import base64
from typing import List, Dict, Any
from backend.config import settings


def _auth_header() -> Dict[str, str]:
    token = base64.b64encode(f"{settings.JIRA_EMAIL}:{settings.JIRA_API_TOKEN}".encode()).decode()
    return {"Authorization": f"Basic {token}", "Accept": "application/json", "Content-Type": "application/json"}


FIELDS = "summary,status,priority,assignee,reporter,issuetype,description,labels,components,fixVersions,updated,created,story_points,customfield_10016,customfield_10020"


async def fetch_issues(jql: str, max_results: int = 100) -> List[Dict[str, Any]]:
    url     = f"{settings.JIRA_BASE_URL.rstrip('/')}/rest/api/3/search/jql"
    headers = _auth_header()
    all_issues: List[Dict] = []
    next_page_token: str | None = None

    async with httpx.AsyncClient(timeout=30) as client:
        while True:
            body: Dict[str, Any] = {
                "jql":        jql,
                "maxResults": min(max_results - len(all_issues), 50),
                "fields":     FIELDS.split(","),
            }
            if next_page_token:
                body["nextPageToken"] = next_page_token

            resp = await client.post(url, headers=headers, json=body)
            if not resp.is_success:
                raise httpx.HTTPStatusError(
                    f"Jira {resp.status_code}: {resp.text}", request=resp.request, response=resp
                )
            data   = resp.json()
            issues = data.get("issues", [])
            all_issues.extend(issues)

            next_page_token = data.get("nextPageToken")
            if not next_page_token or len(all_issues) >= max_results or not issues:
                break

    return all_issues


# Issue type name → category mapping (case-insensitive)
# Returns None for types that don't belong in any of the three buckets (e.g. Sub Task, Test).
def _categorise(raw_type: str) -> str | None:
    t = raw_type.lower().strip()
    if any(k in t for k in ("story", "feature", "enhancement", "user story")):
        return "Story"
    if any(k in t for k in ("bug", "defect", "error", "incident", "problem")):
        return "Bug"
    if any(k in t for k in ("technical debt", "tech debt")):
        return "Technical Debt"
    return None   # Sub Task, Test, Sub Issue, Test Execution, Epic, etc. — excluded


async def fetch_sprints(project_key: str) -> List[Dict[str, Any]]:
    """Return sprints for all boards linked to the project, active first."""
    base    = settings.JIRA_BASE_URL.rstrip("/")
    headers = _auth_header()
    seen_ids: set       = set()
    sprints: List[Dict] = []

    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(
            f"{base}/rest/agile/1.0/board",
            headers=headers,
            params={"projectKeyOrId": project_key.upper(), "maxResults": 50},
        )
        if not r.is_success:
            return []
        boards = r.json().get("values", [])

        for board in boards:
            bid = board["id"]
            # Fetch active & future first (small sets) then closed (capped at 30 most recent)
            for state, limit in [("active", 10), ("future", 10), ("closed", 30)]:
                r2 = await client.get(
                    f"{base}/rest/agile/1.0/board/{bid}/sprint",
                    headers=headers,
                    params={"state": state, "maxResults": limit},
                )
                if not r2.is_success:
                    continue
                for s in r2.json().get("values", []):
                    if s["id"] not in seen_ids:
                        seen_ids.add(s["id"])
                        sprints.append({
                            "id":    s["id"],
                            "name":  s["name"],
                            "state": s["state"],
                            "start": s.get("startDate"),
                            "end":   s.get("endDate"),
                        })

    # Sort: active → future → closed (most recent id first within each group)
    order = {"active": 0, "future": 1, "closed": 2}
    sprints.sort(key=lambda s: (order.get(s["state"], 9), -s["id"]))
    return sprints


async def fetch_all_types(project_key: str, max_each: int = 50, sprint_id: int | None = None):
    proj = project_key.upper()
    jql  = f'project = {proj}'
    if sprint_id:
        jql += f' AND sprint = {sprint_id}'   # numeric ID — no quoting needed
    jql += ' ORDER BY updated DESC'
    all_raw = await fetch_issues(jql, max_results=max_each * 3)

    stories, bugs, tech_debt = [], [], []
    for issue in all_raw:
        raw_type = issue.get("fields", {}).get("issuetype", {}).get("name", "")
        category = _categorise(raw_type)
        if category == "Story":
            stories.append(issue)
        elif category == "Bug":
            bugs.append(issue)
        elif category == "Technical Debt":
            tech_debt.append(issue)
        # else: None — Sub Task, Test, Sub Issue etc. are intentionally skipped

    return {"stories": stories, "bugs": bugs, "tech_debt": tech_debt}


def normalise_issue(raw: Dict) -> Dict:
    f = raw.get("fields", {})
    return {
        "key":          raw.get("key"),
        "issue_type":   f.get("issuetype", {}).get("name", "Unknown"),
        "summary":      f.get("summary", ""),
        "description":  _extract_description(f.get("description")),
        "status":       f.get("status", {}).get("name", ""),
        "priority":     f.get("priority", {}).get("name", ""),
        "assignee":     (f.get("assignee") or {}).get("displayName", "Unassigned"),
        "reporter":     (f.get("reporter") or {}).get("displayName", ""),
        "labels":       f.get("labels", []),
        "components":   [c.get("name") for c in f.get("components", [])],
        "fix_versions": [v.get("name") for v in f.get("fixVersions", [])],
        "story_points": f.get("customfield_10016") or f.get("story_points"),
        "sprint":       _extract_sprint(f.get("customfield_10020")),
        "created_at":   f.get("created"),
        "updated_at":   f.get("updated"),
        "project_key":  raw.get("key", "").split("-")[0] if raw.get("key") else "",
    }


def _extract_description(desc) -> str:
    if not desc:
        return ""
    if isinstance(desc, str):
        return desc
    # Jira Atlassian Document Format → plain text
    try:
        parts = []
        def walk(node):
            if isinstance(node, dict):
                if node.get("type") == "text":
                    parts.append(node.get("text", ""))
                for child in node.get("content", []):
                    walk(child)
        walk(desc)
        return " ".join(parts)[:2000]
    except Exception:
        return str(desc)[:2000]


def _extract_sprint(sprint_field) -> str:
    if not sprint_field:
        return ""
    if isinstance(sprint_field, list) and sprint_field:
        s = sprint_field[-1]
        return s.get("name", "") if isinstance(s, dict) else str(s)
    return str(sprint_field)
