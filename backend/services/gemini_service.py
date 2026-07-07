import json
import re
import asyncio
import logging
from typing import List, Dict, Any

from google import genai
from google.genai import types
from backend.config import settings

logger = logging.getLogger(__name__)

# ── Gemini model fallback order ────────────────────────────────────────────────
_GEMINI_FALLBACKS = [
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash-latest",
    "gemini-1.5-pro-latest",
]

# ── Groq models (fast, generous free tier) ─────────────────────────────────────
_GROQ_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "gemma2-9b-it",
    "mixtral-8x7b-32768",
]
_GROQ_BASE = "https://api.groq.com/openai/v1"

# ── OpenRouter free models — verified available as of 2026-07 ──────────────────
_OPENROUTER_MODELS = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "nousresearch/hermes-3-llama-3.1-405b:free",
    "nvidia/nemotron-3-super-120b-a12b:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "qwen/qwen3-next-80b-a3b-instruct:free",
    "openai/gpt-oss-120b:free",
    "google/gemma-4-31b-it:free",
    "meta-llama/llama-3.2-3b-instruct:free",
]
_OPENROUTER_BASE = "https://openrouter.ai/api/v1"


def _get_gemini_client() -> genai.Client:
    return genai.Client(api_key=settings.GEMINI_API_KEY)


ANALYSIS_PROMPT = """You are a senior QA Architect with 15+ years of experience in software testing.
Analyze the following Jira issues and return ONLY a valid JSON object — no markdown, no code fences, no explanation.

Issues:
{issues_json}

Return this exact JSON structure:
{{
  "summary": "2-3 sentence executive summary of testing scope and key findings",
  "ambiguities": ["list of ambiguous or unclear requirements needing clarification"],
  "functional": ["key functional testing areas identified with specific scenarios"],
  "nonfunctional": ["performance, security, usability, accessibility, reliability needs"],
  "risks": ["top risks with brief explanation of why they are risky"],
  "test_scenarios": ["12-15 specific, actionable test scenarios derived from requirements"],
  "gap_analysis": ["missing test coverage areas, requirements without acceptance criteria"],
  "cross_module": ["cross-module dependencies and integration testing needs"],
  "recommendations": ["actionable QA recommendations for this sprint/release"],
  "traceability_matrix": [
    {{
      "issue_key": "PROJ-123",
      "summary": "short summary",
      "issue_type": "Story|Bug|Technical Debt",
      "coverage_pct": 75,
      "risk_level": "Critical|High|Medium|Low",
      "priority": "Highest|High|Medium|Low|Lowest",
      "module": "module or feature area name",
      "test_cases": [
        "TC-01: Verify that <specific action> produces <expected result>",
        "TC-02: Test <another scenario> with <specific conditions>",
        "TC-03: Validate <edge case or boundary condition>",
        "TC-04: Confirm <negative test or error handling>",
        "TC-05: Check <integration or end-to-end scenario>",
        "TC-06 through TC-N: Add ALL relevant test cases — do NOT truncate. Include at minimum 5 test cases per item, ideally 8-12."
      ]
    }}
  ],
  "IMPORTANT_NOTE": "For test_cases: list EVERY test case fully. Do NOT use '...' or truncate. The test_count field is NOT needed — it will be computed from the length of test_cases array.",
  "risk_items": [
    {{
      "issue_key": "PROJ-123",
      "summary": "short summary",
      "issue_type": "Story|Bug|Technical Debt",
      "risk_level": "Critical|High|Medium|Low",
      "risk_description": "why this poses a risk to quality",
      "impact": "Critical|High|Medium|Low",
      "probability": "Critical|High|Medium|Low",
      "mitigation": "suggested mitigation strategy"
    }}
  ]
}}"""

_SYSTEM_MSG = (
    "You are a senior QA Architect with 15+ years of experience. "
    "IMPORTANT: Your response must be a single valid JSON object only. "
    "No markdown, no code fences, no explanation — pure JSON starting with { and ending with }."
)


def _clean_json(raw: str) -> str:
    raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.MULTILINE).strip()
    raw = re.sub(r"```\s*$", "", raw, flags=re.MULTILINE).strip()
    return raw


def _retry_after(e) -> int:
    """Extract Retry-After seconds from openai exception headers, default 25s."""
    try:
        hdrs = getattr(e, "response", None)
        if hdrs is not None:
            ra = hdrs.headers.get("Retry-After") or hdrs.headers.get("retry-after")
            if ra:
                return int(float(ra)) + 3
    except Exception:
        pass
    return 25


def _load_openai_errors():
    try:
        import openai as _oa
        return _oa.RateLimitError, _oa.NotFoundError
    except Exception:
        return None, None


# ── Groq provider (1st priority) ───────────────────────────────────────────────

async def _try_groq(prompt: str) -> str:
    if not settings.GROQ_API_KEY:
        raise RuntimeError("No Groq API key configured (GROQ_API_KEY)")
    try:
        from openai import AsyncOpenAI
    except ImportError:
        raise RuntimeError("openai package not installed")

    RateLimitError, NotFoundError = _load_openai_errors()
    client = AsyncOpenAI(api_key=settings.GROQ_API_KEY, base_url=_GROQ_BASE)

    for model_name in _GROQ_MODELS:
        for attempt in range(3):
            try:
                response = await client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {"role": "system", "content": _SYSTEM_MSG},
                        {"role": "user",   "content": prompt},
                    ],
                    temperature=0.3,
                    timeout=120,
                )
                text = (response.choices[0].message.content or "").strip()
                if text:
                    logger.info(f"Groq success: {model_name}")
                    return text
                break
            except Exception as e:
                err = str(e)
                is_404 = (NotFoundError and isinstance(e, NotFoundError)) or "404" in err
                if is_404:
                    logger.warning(f"Groq model not found: {model_name}")
                    break
                is_429 = (RateLimitError and isinstance(e, RateLimitError)) or "429" in err or "rate" in err.lower()
                if is_429 and attempt < 2:
                    wait = _retry_after(e)
                    logger.warning(f"Groq 429 on {model_name}, waiting {wait}s")
                    await asyncio.sleep(wait)
                    continue
                logger.warning(f"Groq {model_name} failed: {err[:200]}")
                break

    raise RuntimeError("groq_all_failed")


# ── OpenRouter provider (2nd priority) ─────────────────────────────────────────

async def _try_openrouter(prompt: str) -> str:
    if not settings.OPENROUTER_API_KEY:
        raise RuntimeError("No OpenRouter API key configured (OPENROUTER_API_KEY)")
    try:
        from openai import AsyncOpenAI
    except ImportError:
        raise RuntimeError("openai package not installed")

    RateLimitError, NotFoundError = _load_openai_errors()
    client = AsyncOpenAI(api_key=settings.OPENROUTER_API_KEY, base_url=_OPENROUTER_BASE)

    for model_name in _OPENROUTER_MODELS:
        for attempt in range(3):
            try:
                response = await client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {"role": "system", "content": _SYSTEM_MSG},
                        {"role": "user",   "content": prompt},
                    ],
                    temperature=0.3,
                    timeout=120,
                )
                text = (response.choices[0].message.content or "").strip()
                if text:
                    logger.info(f"OpenRouter success: {model_name}")
                    return text
                break
            except Exception as e:
                err = str(e)
                is_404 = (NotFoundError and isinstance(e, NotFoundError)) or "404" in err or "No endpoints" in err or "unavailable for free" in err
                if is_404:
                    logger.warning(f"OpenRouter {model_name} not available, skipping")
                    break
                is_429 = (RateLimitError and isinstance(e, RateLimitError)) or "429" in err or "rate" in err.lower()
                is_upstream = any(x in err.lower() for x in ("upstream", "provider returned error", "temporarily"))
                if (is_429 or is_upstream) and attempt < 2:
                    wait = _retry_after(e)
                    logger.warning(f"OpenRouter {model_name} rate-limited, waiting {wait}s (attempt {attempt+1}/3)")
                    await asyncio.sleep(wait)
                    continue
                logger.warning(f"OpenRouter {model_name} failed: {err[:200]}")
                break

    raise RuntimeError("openrouter_all_failed")


# ── Gemini provider (3rd priority / fallback) ──────────────────────────────────

async def _try_gemini(prompt: str) -> str:
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("No Gemini API key configured")

    client = _get_gemini_client()
    primary = settings.GEMINI_MODEL
    models = [primary] + [m for m in _GEMINI_FALLBACKS if m != primary]

    for model_name in models:
        for attempt in range(3):
            try:
                response = await client.aio.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(response_mime_type="application/json"),
                )
                logger.info(f"Gemini success: {model_name}")
                return response.text.strip()
            except Exception as e:
                err = str(e)
                is_429 = "429" in err or "RESOURCE_EXHAUSTED" in err
                is_404 = "404" in err or "NOT_FOUND" in err
                if is_404:
                    logger.warning(f"Gemini model not found: {model_name}")
                    break
                if is_429 and attempt < 2:
                    wait = (2 ** attempt) * 10
                    logger.warning(f"Gemini 429 on {model_name}, waiting {wait}s")
                    await asyncio.sleep(wait)
                    continue
                if is_429:
                    logger.warning(f"Gemini quota exhausted: {model_name}")
                    break
                raise

    raise RuntimeError("all_gemini_quota_exhausted")


# ── Public orchestrator ────────────────────────────────────────────────────────

async def _generate(prompt: str) -> str:
    """Try Groq → OpenRouter → Gemini, returning the first success."""
    errors = {}

    if settings.GROQ_API_KEY:
        try:
            return await _try_groq(prompt)
        except Exception as e:
            errors["Groq"] = str(e)
            logger.warning(f"Groq failed: {errors['Groq'][:120]}, trying OpenRouter")

    if settings.OPENROUTER_API_KEY:
        try:
            return await _try_openrouter(prompt)
        except Exception as e:
            errors["OpenRouter"] = str(e)
            logger.warning(f"OpenRouter failed: {errors['OpenRouter'][:120]}, trying Gemini")

    if settings.GEMINI_API_KEY:
        try:
            return await _try_gemini(prompt)
        except Exception as e:
            errors["Gemini"] = str(e)

    detail = " | ".join(f"{k}: {v}" for k, v in errors.items())
    raise RuntimeError(
        f"All AI providers failed — {detail}\n\n"
        "Solutions:\n"
        "  1. Get a free Groq key at https://console.groq.com (fastest, best free tier)\n"
        "  2. Wait for Gemini daily quota reset (midnight Pacific)\n"
        "  3. Add credits at https://openrouter.ai/credits for paid models"
    )


async def run_analysis(issues: List[Dict[str, Any]]) -> Dict:
    slim = [{
        "key":         i.get("key"),
        "type":        i.get("issue_type"),
        "summary":     i.get("summary"),
        "status":      i.get("status"),
        "priority":    i.get("priority"),
        "description": (i.get("description") or "")[:300],
        "components":  i.get("components", []),
    } for i in issues[:20]]

    prompt   = ANALYSIS_PROMPT.format(issues_json=json.dumps(slim, indent=2))
    raw_text = await _generate(prompt)
    raw_text = _clean_json(raw_text)

    try:
        return json.loads(raw_text)
    except json.JSONDecodeError as e:
        raise ValueError(f"AI returned invalid JSON: {e}\nRaw: {raw_text[:500]}")


async def quick_summary(issue: Dict) -> str:
    prompt = (
        f"In 2 sentences, summarise the QA risk for this Jira issue:\n"
        f"Key: {issue.get('key')}\n"
        f"Summary: {issue.get('summary')}\n"
        f"Description: {(issue.get('description') or '')[:300]}\n"
        f"Return only the 2-sentence text, nothing else."
    )
    return await _generate(prompt)
