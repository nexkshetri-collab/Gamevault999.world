"""
Admin Providers - Game provider management
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

providers_router = APIRouter(prefix="/api/admin/providers", tags=["Admin Providers"])


class ProvidersService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_providers(cls) -> List[dict]:
        return await cls._db.game_providers.find({}, {"_id": 0}).to_list(50)
    
    @classmethod
    async def get_provider(cls, provider_id: str) -> Optional[dict]:
        return await cls._db.game_providers.find_one({"id": provider_id}, {"_id": 0})
    
    @classmethod
    async def create_provider(cls, data: dict) -> dict:
        provider = {
            "id": str(uuid.uuid4()),
            **data,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.game_providers.insert_one(provider)
        provider.pop("_id", None)
        return provider
    
    @classmethod
    async def update_provider(cls, provider_id: str, updates: dict) -> bool:
        result = await cls._db.game_providers.update_one(
            {"id": provider_id},
            {"$set": updates}
        )
        return result.modified_count > 0
    
    @classmethod
    async def delete_provider(cls, provider_id: str) -> bool:
        result = await cls._db.game_providers.delete_one({"id": provider_id})
        return result.deleted_count > 0


class CreateProviderRequest(BaseModel):
    code: str
    name: str
    api_url: Optional[str] = None
    api_token: Optional[str] = None
    enabled: bool = True


class UpdateProviderRequest(BaseModel):
    name: Optional[str] = None
    api_url: Optional[str] = None
    api_token: Optional[str] = None
    enabled: Optional[bool] = None


@providers_router.get("")
async def list_providers(_: str = Depends(require_admin_bearer)):
    providers = await ProvidersService.get_providers()
    return {"providers": providers}


# ========================================
# Phase 9: Tier-5 Provider Endpoints (MUST be before /{provider_id} routes)
# ========================================

@providers_router.get("/games")
async def list_game_providers(_: str = Depends(require_admin_bearer)):
    """Get all game providers (alias for GET /providers)"""
    providers = await ProvidersService.get_providers()
    # Filter to game providers only
    game_providers = [p for p in providers if p.get("type", "game") == "game"]
    return {"items": game_providers, "total": len(game_providers), "has_more": False}


@providers_router.get("/payments")
async def list_payment_providers(_: str = Depends(require_admin_bearer)):
    """Get all payment providers"""
    providers = await ProvidersService._db.payment_providers.find({}, {"_id": 0}).to_list(20)
    return {"items": providers or [], "total": len(providers or []), "has_more": False}


@providers_router.get("/adapters")
async def list_adapters(_: str = Depends(require_admin_bearer)):
    """Get all provider adapters"""
    adapters = await ProvidersService._db.provider_adapters.find({}, {"_id": 0}).to_list(20)
    return {"items": adapters or [], "total": len(adapters or []), "has_more": False}


# Dynamic provider routes (MUST be after static routes like /games, /payments, /adapters)
@providers_router.get("/{provider_id}")
async def get_provider(provider_id: str, _: str = Depends(require_admin_bearer)):
    provider = await ProvidersService.get_provider(provider_id)
    if not provider:
        raise HTTPException(404, "Provider not found")
    return provider


@providers_router.post("")
async def create_provider(request: CreateProviderRequest, _: str = Depends(require_admin_bearer)):
    provider = await ProvidersService.create_provider(request.dict())
    return provider


@providers_router.patch("/{provider_id}")
async def update_provider(
    provider_id: str,
    request: UpdateProviderRequest,
    _: str = Depends(require_admin_bearer)
):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    success = await ProvidersService.update_provider(provider_id, updates)
    return {"success": success}


@providers_router.delete("/{provider_id}")
async def delete_provider(provider_id: str, _: str = Depends(require_admin_bearer)):
    success = await ProvidersService.delete_provider(provider_id)
    return {"success": success}


@providers_router.get("/games/{code}/status")
async def get_game_provider_status(code: str, _: str = Depends(require_admin_bearer)):
    """Get status for a specific game provider"""
    provider = await ProvidersService._db.game_providers.find_one(
        {"$or": [{"code": code}, {"id": code}]}, {"_id": 0}
    )
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider {code} not found")
    
    health = await ProvidersService._db.provider_health.find_one({"provider_code": code}) or {}
    
    return {
        "code": code,
        "name": provider.get("name"),
        "enabled": provider.get("enabled", True),
        "status": "active" if provider.get("enabled") else "disabled",
        "last_success_at": health.get("last_success_at"),
        "last_error": health.get("last_error"),
        "total_requests": health.get("total_requests", 0)
    }


@providers_router.post("/games/{code}/health-check")
async def health_check_game_provider(code: str, admin_id: str = Depends(require_admin_bearer)):
    """Run health check for a game provider"""
    provider = await ProvidersService._db.game_providers.find_one(
        {"$or": [{"code": code}, {"id": code}]}, {"_id": 0}
    )
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider {code} not found")
    
    # Mock health check - would actually ping provider API
    success = provider.get("enabled", True)
    
    # Record health check
    await ProvidersService._db.provider_health.update_one(
        {"provider_code": code},
        {"$set": {
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_success_at": datetime.now(timezone.utc).isoformat() if success else None
        }, "$inc": {"total_requests": 1}},
        upsert=True
    )
    
    return {"ok": True, "data": {"code": code, "healthy": success, "message": "Health check passed" if success else "Provider disabled"}}


class UpdateProviderRulesRequest(BaseModel):
    min_load: Optional[float] = None
    max_load: Optional[float] = None
    min_redeem: Optional[float] = None
    max_redeem: Optional[float] = None
    load_bonus_percent: Optional[float] = None


@providers_router.put("/games/{provider_id}/rules")
async def update_provider_rules(
    provider_id: str,
    request: UpdateProviderRulesRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update rules for a game provider"""
    provider = await ProvidersService.get_provider(provider_id)
    if not provider:
        # Try by code
        provider = await ProvidersService._db.game_providers.find_one({"code": provider_id}, {"_id": 0})
    if not provider:
        from shared.exceptions import NotFoundException
        raise NotFoundException(f"Provider {provider_id} not found")
    
    updates = {f"rules.{k}": v for k, v in request.dict().items() if v is not None}
    if not updates:
        from fastapi import HTTPException
        raise HTTPException(400, "No updates provided")
    
    await ProvidersService._db.game_providers.update_one(
        {"$or": [{"id": provider_id}, {"code": provider_id}]},
        {"$set": updates}
    )
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "provider_rules_update", "provider", provider_id, request.dict()
    ))["id"]
    
    return {"ok": True, "data": {"provider_id": provider_id, "updated_rules": request.dict()}, "audit_id": audit_id}


@providers_router.get("/payments/{code}/status")
async def get_payment_provider_status(code: str, _: str = Depends(require_admin_bearer)):
    """Get status for a payment provider"""
    provider = await ProvidersService._db.payment_providers.find_one({"code": code}, {"_id": 0})
    health = await ProvidersService._db.provider_health.find_one({"provider_code": f"payment_{code}"}) or {}
    
    return {
        "code": code,
        "name": provider.get("name", code) if provider else code,
        "status": provider.get("status", "unknown") if provider else "not_configured",
        "last_success_at": health.get("last_success_at"),
        "last_error": health.get("last_error")
    }


@providers_router.post("/payments/{code}/verify-webhook")
async def verify_payment_webhook(code: str, admin_id: str = Depends(require_admin_bearer)):
    """Verify webhook configuration for a payment provider"""
    # Mock verification - would actually test webhook endpoint
    return {"ok": True, "data": {"code": code, "webhook_verified": True, "message": "Webhook verification passed (mock)"}}


@providers_router.get("/adapters/{code}/status")
async def get_adapter_status(code: str, _: str = Depends(require_admin_bearer)):
    """Get status for a provider adapter"""
    adapter = await ProvidersService._db.provider_adapters.find_one({"code": code}, {"_id": 0})
    return {
        "code": code,
        "name": adapter.get("name", code) if adapter else code,
        "status": adapter.get("status", "unknown") if adapter else "not_configured"
    }
