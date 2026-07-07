from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timezone

from backend.db.database import get_db, JiraIssue, User
from backend.services.auth_service import get_current_user
from backend.services.extract_service import extract_text
from backend.services.requirements_service import extract_requirements

router = APIRouter(prefix="/api/upload", tags=["upload"])

_MAX_FILE_MB = 20
_MAX_FILE_BYTES = _MAX_FILE_MB * 1024 * 1024


class StoryItem(BaseModel):
    issue_type:  str
    summary:     str
    description: Optional[str] = ""
    priority:    str = "Medium"
    components:  List[str] = []
    labels:      List[str] = []


class ConfirmRequest(BaseModel):
    filename: str
    stories:  List[StoryItem]


# ── Step 1: Upload file → extract text → AI generates user stories (preview) ──

@router.post("/extract")
async def upload_and_extract(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    if file.size and file.size > _MAX_FILE_BYTES:
        raise HTTPException(413, f"File too large (max {_MAX_FILE_MB} MB)")

    content = await file.read()
    if len(content) > _MAX_FILE_BYTES:
        raise HTTPException(413, f"File too large (max {_MAX_FILE_MB} MB)")

    try:
        raw_text = extract_text(content, file.filename or "upload", file.content_type or "")
    except ValueError as e:
        raise HTTPException(422, str(e))

    if not raw_text.strip():
        raise HTTPException(422, "No readable text found in the uploaded file")

    try:
        stories = await extract_requirements(raw_text)
    except ValueError as e:
        raise HTTPException(502, f"AI extraction failed: {e}")
    except RuntimeError as e:
        raise HTTPException(502, f"AI extraction failed: {e}")

    return {
        "filename":    file.filename,
        "char_count":  len(raw_text),
        "story_count": len(stories),
        "stories":     stories,
    }


# ── Step 2: User confirms → save stories to DB as JiraIssue rows ──────────────

@router.post("/confirm")
async def confirm_upload(
    req: ConfirmRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not req.stories:
        raise HTTPException(400, "No stories to save")

    ts  = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    now = datetime.now(timezone.utc)

    created_keys = []
    for i, story in enumerate(req.stories, 1):
        key = f"UPL{ts}-{i:03d}"

        # Skip if key already exists (shouldn't happen with timestamp prefix)
        existing = await db.execute(select(JiraIssue).where(JiraIssue.key == key))
        if existing.scalar_one_or_none():
            key = f"{key}X"

        labels = list(story.labels)
        if "uploaded" not in labels:
            labels.append("uploaded")

        issue = JiraIssue(
            key         = key,
            issue_type  = story.issue_type or "Story",
            summary     = story.summary,
            description = story.description or "",
            status      = "To Do",
            priority    = story.priority or "Medium",
            assignee    = None,
            reporter    = current_user.username,
            labels      = labels,
            components  = story.components or [],
            fix_versions= [],
            sprint      = f"Uploaded: {req.filename}",
            story_points= None,
            created_at  = now,
            updated_at  = now,
            synced_at   = now,
            project_key = "UPL",
            source      = "upload",
            source_file = req.filename,
        )
        db.add(issue)
        created_keys.append(key)

    await db.commit()

    return {
        "saved":      len(created_keys),
        "issue_keys": created_keys,
        "sprint":     f"Uploaded: {req.filename}",
    }
