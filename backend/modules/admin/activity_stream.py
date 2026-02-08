"""
Admin Activity Stream - Server-Sent Events (SSE) for Live Admin Feed
Phase 5: Production Readiness

Provides real-time admin activity notifications via SSE.
Events: payment_request changes, wallet adjustments, user actions, security events
"""
import os
import json
import uuid
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional, AsyncGenerator, Set
from fastapi import APIRouter, Depends, Request, HTTPException
from fastapi.responses import StreamingResponse

from shared.auth_deps import get_admin_user_from_bearer
from shared.exceptions import UnauthorizedException, ForbiddenException

logger = logging.getLogger(__name__)

activity_router = APIRouter(prefix="/api/admin/activity", tags=["Admin Activity Stream"])

# ========================================
# Activity Event Schema (Versioned)
# ========================================

ACTIVITY_STREAM_VERSION = "1"

# Event types
EVENT_TYPES = [
    "payment_request.approved",
    "payment_request.rejected",
    "payment_request.completed",
    "payment_request.created",
    "wallet.adjusted",
    "user.disabled",
    "user.enabled",
    "user.force_logout",
    "security.ip_blocked",
    "security.ip_unblocked",
    "security.risk_alert_created",
    "security.risk_alert_acknowledged",
    "integration.config_changed",
]


def create_activity_event(
    event_type: str,
    actor_admin_id: str,
    target_type: str,
    target_id: str,
    payload: dict = None
) -> dict:
    """
    Create a versioned activity event.
    Masks sensitive data - NEVER include secrets.
    """
    # Mask sensitive fields in payload
    safe_payload = mask_sensitive_data(payload or {})
    
    return {
        "version": ACTIVITY_STREAM_VERSION,
        "id": str(uuid.uuid4()),
        "type": event_type,
        "ts": datetime.now(timezone.utc).isoformat(),
        "actor_admin_id": actor_admin_id,
        "target_type": target_type,
        "target_id": target_id,
        "payload": safe_payload
    }


def mask_sensitive_data(data: dict) -> dict:
    """Remove or mask sensitive fields from payload"""
    sensitive_keys = [
        "password", "password_hash", "token", "secret", "api_key", 
        "bot_token", "bearer", "authorization", "credential"
    ]
    
    result = {}
    for key, value in data.items():
        key_lower = key.lower()
        if any(s in key_lower for s in sensitive_keys):
            # Mask sensitive values
            if isinstance(value, str) and len(value) > 4:
                result[key] = value[:4] + "****"
            else:
                result[key] = "****"
        elif isinstance(value, dict):
            result[key] = mask_sensitive_data(value)
        else:
            result[key] = value
    
    return result


# ========================================
# Global Event Bus (In-Memory)
# ========================================

class ActivityEventBus:
    """Simple in-memory event bus for activity stream"""
    
    _instance = None
    _subscribers: Set[asyncio.Queue] = set()
    _recent_events: list = []
    _max_recent = 50
    
    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance
    
    def subscribe(self) -> asyncio.Queue:
        """Subscribe to activity events"""
        queue = asyncio.Queue(maxsize=100)
        self._subscribers.add(queue)
        return queue
    
    def unsubscribe(self, queue: asyncio.Queue):
        """Unsubscribe from activity events"""
        self._subscribers.discard(queue)
    
    async def publish(self, event: dict):
        """Publish event to all subscribers"""
        # Store in recent events
        self._recent_events.append(event)
        if len(self._recent_events) > self._max_recent:
            self._recent_events = self._recent_events[-self._max_recent:]
        
        # Send to all subscribers
        dead_queues = []
        for queue in self._subscribers:
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                dead_queues.append(queue)
        
        # Clean up dead queues
        for q in dead_queues:
            self._subscribers.discard(q)
    
    def get_recent_events(self, limit: int = 50) -> list:
        """Get recent events for initial load"""
        return self._recent_events[-limit:]


# Global instance
event_bus = ActivityEventBus.get_instance()


# ========================================
# Helper to Publish Events
# ========================================

async def publish_activity(
    event_type: str,
    actor_admin_id: str,
    target_type: str,
    target_id: str,
    payload: dict = None
):
    """Publish an activity event to all subscribers"""
    event = create_activity_event(event_type, actor_admin_id, target_type, target_id, payload)
    await event_bus.publish(event)
    
    # Also log to stdout for observability
    logger.info(json.dumps({
        "event": "admin_activity",
        **event
    }))


# ========================================
# SSE Stream Endpoint
# ========================================

async def verify_admin_auth(request: Request) -> dict:
    """Verify admin authentication from Authorization header"""
    auth_header = request.headers.get("authorization")
    if not auth_header:
        raise UnauthorizedException("Authorization header required")
    
    try:
        admin_user = await get_admin_user_from_bearer(auth_header)
        return admin_user
    except Exception as e:
        raise UnauthorizedException(str(e))


async def event_generator(queue: asyncio.Queue, admin_id: str) -> AsyncGenerator[str, None]:
    """Generate SSE events from queue"""
    try:
        # Send initial connection event
        connect_event = {
            "version": ACTIVITY_STREAM_VERSION,
            "type": "connected",
            "ts": datetime.now(timezone.utc).isoformat(),
            "admin_id": admin_id
        }
        yield f"event: connected\ndata: {json.dumps(connect_event)}\n\n"
        
        # Send recent events
        recent = event_bus.get_recent_events(50)
        for event in recent:
            yield f"event: activity\ndata: {json.dumps(event)}\n\n"
        
        # Stream new events
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=30)
                yield f"event: activity\ndata: {json.dumps(event)}\n\n"
            except asyncio.TimeoutError:
                # Send keepalive ping
                yield f"event: ping\ndata: {json.dumps({'ts': datetime.now(timezone.utc).isoformat()})}\n\n"
    except asyncio.CancelledError:
        pass
    finally:
        event_bus.unsubscribe(queue)


@activity_router.get("/stream")
async def activity_stream(request: Request):
    """
    Server-Sent Events stream for admin activity.
    
    Requires: Authorization: Bearer <token>
    Admin-only access.
    
    Events:
    - connected: Initial connection confirmation
    - activity: Admin activity event
    - ping: Keepalive (every 30s)
    
    Event schema:
    {
        "version": "1",
        "type": "<event_type>",
        "ts": "<ISO8601>",
        "actor_admin_id": "<admin_id>",
        "target_type": "<type>",
        "target_id": "<id>",
        "payload": {...}
    }
    """
    # Verify admin auth
    admin_user = await verify_admin_auth(request)
    admin_id = admin_user.get("id") if isinstance(admin_user, dict) else admin_user
    
    # Subscribe to events
    queue = event_bus.subscribe()
    
    return StreamingResponse(
        event_generator(queue, admin_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"  # Disable nginx buffering
        }
    )


@activity_router.get("/recent")
async def get_recent_activity(
    limit: int = 50,
    admin_user: dict = Depends(get_admin_user_from_bearer)
):
    """Get recent activity events (non-streaming)"""
    events = event_bus.get_recent_events(min(limit, 100))
    return {"events": events, "total": len(events)}


@activity_router.get("/types")
async def get_event_types(admin_user: dict = Depends(get_admin_user_from_bearer)):
    """Get list of available activity event types"""
    return {"types": EVENT_TYPES}
