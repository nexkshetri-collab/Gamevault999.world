"""
A25 Platform - Database Connection
Single source of truth for MongoDB connection
"""
from motor.motor_asyncio import AsyncIOMotorClient
from config import settings

_client = None
_db = None


def get_db():
    """Get database instance (lazy initialization)"""
    global _client, _db
    if _db is None:
        _client = AsyncIOMotorClient(settings.MONGO_URL)
        _db = _client[settings.DB_NAME]
    return _db


def get_client():
    """Get MongoDB client"""
    global _client
    if _client is None:
        get_db()
    return _client


async def close_db():
    """Close database connection"""
    global _client
    if _client:
        _client.close()
        _client = None
