from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import Column, Integer, String, DateTime, Text, Float, Boolean, ForeignKey, JSON, text
from datetime import datetime, timezone
from backend.config import settings


engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


# ── Models ─────────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"
    id            = Column(Integer, primary_key=True, index=True)
    username      = Column(String(80), unique=True, index=True, nullable=False)
    email         = Column(String(120), unique=True, index=True, nullable=False)
    full_name     = Column(String(150))
    hashed_password = Column(String(255), nullable=False)
    role          = Column(String(20), default="qa_engineer")  # admin | qa_lead | qa_engineer
    is_active     = Column(Boolean, default=True)
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class JiraIssue(Base):
    __tablename__ = "jira_issues"
    id            = Column(Integer, primary_key=True, index=True)
    key           = Column(String(30), unique=True, index=True)
    issue_type    = Column(String(30))   # Story | Bug | Technical Debt
    summary       = Column(Text)
    description   = Column(Text)
    status        = Column(String(50))
    priority      = Column(String(20))
    assignee      = Column(String(120))
    reporter      = Column(String(120))
    labels        = Column(JSON, default=list)
    components    = Column(JSON, default=list)
    fix_versions  = Column(JSON, default=list)
    sprint        = Column(String(120))
    story_points  = Column(Float)
    created_at    = Column(DateTime)
    updated_at    = Column(DateTime)
    synced_at     = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    project_key   = Column(String(30))
    source        = Column(String(20), default="jira")   # "jira" | "upload"
    source_file   = Column(String(200))


class AnalysisSession(Base):
    __tablename__ = "analysis_sessions"
    id            = Column(Integer, primary_key=True, index=True)
    user_id       = Column(Integer, ForeignKey("users.id"))
    name          = Column(String(200))
    issue_keys    = Column(JSON)          # list of Jira keys analysed
    total_issues  = Column(Integer)
    model_used    = Column(String(80))
    status        = Column(String(20), default="pending")  # pending|running|done|error
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    completed_at  = Column(DateTime)


class AnalysisResult(Base):
    __tablename__ = "analysis_results"
    id              = Column(Integer, primary_key=True, index=True)
    session_id      = Column(Integer, ForeignKey("analysis_sessions.id"))
    summary         = Column(Text)
    ambiguities     = Column(JSON)
    functional      = Column(JSON)
    nonfunctional   = Column(JSON)
    risks           = Column(JSON)
    test_scenarios  = Column(JSON)
    gap_analysis    = Column(JSON)
    cross_module    = Column(JSON)
    recommendations = Column(JSON)
    created_at      = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class TraceabilityRow(Base):
    __tablename__ = "traceability_rows"
    id           = Column(Integer, primary_key=True, index=True)
    session_id   = Column(Integer, ForeignKey("analysis_sessions.id"))
    issue_key    = Column(String(30), index=True)
    summary      = Column(Text)
    issue_type   = Column(String(30))
    test_count   = Column(Integer, default=0)
    coverage_pct = Column(Float, default=0)
    risk_level   = Column(String(20))
    priority     = Column(String(20))
    module       = Column(String(100))
    test_cases   = Column(JSON)


class RiskItem(Base):
    __tablename__ = "risk_items"
    id               = Column(Integer, primary_key=True, index=True)
    session_id       = Column(Integer, ForeignKey("analysis_sessions.id"))
    issue_key        = Column(String(30))
    summary          = Column(Text)
    issue_type       = Column(String(30))
    risk_level       = Column(String(20))
    risk_description = Column(Text)
    impact           = Column(String(20))
    probability      = Column(String(20))
    mitigation       = Column(Text)


# ── DB helpers ─────────────────────────────────────────────────────────────

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Add upload columns to existing DB without full migration
        for sql in [
            "ALTER TABLE jira_issues ADD COLUMN source VARCHAR(20) DEFAULT 'jira'",
            "ALTER TABLE jira_issues ADD COLUMN source_file VARCHAR(200)",
        ]:
            try:
                await conn.execute(text(sql))
            except Exception:
                pass  # Column already exists — safe to ignore
