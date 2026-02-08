"""
Telegram Service Module
Handles Telegram bot interactions: notifications, polling, and callbacks.
"""
import os
import asyncio
import logging
import httpx
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

# Telegram configuration
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHAT_ID = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")

# Global offset for polling
_telegram_offset = 0


async def send_approval_notification(
    request_doc: dict,
    request_type: str,
    db,
    username: str = "Unknown"
):
    """Send approval request to Telegram with image and buttons"""
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        logger.warning("Telegram not configured - skipping notification")
        return None
    
    try:
        amount = request_doc.get("amount", 0)
        request_id = request_doc.get("id")
        payment_method = request_doc.get("payment_method_name", "Unknown")
        proof_url = request_doc.get("proof_image_url")
        
        # Build message
        emoji = "💰" if request_type == "deposit" else "💸"
        caption = f"""{emoji} NEW {request_type.upper()} REQUEST

💵 Amount: ${amount:.2f}
👤 User: {username}
💳 Method: {payment_method}
🕐 Time: {datetime.now(timezone.utc).strftime('%H:%M:%S')} UTC
📝 ID: {request_id[:8]}..."""

        if request_doc.get("notes"):
            caption += f"\n📋 Notes: {request_doc['notes']}"
        
        # Inline keyboard buttons
        keyboard = {
            "inline_keyboard": [
                [
                    {"text": "✅ Approve", "callback_data": f"approve:{request_id}"},
                    {"text": "❌ Reject", "callback_data": f"reject:{request_id}"}
                ],
                [
                    {"text": "⚠️ Duplicate", "callback_data": f"reject_dup:{request_id}"},
                    {"text": "🚫 Suspicious", "callback_data": f"reject_sus:{request_id}"}
                ]
            ]
        }
        
        async with httpx.AsyncClient() as client:
            if proof_url:
                # Send with photo
                resp = await client.post(
                    f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendPhoto",
                    json={
                        "chat_id": TELEGRAM_CHAT_ID,
                        "photo": proof_url,
                        "caption": caption,
                        "reply_markup": keyboard
                    },
                    timeout=30
                )
            else:
                # Send text only
                resp = await client.post(
                    f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
                    json={
                        "chat_id": TELEGRAM_CHAT_ID,
                        "text": caption,
                        "reply_markup": keyboard
                    },
                    timeout=30
                )
            
            if resp.status_code == 200:
                data = resp.json()
                message_id = data.get("result", {}).get("message_id")
                
                # Update request with telegram message ID
                await db.payment_requests.update_one(
                    {"id": request_id},
                    {"$set": {"telegram_message_id": message_id}}
                )
                
                logger.info(f"Telegram notification sent for {request_id}")
                return message_id
            else:
                logger.error(f"Telegram API error: {resp.text}")
                return None
                
    except Exception as e:
        logger.error(f"Telegram send failed: {e}")
        return None


async def answer_callback(callback_id: str, text: str):
    """Send answer to Telegram callback query"""
    if not TELEGRAM_BOT_TOKEN:
        return
    
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/answerCallbackQuery",
                json={"callback_query_id": callback_id, "text": text}
            )
    except Exception as e:
        logger.warning(f"Failed to answer callback: {e}")


async def edit_message(chat_id: int, message_id: int, new_caption: str):
    """Edit a Telegram message to remove buttons and update text"""
    if not TELEGRAM_BOT_TOKEN:
        return
    
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/editMessageCaption",
                json={
                    "chat_id": chat_id,
                    "message_id": message_id,
                    "caption": new_caption,
                    "reply_markup": {"inline_keyboard": []}
                }
            )
    except Exception as e:
        logger.warning(f"Failed to edit message: {e}")


async def start_polling_loop(db, process_callback_fn):
    """Start the Telegram polling loop"""
    global _telegram_offset
    
    if not TELEGRAM_BOT_TOKEN:
        logger.info("Telegram polling disabled - no bot token")
        return
    
    # Delete any existing webhook to use polling
    try:
        async with httpx.AsyncClient() as client:
            await client.get(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/deleteWebhook"
            )
        logger.info("Telegram webhook deleted, using polling mode")
    except Exception as e:
        logger.warning(f"Failed to delete webhook: {e}")
    
    while True:
        try:
            async with httpx.AsyncClient() as client:
                url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/getUpdates"
                params = {"timeout": 30, "allowed_updates": ["callback_query"]}
                if _telegram_offset:
                    params["offset"] = _telegram_offset
                
                resp = await client.get(url, params=params, timeout=35)
                
                if resp.status_code == 200:
                    data = resp.json()
                    updates = data.get("result", [])
                    
                    for update in updates:
                        _telegram_offset = update["update_id"] + 1
                        
                        callback = update.get("callback_query")
                        if callback:
                            await process_callback_fn(callback, db)
        except asyncio.CancelledError:
            logger.info("Telegram polling stopped")
            break
        except Exception as e:
            logger.error(f"Telegram polling error: {e}")
            await asyncio.sleep(5)
