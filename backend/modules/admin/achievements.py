"""
Achievements - User achievements and admin management
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from bson import ObjectId

from database import get_db
from shared.auth_deps import get_current_user, require_admin_bearer

from modules.wallet.service import WalletService
from modules.wallet.atomic_service import AtomicWalletService
achievements_router = APIRouter(prefix="/api/admin/achievements", tags=["Admin Achievements"])
client_achievements_router = APIRouter(prefix="/api/achievements", tags=["Achievements"])


class AchievementsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_all_achievements(cls) -> List[dict]:
        return await cls._db.achievements.find({}, {"_id": 0}).to_list(50)
    
    @classmethod
    async def get_user_achievements(cls, user_id: str) -> List[dict]:
        user_achievements = await cls._db.user_achievements.find(
            {"user_id": user_id}, {"_id": 0}
        ).to_list(50)
        
        # Get achievement details
        all_achievements = await cls.get_all_achievements()
        achievement_map = {a["id"]: a for a in all_achievements}
        
        result = []
        for ua in user_achievements:
            ach = achievement_map.get(ua.get("achievement_id"), {})
            result.append({**ach, **ua, "earned": True})
        
        # Add unearned achievements
        earned_ids = {ua.get("achievement_id") for ua in user_achievements}
        for ach in all_achievements:
            if ach["id"] not in earned_ids:
                result.append({**ach, "earned": False})
        
        return result
    
    @classmethod
    async def create_achievement(cls, data: dict) -> dict:
        achievement = {
            "id": str(uuid.uuid4()),
            **data,
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.achievements.insert_one(achievement)
        achievement.pop("_id", None)
        return achievement
    
    @classmethod
    async def update_achievement(cls, achievement_id: str, updates: dict) -> Optional[dict]:
        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        await cls._db.achievements.update_one({"id": achievement_id}, {"$set": updates})
        return await cls._db.achievements.find_one({"id": achievement_id}, {"_id": 0})

    @classmethod
    async def delete_achievement(cls, achievement_id: str) -> bool:
        res = await cls._db.achievements.delete_one({"id": achievement_id})
        # also remove earned entries
        await cls._db.user_achievements.delete_many({"achievement_id": achievement_id})
        return res.deleted_count > 0

    @classmethod
    async def toggle_achievement(cls, achievement_id: str, is_active: Optional[bool] = None) -> Optional[dict]:
        ach = await cls._db.achievements.find_one({"id": achievement_id}, {"_id": 0})
        if not ach:
            return None
        current = ach.get("is_active", True)
        new_val = (not current) if is_active is None else bool(is_active)
        return await cls.update_achievement(achievement_id, {"is_active": new_val})

    @classmethod
    async def get_stats_overview(cls) -> dict:
        total = await cls._db.achievements.count_documents({})
        active = await cls._db.achievements.count_documents({"$or": [{"is_active": True}, {"is_active": {"$exists": False}}]})
        awarded = await cls._db.user_achievements.count_documents({})
        # category breakdown
        pipeline = [
            {"$group": {"_id": "$category", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}}
        ]
        cats = await cls._db.achievements.aggregate(pipeline).to_list(100)
        return {
            "total": total,
            "active": active,
            "inactive": max(total - active, 0),
            "awarded_total": awarded,
            "by_category": [{"category": c["_id"] or "general", "count": c["count"]} for c in cats],
        }
    
    @classmethod
    async def grant_achievement(cls, user_id: str, achievement_id: str) -> dict:
        # Check if already earned
        existing = await cls._db.user_achievements.find_one({
            "user_id": user_id, "achievement_id": achievement_id
        })
        if existing:
            return {"success": False, "message": "Already earned"}
        
        entry = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "achievement_id": achievement_id,
            "earned_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.user_achievements.insert_one(entry)
        entry.pop("_id", None)
        return {"success": True, "entry": entry}

    @classmethod
    async def claim_achievement(cls, user_id: str, achievement_id: str) -> dict:
        """Claim an earned achievement and apply rewards"""
        # Check if earned
        user_ach = await cls._db.user_achievements.find_one({
            "user_id": user_id, "achievement_id": achievement_id
        })
        if not user_ach:
            return {"success": False, "message": "Achievement not earned yet"}
        
        # Check if already claimed (idempotent)
        if user_ach.get("claimed_at"):
            return {
                "success": True,
                "claimed_at": user_ach["claimed_at"],
                "reward_applied": False,
                "message": "Already claimed"
            }
        
        # Get achievement details for reward
        achievement = await cls._db.achievements.find_one({"id": achievement_id}, {"_id": 0})
        reward_applied = False
        reward_amount = 0
        
        if achievement:
            reward_type = achievement.get("reward_type")
            reward_amount = float(achievement.get("reward_amount", 0) or achievement.get("points", 0))
            
            if reward_type in ["cash", "balance"] and reward_amount > 0:
                # Add to wallet cash balance
                await AtomicWalletService.adjust_admin(
                    user_id,
                    delta_balance=float(reward_amount),
                    admin_id=str(current_user.get("id")) if current_user else None,
                    reason=f"achievement_reward:{achievement_id}",
                    idempotency_key=f"achievement_reward:{user_id}:{achievement_id}",
                    reference_id=achievement_id,
                )
                # Create transaction log
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "achievement_reward",
                    "amount": reward_amount,
                    "description": f"Achievement reward: {achievement.get('title', achievement_id)}",
                    "achievement_id": achievement_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                reward_applied = True
            elif reward_type == "bonus" and reward_amount > 0:
                # Add to wallet bonus balance
                await AtomicWalletService.adjust_admin(
                    user_id,
                    delta_bonus=float(reward_amount),
                    admin_id=str(current_user.get("id")) if current_user else None,
                    reason=f"achievement_bonus:{achievement_id}",
                    idempotency_key=f"achievement_bonus:{user_id}:{achievement_id}",
                    reference_id=achievement_id,
                )
                # Create transaction log
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "achievement_bonus",
                    "amount": reward_amount,
                    "description": f"Achievement bonus: {achievement.get('title', achievement_id)}",
                    "achievement_id": achievement_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                reward_applied = True
            elif reward_type in ["play_credits", "credits"] and reward_amount > 0:
                # Add to play credits
                await AtomicWalletService.adjust_admin(
                    user_id,
                    delta_play_credits=float(reward_amount),
                    admin_id=str(current_user.get("id")) if current_user else None,
                    reason=f"achievement_credits:{achievement_id}",
                    idempotency_key=f"achievement_credits:{user_id}:{achievement_id}",
                    reference_id=achievement_id,
                )
                # Create transaction log
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "achievement_credits",
                    "amount": reward_amount,
                    "description": f"Achievement credits: {achievement.get('title', achievement_id)}",
                    "achievement_id": achievement_id,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                reward_applied = True
        
        # Mark as claimed
        claimed_at = datetime.now(timezone.utc).isoformat()
        await cls._db.user_achievements.update_one(
            {"user_id": user_id, "achievement_id": achievement_id},
            {"$set": {"claimed_at": claimed_at, "reward_applied": reward_applied, "reward_amount": reward_amount}}
        )
        
        return {
            "success": True,
            "claimed_at": claimed_at,
            "reward_applied": reward_applied,
            "reward_amount": reward_amount if reward_applied else 0
        }


class CreateAchievementRequest(BaseModel):
    title: Optional[str] = None
    name: Optional[str] = None  # alias for title
    description: str
    icon: str = "🏆"
    points: int = 0
    category: str = "general"
    reward_type: Optional[str] = None  # "cash", "bonus", or "play_credits"
    reward_amount: Optional[float] = None
    reward_value: Optional[float] = None  # alias for reward_amount
    reward: Optional[float] = None  # alias for reward_amount
    max_progress: Optional[int] = None  # progress target
    required_count: Optional[int] = None  # alias for max_progress
    type: Optional[str] = None  # achievement type/condition
    condition: Optional[str] = None  # alias for type
    is_active: Optional[bool] = True
    enabled: Optional[bool] = None  # alias for is_active
    order: Optional[int] = None


class GrantAchievementRequest(BaseModel):
    user_id: str
    achievement_id: str


class UpdateAchievementRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    points: Optional[int] = None
    category: Optional[str] = None
    is_active: Optional[bool] = None
    reward_type: Optional[str] = None  # "cash", "bonus", or "play_credits"
    reward_amount: Optional[float] = None


class ToggleAchievementRequest(BaseModel):
    is_active: Optional[bool] = None


# Admin routes
@achievements_router.get("")
async def list_achievements(_: str = Depends(require_admin_bearer)):
    achievements = await AchievementsService.get_all_achievements()
    return {"achievements": achievements}


@achievements_router.post("")
async def create_achievement(request: CreateAchievementRequest, _: str = Depends(require_admin_bearer)):
    data = request.dict()
    
    # Handle field aliases
    if data.get('name') and not data.get('title'):
        data['title'] = data['name']
    if data.get('reward_value') and not data.get('reward_amount'):
        data['reward_amount'] = data['reward_value']
    if data.get('reward') and not data.get('reward_amount'):
        data['reward_amount'] = data['reward']
    if data.get('required_count') and not data.get('max_progress'):
        data['max_progress'] = data['required_count']
    if data.get('condition') and not data.get('type'):
        data['type'] = data['condition']
    if data.get('enabled') is not None and data.get('is_active') is None:
        data['is_active'] = data['enabled']
    
    # Clean up - remove None values and alias fields
    clean_data = {k: v for k, v in data.items() if v is not None}
    
    achievement = await AchievementsService.create_achievement(clean_data)
    return achievement


@achievements_router.post("/grant")
async def grant_achievement(request: GrantAchievementRequest, _: str = Depends(require_admin_bearer)):
    result = await AchievementsService.grant_achievement(request.user_id, request.achievement_id)
    return result


@achievements_router.get("/stats/overview")
async def achievements_stats(_: str = Depends(require_admin_bearer)):
    return await AchievementsService.get_stats_overview()


@achievements_router.put("/{achievement_id}")
async def update_achievement(
    achievement_id: str,
    request: UpdateAchievementRequest,
    _: str = Depends(require_admin_bearer)
):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    updated = await AchievementsService.update_achievement(achievement_id, updates)
    if not updated:
        raise HTTPException(404, "Achievement not found")
    return updated


@achievements_router.delete("/{achievement_id}")
async def delete_achievement(achievement_id: str, _: str = Depends(require_admin_bearer)):
    ok = await AchievementsService.delete_achievement(achievement_id)
    if not ok:
        raise HTTPException(404, "Achievement not found")
    return {"success": True}


@achievements_router.post("/{achievement_id}/toggle")
async def toggle_achievement(
    achievement_id: str,
    request: ToggleAchievementRequest = None,
    _: str = Depends(require_admin_bearer)
):
    is_active = request.is_active if request else None
    updated = await AchievementsService.toggle_achievement(achievement_id, is_active)
    if not updated:
        raise HTTPException(404, "Achievement not found")
    return updated


# Client routes
@client_achievements_router.get("")
async def get_my_achievements(user_id: str = Depends(get_current_user)):
    achievements = await AchievementsService.get_user_achievements(user_id)
    return {"achievements": achievements}


@client_achievements_router.post("/{achievement_id}/claim")
async def claim_achievement(user_id: str, achievement_id: str):
    """Claim an achievement reward exactly-once (best-effort idempotent)."""
    db = get_db()
    AchievementsService.set_db(db)
    WalletService.set_db(db)

    # Validate achievement exists and is active
    achievement = await db.achievements.find_one({"id": achievement_id, "active": True})
    if not achievement:
        raise HTTPException(status_code=404, detail="Achievement not found")

    # First, atomically mark as claimed (prevents double-claim on retry)
    res = await db.users.update_one(
        {"_id": ObjectId(user_id), "claimed_achievements": {"$ne": achievement_id}},
        {"$addToSet": {"claimed_achievements": achievement_id}}
    )
    if res.modified_count == 0:
        return {"message": "Achievement already claimed"}

    reward_amount = float(achievement.get("reward_amount", 0) or 0)

    # If there is a monetary reward, credit wallet via canonical WalletService
    if reward_amount > 0:
        # Best-effort dedupe: if a transaction for this achievement already exists, don't credit again.
        existing_txn = await db.transactions.find_one({
            "user_id": user_id,
            "type": "achievement_reward",
            "achievement_id": achievement_id
        })
        if not existing_txn:
            await WalletService.add_balance(
                user_id=user_id,
                amount=reward_amount,
                transaction_type="achievement_reward",
                source="achievements",
                metadata={
                    "achievement_id": achievement_id,
                    "achievement_name": achievement.get("name")
                }
            )

    return {"message": "Achievement claimed successfully"}
