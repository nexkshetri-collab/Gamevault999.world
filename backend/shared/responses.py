"""
Response Envelope Helpers
Standard response formats for Admin API Contract compliance
"""
from typing import Any, Optional, List, Dict
import base64
import json


def list_envelope(
    items: List[Any],
    total: Optional[int] = None,
    next_cursor: Optional[str] = None,
    has_more: bool = False
) -> Dict[str, Any]:
    """
    Standard list response envelope.
    
    Returns:
        {
            "items": [...],
            "total": N or null,
            "has_more": bool,
            "next_cursor": "..." or null
        }
    """
    return {
        "items": items,
        "total": total,
        "has_more": has_more,
        "next_cursor": next_cursor
    }


def mutation_ok(
    data: Optional[Dict[str, Any]] = None,
    audit_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Standard mutation success response envelope.
    
    Returns:
        {
            "ok": true,
            "data": {...} or null,
            "audit_id": "uuid" or null
        }
    """
    return {
        "ok": True,
        "data": data,
        "audit_id": audit_id
    }


def error_envelope(
    code: str,
    message: str,
    details: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Standard error response envelope.
    
    Returns:
        {
            "ok": false,
            "code": "ERROR_CODE",
            "message": "Human message",
            "details": {...} or null
        }
    """
    return {
        "ok": False,
        "code": code,
        "message": message,
        "details": details
    }


# ========================================
# Pagination Helpers
# ========================================

def encode_cursor(skip: int, last_id: Optional[str] = None) -> str:
    """Encode pagination cursor as opaque string"""
    data = {"skip": skip}
    if last_id:
        data["last_id"] = last_id
    return base64.urlsafe_b64encode(json.dumps(data).encode()).decode()


def decode_cursor(cursor: Optional[str]) -> Dict[str, Any]:
    """Decode pagination cursor, returns {"skip": N, "last_id": "..."}"""
    if not cursor:
        return {"skip": 0, "last_id": None}
    try:
        data = json.loads(base64.urlsafe_b64decode(cursor.encode()).decode())
        return {
            "skip": data.get("skip", 0),
            "last_id": data.get("last_id")
        }
    except Exception:
        return {"skip": 0, "last_id": None}


def paginate_response(
    items: List[Any],
    skip: int,
    limit: int,
    total: Optional[int] = None
) -> Dict[str, Any]:
    """
    Build paginated list response with cursor.
    
    Args:
        items: List of items for current page
        skip: Current skip offset
        limit: Page size limit
        total: Total count (optional)
    
    Returns:
        Standard list envelope with pagination
    """
    has_more = len(items) == limit
    next_cursor = None
    
    if has_more:
        next_skip = skip + limit
        last_id = items[-1].get("id") if items and isinstance(items[-1], dict) else None
        next_cursor = encode_cursor(next_skip, last_id)
    
    return list_envelope(
        items=items,
        total=total,
        has_more=has_more,
        next_cursor=next_cursor
    )


# ========================================
# Error Codes (canonical)
# ========================================

class ErrorCodes:
    """Canonical error codes per contract"""
    BAD_REQUEST = "BAD_REQUEST"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    INVALID_STATE_TRANSITION = "INVALID_STATE_TRANSITION"
    UNPROCESSABLE_ENTITY = "UNPROCESSABLE_ENTITY"
    RATE_LIMITED = "RATE_LIMITED"
    INTERNAL_ERROR = "INTERNAL_ERROR"
