"""
Referrals Router - /api/referrals/* endpoints
"""
from fastapi import APIRouter, Depends, Query
from .service import ReferralService
from shared.auth_deps import get_current_user, require_admin_bearer

router = APIRouter(prefix="/api/referrals", tags=["Referrals"])
admin_referral_router = APIRouter(prefix="/api/admin/referrals", tags=["Admin Referrals"])


@router.get("/stats")
async def get_referral_stats(user_id: str = Depends(get_current_user)):
    """Get my referral stats"""
    return await ReferralService.get_user_stats(user_id)


@router.get("/my-referrals")
async def get_my_referrals(user_id: str = Depends(get_current_user)):
    """Get list of users I referred"""
    referrals = await ReferralService.get_referrals(user_id)
    return {"referrals": referrals}


@router.get("/tiers")
async def get_tiers():
    """Get referral tier definitions"""
    tiers = await ReferralService.get_tiers()
    return {"tiers": tiers}


@router.get("/commission-history")
async def get_commission_history(
    limit: int = Query(50, le=100),
    user_id: str = Depends(get_current_user)
):
    """Get commission transaction history"""
    history = await ReferralService.get_commission_history(user_id, limit)
    return {"history": history}


@router.get("/list")
async def get_referrals_list(user_id: str = Depends(get_current_user)):
    """Get list of users I referred (alias of my-referrals)"""
    referrals = await ReferralService.get_referrals(user_id)
    return {"referrals": referrals}


@router.get("/indirect-list")
async def get_indirect_referrals(user_id: str = Depends(get_current_user)):
    """
    Get referrals of user's referrals (tier 2 / indirect).
    
    SPEC COMPLIANCE: Indirect referrals list visible ONLY for pool owners (referrer role).
    Per spec section 9: "indirect referrals list visible ONLY for pool owners (referrer role)"
    """
    # Get user to check role
    user = await ReferralService._db.users.find_one({"id": user_id}, {"_id": 0, "role": 1, "roles": 1, "tags": 1})
    
    # Check if user has referrer role/tag (is a pool owner)
    has_referrer_role = False
    if user:
        # Check various ways the referrer status might be stored
        if user.get("role") == "referrer":
            has_referrer_role = True
        elif "referrer" in user.get("roles", []):
            has_referrer_role = True
        elif "referrer" in user.get("tags", []):
            has_referrer_role = True
    
    if not has_referrer_role:
        return {
            "referrals": [],
            "indirect_referrals": [],
            "can_view": False,
            "message": "Indirect referrals are only visible to pool owners (users with referrer role)."
        }
    
    # Get direct referrals first
    direct = await ReferralService.get_referrals(user_id)
    direct_ids = [r.get("id") for r in direct if r.get("id")]
    
    # Get indirect referrals (referrals of direct referrals)
    if not direct_ids:
        return {
            "referrals": [], 
            "indirect_referrals": [],
            "can_view": True
        }
    
    indirect = await ReferralService._db.users.find(
        {"referred_by": {"$in": direct_ids}},
        {"_id": 0, "id": 1, "username": 1, "email": 1, "referred_by": 1, "created_at": 1}
    ).to_list(100)
    
    # Enrich with referrer username
    for ref in indirect:
        referrer = await ReferralService._db.users.find_one(
            {"id": ref.get("referred_by")}, 
            {"_id": 0, "username": 1}
        )
        if referrer:
            ref["referred_by_username"] = referrer.get("username")
    
    return {
        "referrals": indirect, 
        "indirect_referrals": indirect,
        "can_view": True
    }


# Admin endpoints
@admin_referral_router.get("/analytics")
async def get_referral_analytics(_: str = Depends(require_admin_bearer)):
    """Get platform-wide referral analytics"""
    # Get total referral stats
    total_referrals = await ReferralService._db.users.count_documents({"referred_by": {"$ne": None}})
    total_commission = await ReferralService._db.transactions.aggregate([
        {"$match": {"type": "referral_commission"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
    ]).to_list(1)
    
    pending_commission = await ReferralService._db.wallets.aggregate([
        {"$group": {"_id": None, "total": {"$sum": "$locked_commission"}}}
    ]).to_list(1)
    
    # Top referrers
    top_referrers = await ReferralService._db.users.find(
        {"referral_count": {"$gt": 0}},
        {"_id": 0, "id": 1, "username": 1, "referral_count": 1, "tier": 1}
    ).sort("referral_count", -1).limit(10).to_list(10)
    
    return {
        "total_referrals": total_referrals,
        "total_commission_paid": total_commission[0]["total"] if total_commission else 0,
        "pending_commission": pending_commission[0]["total"] if pending_commission else 0,
        "top_referrers": top_referrers
    }
