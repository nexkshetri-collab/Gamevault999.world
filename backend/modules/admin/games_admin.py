"""
Admin Games - Game catalog management
Fully dynamic - admin can create, edit, and manage all games
No hardcoded game data - everything is configurable
"""
import uuid
import os
import base64
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from pydantic import BaseModel, Field
from shared.auth_deps import require_admin_bearer
from .settings import UpdateGameRulesRequest

games_admin_router = APIRouter(prefix="/api/admin/games", tags=["Admin Games"])

# Directory for game images
UPLOAD_DIR = "/app/frontend/public/uploads/games"
os.makedirs(UPLOAD_DIR, exist_ok=True)


class GamesAdminService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_games(cls) -> List[dict]:
        """Get all games from DB"""
        games = await cls._db.games.find({}, {"_id": 0}).to_list(100)
        return games
    
    @classmethod
    async def get_game(cls, game_id: str) -> Optional[dict]:
        return await cls._db.games.find_one({"id": game_id}, {"_id": 0})
    
    @classmethod
    async def create_game(cls, data: dict) -> dict:
        """Create a new game with all configurable fields"""
        is_enabled = data.get("is_enabled", True)
        game = {
            "id": data.get("id") or str(uuid.uuid4()),
            "name": data["name"],
            "code": data.get("code") or data["name"].lower().replace(" ", "_"),
            "description": data.get("description", ""),
            "image_url": data.get("image_url", ""),
            "image": data.get("image_url", ""),  # Alias for client compatibility
            "category": data.get("category", "Gaming"),
            # Provider linking
            "provider_id": data.get("provider_id"),
            "provider_code": data.get("provider_code"),
            "provider": data.get("provider_code"),  # Alias for client compatibility
            "provider_game_id": data.get("provider_game_id"),
            # Bonus settings
            "first_time_bonus": data.get("first_time_bonus", 0),
            "regular_bonus": data.get("regular_bonus", 0),
            # Limits
            "min_load": data.get("min_load", 10),
            "max_load": data.get("max_load", 1000),
            "min_redeem": data.get("min_redeem", 10),
            "max_redeem": data.get("max_redeem", 10000),
            # Multiplier rules
            "min_multiplier": data.get("min_multiplier", 3),
            "max_multiplier": data.get("max_multiplier", 10),
            # Status - set both fields for compatibility
            "is_enabled": is_enabled,
            "enabled": is_enabled,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.games.insert_one(game)
        game.pop("_id", None)
        return game
    
    @classmethod
    async def update_game(cls, game_id: str, updates: dict) -> bool:
        """Update game with any fields"""
        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        # Sync enabled/is_enabled fields for compatibility
        if "is_enabled" in updates:
            updates["enabled"] = updates["is_enabled"]
        elif "enabled" in updates:
            updates["is_enabled"] = updates["enabled"]
        # Sync provider/provider_code
        if "provider_code" in updates:
            updates["provider"] = updates["provider_code"]
        # Sync image fields
        if "image_url" in updates:
            updates["image"] = updates["image_url"]
        result = await cls._db.games.update_one(
            {"id": game_id},
            {"$set": updates}
        )
        return result.modified_count > 0
    
    @classmethod
    async def delete_game(cls, game_id: str) -> bool:
        result = await cls._db.games.delete_one({"id": game_id})
        return result.deleted_count > 0
    
    @classmethod
    async def link_to_provider(cls, game_id: str, provider_code: str, provider_game_id: str) -> bool:
        """Link a game to a provider"""
        # Get provider details
        provider = await cls._db.game_providers.find_one({"code": provider_code}, {"_id": 0})
        
        result = await cls._db.games.update_one(
            {"id": game_id},
            {"$set": {
                "provider_code": provider_code,
                "provider_id": provider.get("id") if provider else None,
                "provider_game_id": provider_game_id,
                "is_linked": True,
                "updated_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        return result.modified_count > 0


# ========================================
# Request Models - All fields configurable
# ========================================

class CreateGameRequest(BaseModel):
    """Create game with all configurable fields"""
    name: str = Field(..., description="Game display name")
    code: Optional[str] = Field(None, description="Unique game code")
    description: Optional[str] = Field("", description="Game description")
    image_url: Optional[str] = Field("", description="Game image URL")
    category: Optional[str] = Field("Gaming", description="Game category")
    # Provider linking
    provider_code: Optional[str] = Field(None, description="Provider code to link")
    provider_game_id: Optional[str] = Field(None, description="Game ID at provider")
    # Bonus settings
    first_time_bonus: Optional[float] = Field(0, description="First-time load bonus %")
    regular_bonus: Optional[float] = Field(0, description="Regular load bonus %")
    # Limits
    min_load: Optional[float] = Field(10, description="Minimum load amount")
    max_load: Optional[float] = Field(1000, description="Maximum load amount")
    min_redeem: Optional[float] = Field(10, description="Minimum redeem amount")
    max_redeem: Optional[float] = Field(10000, description="Maximum redeem amount")
    # Multiplier rules
    min_multiplier: Optional[float] = Field(3, description="Minimum withdraw multiplier")
    max_multiplier: Optional[float] = Field(10, description="Maximum payable multiplier")
    # Status
    is_enabled: Optional[bool] = Field(True, description="Whether game is active")


class UpdateGameRequest(BaseModel):
    """Update game - all fields optional"""
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None
    category: Optional[str] = None
    provider_code: Optional[str] = None
    provider_game_id: Optional[str] = None
    first_time_bonus: Optional[float] = None
    regular_bonus: Optional[float] = None
    min_load: Optional[float] = None
    max_load: Optional[float] = None
    min_redeem: Optional[float] = None
    max_redeem: Optional[float] = None
    min_multiplier: Optional[float] = None
    max_multiplier: Optional[float] = None
    is_enabled: Optional[bool] = None


class LinkProviderRequest(BaseModel):
    """Link game to provider"""
    provider_code: str = Field(..., description="Provider code")
    provider_game_id: str = Field(..., description="Game ID at provider")


@games_admin_router.get("")
async def list_games(_: str = Depends(require_admin_bearer)):
    """Get all games"""
    games = await GamesAdminService.get_games()
    return {"games": games, "count": len(games)}


@games_admin_router.get("/{game_id}")
async def get_game(game_id: str, _: str = Depends(require_admin_bearer)):
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    return game


@games_admin_router.post("")
async def create_game(request: CreateGameRequest, _: str = Depends(require_admin_bearer)):
    game = await GamesAdminService.create_game(request.dict())
    return game


@games_admin_router.patch("/{game_id}")
async def update_game(game_id: str, request: UpdateGameRequest, _: str = Depends(require_admin_bearer)):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    success = await GamesAdminService.update_game(game_id, updates)
    return {"success": success}


@games_admin_router.delete("/{game_id}")
async def delete_game(game_id: str, _: str = Depends(require_admin_bearer)):
    success = await GamesAdminService.delete_game(game_id)
    return {"success": success}


@games_admin_router.post("/{game_id}/link-provider")
async def link_game_to_provider(
    game_id: str, 
    request: LinkProviderRequest,
    _: str = Depends(require_admin_bearer)
):
    """Link a game to a provider with specific game ID"""
    success = await GamesAdminService.link_to_provider(
        game_id, 
        request.provider_code, 
        request.provider_game_id
    )
    if not success:
        raise HTTPException(400, "Failed to link game to provider")
    return {"success": True, "message": f"Game linked to provider {request.provider_code}"}


class ToggleStatusRequest(BaseModel):
    enabled: bool


@games_admin_router.post("/{game_id}/toggle-status")
async def toggle_game_status(
    game_id: str,
    request: ToggleStatusRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Toggle game enabled/disabled status"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    success = await GamesAdminService.update_game(game_id, {"enabled": request.enabled})
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "game_status_toggle", "game", game_id, 
        {"enabled": request.enabled, "previous": game.get("enabled")}
    )
    
    return {"ok": True, "data": {"game_id": game_id, "enabled": request.enabled}}



# ========================================
# Phase 9: Tier-4 Game Bonus & Link Endpoints
# ========================================

class UpdateBonusRequest(BaseModel):
    first_time_bonus: Optional[int] = None
    regular_bonus: Optional[int] = None


class LinkProviderRequest(BaseModel):
    provider_code: str
    provider_game_id: Optional[str] = None


@games_admin_router.get("/{game_id}/bonus")
async def get_game_bonus(game_id: str, _: str = Depends(require_admin_bearer)):
    """Get bonus config for a game"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    return {
        "game_id": game_id,
        "first_time_bonus": game.get("first_time_bonus", 100),
        "regular_bonus": game.get("regular_bonus", 20)
    }


@games_admin_router.put("/{game_id}/bonus")
async def update_game_bonus(
    game_id: str,
    request: UpdateBonusRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update bonus config for a game"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    
    success = await GamesAdminService.update_game(game_id, updates)
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "game_bonus_update", "game", game_id, updates
    ))["id"]
    
    return {"ok": True, "data": {"game_id": game_id, **updates}, "audit_id": audit_id}


@games_admin_router.post("/{game_id}/link")
async def link_game(
    game_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Create shareable link for a game"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    import secrets
    link_code = secrets.token_urlsafe(8)
    link_url = f"/play/{game_id}?ref={link_code}"
    
    # Store link
    await GamesAdminService._db.game_links.insert_one({
        "game_id": game_id,
        "code": link_code,
        "created_by": admin_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return {"ok": True, "data": {"game_id": game_id, "link": link_url, "code": link_code}}


@games_admin_router.put("/{game_id}/rules")
async def update_game_rules(
    game_id: str,
    request: UpdateGameRulesRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update per-game rules/limits override"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    
    success = await GamesAdminService.update_game(game_id, updates)
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "game_rules_update", "game", game_id, updates
    )
    
    return {"ok": True, "data": {"game_id": game_id, **updates}}


@games_admin_router.get("/{game_id}/rules")
async def get_game_rules(game_id: str, _: str = Depends(require_admin_bearer)):
    """Get per-game rules/limits"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    return {
        "game_id": game_id,
        "min_load": game.get("min_load"),
        "max_load": game.get("max_load"),
        "min_redeem": game.get("min_redeem"),
        "max_redeem": game.get("max_redeem"),
        "min_withdraw_multiplier": game.get("min_withdraw_multiplier"),
        "max_payable_multiplier": game.get("max_payable_multiplier"),
        "first_time_bonus": game.get("first_time_bonus"),
        "regular_bonus": game.get("regular_bonus"),
    }



# ========================================
# Image Upload Endpoint
# ========================================

@games_admin_router.post("/{game_id}/upload-image")
async def upload_game_image(
    game_id: str,
    file: UploadFile = File(...),
    admin_id: str = Depends(require_admin_bearer)
):
    """Upload game image file"""
    game = await GamesAdminService.get_game(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/gif", "image/webp"]
    if file.content_type not in allowed_types:
        raise HTTPException(400, f"Invalid file type. Allowed: {', '.join(allowed_types)}")
    
    # Generate unique filename
    ext = file.filename.split('.')[-1] if '.' in file.filename else 'png'
    filename = f"{game_id}.{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    
    # Save file
    contents = await file.read()
    with open(filepath, "wb") as f:
        f.write(contents)
    
    # Update game with image URL
    image_url = f"/uploads/games/{filename}"
    await GamesAdminService.update_game(game_id, {"image_url": image_url})
    
    return {"ok": True, "data": {"game_id": game_id, "image_url": image_url}}


@games_admin_router.post("/upload-image")
async def upload_new_game_image(
    file: UploadFile = File(...),
    admin_id: str = Depends(require_admin_bearer)
):
    """Upload image for new game (before creation)"""
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/gif", "image/webp"]
    if file.content_type not in allowed_types:
        raise HTTPException(400, f"Invalid file type. Allowed: {', '.join(allowed_types)}")
    
    # Generate unique filename
    file_id = str(uuid.uuid4())[:8]
    ext = file.filename.split('.')[-1] if '.' in file.filename else 'png'
    filename = f"temp_{file_id}.{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    
    # Save file
    contents = await file.read()
    with open(filepath, "wb") as f:
        f.write(contents)
    
    image_url = f"/uploads/games/{filename}"
    return {"ok": True, "data": {"image_url": image_url, "filename": filename}}


# ========================================
# Sync Games from Defaults
# ========================================

@games_admin_router.post("/sync-defaults")
async def sync_games_from_defaults(admin_id: str = Depends(require_admin_bearer)):
    """Populate games collection from DEFAULT_GAMES if empty or force sync"""
    from modules.games.service import DEFAULT_GAMES
    
    # Check existing games
    existing = await GamesAdminService._db.games.count_documents({})
    
    synced = 0
    for game in DEFAULT_GAMES:
        # Check if game already exists
        exists = await GamesAdminService._db.games.find_one({"id": game["id"]})
        if not exists:
            # Create game with proper fields
            new_game = {
                **game,
                "enabled": game.get("enabled", True),
                "is_enabled": game.get("enabled", True),
                "image": game.get("image", ""),
                "image_url": game.get("image", ""),
                "provider": game.get("provider", ""),
                "provider_code": game.get("provider", ""),
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await GamesAdminService._db.games.insert_one(new_game)
            synced += 1
    
    return {
        "ok": True,
        "data": {
            "synced": synced,
            "existing": existing,
            "total": existing + synced
        }
    }

