"""
Admin Integrations - Telegram, Chatwoot, Email config
Phase 5: Enhanced health endpoints with last_error + last_success_at
"""
import os
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

integrations_router = APIRouter(prefix="/api/admin/integrations", tags=["Admin Integrations"])


class IntegrationsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_telegram_status(cls) -> dict:
        """Get Telegram integration status with health info"""
        setting = await cls._db.integration_settings.find_one({"key": "telegram"})
        health = await cls._db.integration_health.find_one({"key": "telegram"}) or {}
        
        bot_token = os.environ.get("TELEGRAM_BOT_TOKEN")
        chat_id = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID")
        
        # Check if configured via DB or env
        db_token = setting.get("value", {}).get("bot_token") if setting else None
        db_chat_id = setting.get("value", {}).get("chat_id") if setting else None
        
        configured = bool((db_token or bot_token) and (db_chat_id or chat_id))
        enabled = setting.get("value", {}).get("enabled", True) if setting else bool(bot_token)
        
        return {
            "configured": configured,
            "enabled": enabled,
            "bot_token_set": bool(db_token or bot_token),
            "chat_id_set": bool(db_chat_id or chat_id),
            "status": "active" if configured and enabled else ("disabled" if configured else "not_configured"),
            "last_success_at": health.get("last_success_at"),
            "last_error": health.get("last_error"),
            "last_error_at": health.get("last_error_at"),
            "test_count": health.get("test_count", 0),
            "message_count": health.get("message_count", 0)
        }
    
    @classmethod
    async def update_telegram_config(cls, bot_token: str = None, chat_id: str = None, 
                                      enabled: bool = True, admin_id: str = None):
        """Update Telegram config with audit logging"""
        value = {"enabled": enabled}
        if bot_token:
            value["bot_token"] = bot_token
        if chat_id:
            value["chat_id"] = chat_id
        
        await cls._db.integration_settings.update_one(
            {"key": "telegram"},
            {"$set": {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}},
            upsert=True
        )
        
        # Audit log
        if admin_id:
            from .permissions import PermissionsService
            await PermissionsService.log_action(
                admin_id, "integration.config_changed", "integration", "telegram",
                {"enabled": enabled, "token_updated": bool(bot_token), "chat_id_updated": bool(chat_id)}
            )
            
            # Publish activity event
            try:
                from .activity_stream import publish_activity
                await publish_activity(
                    "integration.config_changed", admin_id, "integration", "telegram",
                    {"enabled": enabled, "fields_updated": ["bot_token" if bot_token else None, "chat_id" if chat_id else None]}
                )
            except Exception:
                pass
        
        return await cls.get_telegram_status()
    
    @classmethod
    async def record_telegram_success(cls):
        """Record successful Telegram operation"""
        await cls._db.integration_health.update_one(
            {"key": "telegram"},
            {
                "$set": {"last_success_at": datetime.now(timezone.utc).isoformat(), "last_error": None},
                "$inc": {"message_count": 1}
            },
            upsert=True
        )
    
    @classmethod
    async def record_telegram_error(cls, error: str):
        """Record Telegram error"""
        await cls._db.integration_health.update_one(
            {"key": "telegram"},
            {"$set": {
                "last_error": error[:500],  # Truncate long errors
                "last_error_at": datetime.now(timezone.utc).isoformat()
            }},
            upsert=True
        )
    
    @classmethod
    async def record_telegram_test(cls, success: bool, error: str = None):
        """Record Telegram test result"""
        update = {"$inc": {"test_count": 1}}
        if success:
            update["$set"] = {"last_success_at": datetime.now(timezone.utc).isoformat(), "last_error": None}
        else:
            update["$set"] = {"last_error": error[:500] if error else "Test failed", "last_error_at": datetime.now(timezone.utc).isoformat()}
        
        await cls._db.integration_health.update_one({"key": "telegram"}, update, upsert=True)
    
    @classmethod
    async def get_chatwoot_status(cls) -> dict:
        """Get Chatwoot integration status"""
        setting = await cls._db.integration_settings.find_one({"key": "chatwoot"})
        health = await cls._db.integration_health.find_one({"key": "chatwoot"}) or {}
        
        return {
            "configured": bool(setting),
            "enabled": setting.get("value", {}).get("enabled", False) if setting else False,
            "status": "active" if setting and setting.get("value", {}).get("enabled") else "not_configured",
            "last_success_at": health.get("last_success_at"),
            "last_error": health.get("last_error"),
            "last_error_at": health.get("last_error_at")
        }
    
    @classmethod
    async def get_email_status(cls) -> dict:
        """Get email integration status with health info"""
        resend_key = os.environ.get("RESEND_API_KEY")
        health = await cls._db.integration_health.find_one({"key": "email"}) or {}
        
        # Check DB for stored key (masked)
        setting = await cls._db.integration_settings.find_one({"key": "email"})
        db_key = setting.get("value", {}).get("api_key") if setting else None
        
        return {
            "configured": bool(resend_key or db_key),
            "enabled": bool(resend_key or db_key),
            "sender_email": os.environ.get("SENDER_EMAIL", "onboarding@resend.dev"),
            "platform_name": os.environ.get("PLATFORM_NAME", "Neon Hub"),
            "status": "active" if (resend_key or db_key) else "not_configured",
            "last_success_at": health.get("last_success_at"),
            "last_error": health.get("last_error"),
            "last_error_at": health.get("last_error_at"),
            "emails_sent": health.get("emails_sent", 0)
        }
    
    @classmethod
    async def record_email_success(cls):
        """Record successful email send"""
        await cls._db.integration_health.update_one(
            {"key": "email"},
            {
                "$set": {"last_success_at": datetime.now(timezone.utc).isoformat(), "last_error": None},
                "$inc": {"emails_sent": 1}
            },
            upsert=True
        )
    
    @classmethod
    async def record_email_error(cls, error: str):
        """Record email error"""
        await cls._db.integration_health.update_one(
            {"key": "email"},
            {"$set": {
                "last_error": error[:500],
                "last_error_at": datetime.now(timezone.utc).isoformat()
            }},
            upsert=True
        )
    
    @classmethod
    async def get_game_providers(cls) -> list:
        """Get game providers from database only - no hardcoded fallbacks"""
        providers = await cls._db.game_providers.find({}, {"_id": 0}).to_list(20)
        return providers or []


class UpdateTelegramRequest(BaseModel):
    bot_token: Optional[str] = None
    chat_id: Optional[str] = None
    enabled: bool = True


class UpdateEmailRequest(BaseModel):
    api_key: Optional[str] = None
    sender_email: Optional[str] = None


@integrations_router.get("/telegram/status")
async def get_telegram_status(_: str = Depends(require_admin_bearer)):
    """Get Telegram integration status including health info"""
    return await IntegrationsService.get_telegram_status()


@integrations_router.post("/telegram/configure")
async def configure_telegram(
    request: UpdateTelegramRequest, 
    admin_id: str = Depends(require_admin_bearer)
):
    """Configure Telegram integration (with audit logging)"""
    return await IntegrationsService.update_telegram_config(
        request.bot_token, request.chat_id, request.enabled, admin_id
    )


@integrations_router.put("/telegram")
async def update_telegram(
    request: UpdateTelegramRequest, 
    admin_id: str = Depends(require_admin_bearer)
):
    """Update Telegram integration settings (PUT alias)"""
    return await IntegrationsService.update_telegram_config(
        request.bot_token, request.chat_id, request.enabled, admin_id
    )


@integrations_router.post("/telegram/test")
async def test_telegram(admin_id: str = Depends(require_admin_bearer)):
    """
    Test Telegram integration end-to-end.
    Phase 10: Returns structured response with configured/mock status.
    """
    try:
        from services.telegram_handler import send_telegram_message
        result = await send_telegram_message("🧪 Test message from A25 Platform Admin")
        
        # Record test result
        if result.get("success"):
            await IntegrationsService.record_telegram_test(True)
            return {
                "success": True,
                "configured": result.get("configured", False),
                "mock": result.get("mock", True),
                "message": "Test message sent successfully" if not result.get("mock") else "Mock mode: message simulated",
                "message_id": result.get("message_id")
            }
        else:
            error_msg = result.get("error", "Message send failed")
            await IntegrationsService.record_telegram_test(False, error_msg)
            return {
                "success": False,
                "configured": result.get("configured", False),
                "mock": result.get("mock", True),
                "message": error_msg
            }
    except Exception as e:
        error_msg = str(e)
        await IntegrationsService.record_telegram_test(False, error_msg)
        return {"success": False, "configured": False, "mock": True, "message": error_msg}


@integrations_router.get("/chatwoot/status")
async def get_chatwoot_status(_: str = Depends(require_admin_bearer)):
    """Get Chatwoot integration status"""
    return await IntegrationsService.get_chatwoot_status()


class UpdateChatwootRequest(BaseModel):
    api_base: Optional[str] = None
    account_id: Optional[str] = None
    api_key: Optional[str] = None
    enabled: bool = True


@integrations_router.put("/chatwoot")
async def update_chatwoot(
    request: UpdateChatwootRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update Chatwoot integration settings"""
    value = {"enabled": request.enabled}
    if request.api_base:
        value["api_base"] = request.api_base
    if request.account_id:
        value["account_id"] = request.account_id
    if request.api_key:
        value["api_key"] = request.api_key
    
    await IntegrationsService._db.integration_settings.update_one(
        {"key": "chatwoot"},
        {"$set": {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    return await IntegrationsService.get_chatwoot_status()


class UpdateGameAutomationRequest(BaseModel):
    base_url: Optional[str] = None
    token: Optional[str] = None
    create_endpoint: Optional[str] = None
    load_endpoint: Optional[str] = None
    redeem_endpoint: Optional[str] = None
    balance_endpoint: Optional[str] = None
    timeout_ms: Optional[int] = None
    enabled: bool = True


@integrations_router.put("/game-automation")
async def update_game_automation(
    request: UpdateGameAutomationRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update Game Automation integration settings"""
    value = request.dict(exclude_none=True)
    
    await IntegrationsService._db.integration_settings.update_one(
        {"key": "game_automation"},
        {"$set": {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    # Return the updated settings
    setting = await IntegrationsService._db.integration_settings.find_one({"key": "game_automation"})
    return {
        "configured": True,
        "enabled": value.get("enabled", True),
        **value
    }


@integrations_router.post("/game-automation/test")
async def test_game_automation(admin_id: str = Depends(require_admin_bearer)):
    """Test Game Automation API connection"""
    import httpx
    
    setting = await IntegrationsService._db.integration_settings.find_one({"key": "game_automation"})
    
    if not setting:
        return {"success": False, "message": "Game Automation not configured", "configured": False}
    
    value = setting.get("value", {})
    base_url = value.get("base_url")
    token = value.get("token")
    timeout_ms = value.get("timeout_ms", 100000)
    
    if not base_url:
        return {"success": False, "message": "Base URL not configured", "configured": False}
    
    if not token:
        return {"success": False, "message": "API Token not configured", "configured": False}
    
    # Actually test the connection
    try:
        async with httpx.AsyncClient(timeout=timeout_ms/1000) as client:
            # Try to hit the base URL or a health endpoint
            test_url = base_url.rstrip('/')
            headers = {"Authorization": f"Bearer {token}"}
            
            response = await client.get(test_url, headers=headers)
            
            # Any HTTP response means the server is reachable
            # 404 at root is normal for APIs that don't have a root endpoint
            # 401/403 means auth required (server responded)
            # 200/201 means success
            if response.status_code in [200, 201, 401, 403, 404, 405]:
                return {
                    "success": True,
                    "message": f"Game Automation API at {base_url} is reachable (status: {response.status_code})",
                    "configured": True,
                    "mock": False,
                    "status_code": response.status_code
                }
            else:
                return {
                    "success": False,
                    "message": f"API returned unexpected status {response.status_code}",
                    "configured": True,
                    "mock": False
                }
    except httpx.TimeoutException:
        return {"success": False, "message": "Connection timeout", "configured": True, "mock": False}
    except httpx.ConnectError as e:
        return {"success": False, "message": f"Connection error: {str(e)}", "configured": True, "mock": False}
    except Exception as e:
        return {"success": False, "message": str(e), "configured": True, "mock": False}


@integrations_router.get("/game-automation/status")
async def get_game_automation_status(_: str = Depends(require_admin_bearer)):
    """Get Game Automation integration status"""
    setting = await IntegrationsService._db.integration_settings.find_one({"key": "game_automation"})
    
    if not setting:
        return {
            "configured": False,
            "enabled": False,
            "status": "not_configured"
        }
    
    value = setting.get("value", {})
    return {
        "configured": bool(value.get("base_url")),
        "enabled": value.get("enabled", True),
        "base_url": value.get("base_url"),
        "status": "active" if value.get("enabled") else "disabled"
    }


@integrations_router.get("/email/status")
async def get_email_status(_: str = Depends(require_admin_bearer)):
    """
    Get email integration status including health info.
    Phase 10: Enhanced with provider info and mock mode status.
    """
    from services.email_notifications import get_email_integration_status
    base_status = await IntegrationsService.get_email_status()
    provider_status = get_email_integration_status()
    
    return {
        **base_status,
        "provider": provider_status.get("provider"),
        "sendgrid_configured": provider_status.get("sendgrid_configured"),
        "resend_configured": provider_status.get("resend_configured"),
        "mock_mode": provider_status.get("mock_mode")
    }


@integrations_router.post("/email/test")
async def test_email(test_email: str, admin_id: str = Depends(require_admin_bearer)):
    """
    Test email integration end-to-end.
    Phase 10: Returns structured response with configured/mock status.
    """
    try:
        from services.email_notifications import send_email
        result = await send_email(
            test_email, 
            "Test Email from A25 Platform", 
            "<h1>Test Email</h1><p>This is a test email from A25 Platform Admin.</p>"
        )
        
        if result.get("success"):
            await IntegrationsService.record_email_success()
            return {
                "success": True,
                "configured": result.get("configured", False),
                "mock": result.get("mock", True),
                "provider": result.get("provider"),
                "message_id": result.get("message_id"),
                "message": f"Test email sent to {test_email}" if not result.get("mock") else f"Mock mode: email to {test_email} simulated"
            }
        else:
            error_msg = result.get("error", "Email send failed")
            await IntegrationsService.record_email_error(error_msg)
            return {
                "success": False,
                "configured": result.get("configured", False),
                "mock": result.get("mock", True),
                "message": error_msg
            }
    except Exception as e:
        error_msg = str(e)
        await IntegrationsService.record_email_error(error_msg)
        return {"success": False, "configured": False, "mock": True, "message": error_msg}


@integrations_router.get("")
async def get_all_integrations(_: str = Depends(require_admin_bearer)):
    """Get status of all integrations"""
    telegram = await IntegrationsService.get_telegram_status()
    chatwoot = await IntegrationsService.get_chatwoot_status()
    email = await IntegrationsService.get_email_status()
    
    return {
        "telegram": telegram,
        "chatwoot": chatwoot,
        "email": email
    }


@integrations_router.get("/settings")
async def get_integration_settings(_: str = Depends(require_admin_bearer)):
    """Get all integration settings"""
    settings = await IntegrationsService._db.integration_settings.find({}, {"_id": 0}).to_list(50)
    return {"settings": settings}


@integrations_router.get("/credentials")
async def get_api_credentials(_: str = Depends(require_admin_bearer)):
    """Get API credentials (masked)"""
    credentials = await IntegrationsService._db.api_credentials.find({}, {"_id": 0}).to_list(50)
    # Mask sensitive values
    for cred in credentials:
        if "key" in cred:
            cred["key"] = cred["key"][:8] + "..." if len(cred.get("key", "")) > 8 else "***"
    return {"credentials": credentials}


# Webhook events endpoint
webhook_events_router = APIRouter(prefix="/api/admin/webhook-events", tags=["Admin Webhooks"])


@webhook_events_router.get("")
async def get_webhook_events(
    limit: int = 100,
    _: str = Depends(require_admin_bearer)
):
    """Get recent webhook events"""
    events = await IntegrationsService._db.webhook_events.find(
        {}, {"_id": 0}
    ).sort("timestamp", -1).limit(limit).to_list(limit)
    return {"events": events}


@integrations_router.delete("/{integration_key}")
async def delete_integration_settings(
    integration_key: str,
    _: str = Depends(require_admin_bearer)
):
    """Delete integration settings from database, reverting to environment variables"""
    # Map integration key to collection key
    key_map = {
        "telegram": "telegram",
        "game-automation": "game_automation",
        "game_automation": "game_automation", 
        "chatwoot": "chatwoot"
    }
    db_key = key_map.get(integration_key, integration_key)
    
    result = await IntegrationsService._db.integration_settings.delete_one({"key": db_key})
    return {"success": result.deleted_count > 0, "reverted_to_env": True}



# ========================================
# Phase 9: Tier-5 Integration Endpoints
# ========================================

@integrations_router.get("/health")
async def get_integrations_health(_: str = Depends(require_admin_bearer)):
    """Get health status of all integrations"""
    telegram = await IntegrationsService.get_telegram_status()
    chatwoot = await IntegrationsService.get_chatwoot_status()
    email = await IntegrationsService.get_email_status()
    
    all_healthy = all([
        telegram.get("status") == "active",
        email.get("status") == "active"
    ])
    
    return {
        "ok": True,
        "all_healthy": all_healthy,
        "integrations": {
            "telegram": {"status": telegram.get("status"), "last_error": telegram.get("last_error")},
            "chatwoot": {"status": chatwoot.get("status"), "last_error": chatwoot.get("last_error")},
            "email": {"status": email.get("status"), "last_error": email.get("last_error")}
        }
    }


@integrations_router.get("/{name}/status")
async def get_integration_status(name: str, _: str = Depends(require_admin_bearer)):
    """Get status for a specific integration"""
    if name == "telegram":
        return await IntegrationsService.get_telegram_status()
    elif name == "chatwoot":
        return await IntegrationsService.get_chatwoot_status()
    elif name == "email":
        return await IntegrationsService.get_email_status()
    else:
        # Generic integration status
        setting = await IntegrationsService._db.integration_settings.find_one({"key": name})
        health = await IntegrationsService._db.integration_health.find_one({"key": name}) or {}
        return {
            "name": name,
            "configured": bool(setting),
            "enabled": setting.get("value", {}).get("enabled", False) if setting else False,
            "last_success_at": health.get("last_success_at"),
            "last_error": health.get("last_error")
        }


class UpdateIntegrationSettingsRequest(BaseModel):
    enabled: Optional[bool] = None
    config: Optional[dict] = None


@integrations_router.patch("/{name}/settings")
async def update_integration_settings(
    name: str,
    request: UpdateIntegrationSettingsRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update settings for a specific integration"""
    updates = {}
    if request.enabled is not None:
        updates["value.enabled"] = request.enabled
    if request.config:
        for k, v in request.config.items():
            updates[f"value.{k}"] = v
    
    if not updates:
        from fastapi import HTTPException
        raise HTTPException(400, "No updates provided")
    
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await IntegrationsService._db.integration_settings.update_one(
        {"key": name},
        {"$set": updates},
        upsert=True
    )
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "integration_settings_update", "integration", name, {"fields": list(updates.keys())}
    ))["id"]
    
    return {"ok": True, "data": {"name": name, "updated": True}, "audit_id": audit_id}


class ToggleRequest(BaseModel):
    enabled: bool


@integrations_router.post("/{name}/toggle")
async def toggle_integration(
    name: str,
    request: ToggleRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Toggle an integration on/off"""
    await IntegrationsService._db.integration_settings.update_one(
        {"key": name},
        {"$set": {"value.enabled": request.enabled, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "integration_toggle", "integration", name, {"enabled": request.enabled}
    ))["id"]
    
    # Activity event
    try:
        from .activity_stream import publish_activity
        event_type = "integration.enabled" if request.enabled else "integration.disabled"
        await publish_activity(event_type, admin_id, "integration", name, {})
    except Exception:
        pass
    
    return {"ok": True, "data": {"name": name, "enabled": request.enabled}, "audit_id": audit_id}


@integrations_router.get("/{name}/errors")
async def get_integration_errors(name: str, limit: int = 50, _: str = Depends(require_admin_bearer)):
    """Get recent errors for an integration"""
    errors = await IntegrationsService._db.integration_errors.find(
        {"integration": name}, {"_id": 0}
    ).sort("timestamp", -1).limit(limit).to_list(limit)
    return {"items": errors, "total": len(errors), "has_more": len(errors) >= limit}


@integrations_router.post("/{name}/health-check")
async def run_integration_health_check(name: str, admin_id: str = Depends(require_admin_bearer)):
    """Run health check for an integration"""
    if name == "telegram":
        return await test_telegram(admin_id)
    elif name == "email":
        return {"success": False, "message": "Use /email/test with test_email parameter"}
    else:
        # Generic health check - just ping the health record
        health = await IntegrationsService._db.integration_health.find_one({"key": name})
        return {
            "success": True,
            "name": name,
            "last_checked": datetime.now(timezone.utc).isoformat(),
            "last_success_at": health.get("last_success_at") if health else None,
            "last_error": health.get("last_error") if health else None
        }


@integrations_router.post("/chatwoot/test")
async def test_chatwoot(admin_id: str = Depends(require_admin_bearer)):
    """Test Chatwoot integration"""
    setting = await IntegrationsService._db.integration_settings.find_one({"key": "chatwoot"})
    if not setting:
        return {"success": False, "message": "Chatwoot not configured"}
    
    # Would actually test Chatwoot API here
    return {"success": True, "message": "Chatwoot configuration valid (mock test)"}


@integrations_router.post("/push/test")
async def test_push_notifications(admin_id: str = Depends(require_admin_bearer)):
    """Test push notification integration"""
    # Would test push notification service
    return {"success": True, "message": "Push notification test (mock)"}


@integrations_router.post("/game_provider/test")
async def test_game_provider_default(admin_id: str = Depends(require_admin_bearer)):
    """Test default game provider integration"""
    return {"success": True, "message": "Game provider connection test passed (mock)"}


@integrations_router.post("/game-provider/{code}/test")
async def test_game_provider(code: str, admin_id: str = Depends(require_admin_bearer)):
    """Test game provider integration"""
    if code == "default":
        return {"success": True, "message": "Game provider connection test passed (mock)"}
    
    providers = await IntegrationsService.get_game_providers()
    provider = next((p for p in providers if p.get("code") == code), None)
    
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider {code} not found")
    
    # Would actually test provider API here
    return {"success": True, "message": f"Provider {code} test passed (mock)", "provider": provider}


# Provider game catalog - dynamically managed via database
# Users can add their own providers and games
PROVIDER_GAME_CATALOG = {}


@integrations_router.get("/providers/{provider_id}/games")
async def get_provider_games(provider_id: str, _: str = Depends(require_admin_bearer)):
    """Get games linked to a specific provider from our catalog"""
    games = await IntegrationsService._db.games.find(
        {"$or": [
            {"provider_code": provider_id},
            {"provider": provider_id}
        ]}, 
        {"_id": 0}
    ).to_list(100)
    return {"items": games, "total": len(games), "has_more": False}


@integrations_router.get("/providers/{provider_id}/available-games")
async def get_provider_available_games(provider_id: str, _: str = Depends(require_admin_bearer)):
    """Get games available at the provider's platform (can be linked to our catalog)"""
    # Return predefined games for this provider
    available_games = PROVIDER_GAME_CATALOG.get(provider_id, [])
    return {
        "provider_code": provider_id,
        "available_games": available_games,
        "total": len(available_games)
    }


# ========================================
# Game Providers CRUD (for GameProvidersPage.jsx)
# ========================================

class CreateGameProviderRequest(BaseModel):
    code: str
    name: str
    api_url: Optional[str] = None
    api_key: Optional[str] = None
    enabled: bool = True


class UpdateGameProviderRequest(BaseModel):
    name: Optional[str] = None
    api_url: Optional[str] = None
    api_key: Optional[str] = None
    enabled: Optional[bool] = None


@integrations_router.get("/game-providers")
async def list_game_providers_detailed(_: str = Depends(require_admin_bearer)):
    """Get all game providers with detailed info"""
    providers = await IntegrationsService.get_game_providers()
    
    # Enrich with health data
    for p in providers:
        health = await IntegrationsService._db.provider_health.find_one(
            {"provider_code": p.get("code")}, {"_id": 0}
        ) or {}
        p["last_success_at"] = health.get("last_success_at")
        p["last_error"] = health.get("last_error")
        p["total_requests"] = health.get("total_requests", 0)
    
    return {"providers": providers, "total": len(providers)}


@integrations_router.post("/game-providers")
async def create_game_provider(
    request: CreateGameProviderRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Create a new game provider"""
    import uuid
    
    # Check for duplicate code
    existing = await IntegrationsService._db.game_providers.find_one({"code": request.code})
    if existing:
        from shared.exceptions import ConflictException
        raise ConflictException(f"Provider with code '{request.code}' already exists")
    
    provider = {
        "id": str(uuid.uuid4()),
        "code": request.code,
        "name": request.name,
        "api_url": request.api_url,
        "api_key": request.api_key,
        "enabled": request.enabled,
        "status": "active" if request.enabled else "disabled",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await IntegrationsService._db.game_providers.insert_one(provider)
    provider.pop("_id", None)
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "game_provider_create", "provider", provider["id"],
        {"code": request.code, "name": request.name}
    )
    
    return {"ok": True, "data": provider}


@integrations_router.put("/game-providers/{code}")
async def update_game_provider(
    code: str,
    request: UpdateGameProviderRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update an existing game provider"""
    provider = await IntegrationsService._db.game_providers.find_one({"code": code})
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider '{code}' not found")
    
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        from shared.exceptions import BadRequestException
        raise BadRequestException("No updates provided")
    
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    if "enabled" in updates:
        updates["status"] = "active" if updates["enabled"] else "disabled"
    
    await IntegrationsService._db.game_providers.update_one(
        {"code": code},
        {"$set": updates}
    )
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "game_provider_update", "provider", code, updates
    )
    
    updated = await IntegrationsService._db.game_providers.find_one({"code": code}, {"_id": 0})
    return {"ok": True, "data": updated}


@integrations_router.post("/game-providers/{code}/test")
async def test_game_provider_connection(
    code: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Test connection to a game provider using the global automation API"""
    import httpx
    
    provider = await IntegrationsService._db.game_providers.find_one({"code": code}, {"_id": 0})
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider '{code}' not found")
    
    # Get global automation settings
    automation = await IntegrationsService._db.integration_settings.find_one({"key": "game_automation"}, {"_id": 0})
    if not automation:
        # Try environment variables
        base_url = os.environ.get("AUTOMATION_BASE_URL")
        token = os.environ.get("AUTOMATION_TOKEN")
    else:
        base_url = automation.get("base_url") or os.environ.get("AUTOMATION_BASE_URL")
        token = automation.get("token") or os.environ.get("AUTOMATION_TOKEN")
    
    success = False
    error_msg = None
    
    if not base_url or not token:
        error_msg = "Game Automation API not configured"
    else:
        # Actually test the connection to the automation API
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                # Test with a balance check endpoint (most lightweight)
                test_url = f"{base_url.rstrip('/')}/api/game/get-balance/{code}/test_user/"
                headers = {"Authorization": f"Bearer {token}"}
                
                response = await client.get(test_url, headers=headers)
                
                # Consider success if we get any response (even 404 for user not found is OK - API is reachable)
                if response.status_code in [200, 201, 400, 404]:
                    success = True
                else:
                    error_msg = f"API returned status {response.status_code}"
        except httpx.TimeoutException:
            error_msg = "Connection timeout"
        except httpx.ConnectError:
            error_msg = "Could not connect to automation API"
        except Exception as e:
            error_msg = str(e)
    
    # Record test result
    await IntegrationsService._db.provider_health.update_one(
        {"provider_code": code},
        {
            "$set": {
                "last_tested_at": datetime.now(timezone.utc).isoformat(),
                "last_test_success": success,
                "last_error": error_msg
            },
            "$inc": {"total_requests": 1}
        },
        upsert=True
    )
    
    if success:
        await IntegrationsService._db.provider_health.update_one(
            {"provider_code": code},
            {"$set": {"last_success_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return {
        "ok": True,
        "success": success,
        "provider": code,
        "message": f"Provider {code} test {'passed' if success else 'failed'}: {error_msg or 'Connection OK'}"
    }



@integrations_router.delete("/game-providers/{code}")
async def delete_game_provider(
    code: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Delete a game provider"""
    provider = await IntegrationsService._db.game_providers.find_one({"code": code})
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider '{code}' not found")
    
    # Delete the provider
    result = await IntegrationsService._db.game_providers.delete_one({"code": code})
    
    # Also clean up health data
    await IntegrationsService._db.provider_health.delete_one({"provider_code": code})
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "game_provider_delete", "provider", code,
        {"name": provider.get("name"), "deleted": True}
    )
    
    return {"ok": True, "deleted": code}
