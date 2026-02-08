"""
Admin Notification Routing Configuration

Allows admins to:
- View all event types
- Configure routing rules (event type -> destination)
- Enable/disable notifications per event type
- Add custom webhook destinations
- Test notification delivery
"""
import uuid
import secrets
import logging
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Body
from pydantic import BaseModel, Field

from database import get_db
from shared.auth_deps import require_admin_bearer
from shared.responses import list_envelope, mutation_ok
from shared.exceptions import NotFoundException, BadRequestException
from services.notification_service import (
    NotificationService, NotificationEvent, EventType, 
    EVENT_CATEGORIES, emit_event
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/admin/notifications", tags=["Admin Notifications"])


# ========================================
# MODELS
# ========================================

class CreateRoutingRuleRequest(BaseModel):
    """Create notification routing rule"""
    name: str = Field(..., min_length=1, max_length=100)
    event_types: List[str] = Field(..., description="List of event types or '*' for all")
    destination_type: str = Field(..., pattern="^(telegram|webhook|in_app)$")
    destination_id: str = Field(..., description="Target ID or 'default' for env-based")
    enabled: bool = True


class UpdateRoutingRuleRequest(BaseModel):
    """Update routing rule"""
    name: Optional[str] = None
    event_types: Optional[List[str]] = None
    destination_type: Optional[str] = None
    destination_id: Optional[str] = None
    enabled: Optional[bool] = None


class CreateNotificationWebhookRequest(BaseModel):
    """Create a dedicated notification webhook (separate from reviewer targets)"""
    name: str = Field(..., min_length=1, max_length=100)
    url: str = Field(..., description="Webhook URL")
    secret: Optional[str] = Field(None, description="HMAC secret (auto-generated if not provided)")
    timeout_seconds: int = Field(15, ge=5, le=60)


class TestNotificationRequest(BaseModel):
    """Test notification to destination"""
    event_type: str
    destination_type: str
    destination_id: str
    test_data: Optional[dict] = None


# ========================================
# SERVICE
# ========================================

class NotificationRoutingService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def list_rules(cls) -> List[dict]:
        """List all routing rules"""
        rules = await cls._db.notification_routing.find({}, {"_id": 0}).to_list(200)
        return rules
    
    @classmethod
    async def get_rule(cls, rule_id: str) -> Optional[dict]:
        """Get single routing rule"""
        return await cls._db.notification_routing.find_one({"id": rule_id}, {"_id": 0})
    
    @classmethod
    async def create_rule(cls, data: CreateRoutingRuleRequest, admin_id: str) -> dict:
        """Create routing rule"""
        rule_id = str(uuid.uuid4())
        
        rule = {
            "id": rule_id,
            "name": data.name,
            "event_types": data.event_types,
            "destination_type": data.destination_type,
            "destination_id": data.destination_id,
            "enabled": data.enabled,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": admin_id
        }
        
        await cls._db.notification_routing.insert_one(rule)
        rule.pop("_id", None)
        
        logger.info(f"Notification routing rule created: {rule_id} by {admin_id}")
        
        return rule
    
    @classmethod
    async def update_rule(cls, rule_id: str, data: UpdateRoutingRuleRequest, admin_id: str) -> bool:
        """Update routing rule"""
        updates = {"updated_at": datetime.now(timezone.utc).isoformat(), "updated_by": admin_id}
        
        if data.name is not None:
            updates["name"] = data.name
        if data.event_types is not None:
            updates["event_types"] = data.event_types
        if data.destination_type is not None:
            updates["destination_type"] = data.destination_type
        if data.destination_id is not None:
            updates["destination_id"] = data.destination_id
        if data.enabled is not None:
            updates["enabled"] = data.enabled
        
        result = await cls._db.notification_routing.update_one(
            {"id": rule_id},
            {"$set": updates}
        )
        
        return result.modified_count > 0
    
    @classmethod
    async def delete_rule(cls, rule_id: str, admin_id: str) -> bool:
        """Delete routing rule"""
        result = await cls._db.notification_routing.delete_one({"id": rule_id})
        
        if result.deleted_count > 0:
            logger.info(f"Notification routing rule deleted: {rule_id} by {admin_id}")
        
        return result.deleted_count > 0
    
    @classmethod
    async def list_webhooks(cls) -> List[dict]:
        """List notification webhooks"""
        webhooks = await cls._db.notification_webhooks.find({}, {"_id": 0}).to_list(50)
        
        # Mask secrets
        for w in webhooks:
            if w.get("secret"):
                w["secret"] = "***masked***"
        
        return webhooks
    
    @classmethod
    async def create_webhook(cls, data: CreateNotificationWebhookRequest, admin_id: str) -> dict:
        """Create notification webhook"""
        webhook_id = str(uuid.uuid4())
        
        webhook = {
            "id": webhook_id,
            "name": data.name,
            "url": data.url,
            "secret": data.secret or secrets.token_urlsafe(32),
            "timeout_seconds": data.timeout_seconds,
            "enabled": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": admin_id
        }
        
        await cls._db.notification_webhooks.insert_one(webhook)
        
        # Return with visible secret (only on creation)
        result = {**webhook}
        result.pop("_id", None)
        
        logger.info(f"Notification webhook created: {webhook_id} by {admin_id}")
        
        return result
    
    @classmethod
    async def delete_webhook(cls, webhook_id: str, admin_id: str) -> bool:
        """Delete notification webhook"""
        # Check if any rules use this webhook
        using_count = await cls._db.notification_routing.count_documents({
            "destination_type": "webhook",
            "destination_id": webhook_id
        })
        
        if using_count > 0:
            raise BadRequestException(f"Cannot delete: {using_count} routing rule(s) use this webhook")
        
        result = await cls._db.notification_webhooks.delete_one({"id": webhook_id})
        
        if result.deleted_count > 0:
            logger.info(f"Notification webhook deleted: {webhook_id} by {admin_id}")
        
        return result.deleted_count > 0
    
    @classmethod
    async def get_event_history(cls, limit: int = 100, event_type: str = None) -> List[dict]:
        """Get recent notification events"""
        query = {}
        if event_type:
            query["event_type"] = event_type
        
        events = await cls._db.notification_events.find(
            query, {"_id": 0}
        ).sort("processed_at", -1).limit(limit).to_list(limit)
        
        return events
    
    @classmethod
    async def get_stats(cls) -> dict:
        """Get notification statistics"""
        # Count by event type
        pipeline = [
            {"$group": {"_id": "$event_type", "count": {"$sum": 1}}}
        ]
        by_type = await cls._db.notification_events.aggregate(pipeline).to_list(50)
        
        # Count rules by destination
        rule_pipeline = [
            {"$group": {"_id": "$destination_type", "count": {"$sum": 1}}}
        ]
        by_dest = await cls._db.notification_routing.aggregate(rule_pipeline).to_list(10)
        
        # Total counts
        total_events = await cls._db.notification_events.count_documents({})
        total_rules = await cls._db.notification_routing.count_documents({})
        enabled_rules = await cls._db.notification_routing.count_documents({"enabled": True})
        total_webhooks = await cls._db.notification_webhooks.count_documents({})
        
        return {
            "events": {
                "total": total_events,
                "by_type": {item["_id"]: item["count"] for item in by_type}
            },
            "rules": {
                "total": total_rules,
                "enabled": enabled_rules,
                "by_destination": {item["_id"]: item["count"] for item in by_dest}
            },
            "webhooks": {
                "total": total_webhooks
            }
        }


def init(db):
    """Initialize routing service"""
    NotificationRoutingService.set_db(db)
    NotificationService.set_db(db)


# ========================================
# ENDPOINTS: EVENT TYPES
# ========================================

@router.get("/event-types")
async def list_event_types(admin_id: str = Depends(require_admin_bearer)):
    """List all available event types with categories"""
    event_types = []
    
    for event in EventType:
        # Find category
        category = "other"
        for cat, types in EVENT_CATEGORIES.items():
            if event in types:
                category = cat
                break
        
        event_types.append({
            "value": event.value,
            "label": event.value.replace(".", " ").replace("_", " ").title(),
            "category": category
        })
    
    return {
        "event_types": event_types,
        "categories": list(EVENT_CATEGORIES.keys())
    }


# ========================================
# ENDPOINTS: ROUTING RULES
# ========================================

@router.get("/rules")
async def list_routing_rules(admin_id: str = Depends(require_admin_bearer)):
    """List all notification routing rules"""
    rules = await NotificationRoutingService.list_rules()
    return list_envelope(rules, total=len(rules), has_more=False)


@router.get("/rules/{rule_id}")
async def get_routing_rule(rule_id: str, admin_id: str = Depends(require_admin_bearer)):
    """Get single routing rule"""
    rule = await NotificationRoutingService.get_rule(rule_id)
    if not rule:
        raise NotFoundException("Routing rule not found")
    return rule


@router.post("/rules")
async def create_routing_rule(
    request: CreateRoutingRuleRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Create notification routing rule"""
    rule = await NotificationRoutingService.create_rule(request, admin_id)
    return mutation_ok(data=rule)


@router.patch("/rules/{rule_id}")
async def update_routing_rule(
    rule_id: str,
    request: UpdateRoutingRuleRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update routing rule"""
    existing = await NotificationRoutingService.get_rule(rule_id)
    if not existing:
        raise NotFoundException("Routing rule not found")
    
    success = await NotificationRoutingService.update_rule(rule_id, request, admin_id)
    return mutation_ok(data={"id": rule_id, "updated": success})


@router.delete("/rules/{rule_id}")
async def delete_routing_rule(
    rule_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Delete routing rule"""
    existing = await NotificationRoutingService.get_rule(rule_id)
    if not existing:
        raise NotFoundException("Routing rule not found")
    
    await NotificationRoutingService.delete_rule(rule_id, admin_id)
    return mutation_ok(data=None)


# ========================================
# ENDPOINTS: NOTIFICATION WEBHOOKS
# ========================================

@router.get("/webhooks")
async def list_notification_webhooks(admin_id: str = Depends(require_admin_bearer)):
    """List notification webhooks"""
    webhooks = await NotificationRoutingService.list_webhooks()
    return list_envelope(webhooks, total=len(webhooks), has_more=False)


@router.post("/webhooks")
async def create_notification_webhook(
    request: CreateNotificationWebhookRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Create notification webhook"""
    webhook = await NotificationRoutingService.create_webhook(request, admin_id)
    return mutation_ok(data=webhook)


@router.delete("/webhooks/{webhook_id}")
async def delete_notification_webhook(
    webhook_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Delete notification webhook"""
    await NotificationRoutingService.delete_webhook(webhook_id, admin_id)
    return mutation_ok(data=None)


# ========================================
# ENDPOINTS: HISTORY & STATS
# ========================================

@router.get("/history")
async def get_notification_history(
    limit: int = 100,
    event_type: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get recent notification events"""
    events = await NotificationRoutingService.get_event_history(limit, event_type)
    return list_envelope(events, total=len(events), has_more=len(events) >= limit)


@router.get("/stats")
async def get_notification_stats(admin_id: str = Depends(require_admin_bearer)):
    """Get notification statistics"""
    return await NotificationRoutingService.get_stats()


# ========================================
# ENDPOINTS: TESTING
# ========================================

@router.post("/test")
async def test_notification(
    request: TestNotificationRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Send test notification to destination"""
    db = get_db()
    NotificationService.set_db(db)
    
    # Create test event
    test_data = request.test_data or {}
    event = NotificationEvent(
        event_type=EventType(request.event_type) if request.event_type in [e.value for e in EventType] else request.event_type,
        event_id=f"test-{uuid.uuid4()}",
        user_id=test_data.get("user_id", "test-user"),
        username=test_data.get("username", "TestUser"),
        amount=test_data.get("amount", 100.00),
        status="test",
        source="admin_test",
        request_id=test_data.get("request_id", f"test-{uuid.uuid4()}"[:8]),
        extra={"is_test": True, "triggered_by": admin_id}
    )
    
    # Send to specific destination
    if request.destination_type == "telegram":
        result = await NotificationService._send_telegram(event, request.destination_id)
    elif request.destination_type == "webhook":
        result = await NotificationService._send_webhook(event, request.destination_id)
    elif request.destination_type == "in_app":
        result = await NotificationService._send_in_app(event)
    else:
        result = {"success": False, "error": f"Unknown destination type: {request.destination_type}"}
    
    return mutation_ok(data={
        "destination_type": request.destination_type,
        "destination_id": request.destination_id,
        "event_type": request.event_type,
        **result
    })


# ========================================
# ENDPOINTS: DESTINATIONS
# ========================================

@router.get("/destinations")
async def list_available_destinations(admin_id: str = Depends(require_admin_bearer)):
    """List all available notification destinations"""
    db = get_db()
    
    destinations = []
    
    # Default Telegram (env-based)
    import os
    if os.environ.get("TELEGRAM_BOT_TOKEN"):
        destinations.append({
            "type": "telegram",
            "id": "default",
            "name": "Default Telegram (env)",
            "source": "environment"
        })
    
    # Reviewer targets (Telegram)
    telegram_targets = await db.reviewer_targets.find(
        {"type": "telegram", "enabled": True},
        {"_id": 0, "id": 1, "name": 1, "type": 1}
    ).to_list(50)
    
    for t in telegram_targets:
        destinations.append({
            "type": "telegram",
            "id": t["id"],
            "name": t["name"],
            "source": "reviewer_target"
        })
    
    # Reviewer targets (Webhook)
    webhook_targets = await db.reviewer_targets.find(
        {"type": "webhook", "enabled": True},
        {"_id": 0, "id": 1, "name": 1, "type": 1}
    ).to_list(50)
    
    for t in webhook_targets:
        destinations.append({
            "type": "webhook",
            "id": t["id"],
            "name": t["name"],
            "source": "reviewer_target"
        })
    
    # Notification webhooks
    notif_webhooks = await db.notification_webhooks.find(
        {"enabled": True},
        {"_id": 0, "id": 1, "name": 1}
    ).to_list(50)
    
    for w in notif_webhooks:
        destinations.append({
            "type": "webhook",
            "id": w["id"],
            "name": w["name"],
            "source": "notification_webhook"
        })
    
    # In-app (always available)
    destinations.append({
        "type": "in_app",
        "id": "default",
        "name": "In-App Notifications",
        "source": "system"
    })
    
    return {"destinations": destinations, "total": len(destinations)}
