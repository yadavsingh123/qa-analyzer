from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache
from pathlib import Path

_ENV_FILE = Path(__file__).parent / ".env"


class Settings(BaseSettings):
    # Jira
    JIRA_BASE_URL:   str = ""
    JIRA_EMAIL:      str = ""
    JIRA_API_TOKEN:  str = ""
    JIRA_PROJECT_KEY: str = ""

    # Gemini
    GEMINI_API_KEY:  str = ""
    GEMINI_MODEL:    str = "gemini-2.0-flash"

    # Groq (1st priority — generous free tier)
    GROQ_API_KEY:       str = ""

    # OpenRouter (2nd priority)
    OPENROUTER_API_KEY: str = ""

    # Auth
    SECRET_KEY:      str = "dev-secret-change-in-prod"
    ALGORITHM:       str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # DB
    DATABASE_URL:    str = "sqlite+aiosqlite:///./qa_analyzer.db"

    # App
    APP_ENV:         str = "development"
    FRONTEND_URL:    str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=str(_ENV_FILE), extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
