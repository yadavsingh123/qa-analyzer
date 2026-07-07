import json
import re
import logging
from typing import List, Dict

logger = logging.getLogger(__name__)

_MAX_TEXT = 8000  # chars sent to AI to stay within token limits

_EXTRACT_PROMPT = """You are a senior Business Analyst and QA Architect with 15+ years of experience.

Analyze the following document and extract ALL requirements. Group related requirements into Jira User Stories.

Document:
{text}

Return ONLY a valid JSON array — no markdown, no code fences, no explanation:
[
  {{
    "issue_type": "Story",
    "summary": "Short clear title (max 100 chars)",
    "description": "As a [user], I want [feature] so that [benefit].\\n\\nAcceptance Criteria:\\n- [ ] Criteria 1\\n- [ ] Criteria 2\\n- [ ] Criteria 3",
    "priority": "High",
    "components": ["Module Name"],
    "labels": ["uploaded"]
  }}
]

Rules:
- issue_type: Story | Bug | Technical Debt
- priority: Highest | High | Medium | Low | Lowest
- Write at least 3 acceptance criteria per story
- Group closely related requirements into one story
- Return 3–25 stories depending on document size
- labels MUST always include "uploaded"
- Do NOT invent requirements not present in the document
- components should reflect the feature/module area"""


def _clean_json(raw: str) -> str:
    raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.MULTILINE).strip()
    raw = re.sub(r"```\s*$",          "", raw, flags=re.MULTILINE).strip()
    return raw


async def extract_requirements(raw_text: str) -> List[Dict]:
    from backend.services.gemini_service import _generate

    text = raw_text[:_MAX_TEXT]
    if len(raw_text) > _MAX_TEXT:
        logger.warning(f"Document truncated from {len(raw_text)} to {_MAX_TEXT} chars")

    prompt   = _EXTRACT_PROMPT.format(text=text)
    raw_resp = await _generate(prompt)
    cleaned  = _clean_json(raw_resp)

    try:
        stories = json.loads(cleaned)
    except json.JSONDecodeError as e:
        raise ValueError(f"AI returned invalid JSON: {e}\nRaw: {cleaned[:400]}")

    if not isinstance(stories, list):
        raise ValueError("AI response is not a JSON array")

    return stories
