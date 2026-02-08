"""
Admin Settings - Platform configuration
"""
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

settings_router = APIRouter(prefix="/api/admin/settings", tags=["Admin Settings"])


class SettingsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_settings(cls) -> dict:
        settings = await cls._db.platform_settings.find_one({}, {"_id": 0})
        return settings or {
            "platform_name": "Neon Hub",
            "min_deposit": 10,
            "max_deposit": 10000,
            "min_withdrawal": 20,
            "max_withdrawal": 5000,
            "withdrawal_fee_percent": 0,
            "deposit_fee_percent": 0,
            "withdrawal_multiplier": 3,  # Legacy - not used for wallet withdraw
            # Game load settings
            "min_game_load": 10,
            "max_game_load": 5000,
            "game_load_fee_percent": 0,
            "max_game_balance": 5,  # Block load if balance > 5
            # Game redeem settings
            "min_game_redeem": 10,
            "max_game_redeem": 5000,
            "redeem_fee_percent": 5,
            "redeem_min_multiplier": 3,   # Min 3x of last load
            "redeem_max_multiplier": 10,  # Max 10x (void excess)
            "maintenance_mode": False
        }
    
    @classmethod
    async def update_settings(cls, updates: dict) -> dict:
        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        await cls._db.platform_settings.update_one(
            {},
            {"$set": updates},
            upsert=True
        )
        return await cls.get_settings()
    
    @classmethod
    async def get_game_rules(cls) -> dict:
        defaults = {
            "min_load": 10,
            "max_load": 1000,
            "min_multiplier": 3,
            "max_multiplier": 10,
            "redeem_fee_percent": 5,
            "max_balance": 5
        }
        rules = await cls._db.game_rules.find_one({}, {"_id": 0})
        if rules:
            defaults.update(rules)
        return defaults
    
    @classmethod
    async def update_game_rules(cls, updates: dict) -> dict:
        await cls._db.game_rules.update_one({}, {"$set": updates}, upsert=True)
        return await cls.get_game_rules()


class UpdateSettingsRequest(BaseModel):
    platform_name: Optional[str] = None
    min_deposit: Optional[float] = None
    max_deposit: Optional[float] = None
    min_withdrawal: Optional[float] = None
    max_withdrawal: Optional[float] = None
    withdrawal_fee_percent: Optional[float] = None
    deposit_fee_percent: Optional[float] = None
    withdrawal_multiplier: Optional[float] = None  # Turnover multiplier for game redeem
    # Daily limits
    daily_deposit_limit_count: Optional[int] = None
    daily_deposit_limit_total: Optional[float] = None
    daily_withdrawal_limit_count: Optional[int] = None
    daily_withdrawal_limit_total: Optional[float] = None
    # Fee clamps
    min_deposit_fee: Optional[float] = None
    max_deposit_fee: Optional[float] = None
    min_withdrawal_fee: Optional[float] = None
    max_withdrawal_fee: Optional[float] = None
    # Timezone
    timezone: Optional[str] = None
    # Game load settings
    min_game_load: Optional[float] = None
    max_game_load: Optional[float] = None
    game_load_fee_percent: Optional[float] = None
    max_game_balance: Optional[float] = None  # Block load if balance exceeds this
    # Game redeem settings
    min_game_redeem: Optional[float] = None
    max_game_redeem: Optional[float] = None
    redeem_fee_percent: Optional[float] = None
    redeem_min_multiplier: Optional[float] = None  # Min 3x of last load
    redeem_max_multiplier: Optional[float] = None  # Max 10x of last load (void excess)
    maintenance_mode: Optional[bool] = None


class UpdateGameRulesRequest(BaseModel):
    min_load: Optional[float] = None
    max_load: Optional[float] = None
    min_multiplier: Optional[float] = None
    max_multiplier: Optional[float] = None
    redeem_fee_percent: Optional[float] = None


@settings_router.get("")
async def get_settings(_: str = Depends(require_admin_bearer)):
    return await SettingsService.get_settings()


@settings_router.patch("")
async def update_settings(request: UpdateSettingsRequest, _: str = Depends(require_admin_bearer)):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    return await SettingsService.update_settings(updates)


@settings_router.get("/game-rules")
async def get_game_rules(_: str = Depends(require_admin_bearer)):
    return await SettingsService.get_game_rules()


@settings_router.patch("/game-rules")
async def update_game_rules(request: UpdateGameRulesRequest, _: str = Depends(require_admin_bearer)):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    return await SettingsService.update_game_rules(updates)


# Payment fees endpoint
@settings_router.get("/rules/payment-fees")
async def get_payment_fees(_: str = Depends(require_admin_bearer)):
    """Get payment fee configuration"""
    settings = await SettingsService.get_settings()
    return {
        "deposit_fee_percent": settings.get("deposit_fee_percent", 0),
        "withdrawal_fee_percent": settings.get("withdrawal_fee_percent", 0),
        "min_fee": settings.get("min_fee", 0),
        "max_fee": settings.get("max_fee", 100),
    }


class UpdatePaymentFeesRequest(BaseModel):
    deposit_fee_percent: Optional[float] = None
    withdrawal_fee_percent: Optional[float] = None
    min_fee: Optional[float] = None
    max_fee: Optional[float] = None


@settings_router.put("/rules/payment-fees")
async def update_payment_fees(
    request: UpdatePaymentFeesRequest,
    _: str = Depends(require_admin_bearer)
):
    """Update payment fee configuration"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    return await SettingsService.update_settings(updates)


# Alias endpoints for frontend compatibility
wallet_rules_router = APIRouter(prefix="/api/admin/wallet-rules", tags=["Admin Settings"])
games_rules_router = APIRouter(prefix="/api/games/rules", tags=["Game Rules"])


class WalletRulesRequest(BaseModel):
    min_deposit: Optional[float] = None
    max_deposit: Optional[float] = None
    min_withdrawal: Optional[float] = None
    max_withdrawal: Optional[float] = None
    withdrawal_fee_percent: Optional[float] = None
    max_daily_deposit_count: Optional[int] = None
    max_daily_deposit_total: Optional[float] = None
    max_daily_withdraw_count: Optional[int] = None
    max_daily_withdraw_total: Optional[float] = None
    max_game_balance_for_deposit: Optional[float] = None


@wallet_rules_router.get("")
async def get_wallet_rules(_: str = Depends(require_admin_bearer)):
    """Wallet rules - alias for settings"""
    settings = await SettingsService.get_settings()
    game_rules = await SettingsService.get_game_rules()
    return {
        "min_deposit": settings.get("min_deposit", 10),
        "max_deposit": settings.get("max_deposit", 10000),
        "min_withdrawal": settings.get("min_withdrawal", 20),
        "max_withdrawal": settings.get("max_withdrawal", 5000),
        "withdrawal_fee_percent": settings.get("withdrawal_fee_percent", 0),
        "max_daily_deposit_count": settings.get("max_daily_deposit_count", 10),
        "max_daily_deposit_total": settings.get("max_daily_deposit_total", 20000),
        "max_daily_withdraw_count": settings.get("max_daily_withdraw_count", 5),
        "max_daily_withdraw_total": settings.get("max_daily_withdraw_total", 10000),
        "max_game_balance_for_deposit": game_rules.get("max_balance", 5)
    }


@wallet_rules_router.patch("")
async def update_wallet_rules(request: UpdateSettingsRequest, _: str = Depends(require_admin_bearer)):
    """Update wallet rules (PATCH)"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    return await SettingsService.update_settings(updates)


@wallet_rules_router.put("")
async def put_wallet_rules(
    request: WalletRulesRequest = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update wallet rules (PUT) - WalletRulesPage.jsx uses this"""
    if request is None:
        # Return current settings if no body provided
        return await get_wallet_rules(admin_id)
    
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        # Return current settings if empty body
        return await get_wallet_rules(admin_id)
    
    # Handle max_game_balance_for_deposit separately - goes to game_rules
    if "max_game_balance_for_deposit" in updates:
        max_balance = updates.pop("max_game_balance_for_deposit")
        await SettingsService.update_game_rules({"max_balance": max_balance})
    
    # Update remaining wallet settings
    if updates:
        result = await SettingsService.update_settings(updates)
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "wallet_rules_update", "settings", "wallet_rules", request.dict()
    ))["id"]
    
    return {"ok": True, "data": await get_wallet_rules(admin_id), "audit_id": audit_id}


@games_rules_router.get("")
async def get_games_rules():
    """Public game rules endpoint"""
    return await SettingsService.get_game_rules()


# ========================================
# Phase 9: Tier-6 Settings & Webhooks Endpoints
# ========================================

@settings_router.get("/integrations")
async def get_integration_settings(_: str = Depends(require_admin_bearer)):
    """Get all integration settings"""
    settings = await SettingsService._db.integration_settings.find({}, {"_id": 0}).to_list(50)
    return {"items": settings, "total": len(settings), "has_more": False}


class UpdateTelegramSettingsRequest(BaseModel):
    bot_token: Optional[str] = None
    chat_id: Optional[str] = None
    enabled: bool = True


@settings_router.put("/integrations/telegram")
async def update_telegram_settings(
    request: UpdateTelegramSettingsRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update Telegram integration settings"""
    value = {"enabled": request.enabled}
    if request.bot_token:
        value["bot_token"] = request.bot_token
    if request.chat_id:
        value["chat_id"] = request.chat_id
    
    await SettingsService._db.integration_settings.update_one(
        {"key": "telegram"},
        {"$set": {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "telegram_settings_update", "settings", "telegram", {"enabled": request.enabled}
    ))["id"]
    
    return {"ok": True, "data": {"enabled": request.enabled}, "audit_id": audit_id}


@settings_router.post("/integrations/telegram/test")
async def test_telegram_settings(admin_id: str = Depends(require_admin_bearer)):
    """Test Telegram configuration"""
    try:
        from services.telegram_handler import send_telegram_message
        success = await send_telegram_message("🧪 Test from settings")
        return {"success": success, "message": "Test sent" if success else "Test failed"}
    except Exception as e:
        return {"success": False, "message": str(e)}


@settings_router.post("/integrations/telegram/send-test")
async def send_telegram_test_message(
    message: str = "Test message",
    admin_id: str = Depends(require_admin_bearer)
):
    """Send a custom test message via Telegram"""
    try:
        from services.telegram_handler import send_telegram_message
        success = await send_telegram_message(message)
        return {"success": success, "message": "Sent" if success else "Failed"}
    except Exception as e:
        return {"success": False, "message": str(e)}


class UpdateGameAutomationRequest(BaseModel):
    auto_load_enabled: bool = False
    auto_redeem_enabled: bool = False
    max_auto_load: Optional[float] = None
    max_auto_redeem: Optional[float] = None


@settings_router.put("/integrations/game-automation")
async def update_game_automation(
    request: UpdateGameAutomationRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update game automation settings"""
    await SettingsService._db.integration_settings.update_one(
        {"key": "game_automation"},
        {"$set": {"value": request.dict(), "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "game_automation_update", "settings", "game_automation", request.dict()
    ))["id"]
    
    return {"ok": True, "data": request.dict(), "audit_id": audit_id}


@settings_router.post("/integrations/game-automation/test")
async def test_game_automation(admin_id: str = Depends(require_admin_bearer)):
    """Test game automation configuration"""
    settings = await SettingsService._db.integration_settings.find_one({"key": "game_automation"})
    if not settings:
        return {"success": False, "message": "Game automation not configured"}
    return {"success": True, "message": "Configuration valid", "settings": settings.get("value")}


class UpdateChatwootSettingsRequest(BaseModel):
    api_url: Optional[str] = None
    api_token: Optional[str] = None
    inbox_id: Optional[str] = None
    enabled: bool = True


@settings_router.put("/integrations/chatwoot")
async def update_chatwoot_settings(
    request: UpdateChatwootSettingsRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update Chatwoot integration settings"""
    value = request.dict()
    
    await SettingsService._db.integration_settings.update_one(
        {"key": "chatwoot"},
        {"$set": {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "chatwoot_settings_update", "settings", "chatwoot", {"enabled": request.enabled}
    ))["id"]
    
    return {"ok": True, "data": {"enabled": request.enabled}, "audit_id": audit_id}


@settings_router.delete("/integrations/{key}")
async def delete_integration_setting(key: str, admin_id: str = Depends(require_admin_bearer)):
    """Delete an integration setting"""
    result = await SettingsService._db.integration_settings.delete_one({"key": key})
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "integration_deleted", "settings", key, {}
    ))["id"]
    
    return {"ok": True, "data": {"key": key, "deleted": result.deleted_count > 0}, "audit_id": audit_id}


# System settings endpoints
system_settings_router = APIRouter(prefix="/api/admin/system-settings", tags=["Admin System Settings"])


@system_settings_router.get("")
async def get_system_settings(_: str = Depends(require_admin_bearer)):
    """Get all system settings"""
    settings = await SettingsService._db.system_settings.find_one({}, {"_id": 0})
    return settings or {
        "maintenance_mode": False,
        "registration_enabled": True,
        "email_verification_required": False,
        "two_factor_required": False,
        "max_sessions_per_user": 5
    }


class UpdateSystemSettingsRequest(BaseModel):
    maintenance_mode: Optional[bool] = None
    registration_enabled: Optional[bool] = None
    email_verification_required: Optional[bool] = None
    two_factor_required: Optional[bool] = None
    max_sessions_per_user: Optional[int] = None


@system_settings_router.patch("")
async def update_system_settings(
    request: UpdateSystemSettingsRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update system settings"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        from fastapi import HTTPException
        raise HTTPException(400, "No updates provided")
    
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await SettingsService._db.system_settings.update_one({}, {"$set": updates}, upsert=True)
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "system_settings_update", "system", "settings", updates
    ))["id"]
    
    return {"ok": True, "data": updates, "audit_id": audit_id}


# Webhooks endpoints
webhooks_router = APIRouter(prefix="/api/admin/webhooks", tags=["Admin Webhooks"])


@webhooks_router.get("/telegram/status")
async def get_telegram_webhook_status(_: str = Depends(require_admin_bearer)):
    """Get Telegram webhook status"""
    setting = await SettingsService._db.integration_settings.find_one({"key": "telegram"})
    health = await SettingsService._db.integration_health.find_one({"key": "telegram"}) or {}
    
    return {
        "configured": bool(setting),
        "enabled": setting.get("value", {}).get("enabled", False) if setting else False,
        "last_received": health.get("last_webhook_received"),
        "webhook_count": health.get("webhook_count", 0)
    }


@webhooks_router.post("/telegram/test")
async def test_telegram_webhook(admin_id: str = Depends(require_admin_bearer)):
    """Test Telegram webhook"""
    # Would actually test webhook endpoint
    return {"success": True, "message": "Webhook test passed (mock)"}


@webhooks_router.get("/chatwoot/status")
async def get_chatwoot_webhook_status(_: str = Depends(require_admin_bearer)):
    """Get Chatwoot webhook status"""
    setting = await SettingsService._db.integration_settings.find_one({"key": "chatwoot"})
    health = await SettingsService._db.integration_health.find_one({"key": "chatwoot"}) or {}
    
    return {
        "configured": bool(setting),
        "enabled": setting.get("value", {}).get("enabled", False) if setting else False,
        "last_received": health.get("last_webhook_received"),
        "webhook_count": health.get("webhook_count", 0)
    }


@webhooks_router.post("/chatwoot/test")
async def test_chatwoot_webhook(admin_id: str = Depends(require_admin_bearer)):
    """Test Chatwoot webhook"""
    return {"success": True, "message": "Webhook test passed (mock)"}


# ========================================
# Rules endpoints for RulesPage.jsx compatibility
# ========================================

rules_compatibility_router = APIRouter(prefix="/api/admin/rules", tags=["Admin Rules"])


@rules_compatibility_router.get("/wallet")
async def get_rules_wallet(_: str = Depends(require_admin_bearer)):
    """Wallet rules for RulesPage - alias for wallet-rules"""
    settings = await SettingsService.get_settings()
    return {
        "min_deposit": settings.get("min_deposit", 10),
        "max_deposit": settings.get("max_deposit", 10000),
        "min_withdrawal": settings.get("min_withdrawal", 20),
        "max_withdrawal": settings.get("max_withdrawal", 5000),
        "withdrawal_fee_percent": settings.get("withdrawal_fee_percent", 0),
        "deposit_fee_percent": settings.get("deposit_fee_percent", 0),
    }


@rules_compatibility_router.put("/wallet")
async def update_rules_wallet(
    request: WalletRulesRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update wallet rules"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    result = await SettingsService.update_settings(updates)
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "rules_wallet_update", "rules", "wallet", updates
    ))["id"]
    
    return {"ok": True, "data": result, "audit_id": audit_id}


@rules_compatibility_router.get("/games")
async def get_rules_games(_: str = Depends(require_admin_bearer)):
    """Game rules for RulesPage"""
    rules = await SettingsService.get_game_rules()
    settings = await SettingsService.get_settings()
    return {
        "min_load": rules.get("min_load", settings.get("min_game_load", 10)),
        "max_load": rules.get("max_load", settings.get("max_game_load", 1000)),
        "min_multiplier": rules.get("min_multiplier", settings.get("redeem_min_multiplier", 3)),
        "max_multiplier": rules.get("max_multiplier", settings.get("redeem_max_multiplier", 10)),
        "redeem_fee_percent": rules.get("redeem_fee_percent", settings.get("redeem_fee_percent", 5)),
        "max_balance": rules.get("max_balance", settings.get("max_game_balance", 5)),
    }


@rules_compatibility_router.put("/games")
async def update_rules_games(
    request: UpdateGameRulesRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update game rules"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    result = await SettingsService.update_game_rules(updates)
    
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "rules_games_update", "rules", "games", updates
    ))["id"]
    
    return {"ok": True, "data": result, "audit_id": audit_id}
