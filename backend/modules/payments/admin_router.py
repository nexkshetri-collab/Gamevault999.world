"""
Admin Payment Router - /api/admin/requests/* endpoints
Contract-compliant implementation for Admin API v1.0
"""
import uuid
import os
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, Header
from typing import Optional
from pydantic import BaseModel

from .service import PaymentService
from shared.auth_deps import require_admin_bearer
from shared.responses import list_envelope, mutation_ok, paginate_response, decode_cursor
from shared.exceptions import (
    NotFoundException,
    ConflictException,
    InvalidStateTransitionException,
    BadRequestException
)
from shared.idempotency import get_idempotency_key, check_idempotency, save_idempotency
from database import get_db


admin_router = APIRouter(prefix="/api/admin/requests", tags=["Admin Payments"])


# ========================================
# Constants
# ========================================

REJECTION_REASONS = [
    {"code": "invalid_proof", "label": "Invalid proof image"},
    {"code": "amount_mismatch", "label": "Amount doesn't match"},
    {"code": "insufficient_funds", "label": "Insufficient funds"},
    {"code": "suspicious_activity", "label": "Suspicious activity"},
    {"code": "duplicate_request", "label": "Duplicate request"},
    {"code": "payment_not_received", "label": "Payment not received"},
    {"code": "wrong_payment_method", "label": "Wrong payment method"},
    {"code": "other", "label": "Other reason"}
]


# ========================================
# Audit Helper
# ========================================

async def _log_audit(admin_id: str, action: str, target_type: str, target_id: str, details: dict = None) -> Optional[str]:
    """Log admin action to audit trail, returns audit_id"""
    try:
        from modules.admin.permissions import PermissionsService
        audit_id = str(uuid.uuid4())
        await PermissionsService.log_action(admin_id, action, target_type, target_id, details or {})
        return audit_id
    except Exception:
        return None


# ========================================
# List Endpoints
# ========================================

@admin_router.get("")
async def get_all_requests(
    status: Optional[str] = None,
    type: Optional[str] = None,
    limit: int = Query(50, ge=1, le=500),
    cursor: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Get all payment requests with pagination.
    
    Returns contract-compliant list envelope.
    """
    db = get_db()
    
    # Decode cursor
    cursor_data = decode_cursor(cursor)
    skip = cursor_data.get("skip", 0)
    
    # Build query
    query = {}
    if status:
        query["status"] = status
    if type:
        query["type"] = type
    
    # Get total count (expensive for large collections, so optional)
    total = await db.payment_requests.count_documents(query) if skip == 0 else None
    
    # Fetch items
    requests = await db.payment_requests.find(
        query,
        {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    # Enrich with username and payment method name
    for req in requests:
        # User info
        user = await db.users.find_one({"id": req.get("user_id")}, {"_id": 0, "username": 1, "email": 1})
        if user:
            req["username"] = user.get("username")
            req["email"] = user.get("email")
        
        # Payment method info - ensure method name is included
        if not req.get("payment_method_name") and req.get("payment_method_id"):
            method = await db.payment_methods.find_one(
                {"id": req.get("payment_method_id")},
                {"_id": 0, "title": 1, "name": 1}
            )
            if method:
                req["payment_method_name"] = method.get("title") or method.get("name")
    
    return paginate_response(requests, skip, limit, total)


@admin_router.get("/pending")
async def get_pending_requests(
    type: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get pending requests summary"""
    db = get_db()
    
    query = {"status": "pending"}
    if type:
        query["type"] = type
    
    requests = await db.payment_requests.find(
        query,
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Enrich with username and payment method name
    for req in requests:
        # User info
        user = await db.users.find_one({"id": req.get("user_id")}, {"_id": 0, "username": 1})
        if user:
            req["username"] = user.get("username")
        
        # Payment method info - ensure method name is included
        if not req.get("payment_method_name") and req.get("payment_method_id"):
            method = await db.payment_methods.find_one(
                {"id": req.get("payment_method_id")},
                {"_id": 0, "title": 1, "name": 1}
            )
            if method:
                req["payment_method_name"] = method.get("title") or method.get("name")
    
    return list_envelope(requests, total=len(requests), has_more=False)


@admin_router.get("/pending-count")
async def get_pending_count(admin_id: str = Depends(require_admin_bearer)):
    """Get pending request counts"""
    db = get_db()
    
    deposits = await db.payment_requests.count_documents({"type": "deposit", "status": "pending"})
    withdrawals = await db.payment_requests.count_documents({"type": "withdrawal", "status": "pending"})
    
    return {
        "deposits": deposits,
        "withdrawals": withdrawals,
        "total": deposits + withdrawals
    }


@admin_router.get("/rejection-reasons")
async def get_rejection_reasons(admin_id: str = Depends(require_admin_bearer)):
    """Get available rejection reason codes"""
    return list_envelope(REJECTION_REASONS, total=len(REJECTION_REASONS), has_more=False)


@admin_router.get("/stats")
async def get_request_stats(admin_id: str = Depends(require_admin_bearer)):
    """Get payment request statistics"""
    db = get_db()
    
    # Get pending counts
    pending_deposits = await db.payment_requests.count_documents({"type": "deposit", "status": "pending"})
    pending_withdrawals = await db.payment_requests.count_documents({"type": "withdrawal", "status": "pending"})
    
    # Get today's counts
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_str = today_start.isoformat()
    
    approved_today = await db.payment_requests.count_documents({
        "status": "approved",
        "updated_at": {"$gte": today_str}
    })
    
    rejected_today = await db.payment_requests.count_documents({
        "status": "rejected",
        "updated_at": {"$gte": today_str}
    })
    
    # Calculate pending amount
    pending_requests = await db.payment_requests.find(
        {"status": "pending"},
        {"_id": 0, "amount": 1}
    ).to_list(1000)
    
    total_pending_amount = sum(r.get("amount", 0) for r in pending_requests)
    
    return {
        "pending_deposits": pending_deposits,
        "pending_withdrawals": pending_withdrawals,
        "approved_today": approved_today,
        "rejected_today": rejected_today,
        "total_pending_amount": total_pending_amount
    }


# ========================================
# Single Resource Endpoints
# ========================================

@admin_router.get("/{request_id}")
async def get_request(
    request_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Get single payment request with expanded details.
    
    Returns 404 if not found.
    """
    db = get_db()
    
    request = await db.payment_requests.find_one(
        {"id": request_id},
        {"_id": 0}
    )
    
    if not request:
        raise NotFoundException("Payment request not found")
    
    # Enrich with user details
    user = await db.users.find_one(
        {"id": request.get("user_id")},
        {"_id": 0, "username": 1, "email": 1}
    )
    if user:
        request["username"] = user.get("username")
        request["email"] = user.get("email")
    
    # Enrich with payment method details
    if request.get("payment_method"):
        method = await db.payment_methods.find_one(
            {"id": request.get("payment_method")},
            {"_id": 0, "title": 1}
        )
        if method:
            request["payment_method_title"] = method.get("title")
    
    # Enrich with approver details if approved
    if request.get("approved_by"):
        approver = await db.users.find_one(
            {"id": request.get("approved_by")},
            {"_id": 0, "username": 1}
        )
        if approver:
            request["approved_by_username"] = approver.get("username")
    
    return request


@admin_router.get("/{request_id}/proof")
async def get_request_proof(
    request_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Get proof image metadata for payment request.
    
    Returns 404 if request not found or has no proof.
    """
    db = get_db()
    
    request = await db.payment_requests.find_one(
        {"id": request_id},
        {"_id": 0, "proof_url": 1, "proof_image_url": 1, "proof_uploaded_at": 1, "created_at": 1}
    )
    
    if not request:
        raise NotFoundException("Payment request not found")
    
    # Support both field names for consistency
    proof_url = request.get("proof_image_url") or request.get("proof_url")
    if not proof_url:
        raise NotFoundException("No proof image for this request")
    
    # Try to get file info
    file_size = None
    mime_type = None
    
    # Check if it's a local file
    if proof_url.startswith("/api/uploads/") or proof_url.startswith("/uploads/"):
        filename = proof_url.split("/")[-1]
        upload_dir = os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "proofs")
        file_path = os.path.join(upload_dir, filename)
        
        if os.path.exists(file_path):
            file_size = os.path.getsize(file_path)
            # Infer mime type from extension
            ext = filename.split(".")[-1].lower() if "." in filename else ""
            mime_map = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}
            mime_type = mime_map.get(ext, "application/octet-stream")
    
    return {
        "proof_url": proof_url,
        "proof_image_url": proof_url,  # Include both for frontend compatibility
        "uploaded_at": request.get("proof_uploaded_at") or request.get("created_at"),
        "file_size": file_size,
        "mime_type": mime_type
    }


# ========================================
# Mutation Endpoints
# ========================================

@admin_router.post("/{request_id}/approve")
async def approve_request(
    request_id: str,
    notes: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """
    Approve payment request.
    
    Supports idempotency via X-Idempotency-Key header.
    """
    endpoint = f"requests/{request_id}/approve"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    db = get_db()
    
    # Get current request state
    request = await db.payment_requests.find_one({"id": request_id}, {"_id": 0})
    if not request:
        raise NotFoundException("Payment request not found")
    
    current_status = request.get("status")
    
    # Check state transitions
    if current_status == "approved":
        raise ConflictException(
            "Request already approved",
            details={"current_status": current_status, "approved_at": request.get("approved_at")}
        )
    
    if current_status == "rejected":
        raise InvalidStateTransitionException(
            "Cannot approve rejected request",
            details={"current_status": current_status, "allowed_from": ["pending"]}
        )
    
    if current_status != "pending":
        raise InvalidStateTransitionException(
            f"Cannot approve request with status '{current_status}'",
            details={"current_status": current_status, "allowed_from": ["pending"]}
        )
    
    # Perform approval
    success, message = await PaymentService.approve_request(request_id, notes)
    
    if not success:
        raise BadRequestException(message)
    
    # Log audit
    audit_id = await _log_audit(admin_id, "deposit_approve" if request.get("type") == "deposit" else "withdrawal_approve", 
                                "payment_request", request_id, {"notes": notes})
    
    # Publish activity event
    try:
        from modules.admin.activity_stream import publish_activity
        await publish_activity(
            "payment_request.approved", admin_id, "payment_request", request_id,
            {"type": request.get("type"), "amount": request.get("amount"), "notes": notes}
        )
    except Exception:
        pass
    
    # Get updated request
    updated = await db.payment_requests.find_one({"id": request_id}, {"_id": 0, "id": 1, "status": 1, "approved_at": 1, "approved_by": 1})
    
    response = mutation_ok(
        data={
            "id": request_id,
            "status": "approved",
            "approved_at": updated.get("approved_at") if updated else datetime.now(timezone.utc).isoformat(),
            "approved_by": admin_id
        },
        audit_id=audit_id
    )
    
    # Cache response for idempotency
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response


@admin_router.post("/{request_id}/reject")
async def reject_request(
    request_id: str,
    reason: str = Query(..., description="Rejection reason code"),
    custom_reason: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """
    Reject payment request.
    
    Supports idempotency via X-Idempotency-Key header.
    """
    endpoint = f"requests/{request_id}/reject"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    db = get_db()
    
    # Get current request state
    request = await db.payment_requests.find_one({"id": request_id}, {"_id": 0})
    if not request:
        raise NotFoundException("Payment request not found")
    
    current_status = request.get("status")
    
    # Check state transitions
    if current_status == "rejected":
        raise ConflictException(
            "Request already rejected",
            details={"current_status": current_status}
        )
    
    if current_status != "pending":
        raise InvalidStateTransitionException(
            f"Cannot reject request with status '{current_status}'",
            details={"current_status": current_status, "allowed_from": ["pending"]}
        )
    
    # Build full reason
    full_reason = reason
    if custom_reason:
        full_reason = f"{reason}: {custom_reason}"
    
    # Perform rejection
    success, message = await PaymentService.reject_request(request_id, full_reason)
    
    if not success:
        raise BadRequestException(message)
    
    # Log audit
    audit_id = await _log_audit(admin_id, "deposit_reject" if request.get("type") == "deposit" else "withdrawal_reject",
                                "payment_request", request_id, {"reason": full_reason})
    
    # Publish activity event
    try:
        from modules.admin.activity_stream import publish_activity
        await publish_activity(
            "payment_request.rejected", admin_id, "payment_request", request_id,
            {"type": request.get("type"), "amount": request.get("amount"), "reason": full_reason}
        )
    except Exception:
        pass
    
    response = mutation_ok(
        data={
            "id": request_id,
            "status": "rejected",
            "rejection_reason": full_reason
        },
        audit_id=audit_id
    )
    
    # Cache response for idempotency
    await save_idempotency(idempotency_key, admin_id, endpoint, response)
    
    return response



@admin_router.post("/{request_id}/complete")
async def complete_request(
    request_id: str,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: Optional[str] = Depends(get_idempotency_key)
):
    """
    Mark approved withdrawal as completed (Set Paid).
    
    CANONICAL PATH: Delegates to OpsService.complete_withdrawal
    This ensures single source of truth for withdrawal completion logic.
    
    Only allowed for approved withdrawal requests.
    """
    endpoint = f"requests/{request_id}/complete"
    
    # Check idempotency
    cached = await check_idempotency(idempotency_key, admin_id, endpoint)
    if cached:
        return cached
    
    db = get_db()
    
    # Get current request state
    request = await db.payment_requests.find_one({"id": request_id}, {"_id": 0})
    if not request:
        raise NotFoundException("Payment request not found")
    
    # Only withdrawals can be completed via this endpoint
    if request.get("type") != "withdrawal":
        raise BadRequestException(
            f"Cannot complete {request.get('type')} request via this endpoint. Only withdrawals supported."
        )
    
    current_status = request.get("status")
    
    # Check state transitions
    if current_status == "completed":
        raise ConflictException(
            "Request already completed",
            details={"current_status": current_status}
        )
    
    if current_status != "approved":
        raise InvalidStateTransitionException(
            f"Cannot complete request with status '{current_status}'",
            details={"current_status": current_status, "allowed_from": ["approved"]}
        )
    
    # DELEGATE TO OPSSERVICE (CANONICAL SOURCE OF TRUTH)
    from modules.admin.ops import OpsService
    OpsService.set_db(db)
    
    try:
        result = await OpsService.complete_withdrawal(request_id, admin_id)
        
        # Log audit
        audit_id = await _log_audit(admin_id, "withdrawal_completed", "payment_request", request_id, result.get("data", {}))
        
        # Publish activity event
        try:
            from modules.admin.activity_stream import publish_activity
            await publish_activity(
                "payment_request.completed", admin_id, "payment_request", request_id,
                {"type": "withdrawal", "amount": request.get("amount")}
            )
        except Exception:
            pass
        
        response = mutation_ok(
            data={
                "id": request_id,
                "status": "completed",
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "completed_by": admin_id,
                **result.get("data", {})
            },
            audit_id=audit_id
        )
        
        # Cache response for idempotency
        await save_idempotency(idempotency_key, admin_id, endpoint, response)
        
        return response
        
    except HTTPException as e:
        # Re-raise HTTP exceptions from OpsService
        raise
    except Exception as e:
        raise BadRequestException(str(e))


@admin_router.post("/{request_id}/resend-telegram")
async def resend_telegram_notification(
    request_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Resend Telegram notification for payment request.
    
    Wraps the existing telegram resend functionality with admin auth.
    """
    db = get_db()
    
    # Verify request exists
    request = await db.payment_requests.find_one({"id": request_id}, {"_id": 0})
    if not request:
        raise NotFoundException("Payment request not found")
    
    # Try to send telegram notification
    message_sent = False
    telegram_message_id = None
    
    try:
        from routers.telegram_handler import TelegramHandler
        
        # Format notification message
        req_type = request.get("type", "payment").title()
        amount = request.get("amount", 0)
        status = request.get("status", "unknown")
        
        message = f"📢 Payment Request Update\n\n"
        message += f"Type: {req_type}\n"
        message += f"Amount: ${amount:.2f}\n"
        message += f"Status: {status.upper()}\n"
        message += f"Request ID: {request_id[:8]}..."
        
        result = await TelegramHandler.send_notification(message)
        if result:
            message_sent = True
            telegram_message_id = str(result.get("message_id")) if isinstance(result, dict) else None
    except Exception as e:
        # Don't fail the request, just report failure
        pass
    
    return mutation_ok(
        data={
            "message_sent": message_sent,
            "telegram_message_id": telegram_message_id
        },
        audit_id=None  # No audit for notification resend
    )
