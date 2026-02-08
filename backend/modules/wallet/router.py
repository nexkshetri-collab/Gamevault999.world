"""
Wallet Router - /api/wallet/* endpoints
"""
import math
from fastapi import APIRouter, Depends, Query
from typing import Optional
from .service import WalletService
from shared.auth_deps import get_current_user

router = APIRouter(prefix="/api/wallet", tags=["Wallet"])


@router.get("/balance")
async def get_balance(user_id: str = Depends(get_current_user)):
    """Get wallet balance"""
    return await WalletService.get_balance(user_id)


@router.get("/transactions")
async def get_transactions(
    limit: int = Query(50, le=100),
    type: Optional[str] = None,
    user_id: str = Depends(get_current_user)
):
    """Get transaction history"""
    transactions = await WalletService.get_transactions(user_id, limit, type)
    return {"transactions": transactions}


@router.get("/stats")
async def get_stats(user_id: str = Depends(get_current_user)):
    """Get wallet statistics"""
    return await WalletService.get_stats(user_id)


@router.get("/transactions-history")
async def get_transactions_history(
    page: int = Query(1, ge=1),
    limit: int = Query(20, le=100),
    tx_type: Optional[str] = None,
    user_id: str = Depends(get_current_user)
):
    """Get transaction history with pagination and type summary"""
    skip = (page - 1) * limit
    
    # Build query
    query = {"user_id": user_id}
    if tx_type:
        query["type"] = tx_type
    
    # Get total count
    total = await WalletService._db.transactions.count_documents(query)
    total_pages = math.ceil(total / limit) if total > 0 else 1
    
    # Get transactions
    transactions = await WalletService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    # Get type summary (counts by type for this user)
    type_pipeline = [
        {"$match": {"user_id": user_id}},
        {"$group": {"_id": "$type", "count": {"$sum": 1}}}
    ]
    type_counts = await WalletService._db.transactions.aggregate(type_pipeline).to_list(50)
    type_summary = {tc["_id"]: tc["count"] for tc in type_counts if tc["_id"]}
    
    return {
        "transactions": transactions,
        "pagination": {
            "page": page,
            "total_pages": total_pages,
            "total": total
        },
        "type_summary": type_summary
    }
