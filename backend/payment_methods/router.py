"""A19 - Payment Methods Router (Delta-Only)"""
from fastapi import APIRouter, Depends, Request, HTTPException, UploadFile, File, Header, Query
from typing import Optional
from bson import ObjectId
from datetime import datetime, timezone
import os

from config import settings
from motor.motor_asyncio import AsyncIOMotorDatabase
from shared.idempotency import get_idempotency_key, check_idempotency, save_idempotency

from .models import (
    PaymentMethodCreate,
    PaymentMethodUpdate,
    PaymentMethodEnableToggle,
    PaymentMethodResponse,
    PaymentMethodListResponse,
    PaymentMethodClientListResponse,
    QRUploadResponse,
)
from .service import PaymentMethodService
from .utils import save_qr_image, delete_qr_image


# Create routers
admin_router = APIRouter(prefix="/api/v1/admin/payment-methods", tags=["Admin Payment Methods"])
portal_router = APIRouter(prefix="/api/v1/portal/payment-methods", tags=["Portal Payment Methods"])


# Dependency injection for database
_db_instance: Optional[AsyncIOMotorDatabase] = None


def set_db(db: AsyncIOMotorDatabase):
    """Set database instance (called from server.py)"""
    global _db_instance
    _db_instance = db


def get_db() -> AsyncIOMotorDatabase:
    """Get database instance"""
    if _db_instance is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    return _db_instance


def get_service(db: AsyncIOMotorDatabase = Depends(get_db)) -> PaymentMethodService:
    """Get payment method service instance"""
    return PaymentMethodService(db)


# Phase 7: Use canonical Bearer auth only
from shared.auth_deps import require_admin_bearer

# Admin auth guard - Phase 7 updated to use Bearer token only
async def verify_admin(admin_id: str = Depends(require_admin_bearer)) -> str:
    """
    Admin auth guard - Phase 7 updated to use Bearer token only.
    Legacy header authentication has been removed.
    """
    return admin_id


# ============== ADMIN ENDPOINTS ==============

@admin_router.post("", response_model=PaymentMethodResponse, status_code=201)
async def create_payment_method(
    data: PaymentMethodCreate,
    admin_id: str = Depends(verify_admin),
    service: PaymentMethodService = Depends(get_service),
):
    """Create new payment method (Admin only)"""
    return await service.create(data, admin_id)


@admin_router.get("", response_model=PaymentMethodListResponse)
async def list_payment_methods_admin(
    flow: Optional[str] = Query(None, regex="^(deposit|withdraw)$"),
    admin_id: str = Depends(verify_admin),
    service: PaymentMethodService = Depends(get_service),
):
    """List all payment methods - includes disabled (Admin only)"""
    methods = await service.list_admin(flow)
    return PaymentMethodListResponse(payment_methods=methods)


@admin_router.get("/{payment_id}", response_model=PaymentMethodResponse)
async def get_payment_method(
    payment_id: str,
    admin_id: str = Depends(verify_admin),
    service: PaymentMethodService = Depends(get_service),
):
    """Get single payment method by ID (Admin only)"""
    method = await service.get_by_id(payment_id)
    if not method:
        raise HTTPException(status_code=404, detail="Payment method not found")
    return method


@admin_router.put("/{payment_id}", response_model=PaymentMethodResponse)
async def update_payment_method(
    payment_id: str,
    data: PaymentMethodUpdate,
    admin_id: str = Depends(verify_admin),
    service: PaymentMethodService = Depends(get_service),
):
    """Update payment method (Admin only)"""
    method = await service.update(payment_id, data, admin_id)
    if not method:
        raise HTTPException(status_code=404, detail="Payment method not found")
    return method


@admin_router.patch("/{payment_id}/enable")
async def toggle_payment_method_enable(
    payment_id: str,
    data: PaymentMethodEnableToggle,
    admin_id: str = Depends(verify_admin),
    service: PaymentMethodService = Depends(get_service),
):
    """Toggle payment method enable/disable status (Admin only)"""
    result = await service.toggle_enable(payment_id, data.is_enabled, admin_id)
    if not result:
        raise HTTPException(status_code=404, detail="Payment method not found")
    return result


@admin_router.post("/{payment_id}/qr", response_model=QRUploadResponse)
async def upload_qr_image(
    payment_id: str,
    qr_image: UploadFile = File(...),
    idempotency_key: str = Depends(get_idempotency_key),
    request: Request = None,
    current_admin: dict = Depends(verify_admin),
):
    """Upload/replace a payment method QR image.

    This is a state/money-adjacent admin operation. We require an idempotency key so
    retries (double-clicks, 5xx retries) don't create inconsistent storage + DB state.
    """
    if not idempotency_key:
        raise HTTPException(status_code=400, detail="X-Idempotency-Key header required")

    admin_id = current_admin.get("id") if isinstance(current_admin, dict) else str(current_admin)
    route_key = f"payment_methods:qr_upload:{payment_id}"

    cached = await check_idempotency(idempotency_key, str(admin_id), route_key)
    if cached is not None:
        return QRUploadResponse(**cached)

    db = get_db()

    existing = await db.payment_methods.find_one({"_id": ObjectId(payment_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="Payment method not found")

    # Delete old QR file (best-effort)
    old_qr_url = existing.get("qr_image_url")
    if old_qr_url:
        old_filename = old_qr_url.split("/")[-1]
        old_path = os.path.join(settings.UPLOAD_DIR, old_filename)
        if os.path.exists(old_path):
            try:
                os.remove(old_path)
            except OSError:
                pass

    # Save new file
    filename = f"qr_{payment_id}_{qr_image.filename}"
    file_path = os.path.join(settings.UPLOAD_DIR, filename)

    with open(file_path, "wb") as buffer:
        content = await qr_image.read()
        buffer.write(content)

    qr_url = f"/uploads/{filename}"

    await db.payment_methods.update_one(
        {"_id": ObjectId(payment_id)},
        {"$set": {"qr_image_url": qr_url, "updated_at": datetime.utcnow()}},
    )

    resp = QRUploadResponse(success=True, qr_image_url=qr_url).dict()
    await save_idempotency(idempotency_key, str(admin_id), route_key, resp)
    return QRUploadResponse(**resp)
