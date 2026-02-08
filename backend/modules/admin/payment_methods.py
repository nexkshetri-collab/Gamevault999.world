"""
Admin Payment Methods - Deposit/Withdrawal method configuration
Contract-compliant implementation for Admin API v1.0
"""
import uuid
import os
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, UploadFile, File
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer
from shared.responses import list_envelope, mutation_ok
from shared.exceptions import NotFoundException, BadRequestException
from shared.idempotency import get_idempotency_key, check_idempotency, save_idempotency

payment_methods_router = APIRouter(prefix="/api/admin/payment-methods", tags=["Admin Payment Methods"])


# ========================================
# Service
# ========================================

class PaymentMethodsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_methods(cls, flow: str = None) -> List[dict]:
        query = {"enabled": True}  # Only enabled methods
        if flow:
            # Support both old (deposit_enabled/withdraw_enabled) and new (flow) field patterns
            if flow == "deposit":
                query["$or"] = [
                    {"flow": "deposit"}, 
                    {"flow": "both"},
                    {"deposit_enabled": True, "flow": {"$exists": False}}  # Legacy pattern
                ]
            elif flow == "withdraw":
                query["$or"] = [
                    {"flow": "withdraw"}, 
                    {"flow": "both"},
                    {"withdraw_enabled": True, "flow": {"$exists": False}}  # Legacy pattern
                ]
            else:
                query["$or"] = [{"flow": flow}, {"flow": "both"}]
        return await cls._db.payment_methods.find(query, {"_id": 0}).to_list(100)
    
    @classmethod
    async def get_method(cls, method_id: str) -> Optional[dict]:
        return await cls._db.payment_methods.find_one({"id": method_id}, {"_id": 0})
    
    @classmethod
    async def create_method(cls, data: dict) -> dict:
        method = {
            "id": str(uuid.uuid4()),
            **data,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.payment_methods.insert_one(method)
        return {k: v for k, v in method.items() if k != "_id"}
    
    @classmethod
    async def update_method(cls, method_id: str, updates: dict) -> bool:
        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        result = await cls._db.payment_methods.update_one(
            {"id": method_id},
            {"$set": updates}
        )
        return result.modified_count > 0
    
    @classmethod
    async def delete_method(cls, method_id: str) -> bool:
        result = await cls._db.payment_methods.delete_one({"id": method_id})
        return result.deleted_count > 0
    
    @classmethod
    async def toggle_method(cls, method_id: str, enabled: bool) -> bool:
        result = await cls._db.payment_methods.update_one(
            {"id": method_id},
            {"$set": {"enabled": enabled, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        return result.modified_count > 0
    
    @classmethod
    async def update_qr_code(cls, method_id: str, qr_url: str) -> bool:
        result = await cls._db.payment_methods.update_one(
            {"id": method_id},
            {"$set": {"qr_code_url": qr_url, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        return result.modified_count > 0


# ========================================
# Audit Helper
# ========================================

async def _log_audit(admin_id: str, action: str, target_id: str, details: dict = None) -> Optional[str]:
    """Log admin action to audit trail"""
    try:
        from modules.admin.permissions import PermissionsService
        audit_id = str(uuid.uuid4())
        await PermissionsService.log_action(admin_id, action, "payment_method", target_id, details or {})
        return audit_id
    except Exception:
        return None


# ========================================
# Request Models
# ========================================

class CreatePaymentMethodRequest(BaseModel):
    flow: str  # "deposit" or "withdraw"
    method: str  # e.g., "cashapp", "zelle", "bitcoin"
    title: str
    method_details: str
    enabled: bool = True
    qr_code_url: Optional[str] = None
    bonus_percent: float = 0
    min_amount: float = 0
    max_amount: float = 10000


class UpdatePaymentMethodRequest(BaseModel):
    title: Optional[str] = None
    method_details: Optional[str] = None
    enabled: Optional[bool] = None
    deposit_enabled: Optional[bool] = None
    withdraw_enabled: Optional[bool] = None
    qr_code_url: Optional[str] = None
    bonus_percent: Optional[float] = None
    min_amount: Optional[float] = None
    max_amount: Optional[float] = None


# ========================================
# List Endpoints
# ========================================

@payment_methods_router.get("")
async def list_payment_methods(
    flow: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get all payment methods with optional flow filter"""
    methods = await PaymentMethodsService.get_methods(flow)
    return list_envelope(methods, total=len(methods), has_more=False)


# ========================================
# Single Resource Endpoints
# ========================================

@payment_methods_router.get("/{method_id}")
async def get_payment_method(method_id: str, admin_id: str = Depends(require_admin_bearer)):
    """Get single payment method by ID"""
    method = await PaymentMethodsService.get_method(method_id)
    if not method:
        raise NotFoundException("Payment method not found")
    return method


# ========================================
# Mutation Endpoints
# ========================================

@payment_methods_router.post("")
async def create_payment_method(
    request: CreatePaymentMethodRequest,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """Create new payment method"""
    endpoint = "payment-methods/create"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    method = await PaymentMethodsService.create_method(request.dict())
    
    # Audit log
    audit_id = await _log_audit(admin_id, "payment_method_create", method["id"], {"title": request.title})
    
    response = mutation_ok(
        data={
            "id": method["id"],
            "flow": method["flow"],
            "method": method["method"],
            "title": method["title"],
            "enabled": method["enabled"]
        },
        audit_id=audit_id
    )
    
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response


@payment_methods_router.patch("/{method_id}")
async def update_payment_method(
    method_id: str,
    request: UpdatePaymentMethodRequest,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """Update payment method"""
    endpoint = f"payment-methods/{method_id}/update"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    # Check exists
    existing = await PaymentMethodsService.get_method(method_id)
    if not existing:
        raise NotFoundException("Payment method not found")
    
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise BadRequestException("No updates provided")
    
    success = await PaymentMethodsService.update_method(method_id, updates)
    
    # Audit log
    audit_id = await _log_audit(admin_id, "payment_method_update", method_id, {"updates": list(updates.keys())})
    
    response = mutation_ok(
        data={"id": method_id, "updated": success},
        audit_id=audit_id
    )
    
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response


@payment_methods_router.delete("/{method_id}")
async def delete_payment_method(
    method_id: str,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """Delete payment method"""
    endpoint = f"payment-methods/{method_id}/delete"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    # Check exists
    existing = await PaymentMethodsService.get_method(method_id)
    if not existing:
        raise NotFoundException("Payment method not found")
    
    success = await PaymentMethodsService.delete_method(method_id)
    
    # Audit log
    audit_id = await _log_audit(admin_id, "payment_method_delete", method_id, {})
    
    response = mutation_ok(
        data=None,
        audit_id=audit_id
    )
    
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response


@payment_methods_router.post("/{method_id}/toggle")
async def toggle_payment_method(
    method_id: str,
    enabled: bool = True,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """Toggle payment method enabled/disabled"""
    endpoint = f"payment-methods/{method_id}/toggle"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    # Check exists
    existing = await PaymentMethodsService.get_method(method_id)
    if not existing:
        raise NotFoundException("Payment method not found")
    
    success = await PaymentMethodsService.toggle_method(method_id, enabled)
    
    # Audit log
    audit_id = await _log_audit(admin_id, "payment_method_toggle", method_id, {"enabled": enabled})
    
    response = mutation_ok(
        data={"id": method_id, "enabled": enabled},
        audit_id=audit_id
    )
    
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response


@payment_methods_router.post("/{method_id}/qr")
async def upload_qr_code(
    method_id: str,
    qr_image: UploadFile = File(...),
    admin_id: str = Depends(require_admin_bearer)
):
    """Upload QR code image for payment method"""
    # Check exists
    existing = await PaymentMethodsService.get_method(method_id)
    if not existing:
        raise NotFoundException("Payment method not found")
    
    # Validate file type
    allowed_types = ["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"]
    content_type = qr_image.content_type or ""
    if content_type not in allowed_types:
        raise BadRequestException(f"Invalid file type. Allowed: {', '.join(allowed_types)}")
    
    # Read content
    content = await qr_image.read()
    
    # Limit size (5MB)
    if len(content) > 5 * 1024 * 1024:
        raise BadRequestException("File too large. Maximum 5MB")
    
    # Generate filename
    ext = qr_image.filename.split(".")[-1] if "." in qr_image.filename else "png"
    filename = f"qr_{method_id}_{uuid.uuid4().hex[:8]}.{ext}"
    
    # Save file
    upload_dir = os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "qr")
    os.makedirs(upload_dir, exist_ok=True)
    
    file_path = os.path.join(upload_dir, filename)
    with open(file_path, "wb") as f:
        f.write(content)
    
    # Update payment method with QR URL
    qr_url = f"/api/uploads/qr/{filename}"
    await PaymentMethodsService.update_qr_code(method_id, qr_url)
    
    # Audit log
    audit_id = await _log_audit(admin_id, "payment_method_qr_upload", method_id, {"filename": filename})
    
    return mutation_ok(
        data={"qr_image_url": qr_url},
        audit_id=audit_id
    )


# ========================================
# Client-facing endpoint
# ========================================

client_payment_methods_router = APIRouter(prefix="/api/payment-methods", tags=["Payment Methods"])

# Also create v1/portal version for frontend compatibility
portal_payment_methods_router = APIRouter(prefix="/api/v1/portal", tags=["Portal Payment Methods"])


@portal_payment_methods_router.get("/payment-methods")
async def get_portal_payment_methods_v1(flow: str = "deposit"):
    """Get payment methods for portal - /api/v1/portal/payment-methods?flow=... endpoint"""
    methods = await PaymentMethodsService.get_methods(flow)
    
    # Filter based on flow
    filtered = []
    for m in methods:
        if not m.get("enabled", True):
            continue
        if flow == "deposit" and not m.get("deposit_enabled", True):
            continue
        if flow == "withdraw" and not m.get("withdraw_enabled", True):
            continue
        
        filtered.append({
            "id": m["id"],
            "method": m.get("method", m.get("name", "")),
            "title": m.get("title", m.get("name", "")),
            "display_name": m.get("title", m.get("name", "")),
            "name": m.get("name", m.get("title", "")),
            "method_details": m.get("method_details", ""),
            "account_info": m.get("method_details", ""),
            "qr_image_url": m.get("qr_image_url") or m.get("qr_code_url"),
            "bonus_percent": m.get("bonus_percent", 0),
            "fee_percent": m.get("fee_percent", 0),
            "min_amount": m.get("min_amount", 10),
            "max_amount": m.get("max_amount", 10000),
            "instructions": m.get("instructions", "")
        })
    
    return {"payment_methods": filtered}


@client_payment_methods_router.get("")
async def get_available_payment_methods(flow: str = "deposit"):
    """Get enabled payment methods for clients"""
    methods = await PaymentMethodsService.get_methods(flow)
    # Filter to only enabled methods and remove sensitive fields
    return {
        "methods": [
            {
                "id": m["id"],
                "method": m["method"],
                "title": m["title"],
                "method_details": m["method_details"],
                "qr_code_url": m.get("qr_code_url"),
                "bonus_percent": m.get("bonus_percent", 0),
                "min_amount": m.get("min_amount", 0),
                "max_amount": m.get("max_amount", 10000)
            }
            for m in methods if m.get("enabled", True)
        ]
    }


@client_payment_methods_router.get("/portal/{flow}")
async def get_portal_payment_methods(flow: str):
    """Get payment methods for portal - matches /api/payment-methods?flow=... response"""
    methods = await PaymentMethodsService.get_methods(flow)
    return {
        "methods": [
            {
                "id": m["id"],
                "method": m["method"],
                "title": m["title"],
                "method_details": m["method_details"],
                "qr_code_url": m.get("qr_code_url"),
                "bonus_percent": m.get("bonus_percent", 0),
                "min_amount": m.get("min_amount", 0),
                "max_amount": m.get("max_amount", 10000)
            }
            for m in methods if m.get("enabled", True)
        ]
    }
