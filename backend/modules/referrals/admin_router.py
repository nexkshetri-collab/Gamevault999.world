"""
Admin Referrals Router - /api/admin/referrals/* endpoints

Features:
- Tier management (view, seed defaults)
- Commission lock/unlock operations
- Custom commission rates
- Two-layer commission analytics
"""
from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import Optional, List
from .service import ReferralService
from shared.auth_deps import require_admin_bearer
from shared.idempotency import get_idempotency_key, check_idempotency, save_idempotency

admin_router = APIRouter(prefix="/api/admin/referrals", tags=["Admin Referrals"])


class SetCommissionRequest(BaseModel):
    user_id: str
    percent: float


class UpdateTierRequest(BaseModel):
    name: str
    min_referrals: int
    l1_commission_percent: float
    l2_commission_percent: float


@admin_router.get("/tiers")
async def get_tiers(_: str = Depends(require_admin_bearer)):
    """Get referral tiers with L1 and L2 commission rates"""
    tiers = await ReferralService.get_tiers()
    return {"tiers": tiers}


@admin_router.post("/tiers/seed-defaults")
async def seed_default_tiers(
    request: Request,
    admin=Depends(require_admin_bearer),
    idempotency_key: str | None = Depends(get_idempotency_key),
):
    """Seed default referral tiers (idempotent).

    Idempotency is required because re-seeding can duplicate tier rows and affect downstream money math.
    """
    if not idempotency_key:
        raise HTTPException(status_code=400, detail="X-Idempotency-Key header is required")

    route = "referrals:seed-default-tiers"
    cached = await check_idempotency(idempotency_key, admin["admin_id"], route)
    if cached is not None:
        return cached

    result = await ReferralService.seed_default_tiers()
    response = {"success": True, "result": result}
    await save_idempotency(idempotency_key, admin["admin_id"], route, response)
    return response
