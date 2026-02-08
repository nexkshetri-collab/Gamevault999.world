"""
Notification Service - Event-driven notification system

Supports routing various platform events to:
- Telegram channels (via reviewer targets)
- Webhook endpoints (with HMAC signatures)
- In-app notifications

Event Types:
- deposit.created, deposit.approved, deposit.rejected
- withdrawal.created, withdrawal.approved, withdrawal.rejected, withdrawal.paid
- game.load, game.redeem
- webhook_order.created, webhook_order.approved, webhook_order.completed, webhook_order.failed
- referral.commission_earned, referral.commission_unlocked, referral.commission_negative

Features:
- Admin-configurable routing rules per event type
- Idempotent delivery (no duplicate notifications)
- Async/non-blocking (best-effort delivery)
- Source badges and detailed event context
"""
import uuid
import hmac
import hashlib
import logging
import httpx
import asyncio
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from enum import Enum

logger = logging.getLogger(__name__)

# Timeout for external notifications
NOTIFICATION_TIMEOUT = 15


# ========================================
# EVENT TYPES
# ========================================

class EventType(str, Enum):
    # Deposits
    DEPOSIT_CREATED = "deposit.created"
    DEPOSIT_APPROVED = "deposit.approved"
    DEPOSIT_REJECTED = "deposit.rejected"
    
    # Withdrawals
    WITHDRAWAL_CREATED = "withdrawal.created"
    WITHDRAWAL_APPROVED = "withdrawal.approved"
    WITHDRAWAL_REJECTED = "withdrawal.rejected"
    WITHDRAWAL_PAID = "withdrawal.paid"
    
    # Games
    GAME_LOAD = "game.load"
    GAME_REDEEM = "game.redeem"
    
    # Webhook Orders
    WEBHOOK_ORDER_CREATED = "webhook_order.created"
    WEBHOOK_ORDER_APPROVED = "webhook_order.approved"
    WEBHOOK_ORDER_COMPLETED = "webhook_order.completed"
    WEBHOOK_ORDER_FAILED = "webhook_order.failed"
    
    # Referrals
    REFERRAL_COMMISSION_EARNED = "referral.commission_earned"
    REFERRAL_COMMISSION_UNLOCKED = "referral.commission_unlocked"
    REFERRAL_COMMISSION_NEGATIVE = "referral.commission_negative"


# Event category mapping for grouping in admin UI
EVENT_CATEGORIES = {
    "deposits": [EventType.DEPOSIT_CREATED, EventType.DEPOSIT_APPROVED, EventType.DEPOSIT_REJECTED],
    "withdrawals": [EventType.WITHDRAWAL_CREATED, EventType.WITHDRAWAL_APPROVED, EventType.WITHDRAWAL_REJECTED, EventType.WITHDRAWAL_PAID],
    "games": [EventType.GAME_LOAD, EventType.GAME_REDEEM],
    "webhook_orders": [EventType.WEBHOOK_ORDER_CREATED, EventType.WEBHOOK_ORDER_APPROVED, EventType.WEBHOOK_ORDER_COMPLETED, EventType.WEBHOOK_ORDER_FAILED],
    "referrals": [EventType.REFERRAL_COMMISSION_EARNED, EventType.REFERRAL_COMMISSION_UNLOCKED, EventType.REFERRAL_COMMISSION_NEGATIVE]
}


# ========================================
# EVENT SCHEMA
# ========================================

class NotificationEvent:
    """Standardized event structure for all notifications"""
    
    def __init__(
        self,
        event_type: EventType,
        event_id: str = None,
        user_id: str = None,
        username: str = None,
        amount: float = None,
        status: str = None,
        source: str = "app",
        request_id: str = None,
        transaction_id: str = None,
        game_id: str = None,
        game_name: str = None,
        payment_method: str = None,
        extra: Dict[str, Any] = None
    ):
        self.event_id = event_id or str(uuid.uuid4())
        self.event_type = event_type
        self.user_id = user_id
        self.username = username
        self.amount = amount
        self.status = status
        self.source = source
        self.request_id = request_id
        self.transaction_id = transaction_id
        self.game_id = game_id
        self.game_name = game_name
        self.payment_method = payment_method
        self.extra = extra or {}
        self.timestamp = datetime.now(timezone.utc).isoformat()
    
    def to_dict(self) -> dict:
        return {
            "event_id": self.event_id,
            "event_type": self.event_type.value if isinstance(self.event_type, EventType) else self.event_type,
            "user_id": self.user_id,
            "username": self.username,
            "amount": self.amount,
            "status": self.status,
            "source": self.source,
            "request_id": self.request_id,
            "transaction_id": self.transaction_id,
            "game_id": self.game_id,
            "game_name": self.game_name,
            "payment_method": self.payment_method,
            "extra": self.extra,
            "timestamp": self.timestamp
        }


# ========================================
# NOTIFICATION SERVICE
# ========================================

class NotificationService:
    _db = None
    _instance = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def emit(cls, event: NotificationEvent):
        """
        Emit an event to all configured destinations.
        Non-blocking - failures don't affect caller.
        """
        asyncio.create_task(cls._process_event(event))
    
    @classmethod
    async def emit_sync(cls, event: NotificationEvent) -> List[dict]:
        """
        Emit event synchronously and return results.
        Use when you need to know if notification succeeded.
        """
        return await cls._process_event(event)
    
    @classmethod
    async def _process_event(cls, event: NotificationEvent) -> List[dict]:
        """Process event and send to all configured destinations"""
        results = []
        
        # Check idempotency
        existing = await cls._db.notification_events.find_one({"event_id": event.event_id})
        if existing:
            logger.debug(f"Event {event.event_id} already processed (idempotent)")
            return [{"success": True, "idempotent": True}]
        
        # Store event
        await cls._db.notification_events.insert_one({
            **event.to_dict(),
            "processed_at": datetime.now(timezone.utc).isoformat(),
            "destinations": []
        })
        
        # Get routing rules for this event type
        rules = await cls._get_routing_rules(event.event_type)
        
        if not rules:
            logger.debug(f"No routing rules for event type: {event.event_type}")
            return results
        
        # Send to each destination
        for rule in rules:
            if not rule.get("enabled", True):
                continue
            
            dest_type = rule.get("destination_type")
            dest_id = rule.get("destination_id")
            
            try:
                if dest_type == "telegram":
                    result = await cls._send_telegram(event, dest_id)
                elif dest_type == "webhook":
                    result = await cls._send_webhook(event, dest_id)
                elif dest_type == "in_app":
                    result = await cls._send_in_app(event)
                else:
                    result = {"success": False, "error": f"Unknown destination type: {dest_type}"}
                
                results.append({
                    "destination_type": dest_type,
                    "destination_id": dest_id,
                    **result
                })
                
                # Update event with delivery status
                await cls._db.notification_events.update_one(
                    {"event_id": event.event_id},
                    {"$push": {"destinations": {
                        "type": dest_type,
                        "id": dest_id,
                        "success": result.get("success", False),
                        "sent_at": datetime.now(timezone.utc).isoformat()
                    }}}
                )
                
            except Exception as e:
                logger.error(f"Failed to send to {dest_type}/{dest_id}: {e}")
                results.append({
                    "destination_type": dest_type,
                    "destination_id": dest_id,
                    "success": False,
                    "error": str(e)
                })
        
        return results
    
    @classmethod
    async def _get_routing_rules(cls, event_type: EventType) -> List[dict]:
        """Get routing rules for event type"""
        event_type_str = event_type.value if isinstance(event_type, EventType) else event_type
        
        # Find rules matching this event type
        rules = await cls._db.notification_routing.find({
            "$or": [
                {"event_types": event_type_str},
                {"event_types": "*"},  # Wildcard for all events
                {"event_types": {"$regex": f"^{event_type_str.split('.')[0]}\\."}}  # Category match
            ],
            "enabled": True
        }, {"_id": 0}).to_list(50)
        
        return rules
    
    @classmethod
    async def _send_telegram(cls, event: NotificationEvent, target_id: str) -> dict:
        """Send event notification to Telegram"""
        import os
        
        # Get target config
        if target_id == "default":
            # Use default/env-based Telegram
            bot_token = os.environ.get("TELEGRAM_BOT_TOKEN")
            chat_id = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")
        else:
            target = await cls._db.reviewer_targets.find_one({"id": target_id, "type": "telegram"}, {"_id": 0})
            if not target:
                return {"success": False, "error": "Telegram target not found"}
            bot_token = target.get("telegram_config", {}).get("bot_token")
            chat_id = target.get("telegram_config", {}).get("chat_id")
        
        if not bot_token or not chat_id:
            return {"success": False, "error": "Telegram not configured"}
        
        # Build message
        message = cls._build_telegram_message(event)
        
        try:
            async with httpx.AsyncClient(timeout=NOTIFICATION_TIMEOUT) as client:
                resp = await client.post(
                    f"https://api.telegram.org/bot{bot_token}/sendMessage",
                    json={
                        "chat_id": chat_id,
                        "text": message,
                        "parse_mode": "HTML"
                    }
                )
                
                if resp.status_code == 200:
                    return {"success": True, "message_id": resp.json().get("result", {}).get("message_id")}
                else:
                    return {"success": False, "error": f"Telegram API error: {resp.status_code}"}
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    @classmethod
    def _build_telegram_message(cls, event: NotificationEvent) -> str:
        """Build formatted Telegram message for event"""
        event_type = event.event_type.value if isinstance(event.event_type, EventType) else event.event_type
        
        # Emoji mapping
        emoji_map = {
            "deposit.created": "💵",
            "deposit.approved": "✅",
            "deposit.rejected": "❌",
            "withdrawal.created": "💸",
            "withdrawal.approved": "✅",
            "withdrawal.rejected": "❌",
            "withdrawal.paid": "💰",
            "game.load": "🎮",
            "game.redeem": "🏆",
            "webhook_order.created": "📦",
            "webhook_order.approved": "✅",
            "webhook_order.completed": "🎉",
            "webhook_order.failed": "❌",
            "referral.commission_earned": "🤝",
            "referral.commission_unlocked": "🔓",
            "referral.commission_negative": "📉"
        }
        
        emoji = emoji_map.get(event_type, "📢")
        
        # Title
        title = event_type.replace(".", " ").replace("_", " ").upper()
        
        # Source badge
        source = event.source or "app"
        source_badge = f"<b>[{source.upper()}]</b>" if source != "app" else ""
        
        # Build message
        lines = [
            f"{emoji} <b>{title}</b> {source_badge}",
            ""
        ]
        
        if event.username:
            lines.append(f"👤 User: <code>{event.username}</code>")
        
        if event.amount is not None:
            lines.append(f"💰 Amount: <code>${event.amount:.2f}</code>")
        
        if event.status:
            lines.append(f"📊 Status: <code>{event.status}</code>")
        
        if event.payment_method:
            lines.append(f"💳 Method: <code>{event.payment_method}</code>")
        
        if event.game_name:
            lines.append(f"🎮 Game: <code>{event.game_name}</code>")
        
        if event.request_id:
            lines.append(f"📍 ID: <code>{event.request_id[:8]}...</code>")
        
        lines.append(f"🕐 Time: <code>{datetime.now(timezone.utc).strftime('%H:%M:%S')} UTC</code>")
        
        # Extra info
        if event.extra:
            for key, value in event.extra.items():
                if key not in ["_id", "password"] and value is not None:
                    lines.append(f"ℹ️ {key}: <code>{value}</code>")
        
        return "\n".join(lines)
    
    @classmethod
    async def _send_webhook(cls, event: NotificationEvent, target_id: str) -> dict:
        """Send event notification to webhook endpoint"""
        import os
        
        # Get target config
        target = await cls._db.reviewer_targets.find_one({"id": target_id, "type": "webhook"}, {"_id": 0})
        if not target:
            # Check notification_webhooks collection
            target = await cls._db.notification_webhooks.find_one({"id": target_id}, {"_id": 0})
        
        if not target:
            return {"success": False, "error": "Webhook target not found"}
        
        webhook_config = target.get("webhook_config", target)
        url = webhook_config.get("url")
        secret = webhook_config.get("secret")
        timeout = webhook_config.get("timeout_seconds", NOTIFICATION_TIMEOUT)
        
        if not url:
            return {"success": False, "error": "Webhook URL not configured"}
        
        # Build payload
        payload = event.to_dict()
        
        # Generate signature
        timestamp = datetime.now(timezone.utc).isoformat()
        signature_data = f"{timestamp}.{event.event_id}"
        signature = ""
        if secret:
            signature = hmac.new(secret.encode(), signature_data.encode(), hashlib.sha256).hexdigest()
        
        headers = {
            "Content-Type": "application/json",
            "X-Event-Type": event.event_type.value if isinstance(event.event_type, EventType) else event.event_type,
            "X-Event-Id": event.event_id,
            "X-Timestamp": timestamp,
            "X-Signature": signature
        }
        
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.post(url, json=payload, headers=headers)
                
                if resp.status_code in [200, 201, 202]:
                    return {"success": True, "status_code": resp.status_code}
                else:
                    return {"success": False, "error": f"HTTP {resp.status_code}"}
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    @classmethod
    async def _send_in_app(cls, event: NotificationEvent) -> dict:
        """Create in-app notification for user"""
        if not event.user_id:
            return {"success": False, "error": "No user_id for in-app notification"}
        
        event_type = event.event_type.value if isinstance(event.event_type, EventType) else event.event_type
        
        # Title and message based on event type
        title_map = {
            "deposit.approved": "Deposit Approved! 🎉",
            "deposit.rejected": "Deposit Rejected ❌",
            "withdrawal.approved": "Withdrawal Approved! ✅",
            "withdrawal.rejected": "Withdrawal Rejected ❌",
            "withdrawal.paid": "Withdrawal Paid! 💰",
            "game.load": "Game Credits Loaded! 🎮",
            "game.redeem": "Game Credits Redeemed! 🏆",
            "referral.commission_earned": "Commission Earned! 🤝",
            "referral.commission_unlocked": "Commission Unlocked! 🔓"
        }
        
        title = title_map.get(event_type, event_type.replace(".", " ").replace("_", " ").title())
        
        message = f"Amount: ${event.amount:.2f}" if event.amount else ""
        if event.extra.get("message"):
            message = event.extra["message"]
        
        notification = {
            "id": str(uuid.uuid4()),
            "user_id": event.user_id,
            "type": event_type,
            "title": title,
            "message": message,
            "event_id": event.event_id,
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.notifications.insert_one(notification)
        
        return {"success": True, "notification_id": notification["id"]}


# ========================================
# HELPER FUNCTIONS
# ========================================

async def emit_event(
    event_type: EventType,
    user_id: str = None,
    username: str = None,
    amount: float = None,
    status: str = None,
    source: str = "app",
    request_id: str = None,
    **kwargs
):
    """
    Helper function to emit events easily from services.
    Non-blocking.
    """
    event = NotificationEvent(
        event_type=event_type,
        user_id=user_id,
        username=username,
        amount=amount,
        status=status,
        source=source,
        request_id=request_id,
        **kwargs
    )
    await NotificationService.emit(event)


def init(db):
    """Initialize notification service with database"""
    NotificationService.set_db(db)
    return NotificationService
