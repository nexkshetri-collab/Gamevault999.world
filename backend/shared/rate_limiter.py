"""
Rate Limiting - Phase 10
Server-side rate limiting keyed by (admin_id, endpoint_group)
"""
import logging
import time
from datetime import datetime, timezone
from typing import Dict, Optional, Tuple
from collections import defaultdict
from fastapi import Request, HTTPException, Depends, Header
from fastapi.responses import JSONResponse

from shared.exceptions import RateLimitedException
from shared.auth_deps import get_admin_user_from_bearer, get_staff_user_from_bearer

logger = logging.getLogger(__name__)


# ========================================
# Rate Limit Configuration
# ========================================

# Rate limits by endpoint group: (max_requests, window_seconds)
RATE_LIMITS = {
    "promotions:notify": (10, 60),        # 10 requests per minute
    "notifications:broadcast": (5, 60),   # 5 requests per minute
    "integrations:test": (10, 60),        # 10 test requests per minute
    "users:disable": (20, 60),            # 20 disable actions per minute
    "payments:approve": (50, 60),         # 50 approvals per minute
    "wallet:adjust": (30, 60),            # 30 wallet adjustments per minute
    "security:block": (30, 60),           # 30 IP blocks per minute
    "export": (5, 300),                   # 5 exports per 5 minutes
    "permissions:toggle": (20, 60),       # 20 permission changes per minute (Phase 12)
    "default": (100, 60),                 # Default: 100 requests per minute
}


# In-memory rate limit storage
# Structure: {(admin_id, endpoint_group): [(timestamp, count), ...]}
_rate_limit_store: Dict[Tuple[str, str], list] = defaultdict(list)


def _clean_old_entries(entries: list, window_seconds: int) -> list:
    """Remove entries older than the window"""
    cutoff = time.time() - window_seconds
    return [e for e in entries if e[0] > cutoff]


def check_rate_limit(admin_id: str, endpoint_group: str) -> Tuple[bool, int, int]:
    """
    Check if request should be rate limited.
    
    Returns:
        (is_allowed, remaining_requests, retry_after_seconds)
    """
    max_requests, window_seconds = RATE_LIMITS.get(endpoint_group, RATE_LIMITS["default"])
    
    key = (admin_id, endpoint_group)
    current_time = time.time()
    
    # Clean old entries
    _rate_limit_store[key] = _clean_old_entries(_rate_limit_store[key], window_seconds)
    
    # Count requests in window
    request_count = len(_rate_limit_store[key])
    
    if request_count >= max_requests:
        # Find when the oldest request will expire
        oldest = min(e[0] for e in _rate_limit_store[key]) if _rate_limit_store[key] else current_time
        retry_after = int(oldest + window_seconds - current_time) + 1
        return False, 0, max(1, retry_after)
    
    # Record this request
    _rate_limit_store[key].append((current_time, 1))
    
    remaining = max_requests - request_count - 1
    return True, remaining, 0


def get_rate_limit_info(admin_id: str, endpoint_group: str) -> dict:
    """Get current rate limit status for an admin/endpoint"""
    max_requests, window_seconds = RATE_LIMITS.get(endpoint_group, RATE_LIMITS["default"])
    
    key = (admin_id, endpoint_group)
    _rate_limit_store[key] = _clean_old_entries(_rate_limit_store[key], window_seconds)
    
    request_count = len(_rate_limit_store[key])
    remaining = max(0, max_requests - request_count)
    
    return {
        "endpoint_group": endpoint_group,
        "limit": max_requests,
        "window_seconds": window_seconds,
        "remaining": remaining,
        "used": request_count,
        "reset_at": datetime.now(timezone.utc).isoformat()
    }


def reset_rate_limit(admin_id: str, endpoint_group: str = None):
    """Reset rate limit for an admin (for testing/admin override)"""
    if endpoint_group:
        key = (admin_id, endpoint_group)
        _rate_limit_store[key] = []
    else:
        # Reset all for this admin
        keys_to_reset = [k for k in _rate_limit_store.keys() if k[0] == admin_id]
        for key in keys_to_reset:
            _rate_limit_store[key] = []


# ========================================
# Rate Limiting Dependencies
# ========================================

def require_rate_limit(endpoint_group: str):
    """
    FastAPI dependency factory to enforce rate limiting.
    
    Usage:
        @router.post("/broadcast")
        async def broadcast(
            admin_id: str = Depends(require_admin_bearer),
            _: None = Depends(require_rate_limit("notifications:broadcast"))
        ):
            ...
    
    Returns 429 Too Many Requests with Retry-After header if rate limited.
    Phase 10: Works with staff roles (admin, moderator, support).
    """
    async def rate_limit_checker(
        authorization: str = Header(None)
    ) -> str:
        # Get staff user ID
        staff_user = await get_staff_user_from_bearer(authorization)
        staff_id = staff_user["id"]
        
        # Check rate limit
        is_allowed, remaining, retry_after = check_rate_limit(staff_id, endpoint_group)
        
        if not is_allowed:
            logger.warning(f"Rate limit exceeded: staff={staff_id}, group={endpoint_group}, retry_after={retry_after}")
            
            raise RateLimitedException(
                message=f"Rate limit exceeded for {endpoint_group}. Try again in {retry_after} seconds.",
                details={
                    "endpoint_group": endpoint_group,
                    "retry_after": retry_after
                }
            )
        
        return staff_id
    
    return rate_limit_checker


class RateLimitMiddleware:
    """
    Middleware for global rate limiting (optional).
    Can be used for IP-based rate limiting at the request level.
    """
    
    def __init__(self, app, default_limit: int = 100, window: int = 60):
        self.app = app
        self.default_limit = default_limit
        self.window = window
        self.store: Dict[str, list] = defaultdict(list)
    
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        
        # Get client IP
        client_ip = None
        for header_name, header_value in scope.get("headers", []):
            if header_name == b"x-forwarded-for":
                client_ip = header_value.decode().split(",")[0].strip()
                break
        
        if not client_ip:
            client_ip = scope.get("client", ("unknown", 0))[0]
        
        # Check rate limit
        current_time = time.time()
        cutoff = current_time - self.window
        self.store[client_ip] = [t for t in self.store[client_ip] if t > cutoff]
        
        if len(self.store[client_ip]) >= self.default_limit:
            # Rate limited
            response = JSONResponse(
                status_code=429,
                content={
                    "ok": False,
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many requests",
                        "details": {"retry_after": self.window}
                    }
                },
                headers={"Retry-After": str(self.window)}
            )
            await response(scope, receive, send)
            return
        
        self.store[client_ip].append(current_time)
        await self.app(scope, receive, send)


# Export rate limit headers helper
def get_rate_limit_headers(admin_id: str, endpoint_group: str) -> dict:
    """Get rate limit headers to include in response"""
    info = get_rate_limit_info(admin_id, endpoint_group)
    return {
        "X-RateLimit-Limit": str(info["limit"]),
        "X-RateLimit-Remaining": str(info["remaining"]),
        "X-RateLimit-Reset": info["reset_at"]
    }
