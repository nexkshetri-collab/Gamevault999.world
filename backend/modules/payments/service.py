"""
Payment Service - Deposit/Withdrawal Operations
"""
import uuid
import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple, List
from zoneinfo import ZoneInfo
from utils.mongo_tx import mongo_transaction

logger = logging.getLogger(__name__)

# Default timezone for daily limit calculations
# Can be overridden via platform_settings.timezone
DEFAULT_TIMEZONE = "Asia/Kathmandu"


def get_today_start(tz_name: str = None) -> str:
    """
    Get today's start time in the specified timezone.
    Returns ISO format string for MongoDB queries.
    """
    try:
        tz = ZoneInfo(tz_name or DEFAULT_TIMEZONE)
    except Exception:
        tz = ZoneInfo("UTC")
    
    now_local = datetime.now(tz)
    today_start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    # Convert to UTC for consistent storage
    today_start_utc = today_start_local.astimezone(timezone.utc)
    return today_start_utc.isoformat()


class PaymentService:
    _db = None
    _telegram_notify = None
    _email_notify = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    def set_telegram_notify(cls, func):
        cls._telegram_notify = func
    
    @classmethod
    def set_email_notify(cls, func):
        cls._email_notify = func
    
    @classmethod
    async def create_deposit_request(cls, user_id: str, amount: float, 
                                      payment_method_id: str = None,
                                      payment_method_name: str = None,
                                      proof_image_url: str = None,
                                      notes: str = None) -> Tuple[Optional[dict], Optional[str]]:
        """Create deposit request with full spec-compliant validation"""
        session = None
        
        # ========================================
        # SPEC COMPLIANCE: Full deposit validation
        # ========================================
        
        # 1. Get global settings
        settings = await cls._db.platform_settings.find_one({}, {"_id": 0}, session=session)
        min_deposit = settings.get("min_deposit", 10) if settings else 10
        max_deposit = settings.get("max_deposit", 5000) if settings else 5000
        daily_deposit_limit_count = settings.get("daily_deposit_limit_count") if settings else None
        daily_deposit_limit_total = settings.get("daily_deposit_limit_total") if settings else None
        
        # 2. Validate payment method if provided
        if payment_method_id:
            pm = await cls._db.payment_methods.find_one({"id": payment_method_id}, {"_id": 0}, session=session)
            if not pm:
                return None, "Payment method not found"
            if not pm.get("enabled", True):
                return None, "Payment method is disabled"
            # SPEC: Method must be enabled for deposits
            if not pm.get("deposit_enabled", True):
                return None, "Payment method not available for deposits"
            # SPEC: Amount within method min/max
            method_min = pm.get("min_amount", min_deposit)
            method_max = pm.get("max_amount", max_deposit)
            if amount < method_min:
                return None, f"Minimum deposit for this method is ${method_min}"
            if amount > method_max:
                return None, f"Maximum deposit for this method is ${method_max}"
        else:
            # Global limits
            if amount < min_deposit:
                return None, f"Minimum deposit amount is ${min_deposit}"
            if amount > max_deposit:
                return None, f"Maximum deposit amount is ${max_deposit}"
        
        # 3. SPEC: Daily deposit limits (with timezone support)
        if daily_deposit_limit_count or daily_deposit_limit_total:
            # Use configurable timezone for daily limit reset (default: Asia/Kathmandu)
            platform_tz = settings.get("timezone", DEFAULT_TIMEZONE) if settings else DEFAULT_TIMEZONE
            today_start = get_today_start(platform_tz)
            
            # Count today's deposits
            today_deposits = await cls._db.payment_requests.find({
                "user_id": user_id,
                "type": "deposit",
                "created_at": {"$gte": today_start}
            }, {"_id": 0, "amount": 1}).to_list(100)
            
            if daily_deposit_limit_count and len(today_deposits) >= daily_deposit_limit_count:
                return None, f"Daily deposit limit reached ({daily_deposit_limit_count} deposits per day)"
            
            if daily_deposit_limit_total:
                total_today = sum(d.get("amount", 0) for d in today_deposits)
                if total_today + amount > daily_deposit_limit_total:
                    return None, f"Daily deposit total limit reached (${daily_deposit_limit_total} per day)"
        
        # 4. Create request
        request_id = str(uuid.uuid4())
        
        request = {
            "id": request_id,
            "user_id": user_id,
            "type": "deposit",
            "amount": amount,
            "status": "pending",
            "payment_method_id": payment_method_id,
            "payment_method_name": payment_method_name,
            "proof_image_url": proof_image_url,
            "proof_url": proof_image_url,  # Store both field names for compatibility
            "notes": notes,
            "source": "app",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.payment_requests.insert_one(request, session=session)
        
        # TASK A: Dispatch to reviewer (Telegram or webhook) via ReviewerDispatcher
        # This replaces direct telegram_notify calls
        from services.reviewer_dispatcher import ReviewerDispatcher
        ReviewerDispatcher.set_db(cls._db)
        
        # Dispatch in background (non-blocking)
        request_copy = request.copy()
        request_copy.pop('_id', None)  # Remove MongoDB _id
        asyncio.create_task(ReviewerDispatcher.dispatch_payment_request(request_copy))
        
        # Remove MongoDB _id before returning
        request.pop('_id', None)
        return request, None
    
    @classmethod
    async def create_withdrawal_request(cls, user_id: str, amount: float,
                                         payment_method_id: str = None,
                                         payment_method_name: str = None,
                                         payout_details: dict = None) -> Tuple[Optional[dict], Optional[str]]:
        """Create wallet withdrawal request with full spec-compliant validation"""
        session = None
        
        # ========================================
        # SPEC COMPLIANCE: Full withdrawal validation
        # ========================================
        
        # 1. Get global settings for validation rules
        settings = await cls._db.platform_settings.find_one({}, {"_id": 0}, session=session)
        min_withdrawal = settings.get("min_withdrawal", 20) if settings else 20
        max_withdrawal = settings.get("max_withdrawal", 5000) if settings else 5000
        daily_withdrawal_limit_count = settings.get("daily_withdrawal_limit_count") if settings else None
        daily_withdrawal_limit_total = settings.get("daily_withdrawal_limit_total") if settings else None
        
        # 2. Validate payment method if provided
        if payment_method_id:
            pm = await cls._db.payment_methods.find_one({"id": payment_method_id}, {"_id": 0}, session=session)
            if not pm:
                return None, "Payment method not found"
            if not pm.get("enabled", True):
                return None, "Payment method is disabled"
            # SPEC: Method must be enabled for withdrawals
            if not pm.get("withdraw_enabled", True):
                return None, "Payment method not available for withdrawals"
            # SPEC: Amount within method min/max
            method_min = pm.get("min_amount", min_withdrawal)
            method_max = pm.get("max_amount", max_withdrawal)
            if amount < method_min:
                return None, f"Minimum withdrawal for this method is ${method_min}"
            if amount > method_max:
                return None, f"Maximum withdrawal for this method is ${method_max}"
        else:
            # Global limits
            if amount < min_withdrawal:
                return None, f"Minimum withdrawal amount is ${min_withdrawal}"
            if amount > max_withdrawal:
                return None, f"Maximum withdrawal amount is ${max_withdrawal}"
        
        # 3. Get wallet and check CASH balance (not bonus/play_credits)
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0}, session=session)
        cash_balance = wallet.get("balance", 0) if wallet else 0
        pending = wallet.get("pending", 0) if wallet else 0
        available_cash = cash_balance - pending
        
        # SPEC: amount <= wallet.balance - wallet.pending
        if available_cash < amount:
            return None, f"Insufficient available cash. Available: ${available_cash:.2f}"
        
        # 4. SPEC: Daily withdrawal limits (with timezone support)
        if daily_withdrawal_limit_count or daily_withdrawal_limit_total:
            # Use configurable timezone for daily limit reset (default: Asia/Kathmandu)
            platform_tz = settings.get("timezone", DEFAULT_TIMEZONE) if settings else DEFAULT_TIMEZONE
            today_start = get_today_start(platform_tz)
            
            today_withdrawals = await cls._db.payment_requests.find({
                "user_id": user_id,
                "type": "withdrawal",
                "created_at": {"$gte": today_start}
            }, {"_id": 0, "amount": 1}).to_list(100)
            
            if daily_withdrawal_limit_count and len(today_withdrawals) >= daily_withdrawal_limit_count:
                return None, f"Daily withdrawal limit reached ({daily_withdrawal_limit_count} withdrawals per day)"
            
            if daily_withdrawal_limit_total:
                total_today = sum(w.get("amount", 0) for w in today_withdrawals)
                if total_today + amount > daily_withdrawal_limit_total:
                    return None, f"Daily withdrawal total limit reached (${daily_withdrawal_limit_total} per day)"
        
        # NOTE: Wallet withdrawal does NOT have turnover/multiplier requirement
        # Multiplier is only for GAME REDEEM operations
        
        # 5. All checks passed - create request
        request_id = str(uuid.uuid4())
        
        # Use AtomicWalletService to hold funds
        from modules.wallet.atomic_service import AtomicWalletService
        AtomicWalletService.set_db(cls._db)
        
        success, error = await AtomicWalletService.hold_withdrawal(
            user_id=user_id,
            amount=amount,
            request_id=request_id
        )
        
        if not success:
            return None, error or "Failed to hold withdrawal funds"
        
        request = {
            "id": request_id,
            "user_id": user_id,
            "type": "withdrawal",
            "amount": amount,
            "status": "pending",
            "payment_method_id": payment_method_id,
            "payment_method_name": payment_method_name,
            "payout_details": payout_details,
            "source": "app",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.payment_requests.insert_one(request, session=session)
        
        # TASK A: Dispatch to reviewer (Telegram or webhook) via ReviewerDispatcher
        # This replaces direct telegram_notify calls
        from services.reviewer_dispatcher import ReviewerDispatcher
        ReviewerDispatcher.set_db(cls._db)
        
        # Dispatch in background (non-blocking)
        request_copy = request.copy()
        request_copy.pop('_id', None)  # Remove MongoDB _id
        asyncio.create_task(ReviewerDispatcher.dispatch_payment_request(request_copy))
        
        # Remove MongoDB _id before returning
        request.pop('_id', None)
        return request, None
    
    @classmethod
    async def get_user_requests(cls, user_id: str, request_type: str = None,
                                 status: str = None, limit: int = 50) -> List[dict]:
        """Get user's payment requests"""
        query = {"user_id": user_id}
        if request_type:
            query["type"] = request_type
        if status:
            query["status"] = status
        
        requests = await cls._db.payment_requests.find(
            query, {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        
        return requests
    
    @classmethod
    async def approve_request(cls, request_id: str, admin_notes: str = None) -> Tuple[bool, str]:
        """Approve payment request"""
        session = None
        req = await cls._db.payment_requests.find_one({"id": request_id}, session=session)
        if not req:
            return False, "Request not found"
        
        if req["status"] != "pending":
            return False, f"Request already {req['status']}"
        
        # ========================================
        # PATCH 6: WALLETLESS ORDER HANDLING
        # ========================================
        # Walletless orders (from webhooks) do NOT touch wallet
        # They get executed via WebhookService instead
        if req.get("is_walletless"):
            # Walletless orders do NOT touch wallet. Approving the payment request
            # should atomically mark the request approved, then approve+execute the webhook order.
            from modules.webhooks.service import WebhookService
            WebhookService.set_db(cls._db)

            # 1) Approve the payment request (pending -> approved)
            res = await cls._db.payment_requests.update_one(
                {"id": request_id, "status": "pending"},
                {"$set": {"status": "approved", "reviewed_at": datetime.now(timezone.utc)}},
            )
            if res.matched_count == 0:
                return False, "Request already processed"

            webhook_order_id = req.get("webhook_order_id")
            if webhook_order_id:
                ok, msg = await WebhookService.transition_order_status(
                    webhook_order_id,
                    "approved",
                    expected_from=["pending_approval"],
                )
                if not ok and "already" not in msg.lower():
                    return False, msg

                result, error = await WebhookService.execute_walletless_order(webhook_order_id, admin_id="system")
                if error:
                    return False, f"Walletless execution failed: {error}"

            return True, "Walletless order approved and executed"

        # ========================================
        # NORMAL ORDER PROCESSING (wallet affected)
        # ========================================
        
        # Get user for email and referral
        user = await cls._db.users.find_one({"id": req["user_id"]}, {"_id": 0, "email": 1, "referred_by": 1}, session=session)
        user_email = user.get("email") if user else None
        referrer_id = user.get("referred_by") if user else None
        
        # Get new balance for email
        wallet = await cls._db.wallets.find_one({"user_id": req["user_id"]}, {"_id": 0, "balance": 1, "play_credits": 1}, session=session)
        current_balance = wallet.get("balance", 0) if wallet else 0
        
        if req["type"] == "deposit":
            # ========================================
            # DEPOSIT APPROVAL WITH FEES & BONUSES
            # USING ATOMIC WALLET SERVICE (PATCH FINAL)
            # ========================================
            gross_amount = req["amount"]
            
            # 1. Get deposit fee from settings
            settings = await cls._db.platform_settings.find_one({}, {"_id": 0}, session=session)
            deposit_fee_percent = settings.get("deposit_fee_percent", 0) if settings else 0
            min_deposit_fee = settings.get("min_deposit_fee", 0) if settings else 0
            max_deposit_fee = settings.get("max_deposit_fee", float('inf')) if settings else float('inf')
            
            # 2. SPEC COMPLIANCE: Calculate fee with min/max clamp
            # Per spec: fee_amount = clamp(amount * deposit_fee_percent, min_fee, max_fee)
            # NOTE: Min/max clamp only applies if fee_percent > 0
            if deposit_fee_percent > 0:
                fee_amount = gross_amount * (deposit_fee_percent / 100)
                fee_amount = max(min_deposit_fee, min(fee_amount, max_deposit_fee))
            else:
                fee_amount = 0
            net_deposit = gross_amount - fee_amount
            
            # 3. Get bonus from payment method
            bonus_percent = 0
            bonus_amount = 0
            pm_id = req.get("payment_method_id")
            if pm_id:
                pm = await cls._db.payment_methods.find_one({"id": pm_id}, {"_id": 0, "bonus_percent": 1}, session=session)
                if pm:
                    bonus_percent = pm.get("bonus_percent", 0)
            
            # ========================================
            # 4. CHECK FOR PENDING DEPOSIT BONUS FROM PROMO
            # ========================================
            # User may have redeemed a deposit_bonus promo code that applies to this deposit
            user_doc = await cls._db.users.find_one({"id": req["user_id"]}, {"_id": 0, "pending_deposit_bonus": 1}, session=session)
            if user_doc and user_doc.get("pending_deposit_bonus"):
                promo_bonus = user_doc["pending_deposit_bonus"]
                # Check if not expired
                expires_at = promo_bonus.get("expires_at")
                now = datetime.now(timezone.utc).isoformat()
                if not expires_at or expires_at > now:
                    promo_percent = promo_bonus.get("percent", 0)
                    # Use max of payment method bonus or promo bonus (they don't stack to prevent abuse)
                    if promo_percent > bonus_percent:
                        bonus_percent = promo_percent
                        logger.info(f"Applied pending promo bonus: {promo_percent}% from code {promo_bonus.get('code')}")
                    # Clear pending bonus after use (one-time use)
                    await cls._db.users.update_one(
                        {"id": req["user_id"]},
                        {"$unset": {"pending_deposit_bonus": ""}}
                    )
            
            # Also check request-level bonus (from promo/first deposit)
            if req.get("bonus_percent"):
                bonus_percent = max(bonus_percent, req.get("bonus_percent", 0))
            
            # Calculate bonus on net_deposit (after fee)
            if bonus_percent > 0:
                bonus_amount = net_deposit * (bonus_percent / 100)
            
            # ========================================
            # 4. USE ATOMIC WALLET SERVICE TO CREDIT DEPOSIT
            # This ensures idempotency and prevents double-crediting
            # ========================================
            from modules.wallet.atomic_service import AtomicWalletService
            AtomicWalletService.set_db(cls._db)
            
            success, error = await AtomicWalletService.credit_deposit(
                user_id=req["user_id"],
                net_amount=net_deposit,
                bonus_amount=bonus_amount,
                request_id=request_id,
                gross_amount=gross_amount,
                fee_amount=fee_amount,
                fee_percent=deposit_fee_percent,
                bonus_percent=bonus_percent,
                payment_method_name=req.get("payment_method_name")
            )
            
            if not success:
                return False, error or "Failed to credit deposit"
            
            new_balance = current_balance + net_deposit
            
            # 5. Update request with fee/bonus details
            res = await cls._db.payment_requests.update_one(
                {"id": request_id, "status": "pending"},
                {"$set": {
                    "status": "approved",
                    "approved_at": datetime.now(timezone.utc).isoformat(),
                    "admin_notes": admin_notes,
                    "fee_amount": fee_amount,
                    "fee_percent": deposit_fee_percent,
                    "bonus_amount": bonus_amount,
                    "bonus_percent": bonus_percent,
                    "net_amount": net_deposit,
                }},
            )
            if res.matched_count == 0:
                return False, "Request already processed"
            
            # 6. REFERRAL COMMISSION NOTE:
            # Commission is NO LONGER calculated on deposit approval.
            # Commission is now calculated on GAME LOAD (positive) and GAME REDEEM (negative).
            # See modules/games/service.py for commission trigger logic.
            
            # 7. SEND EMAIL NOTIFICATION
            if user_email and cls._email_notify:
                asyncio.create_task(cls._email_notify(
                    "deposit_approved", user_email, net_deposit, 
                    req.get("payment_method_name"), new_balance
                ))
            
        elif req["type"] == "withdrawal":
            # ========================================
            # WALLET WITHDRAWAL APPROVAL
            # (No turnover check - that's only for game redeem)
            # ========================================
            
            # Update request status to approved (fee applied on "set paid")
            await cls._db.payment_requests.update_one(
                {"id": request_id},
                {"$set": {
                    "status": "approved",
                    "approved_at": datetime.now(timezone.utc).isoformat(),
                    "admin_notes": admin_notes
                }}
            )
            
            # Note: Balance was already deducted at request creation time
            # Pending will be cleared when "Set Paid" is executed
            new_balance = current_balance
            
            # *** SEND EMAIL NOTIFICATION ***
            if user_email and cls._email_notify:
                asyncio.create_task(cls._email_notify(
                    "withdrawal_approved", user_email, req["amount"],
                    req.get("payment_method_name"), new_balance
                ))
        
        # Create notification
        await cls._db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": req["user_id"],
            "type": f"{req['type']}_approved",
            "title": f"{req['type'].capitalize()} Approved! 🎉",
            "message": f"Your {req['type']} of ${req['amount']} has been approved.",
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        return True, "Approved"
    
    @classmethod
    async def reject_request(cls, request_id: str, reason: str = "Rejected") -> Tuple[bool, str]:
        """Reject payment request"""
        session = None
        req = await cls._db.payment_requests.find_one({"id": request_id}, session=session)
        if not req:
            return False, "Request not found"
        
        if req["status"] != "pending":
            return False, f"Request already {req['status']}"
        
        # ========================================
        # PATCH 6: WALLETLESS ORDER REJECTION
        # ========================================
        # Walletless orders don't have wallet funds, just update status
        if req.get("is_walletless"):
            res = await cls._db.payment_requests.update_one(
                {"id": request_id, "status": "pending"},
                {"$set": {
                    "status": "rejected",
                    "rejected_at": datetime.now(timezone.utc).isoformat(),
                    "rejection_reason": reason,
                }},
            )
            if res.matched_count == 0:
                return False, "Request already processed"
            
            # Update webhook order status if exists
            if req.get("webhook_order_id"):
                await cls._db.webhook_orders.update_one(
                    {"id": req["webhook_order_id"]},
                    {"$set": {
                        "status": "rejected",
                        "rejected_at": datetime.now(timezone.utc).isoformat(),
                        "rejection_reason": reason
                    }}
                )
            
            return True, "Walletless order rejected"
        
        # ========================================
        # NORMAL ORDER REJECTION (may return wallet funds)
        # ========================================
        
        # Get user for email
        user = await cls._db.users.find_one({"id": req["user_id"]}, {"_id": 0, "email": 1}, session=session)
        res = await cls._db.payment_requests.update_one(
            {"id": request_id, "status": "pending"},
            {"$set": {
                "status": "rejected",
                "rejected_at": datetime.now(timezone.utc).isoformat(),
                "rejection_reason": reason,
            }},
        )
        if res.matched_count == 0:
            return False, "Request already processed"
        
        # Get wallet for new balance
        wallet = await cls._db.wallets.find_one({"user_id": req["user_id"]}, {"_id": 0, "balance": 1}, session=session)
        current_balance = wallet.get("balance", 0) if wallet else 0
        
        # Return funds for withdrawal
        if req["type"] == "withdrawal":
            # Use AtomicWalletService to release hold
            from modules.wallet.atomic_service import AtomicWalletService
            AtomicWalletService.set_db(cls._db)
            
            success, error = await AtomicWalletService.release_hold(
                user_id=req["user_id"],
                amount=req["amount"],
                request_id=request_id,
                reason=f"Withdrawal rejected: {reason}"
            )
            
            if not success:
                logger.error(f"Failed to release withdrawal hold: {error}")
            
            new_balance = current_balance + req["amount"]
            
            # *** SEND EMAIL NOTIFICATION ***
            if user_email and cls._email_notify:
                asyncio.create_task(cls._email_notify(
                    "withdrawal_rejected", user_email, req["amount"], reason, new_balance
                ))
        else:
            # Deposit rejected - no balance change
            # SPEC COMPLIANCE: Release pending deposit bonus on rejection
            # Per spec section 7.2: "release on rejection"
            user_doc = await cls._db.users.find_one({"id": req["user_id"]}, {"_id": 0, "pending_deposit_bonus": 1}, session=session)
            if user_doc and user_doc.get("pending_deposit_bonus"):
                # Release the pending bonus so it can be used on the next deposit
                await cls._db.users.update_one(
                    {"id": req["user_id"]},
                    {"$unset": {"pending_deposit_bonus": ""}}
                )
                logger.info(f"Released pending deposit bonus for user {req['user_id']} due to deposit rejection")
            
            if user_email and cls._email_notify:
                asyncio.create_task(cls._email_notify(
                    "deposit_rejected", user_email, req["amount"], reason, 0
                ))
        
        # Create notification
        await cls._db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": req["user_id"],
            "type": f"{req['type']}_rejected",
            "title": f"{req['type'].capitalize()} Rejected ❌",
            "message": f"Your {req['type']} of ${req['amount']} was rejected. Reason: {reason}",
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        return True, "Rejected"
    
    @classmethod
    async def complete_request(cls, request_id: str, admin_notes: str = "") -> Tuple[bool, str]:
        """Finalize a payment request (status-only transition).

        Allowed transition: approved -> completed.
        No wallet mutations should happen here.
        """
        session = None
        req = await cls._db.payment_requests.find_one({"id": request_id}, session=session)
        if not req:
            return False, "Request not found"

        if req.get("status") != "approved":
            return False, f"Cannot complete request in status: {req.get('status')}"

        res = await cls._db.payment_requests.update_one(
            {"id": request_id, "status": "approved"},
            {"$set": {
                "status": "completed",
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "admin_notes": admin_notes,
            }},
            session=session,
        )
        if res.matched_count == 0:
            return False, "Request already processed"

        try:
            user_id = req.get("user_id")
            if user_id:
                await NotificationService.send_payment_status_update(user_id, request_id, "completed")
        except Exception:
            pass

        return True, "Request completed"

    @classmethod
    async def get_pending_count(cls) -> dict:
        """Get pending request counts"""
        deposits = await cls._db.payment_requests.count_documents({"type": "deposit", "status": "pending"})
        withdrawals = await cls._db.payment_requests.count_documents({"type": "withdrawal", "status": "pending"})
        return {"deposits": deposits, "withdrawals": withdrawals}

    @classmethod
    async def get_all_requests(
        cls,
        status: str = None,
        request_type: str = None,
        limit: int = 100,
    ) -> List[dict]:
        """Get all requests (admin)."""
        query = {}
        if status:
            query["status"] = status
        if request_type:
            query["type"] = request_type

        requests = await cls._db.payment_requests.find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)

        # Enrich with user info
        for req in requests:
            user = await cls._db.users.find_one({"id": req.get("user_id")}, {"_id": 0, "password_hash": 0})
            req["user"] = user

        return requests