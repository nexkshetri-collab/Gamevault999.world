"""
Telegram Router - Telegram bot integration
Extracted from server.py as part of refactoring
"""
import os
import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, HTTPException, Header, Request

# Router
telegram_router = APIRouter(prefix="/api/telegram", tags=["Telegram"])

logger = logging.getLogger(__name__)

# Configuration
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_WEBHOOK_SECRET = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")

# Database and helper functions - set during init
_db = None
_internal_approve_request = None
_internal_reject_request = None
_send_telegram_approval = None


def init_telegram_router(db, internal_approve_fn, internal_reject_fn, send_telegram_fn):
    """Initialize router with database and helper functions"""
    global _db, _internal_approve_request, _internal_reject_request, _send_telegram_approval
    _db = db
    _internal_approve_request = internal_approve_fn
    _internal_reject_request = internal_reject_fn
    _send_telegram_approval = send_telegram_fn


@telegram_router.post("/webhook")
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
):
    """
    Handle Telegram callback queries
    
    CRITICAL: All approvals/rejections MUST go through canonical PaymentService
    to ensure proper fee calculation, bonus application, and transaction recording.
    NO direct wallet mutation allowed!
    """
    if _db is None:
        raise HTTPException(500, "Telegram router not initialized")
    
    # Verify Telegram webhook secret - REQUIRED
    if not TELEGRAM_WEBHOOK_SECRET:
        logger.error("TELEGRAM_WEBHOOK_SECRET not configured - webhook disabled")
        raise HTTPException(status_code=503, detail="Telegram webhook not configured")
    
    if x_telegram_bot_api_secret_token != TELEGRAM_WEBHOOK_SECRET:
        logger.warning(f"Invalid Telegram secret token received")
        raise HTTPException(status_code=401, detail="Invalid Telegram secret")
    
    data = await request.json()
    logger.info(f"Telegram webhook received: {data}")
    
    callback = data.get("callback_query")
    if not callback:
        return {"ok": True}
    
    callback_data = callback.get("data", "")
    parts = callback_data.split(":")
    if len(parts) != 2:
        return {"ok": True}
    
    action, request_id = parts
    message = callback.get("message", {})
    chat_id = message.get("chat", {}).get("id")
    message_id = message.get("message_id")
    
    # Map actions to rejection reasons
    rejection_map = {
        "reject": "Rejected by admin",
        "reject_dup": "Duplicate payment",
        "reject_sus": "Suspicious activity",
        "reject_other": "Other"
    }
    
    # Get request details for updating message
    req = await _db.payment_requests.find_one({"id": request_id})
    if not req:
        return {"ok": True}
    
    # Process action
    status_emoji = ""
    if action == "approve":
        await _internal_approve_request(request_id, "Approved via Telegram")
        answer_text = "✅ Approved!"
        status_emoji = "✅ APPROVED"
    elif action.startswith("reject"):
        reason = rejection_map.get(action, "Rejected via Telegram")
        await _internal_reject_request(request_id, reason)
        answer_text = f"❌ Rejected: {reason}"
        status_emoji = f"❌ REJECTED: {reason}"
    else:
        answer_text = "Unknown action"
        status_emoji = "❓ Unknown"
    
    # Update the Telegram message to show status
    if TELEGRAM_BOT_TOKEN and chat_id and message_id:
        try:
            async with httpx.AsyncClient() as client:
                # Answer the callback query
                await client.post(
                    f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/answerCallbackQuery",
                    json={"callback_query_id": callback["id"], "text": answer_text}
                )
                
                # Edit the message to show updated status (remove buttons)
                new_text = f"""
{status_emoji}

💰 {req['type'].upper()} Request
👤 User: {req.get('user_id', 'N/A')[:8]}...
💵 Amount: ${req['amount']}
💳 Method: {req.get('payment_method_id', 'N/A')}
🕐 Time: {req.get('created_at', 'N/A')[:19]}
📝 ID: {request_id[:8]}...

Status updated at {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')} UTC
"""
                await client.post(
                    f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/editMessageText",
                    json={
                        "chat_id": chat_id,
                        "message_id": message_id,
                        "text": new_text.strip(),
                        "parse_mode": "HTML"
                    }
                )
                logger.info(f"Telegram message updated for request {request_id}: {action}")
        except Exception as e:
            logger.error(f"Failed to update Telegram message: {e}")
    
    return {"ok": True}


@telegram_router.post("/resend/{request_id}")
async def resend_telegram(request_id: str):
    """Resend Telegram notification for a request"""
    if _db is None or _send_telegram_approval is None:
        raise HTTPException(500, "Telegram router not initialized")
    
    req = await _db.payment_requests.find_one({"id": request_id})
    if not req:
        raise HTTPException(404, "Request not found")
    
    await _send_telegram_approval(req, req["type"])
    return {"success": True, "message": "Notification resent"}


@telegram_router.get("/status")
async def telegram_status():
    """Check Telegram bot status"""
    if not TELEGRAM_BOT_TOKEN:
        return {"status": "not_configured", "configured": False}
    
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/getMe",
                timeout=5
            )
            if resp.status_code == 200:
                return {"status": "online", "configured": True, "bot": resp.json().get("result")}
    except Exception:
        pass
    
    return {"status": "error", "configured": True}
