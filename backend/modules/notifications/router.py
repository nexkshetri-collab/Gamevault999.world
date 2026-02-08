"""
Notifications Router - /api/notifications/* endpoints
"""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from .service import NotificationService
from shared.auth_deps import get_current_user, require_admin_bearer

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])
admin_notifications_router = APIRouter(prefix="/api/admin/notifications", tags=["Admin Notifications"])


@router.get("")
async def get_notifications(
    unread_only: bool = False,
    limit: int = Query(50, le=100),
    user_id: str = Depends(get_current_user)
):
    """Get my notifications"""
    notifications = await NotificationService.get_notifications(user_id, unread_only, limit)
    return {"notifications": notifications}


@router.get("/unread-count")
async def get_unread_count(user_id: str = Depends(get_current_user)):
    """Get unread notification count"""
    count = await NotificationService.get_unread_count(user_id)
    return {"count": count}


@router.post("/{notification_id}/read")
async def mark_read(
    notification_id: str,
    user_id: str = Depends(get_current_user)
):
    """Mark notification as read"""
    success = await NotificationService.mark_read(user_id, notification_id)
    return {"success": success}


@router.post("/mark-all-read")
async def mark_all_read(user_id: str = Depends(get_current_user)):
    """Mark all notifications as read"""
    count = await NotificationService.mark_all_read(user_id)
    return {"success": True, "marked_count": count}


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: str,
    user_id: str = Depends(get_current_user)
):
    """Delete a notification"""
    success = await NotificationService.delete_notification(user_id, notification_id)
    return {"success": success}


# Admin notification endpoints
class SendNotificationRequest(BaseModel):
    title: str
    message: str
    user_ids: Optional[List[str]] = None  # None = broadcast to all
    notification_type: str = "announcement"


@admin_notifications_router.get("")
async def get_all_notifications(
    limit: int = Query(100, le=500),
    _: str = Depends(require_admin_bearer)
):
    """Get all sent notifications"""
    notifications = await NotificationService._db.admin_notifications.find(
        {}, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return {"notifications": notifications}


@admin_notifications_router.post("/send")
async def send_notification(
    request: SendNotificationRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Send notification to users"""
    notification_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # Get target users
    if request.user_ids:
        target_users = request.user_ids
    else:
        # Broadcast to all users
        users = await NotificationService._db.users.find({}, {"id": 1}).to_list(1000)
        target_users = [u["id"] for u in users]
    
    # Create notifications for each user
    notifications = []
    for user_id in target_users:
        notif = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "type": request.notification_type,
            "title": request.title,
            "message": request.message,
            "read": False,
            "created_at": now
        }
        notifications.append(notif)
    
    if notifications:
        await NotificationService._db.notifications.insert_many(notifications)
    
    # Log admin notification
    await NotificationService._db.admin_notifications.insert_one({
        "id": notification_id,
        "title": request.title,
        "message": request.message,
        "type": request.notification_type,
        "target_count": len(target_users),
        "sent_by": admin_id,
        "created_at": now
    })
    
    return {"success": True, "sent_to": len(target_users)}


# ========================================
# Phase 12: Extended Admin Notification Endpoints
# ========================================

class AssignBotRequest(BaseModel):
    bot_id: str
    category: str


class TestSendRequest(BaseModel):
    message: str
    category: str = "general"


class UpdateRoutingRuleRequest(BaseModel):
    enabled: Optional[bool] = None
    cooldown_minutes: Optional[int] = None
    quiet_hours: Optional[dict] = None


class UpdateTemplateRequest(BaseModel):
    name: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None


@admin_notifications_router.get("/inbox")
async def admin_inbox(
    limit: int = Query(20, le=200),
    _: str = Depends(require_admin_bearer)
):
    items = await NotificationService._db.admin_inbox.find(
        {}, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return {"items": items, "total": len(items), "has_more": False}


@admin_notifications_router.get("/bots")
async def admin_bots(_: str = Depends(require_admin_bearer)):
    bots = await NotificationService._db.notification_bots.find({}, {"_id": 0}).to_list(100)
    
    # Also check for configured Telegram bot in integration_settings
    telegram_setting = await NotificationService._db.integration_settings.find_one({"key": "telegram"})
    if telegram_setting and telegram_setting.get("value", {}).get("bot_token"):
        telegram_bot = {
            "id": "telegram_main",
            "name": "Telegram Bot",
            "type": "telegram",
            "enabled": telegram_setting.get("value", {}).get("enabled", True),
            "chat_id": telegram_setting.get("value", {}).get("chat_id"),
            "configured": True
        }
        # Add if not already in list
        if not any(b.get("id") == "telegram_main" for b in bots):
            bots.append(telegram_bot)
    
    return {"bots": bots}


@admin_notifications_router.get("/categories")
async def admin_categories(_: str = Depends(require_admin_bearer)):
    cats = await NotificationService._db.notification_categories.find({}, {"_id": 0}).to_list(100)
    if not cats:
        cats = [
            {"value": "payments", "label": "Payment Approvals"},
            {"value": "risk", "label": "Risk Alerts"},
            {"value": "general", "label": "General Notifications"},
        ]
    return {"categories": cats}


@admin_notifications_router.get("/routing-rules")
async def routing_rules(_: str = Depends(require_admin_bearer)):
    rules = await NotificationService._db.notification_routing_rules.find({}, {"_id": 0}).to_list(200)
    if not rules:
        defaults = [
            {"id": "deposit.approved", "event_type": "deposit.approved", "enabled": True, "cooldown_minutes": 0, "quiet_hours": {"start": "22:00", "end": "08:00"}},
            {"id": "withdrawal.approved", "event_type": "withdrawal.approved", "enabled": True, "cooldown_minutes": 0, "quiet_hours": {"start": "22:00", "end": "08:00"}},
            {"id": "risk.alert", "event_type": "risk.alert", "enabled": True, "cooldown_minutes": 10, "quiet_hours": {"start": "00:00", "end": "00:00"}},
        ]
        for d in defaults:
            await NotificationService._db.notification_routing_rules.insert_one(d)
        # Re-fetch without _id
        rules = await NotificationService._db.notification_routing_rules.find({}, {"_id": 0}).to_list(200)
    return {"rules": rules}


@admin_notifications_router.put("/routing-rules/{rule_id}")
async def update_routing_rule(
    rule_id: str,
    request: UpdateRoutingRuleRequest,
    _: str = Depends(require_admin_bearer)
):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    await NotificationService._db.notification_routing_rules.update_one(
        {"id": rule_id},
        {"$set": updates},
        upsert=True
    )
    rule = await NotificationService._db.notification_routing_rules.find_one({"id": rule_id}, {"_id": 0})
    return {"success": True, "rule": rule}


@admin_notifications_router.post("/assign-bot")
async def assign_bot(
    request: AssignBotRequest,
    _: str = Depends(require_admin_bearer)
):
    bot = None
    
    # First check notification_bots collection
    bot = await NotificationService._db.notification_bots.find_one({"id": request.bot_id}, {"_id": 0})
    
    # If not found and it's the telegram bot, check integration_settings
    if not bot and request.bot_id == "telegram_main":
        telegram_setting = await NotificationService._db.integration_settings.find_one({"key": "telegram"})
        if telegram_setting and telegram_setting.get("value", {}).get("bot_token"):
            bot = {
                "id": "telegram_main",
                "name": "Telegram Bot",
                "type": "telegram"
            }
    
    if not bot:
        raise HTTPException(404, "Bot not found")
    
    # Save the assignment to notification_bots collection
    await NotificationService._db.notification_bots.update_one(
        {"id": request.bot_id},
        {"$set": {"assigned_category": request.category, "type": "telegram", "name": "Telegram Bot"}},
        upsert=True
    )
    return {"success": True}


@admin_notifications_router.post("/test-send")
async def test_send(
    request: TestSendRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    entry = {
        "id": str(uuid.uuid4()),
        "type": "test",
        "title": f"Test ({request.category})",
        "message": request.message,
        "read": False,
        "created_by": admin_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await NotificationService._db.admin_inbox.insert_one(entry)
    entry.pop("_id", None)
    return {"success": True, "item": entry}


@admin_notifications_router.get("/stats")
async def notification_stats(_: str = Depends(require_admin_bearer)):
    total_inbox = await NotificationService._db.admin_inbox.count_documents({})
    unread_inbox = await NotificationService._db.admin_inbox.count_documents({"read": False})
    total_sent = await NotificationService._db.admin_notifications.count_documents({})
    return {
        "inbox_total": total_inbox,
        "inbox_unread": unread_inbox,
        "sent_total": total_sent,
    }


@admin_notifications_router.post("/send/{user_id}")
async def send_to_user(
    user_id: str,
    request: SendNotificationRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    request.user_ids = [user_id]
    return await send_notification(request, admin_id)


@admin_notifications_router.get("/templates")
async def get_notification_templates(_: str = Depends(require_admin_bearer)):
    templates = await NotificationService._db.notification_templates.find({}, {"_id": 0}).to_list(100)
    return {"templates": templates, "items": templates, "total": len(templates), "has_more": False}


@admin_notifications_router.put("/templates/{template_id}")
async def update_notification_template(
    template_id: str,
    request: UpdateTemplateRequest,
    _: str = Depends(require_admin_bearer)
):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    await NotificationService._db.notification_templates.update_one(
        {"id": template_id},
        {"$set": {"id": template_id, **updates}},
        upsert=True
    )
    tpl = await NotificationService._db.notification_templates.find_one({"id": template_id}, {"_id": 0})
    return {"success": True, "template": tpl}
