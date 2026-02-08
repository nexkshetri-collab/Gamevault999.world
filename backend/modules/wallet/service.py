"""
Wallet Service - Balance Operations
"""
from datetime import datetime, timezone
from typing import Optional, List
import uuid


class WalletService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_balance(cls, user_id: str) -> dict:
        """Get user wallet balance"""
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})
        
        if not wallet:
            # Create wallet if doesn't exist
            wallet = {
                "user_id": user_id,
                "balance": 0,
                "play_credits": 0,
                "pending": 0,
                "locked_commission": 0,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await cls._db.wallets.insert_one(wallet)
        
        # Return camelCase for frontend compatibility
        balance = wallet.get("balance", 0)
        play_credits = wallet.get("play_credits", 0)
        pending = wallet.get("pending", 0)
        locked_commission = wallet.get("locked_commission", 0)
        
        return {
            "balance": balance,
            "playCredits": play_credits,
            "pending": pending,
            "lockedCommission": locked_commission,
            "total": balance + play_credits,
            # Keep snake_case for backward compatibility (deprecated)
            "play_credits": play_credits,
            "locked_commission": locked_commission
        }
    
    @classmethod
    async def get_transactions(cls, user_id: str, limit: int = 50, 
                                transaction_type: str = None) -> List[dict]:
        """Get user transactions"""
        query = {"user_id": user_id}
        if transaction_type:
            query["type"] = transaction_type
        
        transactions = await cls._db.transactions.find(
            query, {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        
        return transactions
    
    @classmethod
    async def get_stats(cls, user_id: str) -> dict:
        """Get wallet statistics"""
        # Total deposits
        deposit_pipeline = [
            {"$match": {"user_id": user_id, "type": "deposit"}},
            {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
        ]
        deposit_result = await cls._db.transactions.aggregate(deposit_pipeline).to_list(1)
        total_deposits = deposit_result[0]["total"] if deposit_result else 0
        
        # Total withdrawals
        withdrawal_pipeline = [
            {"$match": {"user_id": user_id, "type": "withdrawal"}},
            {"$group": {"_id": None, "total": {"$sum": {"$abs": "$amount"}}}}
        ]
        withdrawal_result = await cls._db.transactions.aggregate(withdrawal_pipeline).to_list(1)
        total_withdrawals = withdrawal_result[0]["total"] if withdrawal_result else 0
        
        return {
            "total_deposits": total_deposits,
            "total_withdrawals": total_withdrawals,
            "net": total_deposits - total_withdrawals
        }
    
    @classmethod
    async def add_balance(cls, user_id: str, amount: float, 
                          transaction_type: str, source: str = None,
                          metadata: dict = None) -> dict:
        """Add to balance and record transaction"""
        await cls._db.wallets.update_one(
            {"user_id": user_id},
            {"$inc": {"balance": amount}},
            upsert=True
        )
        
        transaction = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "type": transaction_type,
            "amount": amount,
            "source": source,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        if metadata:
            transaction.update(metadata)
        
        await cls._db.transactions.insert_one(transaction)
        
        return transaction
    
    @classmethod
    async def deduct_balance(cls, user_id: str, amount: float) -> bool:
        """Deduct from balance (returns False if insufficient)"""
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0, "balance": 1})
        if not wallet or wallet.get("balance", 0) < amount:
            return False
        
        await cls._db.wallets.update_one(
            {"user_id": user_id},
            {"$inc": {"balance": -amount}}
        )
        return True
