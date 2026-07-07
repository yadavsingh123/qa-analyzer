"""
Run once to create the first admin user.
Usage:  cd qa-analyzer  &&  python seed_admin.py
"""
import asyncio
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from backend.db.database import init_db, AsyncSessionLocal, User
from backend.services.auth_service import hash_password


async def seed():
    await init_db()
    async with AsyncSessionLocal() as db:
        from sqlalchemy import select
        existing = await db.execute(select(User).where(User.username == "admin"))
        if existing.scalar_one_or_none():
            print("[OK] Admin user already exists. Login: admin / admin123")
            return
        user = User(
            username        = "admin",
            email           = "admin@qaanalyzer.local",
            full_name       = "QA Admin",
            hashed_password = hash_password("admin123"),
            role            = "admin",
        )
        db.add(user)

        qa_lead = User(
            username        = "qa.lead",
            email           = "qalead@qaanalyzer.local",
            full_name       = "QA Lead",
            hashed_password = hash_password("qalead123"),
            role            = "qa_lead",
        )
        db.add(qa_lead)
        await db.commit()

    print("[OK] Seeded users:")
    print("   admin   / admin123   (admin)")
    print("   qa.lead / qalead123  (qa_lead)")


if __name__ == "__main__":
    asyncio.run(seed())
