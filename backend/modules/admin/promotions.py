"""
Admin Promotions - Promotion management
Phase 10: Added RBAC permissions and rate limiting
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer
from shared.rbac import require_admin_permission
from shared.rate_limiter import require_rate_limit

promotions_router = APIRouter(prefix="/api/admin/promotions", tags=["Admin Promotions"])


class PromotionsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_promotions(cls) -> List[dict]:
        return await cls._db.promotions.find({}, {"_id": 0}).to_list(50)
    
    @classmethod
    async def create_promotion(cls, data: dict) -> dict:
        promo = {
            "id": str(uuid.uuid4()),
            **data,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.promotions.insert_one(promo)
        # Remove MongoDB's _id before returning
        promo.pop("_id", None)
        return promo
    
    @classmethod
    async def update_promotion(cls, promo_id: str, updates: dict) -> bool:
        result = await cls._db.promotions.update_one({"id": promo_id}, {"$set": updates})
        return result.modified_count > 0
    
    @classmethod
    async def delete_promotion(cls, promo_id: str) -> bool:
        result = await cls._db.promotions.delete_one({"id": promo_id})
        return result.deleted_count > 0


class CreatePromotionRequest(BaseModel):
    title: Optional[str] = None
    name: Optional[str] = None  # alias for title
    description: Optional[str] = ""
    code: Optional[str] = None  # Promo code for redemption
    type: Optional[str] = "bonus"  # cash, bonus, deposit_bonus
    bonus_percent: Optional[float] = 0
    value: Optional[float] = None  # alias for bonus_percent
    value_type: Optional[str] = "percent"
    bonus_amount: float = 0  # Direct bonus amount
    min_amount: float = 0
    max_bonus: float = 0
    max_per_user: Optional[int] = 1  # Max redemptions per user
    max_uses: Optional[int] = None  # Global max redemptions
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    enabled: Optional[bool] = True
    active: Optional[bool] = None  # alias for enabled
    is_active: Optional[bool] = None  # alias for enabled
    config: Optional[dict] = None


@promotions_router.get("")
async def list_promotions(_: str = Depends(require_admin_bearer)):
    promos = await PromotionsService.get_promotions()
    return {"promotions": promos}


# Promotion rules endpoints - MUST be before /{promo_id} to avoid path conflict
@promotions_router.get("/rules")
async def get_promotion_rules(_: str = Depends(require_admin_bearer)):
    """Get promotion rules configuration"""
    rules = await PromotionsService._db.promotion_rules.find_one({}, {"_id": 0})
    return rules or {
        "max_active_promos": 10,
        "default_bonus_percent": 10,
        "max_bonus_amount": 500,
        "min_deposit_for_bonus": 50,
        "wagering_requirement": 5,
        "promo_code_expiry_days": 30
    }


class UpdatePromotionRulesRequest(BaseModel):
    max_active_promos: Optional[int] = None
    default_bonus_percent: Optional[float] = None
    max_bonus_amount: Optional[float] = None
    min_deposit_for_bonus: Optional[float] = None
    wagering_requirement: Optional[float] = None
    promo_code_expiry_days: Optional[int] = None


@promotions_router.put("/rules")
async def update_promotion_rules(
    request: UpdatePromotionRulesRequest,
    _: str = Depends(require_admin_bearer)
):
    """Update promotion rules configuration"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    await PromotionsService._db.promotion_rules.update_one({}, {"$set": updates}, upsert=True)
    return await get_promotion_rules(_)


@promotions_router.post("")
async def create_promotion(request: CreatePromotionRequest, _: str = Depends(require_admin_bearer)):
    data = request.dict()
    
    # Handle field aliases
    if data.get('name') and not data.get('title'):
        data['title'] = data['name']
    if data.get('value') and not data.get('bonus_percent'):
        data['bonus_percent'] = data['value']
    if data.get('active') is not None and data.get('enabled') is None:
        data['enabled'] = data['active']
    if data.get('is_active') is not None and data.get('enabled') is None:
        data['enabled'] = data['is_active']
    
    # Add is_active for consistency
    data['is_active'] = data.get('enabled', True)
    
    # Clean up - use title as name for storage consistency
    if data.get('title'):
        data['name'] = data['title']
    
    # Remove None values
    clean_data = {k: v for k, v in data.items() if v is not None}
    
    promo = await PromotionsService.create_promotion(clean_data)
    return promo


@promotions_router.patch("/{promo_id}")
async def update_promotion(promo_id: str, request: dict, _: str = Depends(require_admin_bearer)):
    success = await PromotionsService.update_promotion(promo_id, request)
    return {"success": success}


@promotions_router.delete("/{promo_id}")
async def delete_promotion(promo_id: str, _: str = Depends(require_admin_bearer)):
    success = await PromotionsService.delete_promotion(promo_id)
    return {"success": success}


# ========================================
# Phase 9: Tier-4 Promotion Endpoints
# ========================================

@promotions_router.get("/{promo_id}")
async def get_promotion(promo_id: str, _: str = Depends(require_admin_bearer)):
    """Get a single promotion by ID"""
    promo = await PromotionsService._db.promotions.find_one({"id": promo_id}, {"_id": 0})
    if not promo:
        from shared.exceptions import NotFoundException
        raise NotFoundException("Promotion not found")
    return promo


class UpdateStatusRequest(BaseModel):
    enabled: bool


@promotions_router.post("/{promo_id}/status")
async def update_promotion_status(
    promo_id: str,
    request: UpdateStatusRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Toggle promotion enabled/disabled status"""
    success = await PromotionsService.update_promotion(promo_id, {"enabled": request.enabled})
    
    if not success:
        from shared.exceptions import NotFoundException
        raise NotFoundException("Promotion not found")
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "promotion_status_change", "promotion", promo_id, {"enabled": request.enabled}
    ))["id"]
    
    return {"ok": True, "data": {"promo_id": promo_id, "enabled": request.enabled}, "audit_id": audit_id}


class NotifyRequest(BaseModel):
    message: Optional[str] = None
    target: str = "all"  # "all", "active_users", "new_users"


@promotions_router.post("/{promo_id}/notify")
async def notify_promotion(
    promo_id: str,
    request: NotifyRequest,
    admin_id: str = Depends(require_admin_permission("promotions:notify")),
    _rate: str = Depends(require_rate_limit("promotions:notify"))
):
    """
    Send notification about a promotion.
    Phase 10: Protected by promotions:notify permission and rate limited.
    """
    promo = await PromotionsService._db.promotions.find_one({"id": promo_id}, {"_id": 0})
    if not promo:
        from shared.exceptions import NotFoundException
        raise NotFoundException("Promotion not found")
    
    # Would integrate with notification service
    notification_id = str(uuid.uuid4())
    
    await PromotionsService._db.notifications.insert_one({
        "id": notification_id,
        "type": "promotion",
        "promo_id": promo_id,
        "message": request.message or promo.get("title"),
        "target": request.target,
        "created_by": admin_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "promotion_notify", "promotion", promo_id, {"target": request.target}
    ))["id"]
    
    return {"ok": True, "data": {"notification_id": notification_id, "target": request.target}, "audit_id": audit_id}


