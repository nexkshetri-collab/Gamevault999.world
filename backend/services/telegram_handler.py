"""
Telegram Handler Module - A25 Assembly
Handles Telegram polling, callbacks, and message sending for payment approval system

Phase 10: Real/Mock switching based on environment configuration
"""
import os
import logging
import httpx
import asyncio
from datetime import datetime, timezone
from typing import Optional, Tuple

from modules.payments.service import PaymentService

logger = logging.getLogger(__name__)

# Module state
_telegram_offset = 0
_db = None

# Environment defaults
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN")
TELEGRAM_APPROVAL_CHAT_ID = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")

# Request timeout for external API calls
TELEGRAM_TIMEOUT = 30  # seconds


def init_telegram_handler(db):
    """Initialize telegram handler with database reference"""
    global _db
    _db = db
    PaymentService.set_db(db)
    logger.info("Telegram handler initialized")


async def get_telegram_config_runtime() -> Tuple[Optional[str], Optional[str]]:
    """Get Telegram config from DB (dynamic) or env (fallback)"""
    global _db
    if _db is None:
        return TELEGRAM_BOT_TOKEN, TELEGRAM_APPROVAL_CHAT_ID
    
    setting = await _db.integration_settings.find_one({"key": "telegram"})
    if setting and setting.get("value", {}).get("enabled", True):
        return (
            setting["value"].get("bot_token") or TELEGRAM_BOT_TOKEN,
            setting["value"].get("chat_id") or TELEGRAM_APPROVAL_CHAT_ID
        )
    return TELEGRAM_BOT_TOKEN, TELEGRAM_APPROVAL_CHAT_ID


async def telegram_polling_loop():
    """Background task to poll Telegram for button callbacks"""
    global _telegram_offset, _db
    
    # Wait a moment for DB to be ready
    await asyncio.sleep(2)
    
    # Get initial config
    bot_token, _ = await get_telegram_config_runtime()
    
    if not bot_token:
        logger.info("Telegram polling disabled - no bot token configured")
        return
    
    # Delete any existing webhook to use polling
    try:
        async with httpx.AsyncClient() as http_client:
            await http_client.get(
                f"https://api.telegram.org/bot{bot_token}/deleteWebhook"
            )
        logger.info("Telegram webhook deleted, using polling mode")
    except Exception as e:
        logger.warning(f"Failed to delete webhook: {e}")
    
    while True:
        try:
            # Re-fetch config each iteration to pick up changes from admin UI
            current_token, _ = await get_telegram_config_runtime()
            
            if not current_token:
                await asyncio.sleep(30)
                continue
            
            async with httpx.AsyncClient() as http_client:
                url = f"https://api.telegram.org/bot{current_token}/getUpdates"
                params = {"timeout": 30, "allowed_updates": ["callback_query"]}
                if _telegram_offset:
                    params["offset"] = _telegram_offset
                
                resp = await http_client.get(url, params=params, timeout=35)
                
                if resp.status_code == 200:
                    data = resp.json()
                    updates = data.get("result", [])
                    
                    for update in updates:
                        _telegram_offset = update["update_id"] + 1
                        
                        callback = update.get("callback_query")
                        if callback:
                            await process_telegram_callback(callback)
        except asyncio.CancelledError:
            logger.info("Telegram polling stopped")
            break
        except Exception as e:
            logger.error(f"Telegram polling error: {e}")
            await asyncio.sleep(5)


async def process_telegram_callback(callback: dict):
    """Process a Telegram callback query from button click"""
    global _db
    
    bot_token, _ = await get_telegram_config_runtime()
    
    callback_id = callback.get("id")
    callback_data = callback.get("data", "")
    message = callback.get("message", {})
    chat_id = message.get("chat", {}).get("id")
    message_id = message.get("message_id")
    
    if ":" not in callback_data:
        return
    
    action, request_id = callback_data.split(":", 1)
    
    # Get the request
    req = await _db.payment_requests.find_one({"id": request_id})
    if not req:
        await answer_telegram_callback(callback_id, "❌ Request not found", bot_token)
        return
    
    if req.get("status") != "pending":
        await answer_telegram_callback(callback_id, f"Already {req.get('status')}", bot_token)
        return
    
    # Process action
    result_text = ""
    status_emoji = ""
    
    if action == "approve":
        # Always use canonical payment logic (handles bonuses, holds, and invariants).
        ok, msg = await PaymentService.approve_request(request_id, admin_notes="Approved via Telegram")
        result_text = ("✅ " + msg) if ok else ("❌ " + msg)
        status_emoji = "✅ APPROVED" if ok else "❌ FAILED"
        
    elif action.startswith("reject"):
        reason_map = {
            "reject": "Rejected",
            "reject_dup": "Duplicate payment",
            "reject_sus": "Suspicious activity",
            "reject_other": "Other"
        }
        reason = reason_map.get(action, "Rejected")

        ok, msg = await PaymentService.reject_request(request_id, reason=reason)
        result_text = (f"❌ Rejected: {reason}") if ok else ("❌ " + msg)
        status_emoji = f"❌ REJECTED: {reason}" if ok else "❌ FAILED"
    
    # Answer the callback
    await answer_telegram_callback(callback_id, result_text, bot_token)
    
    # Update the message to show it's processed
    if chat_id and message_id and bot_token:
        user = await _db.users.find_one({"id": req["user_id"]})
        username = user.get("username", "Unknown") if user else "Unknown"
        
        new_text = f"""{status_emoji}

💰 {req['type'].upper()}: ${req['amount']:.2f}
👤 User: {username}
💳 Method: {req.get('payment_method_name', 'N/A')}
🕐 Processed: {datetime.now(timezone.utc).strftime('%H:%M:%S')} UTC"""
        
        try:
            async with httpx.AsyncClient() as http_client:
                # PATCH 6 FIX: Try editMessageCaption first (for photo messages),
                # fall back to editMessageText (for text-only messages)
                # This handles both cases reliably
                
                # First try photo caption edit
                caption_resp = await http_client.post(
                    f"https://api.telegram.org/bot{bot_token}/editMessageCaption",
                    json={
                        "chat_id": chat_id,
                        "message_id": message_id,
                        "caption": new_text,
                        "reply_markup": {"inline_keyboard": []}
                    }
                )
                
                # If caption edit fails (message was text-only), try text edit
                if caption_resp.status_code != 200:
                    caption_result = caption_resp.json()
                    # Check if it failed because it's not a caption message
                    if "no caption" in str(caption_result).lower() or \
                       "message to edit" in str(caption_result).lower() or \
                       "Bad Request" in str(caption_result).get("description", ""):
                        await http_client.post(
                            f"https://api.telegram.org/bot{bot_token}/editMessageText",
                            json={
                                "chat_id": chat_id,
                                "message_id": message_id,
                                "text": new_text,
                                "reply_markup": {"inline_keyboard": []}
                            }
                        )
        except Exception as e:
            logger.warning(f"Failed to edit message: {e}")
    
    logger.info(f"Telegram callback processed: {action} for {request_id}")


async def answer_telegram_callback(callback_id: str, text: str, bot_token: str = None):
    """Send answer to Telegram callback query"""
    if not bot_token:
        bot_token, _ = await get_telegram_config_runtime()
    if not bot_token:
        return
    try:
        async with httpx.AsyncClient() as http_client:
            await http_client.post(
                f"https://api.telegram.org/bot{bot_token}/answerCallbackQuery",
                json={"callback_query_id": callback_id, "text": text}
            )
    except Exception as e:
        logger.warning(f"Failed to answer callback: {e}")


async def send_telegram_approval(request_doc: dict, req_type: str):
    """Send payment request to Telegram for approval with inline buttons"""
    global _db
    
    bot_token, chat_id = await get_telegram_config_runtime()
    
    if not bot_token or not chat_id:
        logger.warning("Telegram not configured - skipping notification")
        return
    
    # Get user details
    user = await _db.users.find_one({"id": request_doc["user_id"]})
    username = user.get("username", "Unknown") if user else "Unknown"
    
    # Build message
    request_id = request_doc["id"]
    amount = request_doc["amount"]
    method_name = request_doc.get("payment_method_name", "N/A")
    
    if req_type == "deposit":
        emoji = "💵"
        title = "NEW DEPOSIT REQUEST"
        bonus_text = ""
        if request_doc.get("bonus_amount"):
            bonus_text = f"\n🎁 Bonus: ${request_doc['bonus_amount']:.2f} ({request_doc.get('bonus_percent', 0)}%)"
    else:
        emoji = "💸"
        title = "NEW WITHDRAWAL REQUEST"
        bonus_text = ""
        if request_doc.get("fee_amount"):
            bonus_text = f"\n💳 Fee: ${request_doc['fee_amount']:.2f}"
    
    caption = f"""{emoji} {title}

💰 Amount: ${amount:.2f}{bonus_text}
👤 User: {username}
💳 Method: {method_name}
🕐 Time: {datetime.now(timezone.utc).strftime('%H:%M:%S')} UTC
📍 ID: {request_id[:8]}..."""
    
    # Add payout details for withdrawals
    if req_type == "withdrawal" and request_doc.get("payout_details"):
        details = request_doc["payout_details"]
        if isinstance(details, dict):
            details_text = "\n".join([f"  {k}: {v}" for k, v in details.items()])
            caption += f"\n\n📤 Payout Details:\n{details_text}"
    
    # Inline keyboard buttons
    keyboard = {
        "inline_keyboard": [
            [{"text": "✅ Approve", "callback_data": f"approve:{request_id}"}],
            [
                {"text": "❌ Reject", "callback_data": f"reject:{request_id}"},
                {"text": "🔄 Duplicate", "callback_data": f"reject_dup:{request_id}"}
            ],
            [
                {"text": "⚠️ Suspicious", "callback_data": f"reject_sus:{request_id}"},
                {"text": "❓ Other", "callback_data": f"reject_other:{request_id}"}
            ]
        ]
    }
    
    try:
        async with httpx.AsyncClient() as http_client:
            # Check if there's a proof image
            if request_doc.get("proof_image_url"):
                # Send photo with caption
                resp = await http_client.post(
                    f"https://api.telegram.org/bot{bot_token}/sendPhoto",
                    json={
                        "chat_id": chat_id,
                        "photo": request_doc["proof_image_url"],
                        "caption": caption,
                        "reply_markup": keyboard
                    }
                )
            else:
                # Send text message
                resp = await http_client.post(
                    f"https://api.telegram.org/bot{bot_token}/sendMessage",
                    json={
                        "chat_id": chat_id,
                        "text": caption,
                        "reply_markup": keyboard
                    }
                )
            
            if resp.status_code == 200:
                result = resp.json()
                message_id = result.get("result", {}).get("message_id")
                if message_id:
                    await _db.payment_requests.update_one(
                        {"id": request_id},
                        {"$set": {"telegram_message_id": message_id, "telegram_sent": True}}
                    )
                logger.info(f"Telegram notification sent for {req_type} {request_id}")
            else:
                logger.error(f"Telegram API error: {resp.status_code} - {resp.text}")
                
    except Exception as e:
        logger.error(f"Failed to send Telegram notification: {e}")


async def send_telegram_message(text: str) -> dict:
    """
    Send a simple text message to Telegram.
    
    Phase 10: Returns structured response indicating real vs mock mode.
    Returns:
        {
            "success": bool,
            "configured": bool,
            "mock": bool,
            "message_id": str (if real and successful),
            "error": str (if failed)
        }
    """
    bot_token, chat_id = await get_telegram_config_runtime()
    
    # Check if configured
    if not bot_token or not chat_id:
        logger.info("Telegram mock mode: not configured")
        return {
            "success": True,
            "configured": False,
            "mock": True,
            "message": "Message simulated (Telegram not configured)"
        }
    
    try:
        async with httpx.AsyncClient(timeout=TELEGRAM_TIMEOUT) as http_client:
            resp = await http_client.post(
                f"https://api.telegram.org/bot{bot_token}/sendMessage",
                json={"chat_id": chat_id, "text": text}
            )
            
            if resp.status_code == 200:
                result = resp.json()
                message_id = result.get("result", {}).get("message_id")
                logger.info(f"Telegram message sent: {message_id}")
                return {
                    "success": True,
                    "configured": True,
                    "mock": False,
                    "message_id": str(message_id) if message_id else None
                }
            else:
                error_msg = f"Telegram API error: {resp.status_code} - {resp.text}"
                logger.error(error_msg)
                return {
                    "success": False,
                    "configured": True,
                    "mock": False,
                    "error": error_msg
                }
    except httpx.TimeoutException:
        error_msg = "Telegram request timed out"
        logger.error(error_msg)
        return {
            "success": False,
            "configured": True,
            "mock": False,
            "error": error_msg
        }
    except Exception as e:
        error_msg = f"Failed to send Telegram message: {str(e)}"
        logger.error(error_msg)
        return {
            "success": False,
            "configured": True,
            "mock": False,
            "error": error_msg
        }


def is_telegram_configured() -> bool:
    """Check if Telegram is configured with credentials"""
    return bool(TELEGRAM_BOT_TOKEN and TELEGRAM_APPROVAL_CHAT_ID)


async def get_telegram_integration_status() -> dict:
    """Get comprehensive Telegram integration status for Phase 10"""
    bot_token, chat_id = await get_telegram_config_runtime()
    
    return {
        "configured": bool(bot_token and chat_id),
        "bot_token_set": bool(bot_token),
        "chat_id_set": bool(chat_id),
        "mock_mode": not bool(bot_token and chat_id),
        "timeout_seconds": TELEGRAM_TIMEOUT
    }
