"""
Minimal Seed Test Data Script (Admin UI Testing)
Creates deterministic admin-only test data

Run:
  python -m scripts.seed_test_data
"""

import asyncio
import os
import sys
import uuid
from dotenv import load_dotenv

load_dotenv()

# Add parent directory to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "mvp_db")


def hash_password(password: str) -> str:
    import bcrypt
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def make_id() -> str:
    return str(uuid.uuid4())


async def seed_database():
    print("🌱 Starting admin-only seed...")

    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    # ============================================
    # Admin only (stored in users collection)
    # ============================================
    print("Creating admin...")

    admin_doc = {
        "id": make_id(),
        "username": "admin",
        "password_hash": hash_password("admin123"),
        "email": "admin@test.com",
        "role": "admin",
        "permissions": ["*"],
        "disabled": False,
        "test": True,
    }

    # Upsert by username so reruns are stable
    existing = await db.users.find_one({"username": admin_doc["username"]}, {"id": 1})
    if existing and existing.get("id"):
        admin_doc["id"] = existing["id"]

    await db.users.update_one(
        {"username": admin_doc["username"]},
        {"$set": admin_doc},
        upsert=True,
    )

    print("\n✅ Admin-only seed complete!")
    print("=" * 50)
    print("Test Credentials:")
    print("  Admin: admin / admin123")
    print("=" * 50)

    client.close()


if __name__ == "__main__":
    asyncio.run(seed_database())
