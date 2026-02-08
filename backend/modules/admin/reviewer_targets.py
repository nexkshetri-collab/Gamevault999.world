"""
Reviewer Targets Admin Module

Manages multiple reviewer targets for payment request routing:
- Telegram reviewers (bot_token + chat_id)
- Webhook reviewers (url + secret)

Payment methods can choose which reviewer target receives their requests.
"""
import uuid
import secrets
import logging
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Body
from pydantic import BaseModel, Field

from database import get_db
from shared.auth_deps import require_admin_bearer
from shared.responses import list_envelope, mutation_ok
from shared.exceptions import NotFoundException, BadRequestException

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/admin/reviewers", tags=["Admin Reviewer Targets"])


# ========================================
# MODELS
# ========================================

class TelegramConfig(BaseModel):
    bot_token: str = Field(..., description="Telegram bot token")
    chat_id: str = Field(..., description="Telegram chat ID to send requests to")
    allowed_user_ids: Optional[List[str]] = Field(None, description="Allowed Telegram user IDs that can approve (empty = all)")


class WebhookConfig(BaseModel):
    url: str = Field(..., description="Webhook URL to POST payment requests to")
    secret: str = Field(None, description="Secret for HMAC signature (auto-generated if not provided)")
    timeout_seconds: int = Field(30, ge=5, le=120, description="Request timeout")


class CreateReviewerTargetRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    type: str = Field(..., pattern="^(telegram|webhook)$")
    telegram_config: Optional[TelegramConfig] = None
    webhook_config: Optional[WebhookConfig] = None
    enabled: bool = True


class UpdateReviewerTargetRequest(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None
    telegram_config: Optional[TelegramConfig] = None
    webhook_config: Optional[WebhookConfig] = None


# ========================================
# SERVICE
# ========================================

class ReviewerTargetsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def list_targets(cls, type_filter: str = None, enabled_only: bool = False) -> List[dict]:
        query = {}
        if type_filter:
            query["type"] = type_filter
        if enabled_only:
            query["enabled"] = True
        
        targets = await cls._db.reviewer_targets.find(query, {"_id": 0}).to_list(100)
        
        for t in targets:
            if t.get("telegram_config"):
                t["telegram_config"]["bot_token"] = "***masked***"
            if t.get("webhook_config"):
                t["webhook_config"]["secret"] = "***masked***"
        
        return targets
    
    @classmethod
    async def get_target(cls, target_id: str, mask_secrets: bool = True) -> Optional[dict]:
        target = await cls._db.reviewer_targets.find_one({"id": target_id}, {"_id": 0})
        
        if target and mask_secrets:
            if target.get("telegram_config"):
                target["telegram_config"]["bot_token"] = "***masked***"
            if target.get("webhook_config"):
                target["webhook_config"]["secret"] = "***masked***"
        
        return target
    
    @classmethod
    async def get_target_unmasked(cls, target_id: str) -> Optional[dict]:
        return await cls._db.reviewer_targets.find_one({"id": target_id}, {"_id": 0})
    
    @classmethod
    async def create_target(cls, data: CreateReviewerTargetRequest, admin_id: str) -> dict:
        target_id = str(uuid.uuid4())
        
        target = {
            "id": target_id,
            "name": data.name,
            "type": data.type,
            "enabled": data.enabled,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": admin_id
        }
        
        if data.type == "telegram" and data.telegram_config:
            target["telegram_config"] = data.telegram_config.dict()
        elif data.type == "webhook" and data.webhook_config:
            config = data.webhook_config.dict()
            if not config.get("secret"):
                config["secret"] = secrets.token_urlsafe(32)
            target["webhook_config"] = config
        else:
            raise BadRequestException(f"Missing config for type '{data.type}'")
        
        await cls._db.reviewer_targets.insert_one(target)
        
        masked = {**target}
        masked.pop("_id", None)
        if masked.get("telegram_config"):
            masked["telegram_config"]["bot_token"] = "***masked***"
        
        logger.info(f"Reviewer target created: {target_id} ({data.type}) by {admin_id}")
        
        return masked
    
    @classmethod
    async def update_target(cls, target_id: str, data: UpdateReviewerTargetRequest, admin_id: str) -> bool:
        existing = await cls._db.reviewer_targets.find_one({"id": target_id})
        if not existing:
            return False
        
        updates = {"updated_at": datetime.now(timezone.utc).isoformat(), "updated_by": admin_id}
        
        if data.name is not None:
            updates["name"] = data.name
        if data.enabled is not None:
            updates["enabled"] = data.enabled
        if data.telegram_config and existing["type"] == "telegram":
            updates["telegram_config"] = data.telegram_config.dict()
        if data.webhook_config and existing["type"] == "webhook":
            config = data.webhook_config.dict()
            if not config.get("secret"):
                config["secret"] = existing.get("webhook_config", {}).get("secret", secrets.token_urlsafe(32))
            updates["webhook_config"] = config
        
        result = await cls._db.reviewer_targets.update_one({"id": target_id}, {"$set": updates})
        logger.info(f"Reviewer target updated: {target_id} by {admin_id}")
        return result.modified_count > 0
    
    @classmethod
    async def delete_target(cls, target_id: str, admin_id: str) -> bool:
        using_count = await cls._db.payment_methods.count_documents({"reviewer_target_id": target_id})
        if using_count > 0:
            raise BadRequestException(f"Cannot delete: {using_count} payment method(s) use this reviewer target")
        
        result = await cls._db.reviewer_targets.delete_one({"id": target_id})
        if result.deleted_count > 0:
            logger.info(f"Reviewer target deleted: {target_id} by {admin_id}")
        return result.deleted_count > 0
    
    @classmethod
    async def rotate_webhook_secret(cls, target_id: str, admin_id: str) -> str:
        target = await cls._db.reviewer_targets.find_one({"id": target_id})
        if not target:
            raise NotFoundException("Reviewer target not found")
        if target["type"] != "webhook":
            raise BadRequestException("Can only rotate secret for webhook targets")
        
        new_secret = secrets.token_urlsafe(32)
        
        await cls._db.reviewer_targets.update_one(
            {"id": target_id},
            {"$set": {
                "webhook_config.secret": new_secret,
                "webhook_config.secret_rotated_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "updated_by": admin_id
            }}
        )
        
        logger.info(f"Webhook secret rotated for target {target_id} by {admin_id}")
        return new_secret


def init(db):
    ReviewerTargetsService.set_db(db)


# ========================================
# ENDPOINTS
# ========================================

@router.get("")
async def list_reviewer_targets(
    type: Optional[str] = None,
    enabled_only: bool = False,
    admin_id: str = Depends(require_admin_bearer)
):
    targets = await ReviewerTargetsService.list_targets(type, enabled_only)
    return list_envelope(targets, total=len(targets), has_more=False)


@router.get("/{target_id}")
async def get_reviewer_target(target_id: str, admin_id: str = Depends(require_admin_bearer)):
    target = await ReviewerTargetsService.get_target(target_id)
    if not target:
        raise NotFoundException("Reviewer target not found")
    return target


@router.post("")
async def create_reviewer_target(
    request: CreateReviewerTargetRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    target = await ReviewerTargetsService.create_target(request, admin_id)
    return mutation_ok(data=target)


@router.patch("/{target_id}")
async def update_reviewer_target(
    target_id: str,
    request: UpdateReviewerTargetRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    existing = await ReviewerTargetsService.get_target(target_id)
    if not existing:
        raise NotFoundException("Reviewer target not found")
    success = await ReviewerTargetsService.update_target(target_id, request, admin_id)
    return mutation_ok(data={"id": target_id, "updated": success})


@router.delete("/{target_id}")
async def delete_reviewer_target(target_id: str, admin_id: str = Depends(require_admin_bearer)):
    existing = await ReviewerTargetsService.get_target(target_id)
    if not existing:
        raise NotFoundException("Reviewer target not found")
    await ReviewerTargetsService.delete_target(target_id, admin_id)
    return mutation_ok(data=None)


@router.post("/{target_id}/rotate-secret")
async def rotate_webhook_secret(target_id: str, admin_id: str = Depends(require_admin_bearer)):
    new_secret = await ReviewerTargetsService.rotate_webhook_secret(target_id, admin_id)
    return mutation_ok(data={"new_secret": new_secret, "message": "Save this secret securely"})


@router.post("/{target_id}/set-default")
async def set_default_target(target_id: str, admin_id: str = Depends(require_admin_bearer)):
    db = get_db()
    await db.reviewer_targets.update_many({}, {"$unset": {"is_default": ""}})
    result = await db.reviewer_targets.update_one({"id": target_id}, {"$set": {"is_default": True}})
    if result.matched_count == 0:
        raise NotFoundException("Reviewer target not found")
    return mutation_ok(data={"id": target_id, "is_default": True})
