"""
Reviewer Dispatcher Service - Routes payment requests to appropriate reviewers
"""
import os
import hmac
import hashlib
import logging
import httpx
import asyncio
from datetime import datetime, timezone
from typing import Optional, Tuple

logger = logging.getLogger(__name__)
DISPATCH_TIMEOUT = 30


class ReviewerDispatcher:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def dispatch_payment_request(cls, request: dict) -> dict:
        payment_method_id = request.get("payment_method_id")
        target = None
        
        if payment_method_id:
            pm = await cls._db.payment_methods.find_one({"id": payment_method_id}, {"_id": 0})
            if pm and pm.get("reviewer_target_id"):
                target = await cls._db.reviewer_targets.find_one(
                    {"id": pm["reviewer_target_id"], "enabled": True}, {"_id": 0}
                )
        
        if not target:
            target = await cls._db.reviewer_targets.find_one({"is_default": True, "enabled": True}, {"_id": 0})
        
        if not target:
            target = await cls._db.reviewer_targets.find_one({"enabled": True}, {"_id": 0})
        
        if not target:
            bot_token = os.environ.get("TELEGRAM_BOT_TOKEN")
            chat_id = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")
            if bot_token and chat_id:
                target = {
                    "id": "legacy-env",
                    "type": "telegram",
                    "name": "Legacy Telegram",
                    "telegram_config": {"bot_token": bot_token, "chat_id": chat_id}
                }
        
        if not target:
            logger.warning(f"No reviewer target configured for request {request.get('id')}")
            return {"success": False, "error": "No reviewer target configured"}
        
        result = await cls.dispatch_to_target(request, target)
        
        await cls._db.payment_requests.update_one(
            {"id": request["id"]},
            {"$set": {
                "reviewer_target_id": target["id"],
                "reviewer_target_name": target["name"],
                "dispatch_status": "sent" if result.get("success") else "failed",
                "dispatched_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        
        return result
    
    @classmethod
    async def dispatch_to_target(cls, request: dict, target: dict, is_test: bool = False) -> dict:
        target_type = target.get("type")
        if target_type == "telegram":
            return await cls._dispatch_telegram(request, target, is_test)
        elif target_type == "webhook":
            return await cls._dispatch_webhook(request, target, is_test)
        return {"success": False, "error": f"Unknown target type: {target_type}"}
    
    @classmethod
    async def _dispatch_telegram(cls, request: dict, target: dict, is_test: bool = False) -> dict:
        config = target.get("telegram_config", {})
        bot_token = config.get("bot_token")
        chat_id = config.get("chat_id")
        
        if not bot_token or not chat_id:
            return {"success": False, "error": "Missing Telegram config"}
        
        user = await cls._db.users.find_one({"id": request.get("user_id")}, {"_id": 0})
        username = user.get("username", "Unknown") if user else "Unknown"
        
        request_id = request["id"]
        amount = request.get("amount", 0)
        method_name = request.get("payment_method_name", "N/A")
        req_type = request.get("type", "deposit")
        source = request.get("source", "app")
        
        source_badge = f"\n🏷️ Source: [{source.upper()}]" if source != "app" else ""
        walletless_badge = "\n💫 WALLETLESS ORDER" if request.get("is_walletless") else ""
        
        emoji_map = {"deposit": "💵", "withdrawal": "💸", "order_payment": "📦"}
        emoji = emoji_map.get(req_type, "📋")
        title = f"NEW {req_type.upper().replace('_', ' ')} REQUEST"
        if is_test:
            title = "🧪 TEST - " + title
        
        caption = f"""{emoji} {title}

💰 Amount: ${amount:.2f}
👤 User: {username}
💳 Method: {method_name}{source_badge}{walletless_badge}
🕐 Time: {datetime.now(timezone.utc).strftime('%H:%M:%S')} UTC
📍 ID: {request_id[:8]}..."""
        
        keyboard = {
            "inline_keyboard": [
                [{"text": "✅ Approve", "callback_data": f"approve:{request_id}"}],
                [{"text": "❌ Reject", "callback_data": f"reject:{request_id}"}, {"text": "🔄 Duplicate", "callback_data": f"reject_dup:{request_id}"}],
                [{"text": "⚠️ Suspicious", "callback_data": f"reject_sus:{request_id}"}, {"text": "❓ Other", "callback_data": f"reject_other:{request_id}"}]
            ]
        } if not is_test else {"inline_keyboard": []}
        
        try:
            async with httpx.AsyncClient(timeout=DISPATCH_TIMEOUT) as http_client:
                proof_url = request.get("proof_image_url") or request.get("proof_url")
                
                if proof_url:
                    # TASK B: Handle proof image URL (relative, absolute, or local path)
                    
                    # Step 1: Convert relative URL to absolute if needed
                    if proof_url.startswith("/"):
                        # Relative path - convert to absolute
                        backend_url = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001")
                        proof_url = f"{backend_url.rstrip('/')}{proof_url}"
                        logger.info(f"Converted relative proof URL to absolute: {proof_url}")
                    
                    # Step 2: Try sending as URL first
                    resp = await http_client.post(
                        f"https://api.telegram.org/bot{bot_token}/sendPhoto",
                        json={"chat_id": chat_id, "photo": proof_url, "caption": caption, "reply_markup": keyboard}
                    )
                    
                    # Step 3: If URL method failed, try multipart upload with bytes
                    if resp.status_code != 200:
                        logger.warning(f"Telegram sendPhoto via URL failed ({resp.status_code}), trying multipart upload")
                        
                        # Fetch image bytes
                        image_bytes = None
                        
                        if proof_url.startswith("http://") or proof_url.startswith("https://"):
                            # HTTP URL - fetch bytes
                            try:
                                img_resp = await http_client.get(proof_url, timeout=10)
                                if img_resp.status_code == 200:
                                    image_bytes = img_resp.content
                                    logger.info(f"Fetched image bytes from URL: {len(image_bytes)} bytes")
                            except Exception as e:
                                logger.error(f"Failed to fetch image from URL: {e}")
                        elif proof_url.startswith("/"):
                            # Local filesystem path
                            try:
                                import os
                                # Try common upload directories
                                possible_paths = [
                                    proof_url,
                                    f"/app/backend{proof_url}",
                                    f"/app/backend/uploads{proof_url.replace('/uploads', '')}",
                                ]
                                
                                for file_path in possible_paths:
                                    if os.path.exists(file_path):
                                        with open(file_path, 'rb') as f:
                                            image_bytes = f.read()
                                        logger.info(f"Read image from local path: {file_path} ({len(image_bytes)} bytes)")
                                        break
                            except Exception as e:
                                logger.error(f"Failed to read image from filesystem: {e}")
                        
                        # Send as multipart if we have bytes
                        if image_bytes:
                            files = {
                                "photo": ("proof.jpg", image_bytes, "image/jpeg")
                            }
                            data = {
                                "chat_id": chat_id,
                                "caption": caption,
                                "reply_markup": keyboard
                            }
                            
                            resp = await http_client.post(
                                f"https://api.telegram.org/bot{bot_token}/sendPhoto",
                                data=data,
                                files=files
                            )
                            logger.info(f"Telegram multipart upload response: {resp.status_code}")
                    
                    # Check final result
                    if resp.status_code == 200:
                        result = resp.json()
                        message_id = result.get("result", {}).get("message_id")
                        
                        if not is_test:
                            await cls._db.payment_requests.update_one(
                                {"id": request_id},
                                {"$set": {"telegram_message_id": message_id, "telegram_chat_id": chat_id, "telegram_sent": True}}
                            )
                        
                        return {"success": True, "message_id": message_id}
                    else:
                        logger.error(f"Telegram API error: {resp.status_code} - {resp.text[:200]}")
                        return {"success": False, "error": f"Telegram API error: {resp.status_code}"}
                else:
                    # No proof image - send as text message
                    resp = await http_client.post(
                        f"https://api.telegram.org/bot{bot_token}/sendMessage",
                        json={"chat_id": chat_id, "text": caption, "reply_markup": keyboard}
                    )
                    
                    if resp.status_code == 200:
                        result = resp.json()
                        message_id = result.get("result", {}).get("message_id")
                        
                        if not is_test:
                            await cls._db.payment_requests.update_one(
                                {"id": request_id},
                                {"$set": {"telegram_message_id": message_id, "telegram_chat_id": chat_id, "telegram_sent": True}}
                            )
                        
                        return {"success": True, "message_id": message_id}
                    return {"success": False, "error": f"Telegram API error: {resp.status_code}"}
        except Exception as e:
            logger.error(f"Failed to send Telegram notification: {e}")
            return {"success": False, "error": str(e)}
    
    @classmethod
    async def _dispatch_webhook(cls, request: dict, target: dict, is_test: bool = False) -> dict:
        config = target.get("webhook_config", {})
        url = config.get("url")
        secret = config.get("secret")
        timeout = config.get("timeout_seconds", 30)
        
        if not url:
            return {"success": False, "error": "Missing webhook URL"}
        
        backend_url = os.environ.get("REACT_APP_BACKEND_URL", "")
        decision_callback_url = f"{backend_url}/api/webhooks/reviewers/{target['id']}/decision"
        
        payload = {
            "request_id": request["id"],
            "type": request.get("type"),
            "amount": request.get("amount"),
            "user_id": request.get("user_id"),
            "payment_method_code": request.get("payment_method_code"),
            "payment_method_name": request.get("payment_method_name"),
            "proof_image_url": request.get("proof_image_url"),
            "source": request.get("source", "app"),
            "is_walletless": request.get("is_walletless", False),
            "decision_callback_url": decision_callback_url,
            "is_test": is_test
        }
        
        user = await cls._db.users.find_one({"id": request.get("user_id")}, {"_id": 0, "username": 1})
        if user:
            payload["username"] = user.get("username")
        
        timestamp = datetime.now(timezone.utc).isoformat()
        signature_data = f"{timestamp}.{request['id']}"
        signature = hmac.new(secret.encode(), signature_data.encode(), hashlib.sha256).hexdigest() if secret else ""
        
        headers = {"Content-Type": "application/json", "X-Signature": signature, "X-Timestamp": timestamp, "X-Request-Id": request["id"]}
        
        try:
            async with httpx.AsyncClient(timeout=timeout) as http_client:
                resp = await http_client.post(url, json=payload, headers=headers)
                
                if resp.status_code in [200, 201, 202]:
                    if not is_test:
                        await cls._db.payment_requests.update_one(
                            {"id": request["id"]},
                            {"$set": {"webhook_sent": True, "webhook_url": url, "webhook_response_status": resp.status_code}}
                        )
                    return {"success": True, "status_code": resp.status_code}
                return {"success": False, "error": f"HTTP {resp.status_code}"}
        except Exception as e:
            logger.error(f"Webhook dispatch failed: {e}")
            return {"success": False, "error": str(e)}
    
    @classmethod
    async def process_decision(cls, request_id: str, action: str, reason: str = None,
                                actor_type: str = "unknown", actor_id: str = None) -> Tuple[bool, str]:
        req = await cls._db.payment_requests.find_one({"id": request_id})
        if not req:
            return False, "Request not found"
        
        if req.get("status") != "pending":
            logger.info(f"Decision skipped (idempotent): {request_id} already {req.get('status')}")
            return True, f"Already {req.get('status')} (idempotent)"
        
        actor_info = {"actor_type": actor_type, "actor_id": actor_id, "decided_at": datetime.now(timezone.utc).isoformat()}
        
        if action == "approve":
            from modules.payments.service import PaymentService
            PaymentService.set_db(cls._db)
            
            if req.get("is_walletless"):
                from modules.webhooks.service import WebhookService
                WebhookService.set_db(cls._db)
                
                webhook_order_id = req.get("webhook_order_id")
                if webhook_order_id:
                    result, error = await WebhookService.execute_walletless_order(webhook_order_id, actor_id)
                    if error:
                        return False, error
                else:
                    await cls._db.payment_requests.update_one(
                        {"id": request_id},
                        {"$set": {"status": "approved", "approved_at": datetime.now(timezone.utc).isoformat(), **actor_info}}
                    )
            else:
                success, message = await PaymentService.approve_request(request_id)
                if not success:
                    return False, message
            
            await cls._db.payment_requests.update_one({"id": request_id}, {"$set": actor_info})
            return True, "Approved"
            
        elif action.startswith("reject"):
            reason_map = {"reject": reason or "Rejected", "reject_dup": "Duplicate payment", "reject_sus": "Suspicious activity", "reject_other": reason or "Other"}
            final_reason = reason_map.get(action, reason or "Rejected")
            
            from modules.payments.service import PaymentService
            PaymentService.set_db(cls._db)
            
            success, message = await PaymentService.reject_request(request_id, final_reason)
            if not success:
                return False, message
            
            await cls._db.payment_requests.update_one({"id": request_id}, {"$set": actor_info})
            return True, f"Rejected: {final_reason}"
        
        return False, f"Unknown action: {action}"


def init(db):
    ReviewerDispatcher.set_db(db)
