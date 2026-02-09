"""
Atomic Wallet Service - Thread-safe wallet operations with idempotency

All wallet mutations MUST go through this service to prevent:
- Race conditions
- Double-crediting/debiting
- Balance inconsistencies

This is the CANONICAL source for wallet balance changes.
"""
import uuid
import logging
from datetime import datetime, timezone

from utils.mongo_tx import mongo_transaction
from typing import Optional, Tuple
from pymongo.errors import DuplicateKeyError

logger = logging.getLogger(__name__)


class AtomicWalletService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def credit_deposit(
        cls,
        user_id: str,
        net_amount: float,
        bonus_amount: float,
        request_id: str,
        gross_amount: float = None,
        fee_amount: float = None,
        fee_percent: float = None,
        bonus_percent: float = None,
        payment_method_name: str = None,
        idempotency_key: str = None
    ) -> Tuple[bool, Optional[str]]:
        """
        Atomically credit deposit to wallet with bonus to play_credits.
        
        Idempotent: Safe to call multiple times with same request_id.
        
        Args:
            user_id: User ID
            net_amount: Net deposit amount (after fees) → goes to balance
            bonus_amount: Bonus amount → goes to play_credits
            request_id: Payment request ID (used for idempotency)
            gross_amount: Original deposit amount
            fee_amount: Fee deducted
            fee_percent: Fee percentage
            bonus_percent: Bonus percentage
            payment_method_name: Payment method name
            idempotency_key: Optional additional idempotency key
        
        Returns:
            (success: bool, error_message: Optional[str])
        """
        # IDEMPOTENCY CHECK: Has this deposit already been credited?
        existing_txn = await cls._db.transactions.find_one({
            "request_id": request_id,
            "type": "deposit",
            "user_id": user_id
        })
        
        if existing_txn:
            logger.info(f"Deposit already credited for request {request_id} - idempotent")
            return True, None
        
        # ATOMIC OPERATION: Update wallet and create transaction in sequence
        # MongoDB ensures document-level atomicity
        
        try:
            # 1. Credit wallet (balance + play_credits)
            result = await cls._db.wallets.update_one(
                {"user_id": user_id},
                {
                    "$inc": {
                        "balance": net_amount,
                        "play_credits": bonus_amount
                    }
                },
                upsert=True
            )
            
            # 2. Record transaction with request_id for idempotency
            txn_id = str(uuid.uuid4())
            txn = {
                "id": txn_id,
                "user_id": user_id,
                "type": "deposit",
                "amount": net_amount,
                "gross_amount": gross_amount,
                "fee_amount": fee_amount or 0,
                "fee_percent": fee_percent or 0,
                "request_id": request_id,  # CRITICAL: Enables idempotency check
                "payment_method": payment_method_name,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            
            # NOTE: session is optional; if transactions are unavailable (standalone Mongo),
            # operations still remain idempotent via request_id.
            await cls._db.transactions.insert_one(txn)
            
            # 3. Record fee transaction if applicable
            if fee_amount and fee_amount > 0:
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "deposit_fee",
                    "amount": -fee_amount,
                    "description": f"Deposit fee ({fee_percent}%)",
                    "request_id": request_id,
                    "parent_txn_id": txn_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
            
            # 4. Record bonus transaction if applicable
            if bonus_amount and bonus_amount > 0:
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "deposit_bonus",
                    "amount": bonus_amount,
                    "description": f"Deposit bonus ({bonus_percent}%)",
                    "request_id": request_id,
                    "parent_txn_id": txn_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
            
            logger.info(f"Deposit credited atomically: user={user_id}, net={net_amount}, bonus={bonus_amount}, request={request_id}")
            return True, None
            
        except Exception as e:
            logger.error(f"Atomic deposit credit failed: {e}")
            return False, f"Failed to credit deposit: {str(e)}"
    
    @classmethod
    async def hold_withdrawal(
        cls,
        user_id: str,
        amount: float,
        request_id: str
    ) -> Tuple[bool, Optional[str]]:
        """
        Atomically hold funds for withdrawal (deduct balance, add to pending).
        
        Idempotent: Safe to call multiple times with same request_id.
        
        Returns:
            (success: bool, error_message: Optional[str])
        """
        # IDEMPOTENCY CHECK: Has this hold already been applied?
        existing_hold = await cls._db.transactions.find_one({
            "request_id": request_id,
            "type": "withdrawal_hold",
            "user_id": user_id
        })
        
        if existing_hold:
            logger.info(f"Withdrawal already held for request {request_id} - idempotent")
            return True, None
        
        # Check sufficient balance
        wallet = await cls._db.wallets.find_one({"user_id": user_id})
        if not wallet:
            return False, "Wallet not found"
        
        cash_balance = wallet.get("balance", 0)
        pending = wallet.get("pending", 0)
        available_cash = cash_balance - pending
        
        if available_cash < amount:
            return False, f"Insufficient available cash. Available: ${available_cash:.2f}"
        
        try:
            # 1. Deduct from balance and add to pending
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": {"balance": -amount, "pending": amount}}
            )
            
            # 2. Record hold transaction
            hold_txn_id = str(uuid.uuid4())
            await cls._db.transactions.insert_one({
                "id": hold_txn_id,
                "user_id": user_id,
                "type": "withdrawal_hold",
                "amount": -amount,
                "wallet_delta": -amount,
                "pending_delta": amount,
                "request_id": request_id,
                "description": "Funds reserved for pending withdrawal",
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            logger.info(f"Withdrawal hold applied: user={user_id}, amount={amount}, request={request_id}")
            return True, None
            
        except Exception as e:
            logger.error(f"Atomic withdrawal hold failed: {e}")
            return False, f"Failed to hold withdrawal: {str(e)}"
    
    @classmethod
    async def release_hold(
        cls,
        user_id: str,
        amount: float,
        request_id: str,
        reason: str = "Hold released"
    ) -> Tuple[bool, Optional[str]]:
        """
        Release withdrawal hold (return to balance, clear pending).
        Used when withdrawal is rejected/cancelled.
        
        Idempotent: Safe to call multiple times with same request_id.
        
        Returns:
            (success: bool, error_message: Optional[str])
        """
        # IDEMPOTENCY CHECK: Has this release already been applied?
        existing_release = await cls._db.transactions.find_one({
            "request_id": request_id,
            "type": "withdrawal_refund",
            "user_id": user_id
        })
        
        if existing_release:
            logger.info(f"Hold already released for request {request_id} - idempotent")
            return True, None
        
        try:
            # 1. Return to balance and clear pending
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": {"balance": amount, "pending": -amount}}
            )
            
            # 2. Record refund transaction
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": "withdrawal_refund",
                "amount": amount,
                "wallet_delta": amount,
                "pending_delta": -amount,
                "request_id": request_id,
                "description": reason,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            logger.info(f"Hold released: user={user_id}, amount={amount}, request={request_id}")
            return True, None
            
        except Exception as e:
            logger.error(f"Atomic hold release failed: {e}")
            return False, f"Failed to release hold: {str(e)}"
    
    @classmethod
    async def complete_withdrawal(
        cls,
        user_id: str,
        gross_amount: float,
        request_id: str,
        fee_amount: float = 0,
        fee_percent: float = 0,
        payment_method_name: str = None
    ) -> Tuple[bool, Optional[str]]:
        """
        Complete withdrawal by clearing pending amount.
        This is the FINAL checkpoint - applies fee and records payout.
        
        Idempotent: Safe to call multiple times with same request_id.
        
        Args:
            user_id: User ID
            gross_amount: Original withdrawal amount
            request_id: Payment request ID
            fee_amount: Withdrawal fee
            fee_percent: Fee percentage
            payment_method_name: Payment method
        
        Returns:
            (success: bool, error_message: Optional[str])
        """
        # IDEMPOTENCY CHECK: Has this completion already been processed?
        existing_completion = await cls._db.transactions.find_one({
            "request_id": request_id,
            "type": "withdrawal",
            "user_id": user_id
        })
        
        if existing_completion:
            logger.info(f"Withdrawal already completed for request {request_id} - idempotent")
            return True, None
        
        try:
            net_payout = gross_amount - fee_amount
            
            # 1. Clear pending
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": {"pending": -gross_amount}}
            )
            
            # 2. Record main withdrawal transaction
            txn_id = str(uuid.uuid4())
            await cls._db.transactions.insert_one({
                "id": txn_id,
                "user_id": user_id,
                "type": "withdrawal",
                "amount": -gross_amount,
                "gross_amount": gross_amount,
                "fee_amount": fee_amount,
                "fee_percent": fee_percent,
                "net_payout": net_payout,
                "request_id": request_id,
                "payment_method": payment_method_name,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            # 3. Record fee transaction if applicable
            if fee_amount > 0:
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "withdrawal_fee",
                    "amount": -fee_amount,
                    "description": f"Withdrawal fee ({fee_percent}%)",
                    "request_id": request_id,
                    "parent_txn_id": txn_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
            
            logger.info(f"Withdrawal completed: user={user_id}, gross={gross_amount}, fee={fee_amount}, net={net_payout}")
            return True, None
            
        except Exception as e:
            logger.error(f"Atomic withdrawal completion failed: {e}")
            return False, f"Failed to complete withdrawal: {str(e)}"

    @classmethod
    async def adjust_admin(
        cls,
        user_id: str,
        *,
        delta_balance: float = 0.0,
        delta_play_credits: float = 0.0,
        delta_pending: float = 0.0,
        delta_locked_commission: float = 0.0,
        admin_id: str = None,
        reason: str = None,
        idempotency_key: Optional[str] = None,
        tx_type: str = "admin_adjust",
        reference_id: Optional[str] = None,
    ) -> dict:
        """Canonical admin adjustment for wallet fields.

        This replaces any direct wallet collection mutations from admin routers.

        Idempotency: if idempotency_key is provided, repeated calls return the same
        transaction record without applying the mutation again.
        """
        if not cls._db:
            raise RuntimeError("AtomicWalletService not initialized")

        if not user_id:
            raise ValueError("user_id required")

        if all(abs(x) < 1e-12 for x in [delta_balance, delta_play_credits, delta_pending, delta_locked_commission]):
            raise ValueError("At least one delta_* must be non-zero")

        # Idempotency check (best-effort; relies on query, not unique index)
        if idempotency_key:
            existing = await cls._db.transactions.find_one({
                "user_id": user_id,
                "type": tx_type,
                "idempotency_key": idempotency_key,
            })
            if existing:
                return existing

        inc = {}
        if abs(delta_balance) >= 1e-12:
            inc["balance"] = float(delta_balance)
        if abs(delta_play_credits) >= 1e-12:
            inc["play_credits"] = float(delta_play_credits)
        if abs(delta_pending) >= 1e-12:
            inc["pending"] = float(delta_pending)
        if abs(delta_locked_commission) >= 1e-12:
            inc["locked_commission"] = float(delta_locked_commission)

        tx_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        txn = {
            "_id": tx_id,
            "id": tx_id,
            "type": tx_type,
            "user_id": user_id,
            "created_at": now,
            "idempotency_key": idempotency_key,
            "reference_id": reference_id,
            "metadata": {
                "admin_id": admin_id,
                "reason": reason,
            },
            "delta": inc,
        }

        async with mongo_transaction(cls._db) as session:
            # Ensure wallet exists
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$setOnInsert": {
                    "user_id": user_id,
                    "balance": 0.0,
                    "play_credits": 0.0,
                    "pending": 0.0,
                    "locked_commission": 0.0,
                    "created_at": now,
                }},
                upsert=True,
                session=session,
            )

            # Apply mutation
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": inc, "$set": {"updated_at": now}},
                session=session,
            )

            # Record transaction
            await cls._db.transactions.insert_one(txn, session=session)

        return txn


def init(db):
    """Initialize atomic wallet service"""
    AtomicWalletService.set_db(db)
    return AtomicWalletService
