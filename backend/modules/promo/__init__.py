"""
Promo Module - Client promo endpoints

PROMO TYPES:
- cash: Credits directly to wallet.balance
- bonus: Credits to wallet.play_credits (bonus balance)
- deposit_bonus: Applied as % bonus on next deposit

VALIDATION:
- Code exists and is active (enabled + date range)
- Global usage limit not exceeded
- Per-user usage limit not exceeded
- Conditions met (first_deposit_only, min_deposit, etc.)
"""
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from pydantic import BaseModel
from shared.auth_deps import get_current_user
from shared.idempotency import check_idempotency, save_idempotency

router = APIRouter(prefix="/api/promo", tags=["Promo"])


class PromoService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_active_promos(cls) -> list:
        """Get active promotions visible to users"""
        now = datetime.now(timezone.utc).isoformat()
        query = {
            "$or": [
                {"enabled": True},
                {"active": True}
            ],
            "hidden": {"$ne": True}  # Don't show hidden promos
        }
        promos = await cls._db.promotions.find(query, {"_id": 0}).to_list(50)
        
        # Filter by date if applicable
        result = []
        for p in promos:
            start = p.get("start_date")
            end = p.get("end_date")
            if start and start > now:
                continue
            if end and end < now:
                continue
            result.append(p)
        
        return result
    
    @classmethod
    async def redeem_promo(cls, user_id: str, code: str) -> dict:
        """
        Redeem a promo code with full validation.
        
        Validates:
        - Code exists and is active
        - Date range valid
        - Global usage limit
        - Per-user usage limit
        - Conditions (first_deposit_only, min_deposit, etc.)
        
        Applies:
        - cash → wallet.balance
        - bonus → wallet.play_credits
        - deposit_bonus → stored for next deposit
        """
        if not code:
            return {"success": False, "message": "Promo code required"}
        
        code_upper = code.strip().upper()
        
        # ========================================
        # 1. FIND PROMO BY CODE
        # ========================================
        promo = await cls._db.promotions.find_one({
            "$or": [
                {"code": {"$regex": f"^{code_upper}$", "$options": "i"}},
                {"title": {"$regex": f"^{code}$", "$options": "i"}}
            ]
        }, {"_id": 0})
        
        if not promo:
            return {"success": False, "message": "Invalid promo code"}
        
        promo_id = promo.get("id")
        
        # ========================================
        # 2. CHECK IF PROMO IS ACTIVE/ENABLED
        # ========================================
        if not promo.get("enabled", True) and not promo.get("active", True):
            return {"success": False, "message": "Promo is no longer active"}
        
        # ========================================
        # 3. CHECK DATE VALIDITY
        # ========================================
        now = datetime.now(timezone.utc).isoformat()
        if promo.get("start_date") and promo["start_date"] > now:
            return {"success": False, "message": "Promo has not started yet"}
        if promo.get("end_date") and promo["end_date"] < now:
            return {"success": False, "message": "Promo has expired"}
        
        # ========================================
        # 4. CHECK GLOBAL USAGE LIMIT
        # ========================================
        max_global_uses = promo.get("max_uses") or promo.get("global_limit")
        if max_global_uses:
            total_redemptions = await cls._db.promo_redemptions.count_documents({
                "$or": [{"promo_id": promo_id}, {"code": code_upper}]
            })
            if total_redemptions >= max_global_uses:
                return {"success": False, "message": "This promo has reached its maximum redemptions"}
        
        # ========================================
        # 5. CHECK PER-USER USAGE LIMIT
        # ========================================
        max_per_user = promo.get("max_per_user", 1)  # Default: 1 per user
        user_redemptions = await cls._db.promo_redemptions.count_documents({
            "user_id": user_id,
            "$or": [{"promo_id": promo_id}, {"code": code_upper}]
        })
        if user_redemptions >= max_per_user:
            return {"success": False, "message": "You have already redeemed this promo"}
        
        # ========================================
        # 6. CHECK CONDITIONS
        # ========================================
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0})
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})
        
        # Condition: First deposit only
        if promo.get("first_deposit_only"):
            deposit_count = await cls._db.transactions.count_documents({
                "user_id": user_id, 
                "type": "deposit"
            })
            if deposit_count > 0:
                return {"success": False, "message": "This promo is for first-time depositors only"}
        
        # Condition: New users only (registered within X days)
        if promo.get("new_users_only"):
            max_days = promo.get("new_user_days", 7)
            user_created = user.get("created_at", "") if user else ""
            if user_created:
                from datetime import timedelta
                created_dt = datetime.fromisoformat(user_created.replace("Z", "+00:00"))
                if datetime.now(timezone.utc) - created_dt > timedelta(days=max_days):
                    return {"success": False, "message": f"This promo is for new users only (within {max_days} days of signup)"}
        
        # Condition: Minimum deposit required
        min_deposit = promo.get("min_deposit")
        if min_deposit:
            total_deposits = await cls._db.transactions.aggregate([
                {"$match": {"user_id": user_id, "type": "deposit"}},
                {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
            ]).to_list(1)
            user_total_deposits = total_deposits[0]["total"] if total_deposits else 0
            if user_total_deposits < min_deposit:
                return {"success": False, "message": f"This promo requires at least ${min_deposit} in deposits. You have ${user_total_deposits:.2f}"}
        
        # Condition: Minimum balance required
        min_balance = promo.get("min_balance")
        if min_balance:
            current_balance = wallet.get("balance", 0) if wallet else 0
            if current_balance < min_balance:
                return {"success": False, "message": f"This promo requires at least ${min_balance} balance"}
        
        # ========================================
        # 7. DETERMINE PROMO TYPE & AMOUNT
        # ========================================
        promo_type = promo.get("type", "bonus")  # cash, bonus, deposit_bonus
        bonus_amount = promo.get("bonus_amount") or promo.get("amount") or 0
        bonus_percent = promo.get("bonus_percent") or promo.get("value") or 0
        
        credit_amount = 0
        credit_type = "play_credits"  # Default to bonus balance
        
        if promo_type == "cash":
            credit_type = "balance"
            credit_amount = bonus_amount
        elif promo_type == "bonus":
            credit_type = "play_credits"
            credit_amount = bonus_amount
        elif promo_type == "deposit_bonus":
            # Store for next deposit - don't credit now
            credit_amount = 0
        
        # ========================================
        # 8. APPLY PROMO BENEFIT
        # ========================================
        if credit_amount > 0:
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": {credit_type: credit_amount}},
                upsert=True
            )
            
            # Record transaction
            txn_type = "promo_cash" if promo_type == "cash" else "promo_bonus"
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": txn_type,
                "amount": credit_amount,
                "description": f"Promo: {promo.get('title', code)}",
                "promo_id": promo_id,
                "promo_code": code_upper,
                "promo_type": promo_type,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        # For deposit_bonus, store pending bonus
        if promo_type == "deposit_bonus" and bonus_percent > 0:
            await cls._db.users.update_one(
                {"id": user_id},
                {"$set": {
                    "pending_deposit_bonus": {
                        "promo_id": promo_id,
                        "percent": bonus_percent,
                        "code": code_upper,
                        "expires_at": promo.get("end_date")
                    }
                }}
            )
        
        # ========================================
        # 9. RECORD REDEMPTION
        # ========================================
        redemption = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "promo_id": promo_id,
            "code": code_upper,
            "promo_type": promo_type,
            "amount_credited": credit_amount,
            "credit_type": credit_type,
            "bonus_percent": bonus_percent,
            "redeemed_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.promo_redemptions.insert_one(redemption)
        
        # ========================================
        # 10. UPDATE PROMO USAGE COUNT
        # ========================================
        await cls._db.promotions.update_one(
            {"id": promo_id},
            {"$inc": {"times_used": 1}}
        )
        
        # Build response
        benefit_msg = ""
        if promo_type == "cash":
            benefit_msg = f"${credit_amount:.2f} added to your cash balance"
        elif promo_type == "bonus":
            benefit_msg = f"${credit_amount:.2f} added to your bonus balance"
        elif promo_type == "deposit_bonus":
            benefit_msg = f"{bonus_percent}% bonus will be applied to your next deposit"
        
        return {
            "success": True,
            "message": "Promo redeemed successfully!",
            "promo_type": promo_type,
            "amount_credited": credit_amount,
            "credit_type": credit_type if credit_amount > 0 else None,
            "bonus_percent": bonus_percent if promo_type == "deposit_bonus" else None,
            "benefit": benefit_msg,
            "promo": {
                "title": promo.get("title"),
                "description": promo.get("description"),
                "type": promo_type
            }
        }


class RedeemRequest(BaseModel):
    code: str


@router.get("/active")
async def get_active_promos(user_id: str = Depends(get_current_user)):
    """Get active promotions visible to user"""
    promos = await PromoService.get_active_promos()
    return {"promotions": promos, "active": promos}


@router.post("/redeem")
async def redeem_promo(
    code: Optional[str] = Query(None),
    request: Optional[RedeemRequest] = None,
    user_id: str = Depends(get_current_user),
    x_idempotency_key: str = Header(..., alias="X-Idempotency-Key")
):
    """
    Redeem a promo code.
    
    Validates:
    - Code exists and is active
    - Date range valid
    - Global & per-user usage limits
    - Conditions (first_deposit_only, min_deposit, etc.)
    
    Promo Types:
    - cash: Credits to wallet balance
    - bonus: Credits to bonus/play_credits balance
    - deposit_bonus: Applied as % to next deposit
    """
    # Accept code from query or body
    promo_code = code or (request.code if request else None)
    if not promo_code:
        raise HTTPException(400, "Promo code required")
    
    # PATCH15: Idempotency check (required for promo redeem)
    cached = await check_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/promo/redeem",
        user_id=user_id
    )
    if cached:
        return cached

    result = await PromoService.redeem_promo(user_id, promo_code)
    if not result["success"]:
        raise HTTPException(400, result["message"])
    # PATCH15: Cache successful response for idempotent replay
    await save_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/promo/redeem",
        response=result,
        status_code=200,
        user_id=user_id
    )

    return result


@router.get("/check/{code}")
async def check_promo(code: str, user_id: str = Depends(get_current_user)):
    """Check if a promo code is valid without redeeming"""
    if not code:
        raise HTTPException(400, "Promo code required")
    
    code_upper = code.strip().upper()
    
    promo = await PromoService._db.promotions.find_one({
        "$or": [
            {"code": {"$regex": f"^{code_upper}$", "$options": "i"}},
            {"title": {"$regex": f"^{code}$", "$options": "i"}}
        ]
    }, {"_id": 0})
    
    if not promo:
        return {"valid": False, "message": "Invalid promo code"}
    
    # Check if already redeemed
    existing = await PromoService._db.promo_redemptions.find_one({
        "user_id": user_id,
        "$or": [{"promo_id": promo.get("id")}, {"code": code_upper}]
    })
    
    return {
        "valid": True,
        "already_redeemed": existing is not None,
        "promo": {
            "title": promo.get("title"),
            "description": promo.get("description"),
            "type": promo.get("type", "bonus"),
            "amount": promo.get("bonus_amount") or promo.get("amount"),
            "percent": promo.get("bonus_percent") or promo.get("value")
        }
    }


def init(db):
    """Initialize promo module"""
    PromoService.set_db(db)
    return [router]
