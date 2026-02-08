"""
Webhook Service - Business Logic for External Client Integration

Handles:
- Walletless order execution (game_load/game_redeem without wallet mutations)
- Commission processing for walletless orders
- Link code generation for existing users
- Order status management
"""
import uuid
import secrets
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple, List

from services.state_machine import WEBHOOK_ORDER_MACHINE, ensure_transition, allowed_next
from utils.mongo_tx import mongo_transaction

logger = logging.getLogger(__name__)

# Link code expiry in minutes
LINK_CODE_EXPIRY_MINUTES = 5


class WebhookService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db


    @classmethod
    async def transition_order_status(
        cls,
        order_id: str,
        to_status: str,
        *,
        expected_from: Optional[List[str]] = None,
        set_fields: Optional[dict] = None,
    ):
        session = None  # placeholder; wrap in mongo_transaction when needed
        """Atomically transition webhook_order.status with state-machine enforcement.

        If expected_from is not provided, it will use the machine's allowed predecessors
        check by first reading and validating.
        """
        order = await cls._db.webhook_orders.find_one({"id": order_id}, session=session)
        if not order:
            return False, "Order not found"

        from_status = order.get("status")
        try:
            ensure_transition(WEBHOOK_ORDER_MACHINE, from_status, to_status)
        except ValueError as e:
            return False, str(e)

        filt = {"id": order_id, "status": from_status}
        if expected_from is not None:
            # Tighten further if caller wants explicit allowed-from list
            filt = {"id": order_id, "status": {"$in": expected_from}}

        update = {"status": to_status}
        if set_fields:
            update.update(set_fields)

        res = await cls._db.webhook_orders.update_one(filt, {"$set": update}, session=session)
        if res.matched_count == 0:
            return False, "Order already transitioned"
        return True, "OK"    
    # ========================================
    # LINK CODE MANAGEMENT
    # ========================================
    
    @classmethod
    async def generate_link_code(cls, user_id: str) -> Tuple[str, dict]:
        session = None  # placeholder; wrap in mongo_transaction when needed
        """
        Generate a link code for an existing logged-in user.
        Code is server-issued with 5 minute expiry.
        
        Returns: (code, link_record)
        """
        # Generate 6-character alphanumeric code
        code = ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(6))
        
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=LINK_CODE_EXPIRY_MINUTES)
        
        link_record = {
            "id": str(uuid.uuid4()),
            "code": code,
            "user_id": user_id,
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": expires_at.isoformat()
        }
        
        # Invalidate any existing active codes for this user
        await cls._db.link_codes.update_many(
            {"user_id": user_id, "status": "active"},
            {"$set": {"status": "superseded"}}
        )
        
        await cls._db.link_codes.insert_one(link_record, session=session)
        
        return code, {
            "code": code,
            "expires_at": expires_at.isoformat(),
            "expires_in_minutes": LINK_CODE_EXPIRY_MINUTES
        }
    
    @classmethod
    async def validate_link_code(cls, code: str) -> Optional[dict]:
        """Validate a link code without consuming it"""
        link = await cls._db.link_codes.find_one({
            "code": code.upper(),
            "status": "active"
        }, {"_id": 0})
        
        if not link:
            return None
        
        # Check expiry
        expires_at = link.get("expires_at")
        if expires_at:
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
            if datetime.now(timezone.utc) > expires_at:
                return None
        
        return link
    
    # ========================================
    # WALLETLESS ORDER EXECUTION
    # ========================================
    
    @classmethod
    async def execute_walletless_order(cls, webhook_order_id: str, admin_id: str = None) -> Tuple[Optional[dict], Optional[str]]:
        session = None  # placeholder; wrap in mongo_transaction when needed
        """
        Execute a walletless order after reviewer approval.
        
        Key differences from normal execution:
        - Wallet balance NOT affected
        - Payment method bonus_percent NOT applied
        - Game rules, fees, and referral commissions still apply
        
        Returns: (result_dict, error_message)
        """
        # Get webhook order
        order = await cls._db.webhook_orders.find_one({"id": webhook_order_id}, {"_id": 0}, session=session)
        if not order:
            return None, "Webhook order not found"
        
        if order["status"] != "approved":
            return None, f"Order status is '{order['status']}', cannot execute"
        
        user_id = order.get("user_id")
        if not user_id:
            return None, "Order not linked to a user"
        
        order_type = order["order_type"]
        amount = order["amount"]
        game_id = order.get("game_id")
        source = order["source"]
        
        # ========================================
        # GET GAME RULES (Same as normal flow)
        # ========================================
        game_rules = await cls._db.settings.find_one({"type": "game_rules"}, {"_id": 0}, session=session)
        if not game_rules:
            game_rules = {
                "min_multiplier": 3,
                "max_multiplier": 10,
                "redeem_fee_percent": 5
            }
        
        platform_settings = await cls._db.platform_settings.find_one({}, {"_id": 0}, session=session)
        # NOTE: load_fee_percent not used for walletless orders (no wallet deduction)
        _ = platform_settings.get("game_load_fee_percent", 0) if platform_settings else 0
        
        # Get game info
        game_info = None
        if game_id:
            game_info = await cls._db.games.find_one({"id": game_id}, {"_id": 0}, session=session)
        
        result = {
            "webhook_order_id": webhook_order_id,
            "order_type": order_type,
            "amount": amount,
            "source": source,
            "is_walletless": True
        }
        
        # ========================================
        # EXECUTE GAME LOAD (Walletless)
        # ========================================
        if order_type == "game_load":
            # Get or create game account
            account = await cls._db.game_accounts.find_one(
                {"user_id": user_id, "game_id": game_id}
            )
            
            if not account:
                # Auto-create game account
                account_id = str(uuid.uuid4())[:8]
                game_username = f"user_{account_id}"
                game_password = str(uuid.uuid4())[:12]
                
                account = {
                    "id": account_id,
                    "user_id": user_id,
                    "game_id": game_id,
                    "game_name": game_info.get("name") if game_info else game_id,
                    "username": game_username,
                    "password": game_password,
                    "balance": 0,
                    "first_load_used": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await cls._db.game_accounts.insert_one(account, session=session)
            
            # Calculate game bonus (still applies)
            is_first_load = not account.get("first_load_used", False)
            bonus_percent = 0
            if game_info:
                bonus_percent = game_info.get("first_time_bonus", 100) if is_first_load else game_info.get("regular_bonus", 20)
            
            bonus_amount = amount * (bonus_percent / 100)
            total_credits = amount + bonus_amount
            
            # NOTE: Payment method bonus_percent NOT applied (walletless rule)
            # NOTE: Wallet NOT deducted (walletless rule)
            
            # Update game account balance
            await cls._db.game_accounts.update_one(
                {"user_id": user_id, "game_id": game_id},
                {
                    "$inc": {"balance": total_credits},
                    "$set": {
                        "first_load_used": True,
                        "last_load_at": datetime.now(timezone.utc).isoformat(),
                        "last_load_amount": amount
                    }
                }
            )
            
            # Record transaction (wallet_delta=0 for walletless)
            txn_id = str(uuid.uuid4())
            await cls._db.transactions.insert_one({
                "id": txn_id,
                "user_id": user_id,
                "type": "game_load",
                "source": source,  # TAG SOURCE
                "game_id": game_id,
                "game_name": game_info.get("name") if game_info else game_id,
                "amount": 0,  # LEDGER: No wallet impact
                "wallet_delta": 0,  # Explicit zero
                "gross_amount": amount,
                "fee_amount": 0,  # No fee for walletless
                "bonus_amount": bonus_amount,
                "bonus_percent": bonus_percent,
                "total_credits": total_credits,
                "is_walletless": True,
                "webhook_order_id": webhook_order_id,
                "is_first_load": is_first_load,
                "status": "completed",
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            # Process referral commission (still applies for walletless)
            user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "referred_by": 1}, session=session)
            if user and user.get("referred_by"):
                from modules.referrals.service import ReferralService
                ReferralService.set_db(cls._db)
                await ReferralService.process_game_commission(
                    client_user_id=user_id,
                    amount=amount,
                    transaction_type="game_load",
                    source_txn_id=txn_id
                )
            
            result.update({
                "success": True,
                "game_credits_added": total_credits,
                "bonus_amount": bonus_amount,
                "bonus_percent": bonus_percent,
                "is_first_load": is_first_load,
                "wallet_affected": False,
                "transaction_id": txn_id
            })
        
        # ========================================
        # EXECUTE GAME REDEEM (Walletless)
        # ========================================
        elif order_type == "game_redeem":
            account = await cls._db.game_accounts.find_one(
                {"user_id": user_id, "game_id": game_id}
            )
            
            if not account:
                return None, "Game account not found"
            
            game_balance = account.get("balance", 0)
            last_load_amount = account.get("last_load_amount", 0)
            
            # Apply multiplier rules (same as normal)
            min_multiplier = game_rules.get("min_multiplier", 3)
            max_multiplier = game_rules.get("max_multiplier", 10)
            redeem_fee_percent = game_rules.get("redeem_fee_percent", 5)
            
            if last_load_amount > 0:
                min_required = last_load_amount * min_multiplier
                max_allowed = last_load_amount * max_multiplier
                
                if game_balance < min_required:
                    return None, f"Cannot redeem yet. Balance must reach ${min_required:.2f}"
            else:
                max_allowed = game_balance
            
            # Calculate void and redeem amounts
            voided_amount = 0
            if last_load_amount > 0 and game_balance > max_allowed:
                voided_amount = game_balance - max_allowed
                redeem_amount = max_allowed
            else:
                redeem_amount = game_balance
            
            # Calculate fee
            fee_amount = redeem_amount * (redeem_fee_percent / 100)
            net_amount = redeem_amount - fee_amount
            
            # Process void if applicable
            if voided_amount > 0:
                await cls._db.game_accounts.update_one(
                    {"user_id": user_id, "game_id": game_id},
                    {"$inc": {"balance": -voided_amount}}
                )
                
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "game_void",
                    "source": source,
                    "game_id": game_id,
                    "amount": 0,
                    "voided_amount": voided_amount,
                    "is_walletless": True,
                    "webhook_order_id": webhook_order_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
            
            # Zero out game balance
            await cls._db.game_accounts.update_one(
                {"user_id": user_id, "game_id": game_id},
                {"$set": {
                    "balance": 0,
                    "last_redeem_at": datetime.now(timezone.utc).isoformat(),
                    "last_load_amount": 0
                }}
            )
            
            # NOTE: Wallet NOT credited (walletless rule)
            # The net_amount would normally go to wallet, but for walletless
            # this represents value that needs to be paid out externally
            
            # Record transaction
            txn_id = str(uuid.uuid4())
            await cls._db.transactions.insert_one({
                "id": txn_id,
                "user_id": user_id,
                "type": "game_redeem",
                "source": source,
                "game_id": game_id,
                "amount": 0,  # LEDGER: No wallet impact
                "wallet_delta": 0,
                "original_balance": game_balance,
                "gross_amount": redeem_amount,
                "fee_amount": fee_amount,
                "fee_percent": redeem_fee_percent,
                "net_amount": net_amount,
                "payout_amount": net_amount,  # Amount to pay externally
                "voided_amount": voided_amount,
                "is_walletless": True,
                "webhook_order_id": webhook_order_id,
                "status": "completed",
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            # Fee transaction
            if fee_amount > 0:
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "game_redeem_fee",
                    "source": source,
                    "game_id": game_id,
                    "amount": 0,
                    "fee_amount": fee_amount,
                    "is_walletless": True,
                    "parent_txn_id": txn_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
            
            # Process referral commission (negative for redeem)
            user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "referred_by": 1}, session=session)
            if user and user.get("referred_by"):
                from modules.referrals.service import ReferralService
                ReferralService.set_db(cls._db)
                await ReferralService.process_game_commission(
                    client_user_id=user_id,
                    amount=net_amount,
                    transaction_type="game_redeem",
                    source_txn_id=txn_id
                )
            
            result.update({
                "success": True,
                "game_balance_cleared": game_balance,
                "gross_redeemed": redeem_amount,
                "fee_amount": fee_amount,
                "fee_percent": redeem_fee_percent,
                "net_payout": net_amount,
                "voided_amount": voided_amount,
                "wallet_affected": False,
                "transaction_id": txn_id,
                "note": "Payout amount must be handled externally (walletless order)"
            })
        
        # ========================================
        # UPDATE ORDER STATUS
        # ========================================
        ok, msg = await cls.transition_order_status(
            webhook_order_id,
            "completed",
            expected_from=["approved"],
            set_fields={
                "executed_at": datetime.now(timezone.utc).isoformat(),
                "executed_by": admin_id,
            },
        )
        if not ok:
            return None, msg
        
        # Update payment request if exists
        if order.get("payment_request_id"):
            await cls._db.payment_requests.update_one(
                {"id": order["payment_request_id"]},
                {"$set": {
                    "status": "completed",
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                    "execution_result": result
                }}
            )
        
        logger.info(f"Executed walletless order {webhook_order_id}: {order_type} ${amount}")
        
        return result, None
    
    # ========================================
    # ORDER MANAGEMENT
    # ========================================
    
    @classmethod
    async def link_order_to_user(cls, webhook_order_id: str, user_id: str, admin_id: str = None) -> Tuple[Optional[dict], Optional[str]]:
        session = None  # placeholder; wrap in mongo_transaction when needed
        """
        Link a pending webhook order to a user and create payment request.
        """
        order = await cls._db.webhook_orders.find_one({"id": webhook_order_id}, {"_id": 0}, session=session)
        if not order:
            return None, "Webhook order not found"
        
        if order["status"] != "pending_link":
            return None, f"Order already in status '{order['status']}'"
        
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0}, session=session)
        if not user:
            return None, "User not found"
        
        # Get payment method
        payment_method = await cls._db.payment_methods.find_one({
            "code": order["payment_method_code"]
        }, {"_id": 0})
        
        # Create payment request
        payment_request_id = str(uuid.uuid4())
        
        payment_request = {
            "id": payment_request_id,
            "user_id": user_id,
            "type": "order_payment",
            "amount": order["amount"],
            "status": "pending",
            "source": order["source"],
            "is_walletless": True,
            "webhook_order_id": webhook_order_id,
            "payment_method_id": payment_method.get("id") if payment_method else None,
            "payment_method_name": payment_method.get("name") if payment_method else order["payment_method_code"],
            "payment_method_code": order["payment_method_code"],
            "proof_image_url": order.get("proof_image_url"),
            "order_type": order["order_type"],
            "game_id": order.get("game_id"),
            "notes": f"[{order['source'].upper()}] Linked by admin",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.payment_requests.insert_one(payment_request, session=session)
        
        # Update webhook order
        ok, msg = await cls.transition_order_status(
            webhook_order_id,
            "pending_approval",
            expected_from=["pending_link"],
            set_fields={
                "user_id": user_id,
                "linked_at": datetime.now(timezone.utc).isoformat(),
                "linked_by": admin_id,
                "payment_request_id": payment_request_id,
            },
        )
        if not ok:
            return None, msg
        
        logger.info(f"Linked webhook order {webhook_order_id} to user {user_id}")
        
        return {
            "success": True,
            "webhook_order_id": webhook_order_id,
            "user_id": user_id,
            "payment_request_id": payment_request_id,
            "status": "pending_approval"
        }, None
    
    @classmethod
    async def get_pending_orders(cls, limit: int = 50) -> List[dict]:
        """Get webhook orders pending user link"""
        orders = await cls._db.webhook_orders.find(
            {"status": "pending_link"},
            {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        return orders
    
    @classmethod
    async def get_orders_by_source(cls, source: str, status: str = None, limit: int = 100) -> List[dict]:
        """Get webhook orders filtered by source"""
        query = {"source": source.lower()}
        if status:
            query["status"] = status
        
        orders = await cls._db.webhook_orders.find(
            query, {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        
        return orders


def init(db):
    """Initialize webhook service"""
    WebhookService.set_db(db)
    return WebhookService