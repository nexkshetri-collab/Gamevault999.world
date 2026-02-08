"""
Idempotency Service
Ensures mutation operations can be safely retried without duplicate side effects
"""
import hashlib
import json
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, Callable
from functools import wraps
from fastapi import Header, HTTPException
from database import get_db

# Idempotency key expiry (24 hours)
IDEMPOTENCY_EXPIRY_HOURS = 24


class IdempotencyService:
    """Service for handling idempotent requests"""
    
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_cached_response(
        cls,
        idempotency_key: str,
        admin_id: str,
        endpoint: str,
        user_id: str = None
    ) -> Optional[Dict[str, Any]]:
        """
        Check if we have a cached response for this idempotency key.
        
        Returns cached response dict if found and not expired, None otherwise.
        """
        if cls._db is None:
            return None
        
        # Build cache key (scoped to admin/user + endpoint)
        scope_id = user_id if user_id else admin_id
        cache_key = cls._build_cache_key(idempotency_key, scope_id, endpoint)
        
        cached = await cls._db.idempotency_cache.find_one(
            {"cache_key": cache_key},
            {"_id": 0}
        )
        
        if not cached:
            return None
        
        # Check expiry
        expires_at = cached.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        
        if expires_at and datetime.now(timezone.utc) >= expires_at:
            # Expired, delete and return None
            await cls._db.idempotency_cache.delete_one({"cache_key": cache_key})
            return None
        
        return cached.get("response")
    
    @classmethod
    async def cache_response(
        cls,
        idempotency_key: str,
        admin_id: str,
        endpoint: str,
        response: Dict[str, Any],
        status_code: int = 200,
        user_id: str = None
    ) -> None:
        """
        Cache a response for the idempotency key.
        """
        if cls._db is None:
            return
        
        scope_id = user_id if user_id else admin_id
        cache_key = cls._build_cache_key(idempotency_key, scope_id, endpoint)
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(hours=IDEMPOTENCY_EXPIRY_HOURS)
        
        await cls._db.idempotency_cache.update_one(
            {"cache_key": cache_key},
            {
                "$set": {
                    "cache_key": cache_key,
                    "idempotency_key": idempotency_key,
                    "admin_id": admin_id,
                    "endpoint": endpoint,
                    "response": response,
                    "status_code": status_code,
                    "created_at": now.isoformat(),
                    "expires_at": expires_at.isoformat()
                }
            },
            upsert=True
        )
    
    @classmethod
    async def cleanup_expired(cls) -> int:
        """Remove expired idempotency cache entries. Returns count deleted."""
        if cls._db is None:
            return 0
        
        now = datetime.now(timezone.utc).isoformat()
        result = await cls._db.idempotency_cache.delete_many({
            "expires_at": {"$lt": now}
        })
        return result.deleted_count
    
    @classmethod
    def _build_cache_key(cls, idempotency_key: str, admin_id: str, endpoint: str) -> str:
        """Build a unique cache key scoped to admin + endpoint"""
        raw = f"{admin_id}:{endpoint}:{idempotency_key}"
        return hashlib.sha256(raw.encode()).hexdigest()


def get_idempotency_key(x_idempotency_key: Optional[str] = Header(None, alias="X-Idempotency-Key")) -> Optional[str]:
    """FastAPI dependency to extract idempotency key from header"""
    return x_idempotency_key


async def check_idempotency(
    idempotency_key: Optional[str],
    admin_id: str,
    endpoint: str,
    user_id: str = None
) -> Optional[Dict[str, Any]]:
    """
    Check for cached idempotent response.
    
    Returns cached response if found, None if should proceed with operation.
    """
    if not idempotency_key:
        return None
    
    return await IdempotencyService.get_cached_response(
        idempotency_key, admin_id, endpoint, user_id=user_id
    )


async def save_idempotency(
    idempotency_key: Optional[str],
    admin_id: str,
    endpoint: str,
    response: Dict[str, Any],
    status_code: int = 200,
    user_id: str = None
) -> None:
    """Save response for idempotent replay."""
    if not idempotency_key:
        return
    
    await IdempotencyService.cache_response(
        idempotency_key, admin_id, endpoint, response, status_code, user_id=user_id
    )
