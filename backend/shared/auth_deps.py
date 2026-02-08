"""
Authentication Dependencies
Shared auth helpers used across all modules
"""
import os
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from fastapi import HTTPException, Header, Depends
from database import get_db

from shared.exceptions import (
    UnauthorizedException,
    ForbiddenException
)


# ========================================
# Environment Configuration
# ========================================

def is_production() -> bool:
    """Check if running in production environment"""
    env = os.environ.get("ENVIRONMENT", "").lower()
    return env in ("production", "prod")


def allow_insecure_admin_header() -> bool:
    """Check if X-Admin-ID header is allowed (for backward compatibility)"""
    # Never allow in production
    if is_production():
        return False
    # Only allow if explicitly enabled
    return os.environ.get("ALLOW_INSECURE_ADMIN_HEADER", "").lower() == "true"


# ========================================
# User Authentication (Client)
# ========================================

async def get_current_user(authorization: str = Header(None)) -> str:
    """Get current user ID from Bearer token auth header"""
    db = get_db()
    
    if not authorization:
        raise UnauthorizedException("Authentication required")

    parts = authorization.strip().split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise UnauthorizedException("Invalid authorization format")

    session_id = parts[1].strip()
    if not session_id:
        raise UnauthorizedException("Invalid token")

    session = await db.sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        raise UnauthorizedException("Invalid session")

    # Check expiry
    expires_at = session.get("expires_at")
    if not expires_at:
        raise UnauthorizedException("Invalid session")

    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except ValueError:
            raise UnauthorizedException("Invalid session")

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) >= expires_at:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Session expired")

    user_id = session.get("user_id")
    if not user_id:
        raise UnauthorizedException("Invalid session")

    # Check user exists and not disabled
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "id": 1, "disabled": 1})
    if not user:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Invalid session")

    if user.get("disabled"):
        raise ForbiddenException("Account disabled")

    return user_id


async def require_admin(user_id: str = Depends(get_current_user)) -> str:
    """Require admin role (uses Bearer token)"""
    db = get_db()
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "role": 1})
    if not user or user.get("role") != "admin":
        raise ForbiddenException("Admin access required")
    return user_id


# ========================================
# Admin Bearer Authentication (Canonical)
# ========================================

# Staff roles that can access admin endpoints
STAFF_ROLES = ["admin", "moderator", "support"]


async def get_admin_user_from_bearer(authorization: str = Header(None)) -> Dict[str, Any]:
    """
    Get admin user from Bearer token.
    Returns full admin user object for audit logging.
    
    This is the CANONICAL admin authentication method per API contract.
    """
    db = get_db()
    
    if not authorization:
        raise UnauthorizedException("Admin authentication required")

    parts = authorization.strip().split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise UnauthorizedException("Invalid authorization format. Use: Authorization: Bearer <token>")

    session_id = parts[1].strip()
    if not session_id:
        raise UnauthorizedException("Invalid token")

    # Look up session
    session = await db.sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        raise UnauthorizedException("Invalid session")

    # Check expiry
    expires_at = session.get("expires_at")
    if not expires_at:
        raise UnauthorizedException("Invalid session")

    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except ValueError:
            raise UnauthorizedException("Invalid session")

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) >= expires_at:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Session expired")

    user_id = session.get("user_id")
    if not user_id:
        raise UnauthorizedException("Invalid session")

    # Load full user for admin verification
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Invalid session")

    # Check disabled
    if user.get("disabled"):
        raise ForbiddenException("Account disabled")

    # Check admin role
    if user.get("role") != "admin":
        raise ForbiddenException("Admin access required")

    return user


async def get_staff_user_from_bearer(authorization: str = Header(None)) -> Dict[str, Any]:
    """
    Get staff user (admin, moderator, support) from Bearer token.
    Phase 10: Used for RBAC permission-based access control.
    
    Returns full user object for permission checking.
    """
    db = get_db()
    
    if not authorization:
        raise UnauthorizedException("Staff authentication required")

    parts = authorization.strip().split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise UnauthorizedException("Invalid authorization format. Use: Authorization: Bearer <token>")

    session_id = parts[1].strip()
    if not session_id:
        raise UnauthorizedException("Invalid token")

    session = await db.sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        raise UnauthorizedException("Invalid session")

    expires_at = session.get("expires_at")
    if not expires_at:
        raise UnauthorizedException("Invalid session")

    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except ValueError:
            raise UnauthorizedException("Invalid session")

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) >= expires_at:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Session expired")

    user_id = session.get("user_id")
    if not user_id:
        raise UnauthorizedException("Invalid session")

    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        await db.sessions.delete_one({"session_id": session_id})
        raise UnauthorizedException("Invalid session")

    if user.get("disabled"):
        raise ForbiddenException("Account disabled")

    # Check staff role (admin, moderator, or support)
    if user.get("role") not in STAFF_ROLES:
        raise ForbiddenException("Staff access required")

    return user


async def require_admin_bearer(authorization: str = Header(None)) -> str:
    """
    Require admin role via Bearer token authentication.
    Returns admin user ID.
    
    This is the CANONICAL admin auth dependency for all admin endpoints.
    """
    admin_user = await get_admin_user_from_bearer(authorization)
    return admin_user["id"]


# ========================================
# Legacy Admin Authentication (REMOVED in Phase 7)
# ========================================

async def require_admin_header(
    x_admin_id: str = Header(None, alias="X-Admin-ID"),
    authorization: str = Header(None)
) -> str:
    """
    REMOVED in Phase 7 - This function always raises an error.
    
    Legacy X-Admin-ID authentication has been permanently disabled.
    All admin endpoints now require Bearer token authentication.
    
    Use require_admin_bearer() instead.
    """
    raise UnauthorizedException(
        "X-Admin-ID authentication has been removed. Use Authorization: Bearer <token>"
    )


# ========================================
# Optional Auth (for endpoints that work with or without auth)
# ========================================

async def get_optional_user(authorization: Optional[str] = Header(None)) -> Optional[str]:
    """Get current user ID if authenticated, None otherwise"""
    if not authorization:
        return None
    
    try:
        return await get_current_user(authorization)
    except (UnauthorizedException, ForbiddenException):
        return None
