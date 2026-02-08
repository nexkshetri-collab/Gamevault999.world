"""
Multi-Reviewer Routing System

Allows payment methods to be assigned to different reviewers:
- Telegram chat IDs (multiple supported)
- Webhook endpoints
- Email addresses
- Admin users (UI notifications)

Each payment method can have its own routing config.
When a payment request is created, it's routed to the appropriate reviewers.
"""
import uuid
import asyncio
from datetime import datetime, timezone
from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/admin/reviewer-routing", tags=["Admin Reviewer Routing"])


class ReviewerConfig(BaseModel):
    """Reviewer configuration for a payment method"""
    type: str = Field(..., description="telegram|webhook|email|admin_ui")
    
    # Telegram config
    chat_id: Optional[str] = Field(None, description="Telegram chat ID")
    bot_token: Optional[str] = Field(None, description="Optional dedicated bot token")
    
    # Webhook config
    webhook_url: Optional[str] = Field(None, description="Webhook endpoint URL")
    webhook_secret: Optional[str] = Field(None, description="Webhook secret token")
    
    # Email config
    email: Optional[str] = Field(None, description="Reviewer email address")
    
    # Admin UI config
    admin_user_id: Optional[str] = Field(None, description="Admin user ID for UI notifications")
    
    # Common fields
    enabled: bool = Field(True, description="Enable/disable this reviewer")
    priority: int = Field(1, description="Priority (1=highest)")


class PaymentMethodRoutingConfig(BaseModel):
    """Routing configuration for a payment method"""
    payment_method_id: str
    reviewers: List[ReviewerConfig] = Field(default_factory=list)
    fallback_to_default: bool = Field(True, description="Use default reviewers if none specific")


class ReviewerRoutingService:
    _db = None
    _telegram_service = None
    _webhook_service = None
    _email_service = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    def set_telegram_service(cls, service):
        cls._telegram_service = service
    
    @classmethod
    def set_webhook_service(cls, service):
        cls._webhook_service = service
    
    @classmethod
    def set_email_service(cls, service):
        cls._email_service = service
    
    @classmethod
    async def get_routing_config(cls, payment_method_id: str) -> Optional[dict]:
        """Get routing config for payment method"""
        config = await cls._db.reviewer_routing.find_one({
            "payment_method_id": payment_method_id
        }, {"_id": 0})
        
        return config
    
    @classmethod
    async def get_default_reviewers(cls) -> List[dict]:
        """Get default reviewers (used when no specific routing configured)"""
        config = await cls._db.reviewer_routing.find_one({
            "payment_method_id": "default"
        }, {"_id": 0})
        
        if config:
            return config.get("reviewers", [])
        
        # Fallback to legacy Telegram config
        telegram_chat_id = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")
        if telegram_chat_id:
            return [{
                "type": "telegram",
                "chat_id": telegram_chat_id,
                "enabled": True,
                "priority": 1
            }]
        
        return []
    
    @classmethod
    async def route_payment_request(cls, request: dict, payment_method: Optional[dict] = None) -> Dict[str, int]:
        """
        Route payment request to appropriate reviewers.
        
        Returns: {"telegram": count, "webhook": count, "email": count, "admin_ui": count}
        """
        result = {"telegram": 0, "webhook": 0, "email": 0, "admin_ui": 0, "total": 0}
        
        # Get routing config for payment method
        reviewers = []
        if payment_method and payment_method.get("id"):
            routing_config = await cls.get_routing_config(payment_method["id"])
            if routing_config:
                reviewers = routing_config.get("reviewers", [])
                if not reviewers and routing_config.get("fallback_to_default", True):
                    reviewers = await cls.get_default_reviewers()
        
        # Use default if no specific config
        if not reviewers:
            reviewers = await cls.get_default_reviewers()
        
        # Sort by priority
        reviewers = sorted(
            [r for r in reviewers if r.get("enabled", True)],
            key=lambda x: x.get("priority", 999)
        )
        
        # Send to all reviewers
        tasks = []
        for reviewer in reviewers:
            reviewer_type = reviewer.get("type")
            
            if reviewer_type == "telegram":
                task = cls._send_telegram_notification(request, reviewer, payment_method)
                tasks.append(("telegram", task))
            
            elif reviewer_type == "webhook":
                task = cls._send_webhook_notification(request, reviewer, payment_method)
                tasks.append(("webhook", task))
            
            elif reviewer_type == "email":
                task = cls._send_email_notification(request, reviewer, payment_method)
                tasks.append(("email", task))
            
            elif reviewer_type == "admin_ui":
                task = cls._send_admin_ui_notification(request, reviewer, payment_method)
                tasks.append(("admin_ui", task))
        
        # Execute all notification tasks
        for reviewer_type, task in tasks:
            try:
                await task
                result[reviewer_type] += 1
                result["total"] += 1
            except Exception as e:
                # Log error but don't fail
                await cls._log_routing_error(request["id"], reviewer_type, str(e))
        
        return result
    
    @classmethod
    async def _send_telegram_notification(cls, request: dict, reviewer: dict, payment_method: Optional[dict]):
        """Send Telegram notification to reviewer"""
        if not cls._telegram_service:
            return
        
        chat_id = reviewer.get("chat_id")
        bot_token = reviewer.get("bot_token")  # Optional dedicated token
        
        if not chat_id:
            return
        
        # Build message
        request_type = request.get("type", "payment")
        amount = request.get("amount", 0)
        user_id = request.get("user_id")
        source = request.get("source") or request.get("origin", "app")
        
        # Get user info
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "username": 1, "email": 1})
        username = user.get("username") if user else "Unknown"
        
        message = f"""
🔔 **New {request_type.upper()} Request**

**Amount:** ${amount:.2f}
**User:** {username} ({user_id})
**Method:** {payment_method.get('title') if payment_method else 'N/A'}
**Source:** {source.upper()}
**ID:** {request['id']}

[View Details](/admin/operations?request={request['id']})
"""
        
        # Send with inline buttons
        await cls._telegram_service.send_message_with_buttons(
            chat_id=chat_id,
            message=message,
            buttons=[
                {"text": "✅ Approve", "callback_data": f"approve:{request['id']}"},
                {"text": "❌ Reject", "callback_data": f"reject:{request['id']}"}
            ],
            bot_token=bot_token
        )
    
    @classmethod
    async def _send_webhook_notification(cls, request: dict, reviewer: dict, payment_method: Optional[dict]):
        """Send webhook notification to reviewer"""
        webhook_url = reviewer.get("webhook_url")
        webhook_secret = reviewer.get("webhook_secret")
        
        if not webhook_url:
            return
        
        # Build payload
        payload = {
            "event": "payment_request.created",
            "request": request,
            "payment_method": payment_method,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        # Send webhook
        import httpx
        async with httpx.AsyncClient() as client:
            headers = {}
            if webhook_secret:
                headers["X-Webhook-Secret"] = webhook_secret
            
            response = await client.post(
                webhook_url,
                json=payload,
                headers=headers,
                timeout=10.0
            )
            
            response.raise_for_status()
    
    @classmethod
    async def _send_email_notification(cls, request: dict, reviewer: dict, payment_method: Optional[dict]):
        """Send email notification to reviewer"""
        if not cls._email_service:
            return
        
        email = reviewer.get("email")
        if not email:
            return
        
        # Send email
        await cls._email_service.send_reviewer_notification(
            to_email=email,
            request=request,
            payment_method=payment_method
        )
    
    @classmethod
    async def _send_admin_ui_notification(cls, request: dict, reviewer: dict, payment_method: Optional[dict]):
        """Create in-app notification for admin user"""
        admin_user_id = reviewer.get("admin_user_id")
        if not admin_user_id:
            return
        
        # Create notification
        await cls._db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": admin_user_id,
            "type": "payment_request_review",
            "title": f"New {request.get('type', 'payment')} request",
            "message": f"${request.get('amount', 0):.2f} - {payment_method.get('title') if payment_method else 'N/A'}",
            "link": f"/admin/operations?request={request['id']}",
            "data": {
                "request_id": request["id"],
                "request_type": request.get("type"),
                "amount": request.get("amount")
            },
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    
    @classmethod
    async def _log_routing_error(cls, request_id: str, reviewer_type: str, error: str):
        """Log routing error"""
        await cls._db.routing_logs.insert_one({
            "id": str(uuid.uuid4()),
            "request_id": request_id,
            "reviewer_type": reviewer_type,
            "error": error,
            "timestamp": datetime.now(timezone.utc).isoformat()
        })
    
    @classmethod
    async def update_routing_config(cls, payment_method_id: str, reviewers: List[dict], 
                                     fallback_to_default: bool = True, admin_id: Optional[str] = None):
        """Update routing configuration for payment method"""
        config = {
            "payment_method_id": payment_method_id,
            "reviewers": reviewers,
            "fallback_to_default": fallback_to_default,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "updated_by": admin_id
        }
        
        await cls._db.reviewer_routing.update_one(
            {"payment_method_id": payment_method_id},
            {"$set": config},
            upsert=True
        )
        
        # Audit log
        if admin_id:
            from modules.admin.permissions import PermissionsService
            await PermissionsService.log_action(
                admin_id, "reviewer_routing.updated", "payment_method", payment_method_id,
                {"reviewer_count": len(reviewers)}
            )
        
        return config


# ======================
# API ENDPOINTS
# ======================

@router.get("/config/{payment_method_id}")
async def get_routing_config(
    payment_method_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get reviewer routing config for payment method"""
    config = await ReviewerRoutingService.get_routing_config(payment_method_id)
    
    if not config:
        # Return default structure
        return {
            "payment_method_id": payment_method_id,
            "reviewers": [],
            "fallback_to_default": True
        }
    
    return config


@router.post("/config/{payment_method_id}")
async def update_routing_config(
    payment_method_id: str,
    config: PaymentMethodRoutingConfig,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update reviewer routing config for payment method"""
    result = await ReviewerRoutingService.update_routing_config(
        payment_method_id=payment_method_id,
        reviewers=[r.dict() for r in config.reviewers],
        fallback_to_default=config.fallback_to_default,
        admin_id=admin_id
    )
    
    return result


@router.get("/default")
async def get_default_reviewers(admin_id: str = Depends(require_admin_bearer)):
    """Get default reviewers (used when no specific config)"""
    reviewers = await ReviewerRoutingService.get_default_reviewers()
    return {"reviewers": reviewers}


@router.post("/default")
async def update_default_reviewers(
    config: PaymentMethodRoutingConfig,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update default reviewers"""
    result = await ReviewerRoutingService.update_routing_config(
        payment_method_id="default",
        reviewers=[r.dict() for r in config.reviewers],
        fallback_to_default=False,
        admin_id=admin_id
    )
    
    return result


@router.get("/test/{payment_method_id}")
async def test_routing(
    payment_method_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Test routing configuration by sending test notifications"""
    # Create mock request
    mock_request = {
        "id": "test-" + str(uuid.uuid4())[:8],
        "type": "deposit",
        "amount": 100.00,
        "user_id": admin_id,
        "source": "test",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Get payment method
    payment_method = await ReviewerRoutingService._db.payment_methods.find_one(
        {"id": payment_method_id},
        {"_id": 0}
    )
    
    # Route test request
    result = await ReviewerRoutingService.route_payment_request(mock_request, payment_method)
    
    return {
        "success": True,
        "test_request_id": mock_request["id"],
        "notifications_sent": result
    }


def init(db, telegram_service=None, webhook_service=None, email_service=None):
    """Initialize reviewer routing module"""
    ReviewerRoutingService.set_db(db)
    if telegram_service:
        ReviewerRoutingService.set_telegram_service(telegram_service)
    if webhook_service:
        ReviewerRoutingService.set_webhook_service(webhook_service)
    if email_service:
        ReviewerRoutingService.set_email_service(email_service)
    return [router]
