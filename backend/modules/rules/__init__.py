"""
Rules Module - Game rules configuration
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from shared.auth_deps import require_admin_bearer

router = APIRouter(prefix="/api/rules", tags=["Rules"])


class RulesService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_rules(cls) -> dict:
        """Get game rules with field mapping"""
        rules = await cls._db.settings.find_one({"type": "game_rules"}, {"_id": 0})
        if not rules:
            rules = {
                "min_load": 10,
                "max_load": 1000,
                "min_multiplier": 1,
                "max_multiplier": 10
            }
        
        # Map to UI expected fields
        return {
            "min_game_load": rules.get("min_load", rules.get("min_game_load", 10)),
            "max_game_load": rules.get("max_load", rules.get("max_game_load", 1000)),
            "min_withdraw_multiplier": rules.get("min_multiplier", rules.get("min_withdraw_multiplier", 1)),
            "max_payable_multiplier": rules.get("max_multiplier", rules.get("max_payable_multiplier", 10)),
            # Include original fields too
            "min_load": rules.get("min_load", 10),
            "max_load": rules.get("max_load", 1000),
            "min_multiplier": rules.get("min_multiplier", 1),
            "max_multiplier": rules.get("max_multiplier", 10),
        }
    
    @classmethod
    async def update_rules(cls, updates: dict) -> dict:
        """Update game rules with field mapping"""
        # Map UI fields to storage fields
        mapped = {}
        if "min_game_load" in updates:
            mapped["min_load"] = updates["min_game_load"]
        if "max_game_load" in updates:
            mapped["max_load"] = updates["max_game_load"]
        if "min_withdraw_multiplier" in updates:
            mapped["min_multiplier"] = updates["min_withdraw_multiplier"]
        if "max_payable_multiplier" in updates:
            mapped["max_multiplier"] = updates["max_payable_multiplier"]
        
        # Also accept direct field names
        for key in ["min_load", "max_load", "min_multiplier", "max_multiplier"]:
            if key in updates:
                mapped[key] = updates[key]
        
        await cls._db.settings.update_one(
            {"type": "game_rules"},
            {"$set": {**mapped, "type": "game_rules"}},
            upsert=True
        )
        return await cls.get_rules()


class UpdateRulesRequest(BaseModel):
    min_game_load: Optional[float] = None
    max_game_load: Optional[float] = None
    min_withdraw_multiplier: Optional[float] = None
    max_payable_multiplier: Optional[float] = None
    min_load: Optional[float] = None
    max_load: Optional[float] = None
    min_multiplier: Optional[float] = None
    max_multiplier: Optional[float] = None


@router.get("")
async def get_rules(_: str = Depends(require_admin_bearer)):
    """Get game rules configuration"""
    return await RulesService.get_rules()


@router.put("")
async def update_rules(
    request: UpdateRulesRequest,
    _: str = Depends(require_admin_bearer)
):
    """Update game rules configuration"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        return await RulesService.get_rules()
    return await RulesService.update_rules(updates)


def init(db):
    """Initialize rules module"""
    RulesService.set_db(db)
    return [router]
