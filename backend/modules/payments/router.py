"""
Payment Router - /api/requests/* endpoints (Client)
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from pydantic import BaseModel
from typing import Optional
from .service import PaymentService
from shared.auth_deps import get_current_user
from shared.idempotency import check_idempotency, save_idempotency

router = APIRouter(prefix="/api/requests", tags=["Payments"])


class DepositRequest(BaseModel):
    amount: float
    payment_method_id: Optional[str] = None
    payment_method_name: Optional[str] = None
    proof_image_url: Optional[str] = None
    notes: Optional[str] = None


class WithdrawalRequest(BaseModel):
    amount: float
    payment_method_id: Optional[str] = None
    payment_method_name: Optional[str] = None
    payout_details: Optional[dict] = None


@router.post("/deposit")
async def create_deposit(
    request: DepositRequest,
    user_id: str = Depends(get_current_user),
    x_idempotency_key: Optional[str] = Header(None, alias="X-Idempotency-Key")
):
    """Create deposit request"""
    if request.amount <= 0:
        raise HTTPException(400, "Amount must be positive")
    
    # Validate promo code if provided in notes
    promo_code = None
    if request.notes and "Promo:" in request.notes:
        promo_code = request.notes.split("Promo:")[1].strip().split()[0].upper()
        
        # Validate promo code (check if exists and not expired)
        # This is a placeholder - implement actual promo validation
        try:
            from modules.promo.service import PromoService
            if hasattr(PromoService, '_db') and PromoService._db:
                promo = await PromoService._db.promo_codes.find_one({"code": promo_code})
                if not promo:
                    raise HTTPException(400, f"Invalid promo code: {promo_code}")
                if not promo.get("active", True):
                    raise HTTPException(400, f"Promo code expired: {promo_code}")
        except ImportError:
            pass  # Promo module not available
    
    # PATCH15: Idempotency check (prevents duplicate writes on replay)
    if x_idempotency_key:
        cached = await check_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id="",
            endpoint="/api/requests/deposit",
            user_id=user_id
        )
        if cached:
            return cached

    result, error = await PaymentService.create_deposit_request(
        user_id=user_id,
        amount=request.amount,
        payment_method_id=request.payment_method_id,
        payment_method_name=request.payment_method_name,
        proof_image_url=request.proof_image_url,
        notes=request.notes
    )
    
    if error:
        raise HTTPException(400, error)
    
    # PATCH15: Cache successful response for idempotent replay
    if x_idempotency_key:
        await save_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id="",
            endpoint="/api/requests/deposit",
            response=result,
            status_code=200,
            user_id=user_id
        )

    return result


@router.post("/withdraw")
async def create_withdrawal(
    request: WithdrawalRequest,
    user_id: str = Depends(get_current_user),
    x_idempotency_key: Optional[str] = Header(None, alias="X-Idempotency-Key")
):
    """Create withdrawal request"""
    if request.amount <= 0:
        raise HTTPException(400, "Amount must be positive")
    
    # PATCH15: Idempotency check (prevents duplicate writes on replay)
    if x_idempotency_key:
        cached = await check_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id="",
            endpoint="/api/requests/withdraw",
            user_id=user_id
        )
        if cached:
            return cached

    result, error = await PaymentService.create_withdrawal_request(
        user_id=user_id,
        amount=request.amount,
        payment_method_id=request.payment_method_id,
        payment_method_name=request.payment_method_name,
        payout_details=request.payout_details
    )
    
    if error:
        raise HTTPException(400, error)
    
    # PATCH15: Cache successful response for idempotent replay
    if x_idempotency_key:
        await save_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id="",
            endpoint="/api/requests/withdraw",
            response=result,
            status_code=200,
            user_id=user_id
        )

    return result


@router.get("/my-requests")
async def get_my_requests(
    type: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(50, le=100),
    user_id: str = Depends(get_current_user)
):
    """Get my payment requests"""
    requests = await PaymentService.get_user_requests(
        user_id=user_id,
        request_type=type,
        status=status,
        limit=limit
    )
    return {"requests": requests}


@router.get("/history")
async def get_requests_history(
    type: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(50, le=100),
    user_id: str = Depends(get_current_user)
):
    """Get payment request history (alias of my-requests)"""
    requests = await PaymentService.get_user_requests(
        user_id=user_id,
        request_type=type,
        status=status,
        limit=limit
    )
    return {"requests": requests, "history": requests}
