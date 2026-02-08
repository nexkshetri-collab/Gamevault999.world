"""
Stability & Security Hardening Module

Provides:
1. Atomic status transitions with race condition protection
2. Rate limiting utilities
3. Float precision helpers (cents conversion)
4. Idempotency utilities
"""
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple
from decimal import Decimal, ROUND_HALF_UP

logger = logging.getLogger(__name__)


# ========================================
# FLOAT PRECISION UTILITIES
# ========================================

def to_cents(amount: float) -> int:
    """Convert float dollars to integer cents to avoid precision issues"""
    return int(Decimal(str(amount)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP) * 100)


def from_cents(cents: int) -> float:
    """Convert integer cents back to float dollars"""
    return cents / 100.0


def round_money(amount: float) -> float:
    """Round money to 2 decimal places using banker's rounding"""
    return float(Decimal(str(amount)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def safe_percent(amount: float, percent: float) -> float:
    """Calculate percentage with safe rounding"""
    if percent == 0:
        return 0.0
    cents = to_cents(amount)
    percent_cents = int(cents * percent / 100)
    return from_cents(percent_cents)


# ========================================
# ATOMIC STATUS TRANSITIONS
# ========================================

class AtomicStatusTransition:
    """
    Handle atomic status transitions to prevent race conditions.
    Uses MongoDB's findOneAndUpdate with status checks.
    """
    
    @classmethod
    async def transition_payment_request(cls, db, request_id: str, 
                                          from_status: str, to_status: str,
                                          update_fields: dict = None,
                                          actor_id: str = None) -> Tuple[Optional[dict], str]:
        """
        Atomically transition payment request status.
        
        Returns: (updated_document, error_message)
        """
        update = {
            "$set": {
                "status": to_status,
                f"{to_status}_at": datetime.now(timezone.utc).isoformat()
            }
        }
        
        if actor_id:
            update["$set"]["actor_id"] = actor_id
            update["$set"]["actor_type"] = "admin"
        
        if update_fields:
            update["$set"].update(update_fields)
        
        result = await db.payment_requests.find_one_and_update(
            {"id": request_id, "status": from_status},
            update,
            return_document=True
        )
        
        if not result:
            # Check why it failed
            existing = await db.payment_requests.find_one({"id": request_id}, {"_id": 0, "status": 1})
            if not existing:
                return None, "Request not found"
            if existing["status"] != from_status:
                return None, f"Request already {existing['status']} (race condition prevented)"
            return None, "Unknown error"
        
        result.pop("_id", None)
        return result, ""
    
    @classmethod
    async def transition_webhook_order(cls, db, order_id: str,
                                        from_status: str, to_status: str,
                                        update_fields: dict = None) -> Tuple[Optional[dict], str]:
        """Atomically transition webhook order status"""
        update = {
            "$set": {
                "status": to_status,
                f"{to_status}_at": datetime.now(timezone.utc).isoformat()
            }
        }
        
        if update_fields:
            update["$set"].update(update_fields)
        
        result = await db.webhook_orders.find_one_and_update(
            {"id": order_id, "status": from_status},
            update,
            return_document=True
        )
        
        if not result:
            existing = await db.webhook_orders.find_one({"id": order_id}, {"_id": 0, "status": 1})
            if not existing:
                return None, "Order not found"
            if existing["status"] != from_status:
                return None, f"Order already {existing['status']} (race condition prevented)"
            return None, "Unknown error"
        
        result.pop("_id", None)
        return result, ""


# ========================================
# RATE LIMITING
# ========================================

class RateLimiter:
    """Simple rate limiter using MongoDB"""
    
    @classmethod
    async def check_rate_limit(cls, db, key: str, action: str, 
                                max_attempts: int, window_minutes: int) -> Tuple[bool, int]:
        """
        Check if action is within rate limit.
        
        Returns: (allowed, attempts_remaining)
        """
        window_start = (datetime.now(timezone.utc) - timedelta(minutes=window_minutes)).isoformat()
        
        count = await db.rate_limits.count_documents({
            "key": key,
            "action": action,
            "timestamp": {"$gte": window_start}
        })
        
        allowed = count < max_attempts
        remaining = max(0, max_attempts - count)
        
        return allowed, remaining
    
    @classmethod
    async def record_attempt(cls, db, key: str, action: str, 
                              success: bool = True, metadata: dict = None):
        """Record an attempt for rate limiting"""
        record = {
            "key": key,
            "action": action,
            "success": success,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        if metadata:
            record["metadata"] = metadata
        
        await db.rate_limits.insert_one(record)
    
    @classmethod
    async def cleanup_old_records(cls, db, days: int = 1):
        """Clean up old rate limit records"""
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        await db.rate_limits.delete_many({"timestamp": {"$lt": cutoff}})


# ========================================
# IDEMPOTENCY HELPERS
# ========================================

class IdempotencyHelper:
    """Helpers for idempotent operations"""
    
    @classmethod
    async def check_and_record(cls, db, idempotency_key: str, 
                                operation: str, ttl_hours: int = 24) -> Tuple[bool, Optional[dict]]:
        """
        Check if operation was already performed.
        
        Returns: (is_new, existing_result)
        """
        existing = await db.idempotency_keys.find_one({
            "key": idempotency_key,
            "operation": operation
        }, {"_id": 0})
        
        if existing:
            return False, existing.get("result")
        
        return True, None
    
    @classmethod
    async def store_result(cls, db, idempotency_key: str, 
                           operation: str, result: dict):
        """Store result for idempotency key"""
        await db.idempotency_keys.update_one(
            {"key": idempotency_key, "operation": operation},
            {"$set": {
                "key": idempotency_key,
                "operation": operation,
                "result": result,
                "created_at": datetime.now(timezone.utc).isoformat()
            }},
            upsert=True
        )


# ========================================
# TELEGRAM ALLOWLIST HELPERS
# ========================================

class TelegramAllowlist:
    """Manage Telegram user allowlists for approval actions"""
    
    @classmethod
    async def is_user_allowed(cls, db, target_id: str, telegram_user_id: str) -> bool:
        """
        Check if Telegram user is allowed to approve for this target.
        
        If no allowlist configured, all users are allowed (backward compatible).
        """
        if target_id == "legacy-env":
            # Legacy mode - check env-based allowlist
            import os
            env_allowlist = os.environ.get("TELEGRAM_APPROVER_ALLOWLIST", "")
            if not env_allowlist:
                return True  # No allowlist = all allowed
            allowed_ids = [x.strip() for x in env_allowlist.split(",") if x.strip()]
            return str(telegram_user_id) in allowed_ids
        
        target = await db.reviewer_targets.find_one({"id": target_id}, {"_id": 0})
        if not target:
            return False
        
        allowlist = target.get("telegram_config", {}).get("allowed_user_ids")
        
        if not allowlist:
            return True  # No allowlist = all allowed
        
        return str(telegram_user_id) in allowlist
    
    @classmethod
    async def add_to_allowlist(cls, db, target_id: str, telegram_user_id: str):
        """Add user to target's allowlist"""
        await db.reviewer_targets.update_one(
            {"id": target_id},
            {"$addToSet": {"telegram_config.allowed_user_ids": str(telegram_user_id)}}
        )
    
    @classmethod
    async def remove_from_allowlist(cls, db, target_id: str, telegram_user_id: str):
        """Remove user from target's allowlist"""
        await db.reviewer_targets.update_one(
            {"id": target_id},
            {"$pull": {"telegram_config.allowed_user_ids": str(telegram_user_id)}}
        )
