from shared.idempotency import get_idempotency_key, check_idempotency, save_idempotency
"""
Webhook Router - External Client Integration Endpoints

Implements webhook endpoints for external clients (Chatwoot, frontend-only sites):
- User upsert (create/find user)
- Magic link generation
- Account linking via link codes
- Walletless order processing
- Payment methods for external clients
- Order status lookup

All endpoints require X-Webhook-Token header for authentication.
"""
import uuid
import secrets
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Header, Depends, Body, Query, Request
from pydantic import BaseModel, Field

from database import get_db
from modules.webhooks.service import WebhookService
from modules.wallet.service import WalletService
from modules.referrals.service import ReferralService

from shared.auth_deps import require_admin_bearer
from modules.webhooks.schemas import WebhookClientRegisterRequest

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/webhooks", tags=["Webhooks"])


# ========================================
# WEBHOOK EVENT LOGGING
# ========================================

async def log_webhook_event(
    db,
    event_type: str,
    external_order_id: str = None,
    source: str = None,
    webhook_client_id: str = None,
    payload_summary: dict = None,
    result_status: str = "success",
    error_message: str = None,
    related_ids: dict = None
):
    """
    Log webhook event for audit trail.

    PATCH 6: Implements webhook_events collection logging.
    """
    event = {
        "id": str(uuid.uuid4()),
        "event_type": event_type,
        "external_order_id": external_order_id,
        "source": source,
        "webhook_client_id": webhook_client_id,
        "payload_summary": payload_summary or {},
        "result_status": result_status,
        "error_message": error_message,
        "related_ids": related_ids or {},
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    try:
        await db.webhook_events.insert_one(event)
        logger.debug(f"Logged webhook event: {event_type} - {result_status}")
    except Exception as e:
        logger.error(f"Failed to log webhook event: {e}")


# ========================================
# REQUEST/RESPONSE MODELS
# ========================================

class ClientUpsertRequest(BaseModel):
    """Request to create/find user from external identity"""
    external_id: str = Field(..., description="External system user ID (e.g., Chatwoot contact ID)")
    source: str = Field(..., description="Source identifier: chatwoot|external:<site>")
    name: Optional[str] = Field(None, description="User's display name")
    phone: Optional[str] = Field(None, description="User's phone number")
    email: Optional[str] = Field(None, description="User's email address")
    referral_code: Optional[str] = Field(None, description="Referral code (optional one-time lifetime link)")
    metadata: Optional[dict] = Field(default_factory=dict, description="Additional metadata")


class ClientUpsertResponse(BaseModel):
    """Response from user upsert"""
    user_id: str
    username: str
    is_new: bool
    external_identity_linked: bool
    source: str


class ApplyReferralRequest(BaseModel):
    """Apply referral code to an existing user (one-time lifetime)."""
    referral_code: str = Field(..., min_length=4, max_length=32)
    user_id: Optional[str] = Field(None, description="Internal user id")
    external_id: Optional[str] = Field(None, description="External user id")
    source: Optional[str] = Field(None, description="Source (required if external_id is provided)")


class ApplyReferralResponse(BaseModel):
    status: str
    user_id: str
    referred_by: Optional[str] = None
    referral_code_used: Optional[str] = None


class MagicLinkRequest(BaseModel):
    """Request to generate magic link for user"""
    external_id: Optional[str] = Field(None, description="External user ID")
    user_id: Optional[str] = Field(None, description="Internal user ID")
    source: str = Field(..., description="Source identifier")


class MagicLinkResponse(BaseModel):
    """Response with magic link details"""
    magic_link_url: str
    token: str
    expires_at: str
    expires_in_minutes: int = 10
    requires_password_set: bool


class LinkCodeConsumeRequest(BaseModel):
    """Request to consume link code and bind external identity"""
    link_code: str = Field(..., min_length=6, max_length=10)
    external_id: str = Field(..., description="External user ID to bind")
    source: str = Field(..., description="Source identifier")
    conversation_id: Optional[str] = Field(None, description="Chatwoot conversation ID")
    contact_id: Optional[str] = Field(None, description="Chatwoot contact ID")


class WebhookOrderRequest(BaseModel):
    """Request to create walletless order"""
    source: str = Field(..., description="chatwoot|external:<site>")
    external_order_id: str = Field(..., description="Unique order ID from external system (idempotency key)")
    external_user_id: str = Field(..., description="External user identifier")
    client: Optional[dict] = Field(default_factory=dict, description="Client info: {name, phone, email}")
    payment_method_code: str = Field(..., description="Payment method code")
    order: dict = Field(..., description="Order details: {type, game_id, amount, proof_image_url}")


class WebhookOrderResponse(BaseModel):
    """Response from order creation"""
    order_id: str
    external_order_id: str
    status: str
    user_id: Optional[str]
    payment_request_id: Optional[str]
    message: str


class PaymentMethodWebhookResponse(BaseModel):
    """Payment method details for webhook clients"""
    id: str
    code: str
    name: str
    flow: str
    qr_image_url: Optional[str]
    details: Optional[str]
    instructions: Optional[str]
    min_amount: Optional[float]
    max_amount: Optional[float]


# ========================================
# WEBHOOK AUTH DEPENDENCY
# ========================================

async def verify_webhook_token(x_webhook_token: str = Header(None, alias="X-Webhook-Token")) -> dict:
    """
    Verify webhook authentication token.
    Token must match a registered webhook client in the database.

    Returns the webhook client configuration.
    """
    if not x_webhook_token:
        raise HTTPException(status_code=401, detail="Missing X-Webhook-Token header")

    db = get_db()

    # Find webhook client by token (support both 'token' and 'api_token' fields)
    client = await db.webhook_clients.find_one(
        {
            "$or": [
                {"token": x_webhook_token},
                {"api_token": x_webhook_token}
            ],
            "enabled": True
        },
        {"_id": 0}
    )

    if not client:
        raise HTTPException(status_code=401, detail="Invalid or disabled webhook token")

    return client


def _webhook_scope_id(webhook_client: dict) -> str:
    return str(
        webhook_client.get("id")
        or webhook_client.get("_id")
        or webhook_client.get("name")
        or "webhook_client"
    )


# ========================================
# ENDPOINT: USER UPSERT
# ========================================

@router.post("/clients/upsert", response_model=ClientUpsertResponse)
async def upsert_client(
    request: ClientUpsertRequest,
    webhook_client: dict = Depends(verify_webhook_token)
):
    """
    Create or find user from external identity.

    Flow:
    1. Check if external_id is already linked to a user
    2. If not, check if phone/email matches existing user
    3. If no match, auto-create new user
    4. Link external identity
    5. (NEW) If referral_code provided, apply it one-time (lifetime link)
    6. Return user info with link status
    """
    db = get_db()

    # Normalize source
    source = request.source.lower()

    # 1. Check if external_id is already linked
    existing_link = await db.external_identities.find_one({
        "external_id": request.external_id,
        "source": source
    }, {"_id": 0})

    if existing_link:
        # User already linked
        user = await db.users.find_one({"id": existing_link["user_id"]}, {"_id": 0, "password_hash": 0})
        if user:
            return ClientUpsertResponse(
                user_id=user["id"],
                username=user["username"],
                is_new=False,
                external_identity_linked=True,
                source=source
            )

    # 2. Try to find user by phone or email
    user = None
    if request.phone:
        user = await db.users.find_one({"phone": request.phone}, {"_id": 0, "password_hash": 0})
    if not user and request.email:
        user = await db.users.find_one({"email": request.email}, {"_id": 0, "password_hash": 0})

    is_new = False

    if not user:
        # 3. Auto-create new user
        is_new = True
        user_id = str(uuid.uuid4())

        # Generate unique username
        base_username = request.name.lower().replace(" ", "_")[:12] if request.name else f"user_{user_id[:6]}"
        username = base_username
        counter = 1
        while await db.users.find_one({"username": username}):
            username = f"{base_username}_{counter}"
            counter += 1

        # Generate referral code
        referral_code = ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(8))

        user = {
            "id": user_id,
            "username": username,
            "email": request.email,
            "phone": request.phone,
            "display_name": request.name,
            "role": "user",
            "referral_code": referral_code,
            "tier": "starter",
            "has_password": False,  # No password yet - must set via magic link
            "origin": source,
            "disabled": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }

        await db.users.insert_one(user)
        # Ensure wallet exists via canonical service (idempotent).
        try:
            await WalletService.get_balance(str(user_id))
        except Exception:
            # Non-fatal: wallet will be lazily created on first balance access.
            pass

        user.pop("_id", None)
        logger.info(f"Created new user {user_id} from webhook source {source}")

    # 4. Link external identity if not already linked
    await db.external_identities.update_one(
        {"external_id": request.external_id, "source": source},
        {"$set": {
            "external_id": request.external_id,
            "source": source,
            "user_id": user["id"],
            "metadata": request.metadata,
            "linked_at": datetime.now(timezone.utc).isoformat()
        }},
        upsert=True
    )

    # 5. (NEW) Apply referral code if provided (do not break upsert on failure)
    if request.referral_code:
        try:
            ReferralService.set_db(db)
            await ReferralService.apply_referral_code(
                user_id=user["id"],
                referral_code=request.referral_code,
                source=source
            )
        except ValueError as e:
            await log_webhook_event(
                db,
                event_type="referral_apply_failed",
                source=source,
                webhook_client_id=_webhook_scope_id(webhook_client),
                payload_summary={
                    "external_id": request.external_id,
                    "user_id": user.get("id"),
                    "referral_code": request.referral_code,
                },
                result_status="error",
                error_message=str(e),
                related_ids={"user_id": user.get("id")}
            )

    return ClientUpsertResponse(
        user_id=user["id"],
        username=user["username"],
        is_new=is_new,
        external_identity_linked=True,
        source=source
    )


# ========================================
# ENDPOINT: APPLY REFERRAL CODE (ONE-TIME)
# ========================================

@router.post("/referrals/apply", response_model=ApplyReferralResponse)
async def apply_referral(
    payload: ApplyReferralRequest,
    request: Request,
    webhook_client: dict = Depends(verify_webhook_token),
    idempotency_key: str | None = Depends(get_idempotency_key),
):
    """
    Apply a referral code to an existing user (one-time lifetime).

    Use cases:
    - Chatwoot: user created via /clients/upsert first, then later user sends referral code in chat.
    - External referral site: user exists, then apply code once.

    Identification:
    - Provide user_id OR (external_id + source)
    """
    db = get_db()
    scope_id = _webhook_scope_id(webhook_client)

    if idempotency_key:
        cached = await check_idempotency(idempotency_key, scope_id, request.url.path)
        if cached is not None:
            return cached

    user_id = payload.user_id
    source = (payload.source or "webhook").lower()

    if not user_id:
        if not payload.external_id or not payload.source:
            raise HTTPException(status_code=400, detail="Provide either user_id or (external_id + source)")
        identity = await db.external_identities.find_one(
            {"external_id": payload.external_id, "source": payload.source.lower()},
            {"_id": 0}
        )
        if not identity:
            raise HTTPException(status_code=404, detail="External identity not linked")
        user_id = identity["user_id"]
        source = payload.source.lower()

    try:
        ReferralService.set_db(db)
        res = await ReferralService.apply_referral_code(
            user_id=user_id,
            referral_code=payload.referral_code,
            source=source
        )
    except ValueError as e:
        await log_webhook_event(
            db,
            event_type="referral_apply",
            source=source,
            webhook_client_id=scope_id,
            payload_summary={"user_id": user_id, "external_id": payload.external_id, "referral_code": payload.referral_code},
            result_status="error",
            error_message=str(e),
            related_ids={"user_id": user_id}
        )
        raise HTTPException(status_code=400, detail=str(e))

    await log_webhook_event(
        db,
        event_type="referral_apply",
        source=source,
        webhook_client_id=scope_id,
        payload_summary={"user_id": user_id, "external_id": payload.external_id, "referral_code": payload.referral_code},
        result_status="success",
        related_ids={"user_id": user_id, "referred_by": res.get("referred_by")}
    )

    response = ApplyReferralResponse(
        status=res.get("status", "linked"),
        user_id=res["user_id"],
        referred_by=res.get("referred_by"),
        referral_code_used=res.get("referral_code_used"),
    )

    if idempotency_key:
        await save_idempotency(idempotency_key, scope_id, request.url.path, response.model_dump())

    return response


# ========================================
# ENDPOINT: MAGIC LINK GENERATION
# ========================================

@router.post("/auth/magic-link", response_model=MagicLinkResponse)
async def generate_magic_link(
    request: MagicLinkRequest,
    webhook_client: dict = Depends(verify_webhook_token)
):
    """
    Generate magic link for user login.

    Magic link:
    - Valid for 10 minutes
    - Single-use
    - If user has no password, they MUST set one on first use

    Can identify user by external_id or user_id.
    """
    db = get_db()

    # Find user
    user = None

    if request.user_id:
        user = await db.users.find_one({"id": request.user_id}, {"_id": 0, "password_hash": 0})
    elif request.external_id:
        # Find via external identity
        identity = await db.external_identities.find_one({
            "external_id": request.external_id,
            "source": request.source.lower()
        }, {"_id": 0})

        if identity:
            user = await db.users.find_one({"id": identity["user_id"]}, {"_id": 0, "password_hash": 0})

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.get("disabled"):
        raise HTTPException(status_code=403, detail="User account is disabled")

    # SPEC COMPLIANCE: Rate limit magic link generation (max 2 per day per user)
    # Per spec section 11: "rate limit magic link generation per identity"
    one_day_ago = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    recent_links_count = await db.magic_links.count_documents({
        "user_id": user["id"],
        "created_at": {"$gte": one_day_ago}
    })

    if recent_links_count >= 2:
        raise HTTPException(
            status_code=429,
            detail="Too many magic link requests. Maximum 2 per day. Try again later."
        )

    # Generate secure token
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    # Determine if password is required
    requires_password = not user.get("has_password", False)

    # Store magic link
    magic_link_id = str(uuid.uuid4())
    await db.magic_links.insert_one({
        "id": magic_link_id,
        "token": token,
        "user_id": user["id"],
        "email": user.get("email"),
        "requires_password": requires_password,
        "status": "pending",
        "origin": request.source.lower(),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "expires_at": expires_at.isoformat(),
        "used_at": None
    })

    # Build magic link URL
    import os
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    magic_link_url = f"{frontend_url}/auth/magic?token={token}"

    logger.info(f"Generated magic link for user {user['id']} from source {request.source}")

    return MagicLinkResponse(
        magic_link_url=magic_link_url,
        token=token,
        expires_at=expires_at.isoformat(),
        expires_in_minutes=10,
        requires_password_set=requires_password
    )


# ========================================
# ENDPOINT: LINK CODE CONSUMPTION
# ========================================

@router.post("/link")
async def consume_link_code(
    request: LinkCodeConsumeRequest,
    db=Depends(get_db),
):
    """Consume a one-time link code to attach an external identity to an existing user.

    Idempotency: if the same external identity retries the same link_code (due to timeouts/retries),
    we return success as long as the link_code was consumed by that same (source, external_id).
    If the code is consumed by another identity, we return 409.
    """
    # 1) Fetch code (active or already used)
    link_doc = await db.link_codes.find_one({"code": request.link_code})
    if not link_doc:
        raise HTTPException(status_code=404, detail="Invalid link code")

    expires_at = link_doc.get("expires_at")
    if expires_at and datetime.now(timezone.utc) > expires_at:
        # Mark expired only once; safe to call repeatedly
        await db.link_codes.update_one(
            {"_id": link_doc["_id"], "status": {"$ne": "expired"}},
            {"$set": {"status": "expired"}},
        )
        raise HTTPException(status_code=400, detail="Link code has expired")

    # 2) If already used, allow idempotent retry only for the same external identity
    status = link_doc.get("status")
    if status == "used":
        if link_doc.get("used_by_source") == request.source and link_doc.get("used_by_external_id") == request.external_id:
            user_id = link_doc.get("user_id")
            if not user_id:
                raise HTTPException(status_code=500, detail="Link code missing user_id")
            # Ensure external identity exists (idempotent upsert)
            await db.external_identities.update_one(
                {"external_id": request.external_id, "source": request.source},
                {"$set": {"user_id": user_id, "updated_at": datetime.now(timezone.utc)}},
                upsert=True,
            )
            return {"success": True, "message": "Link code already consumed"}
        raise HTTPException(status_code=409, detail="Link code already used")

    # 3) Only active codes can be consumed
    if status != "active":
        raise HTTPException(status_code=400, detail=f"Link code not active ({status})")

    user_id = link_doc.get("user_id")
    if not user_id:
        raise HTTPException(status_code=500, detail="Link code missing user_id")

    # 4) Prevent linking an external identity to multiple users
    existing_identity = await db.external_identities.find_one({"external_id": request.external_id, "source": request.source})
    if existing_identity and str(existing_identity.get("user_id")) != str(user_id):
        raise HTTPException(status_code=409, detail="External identity already linked to another user")

    # 5) Atomically mark the code used (CAS). This is the critical concurrency guard.
    now = datetime.now(timezone.utc)
    result = await db.link_codes.update_one(
        {"_id": link_doc["_id"], "status": "active"},
        {"$set": {"status": "used", "used_at": now, "used_by_source": request.source, "used_by_external_id": request.external_id}},
    )

    if result.modified_count == 0:
        # Someone else consumed it between our read and update. Re-check for idempotent retry.
        latest = await db.link_codes.find_one({"_id": link_doc["_id"]})
        if latest and latest.get("status") == "used" and latest.get("used_by_source") == request.source and latest.get("used_by_external_id") == request.external_id:
            await db.external_identities.update_one(
                {"external_id": request.external_id, "source": request.source},
                {"$set": {"user_id": user_id, "updated_at": now}},
                upsert=True,
            )
            return {"success": True, "message": "Link code already consumed"}
        raise HTTPException(status_code=409, detail="Link code already used")

    # 6) Upsert external identity (idempotent)
    await db.external_identities.update_one(
        {"external_id": request.external_id, "source": request.source},
        {"$set": {"user_id": user_id, "updated_at": now}},
        upsert=True,
    )

    # 7) Invalidate/delete link code doc is no longer necessary since status=used
    return {"success": True, "message": "Link code consumed successfully"}


@router.post("/orders", response_model=WebhookOrderResponse)
async def create_walletless_order(
    request: WebhookOrderRequest,
    webhook_client: dict = Depends(verify_webhook_token)
):
    """
    Create walletless order from external client.

    IDEMPOTENT: Safe to retry with same external_order_id.

    Key differences from app orders:
    - Wallet balance NOT affected
    - Payment method bonus_percent NOT applied
    - All other rules apply: game rules, fees, reviewer approval, referral commissions
    """
    db = get_db()

    source = request.source.lower()
    client_id = webhook_client.get("id", "unknown")

    # Build payload summary for logging
    payload_summary = {
        "external_order_id": request.external_order_id,
        "external_user_id": request.external_user_id,
        "payment_method_code": request.payment_method_code,
        "order_type": request.order.get("type"),
        "amount": request.order.get("amount")
    }

    # ========================================
    # IDEMPOTENCY CHECK
    # ========================================
    existing = await db.webhook_orders.find_one({
        "external_order_id": request.external_order_id,
        "source": source
    }, {"_id": 0})

    if existing:
        # Log idempotent hit
        await log_webhook_event(
            db,
            event_type="order_create_idempotent",
            external_order_id=request.external_order_id,
            source=source,
            webhook_client_id=client_id,
            payload_summary=payload_summary,
            result_status="idempotent",
            related_ids={"order_id": existing["id"], "payment_request_id": existing.get("payment_request_id")}
        )

        # Return existing order status
        return WebhookOrderResponse(
            order_id=existing["id"],
            external_order_id=existing["external_order_id"],
            status=existing["status"],
            user_id=existing.get("user_id"),
            payment_request_id=existing.get("payment_request_id"),
            message="Order already exists (idempotent response)"
        )

    # ========================================
    # FIND OR CREATE USER
    # ========================================
    user = None

    # First try external identity
    identity = await db.external_identities.find_one({
        "external_id": request.external_user_id,
        "source": source
    }, {"_id": 0})

    if identity:
        user = await db.users.find_one({"id": identity["user_id"]}, {"_id": 0, "password_hash": 0})

    # Try client info if no identity link
    if not user and request.client:
        if request.client.get("phone"):
            user = await db.users.find_one({"phone": request.client["phone"]}, {"_id": 0, "password_hash": 0})
        if not user and request.client.get("email"):
            user = await db.users.find_one({"email": request.client["email"]}, {"_id": 0, "password_hash": 0})

    # ========================================
    # VALIDATE PAYMENT METHOD
    # ========================================
    payment_method = await db.payment_methods.find_one({
        "code": request.payment_method_code,
        "is_enabled": True
    }, {"_id": 0})

    if not payment_method:
        raise HTTPException(status_code=400, detail=f"Payment method '{request.payment_method_code}' not found or disabled")

    # ========================================
    # VALIDATE ORDER
    # ========================================
    order_data = request.order
    order_type = order_data.get("type")
    amount = order_data.get("amount", 0)
    game_id = order_data.get("game_id")

    if order_type not in ["game_load", "game_redeem"]:
        raise HTTPException(status_code=400, detail="Order type must be 'game_load' or 'game_redeem'")

    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # ========================================
    # CREATE WEBHOOK ORDER
    # ========================================
    order_id = str(uuid.uuid4())

    webhook_order = {
        "id": order_id,
        "external_order_id": request.external_order_id,
        "source": source,
        "external_user_id": request.external_user_id,
        "user_id": user["id"] if user else None,
        "client_info": request.client,
        "payment_method_code": request.payment_method_code,
        "payment_method_id": payment_method.get("id"),
        "order_type": order_type,
        "game_id": game_id,
        "amount": amount,
        "proof_image_url": order_data.get("proof_image_url"),
        "is_walletless": True,  # KEY FLAG: No wallet mutations
        "status": "pending_link" if not user else "pending_approval",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    await db.webhook_orders.insert_one(webhook_order)

    # ========================================
    # CREATE PAYMENT REQUEST IF USER FOUND
    # ========================================
    payment_request_id = None

    if user:
        # Create payment request for reviewer approval
        payment_request_id = str(uuid.uuid4())

        payment_request = {
            "id": payment_request_id,
            "user_id": user["id"],
            "type": "order_payment",  # Distinct type for webhook orders
            "amount": amount,
            "status": "pending",
            "source": source,  # TAG SOURCE
            "is_walletless": True,  # KEY FLAG
            "webhook_order_id": order_id,
            "payment_method_id": payment_method.get("id"),
            "payment_method_name": payment_method.get("name"),
            "payment_method_code": request.payment_method_code,
            "proof_image_url": order_data.get("proof_image_url"),
            "order_type": order_type,
            "game_id": game_id,
            "notes": f"[{source.upper()}] Webhook order - Walletless",
            "created_at": datetime.now(timezone.utc).isoformat()
        }

        await db.payment_requests.insert_one(payment_request)

        # TASK A: Dispatch to reviewer (Telegram or webhook) via ReviewerDispatcher
        from services.reviewer_dispatcher import ReviewerDispatcher
        ReviewerDispatcher.set_db(db)

        # Dispatch in background (non-blocking)
        payment_request_copy = payment_request.copy()
        payment_request_copy.pop('_id', None)  # Remove MongoDB _id
        asyncio.create_task(ReviewerDispatcher.dispatch_payment_request(payment_request_copy))

        # Update webhook order with payment request
        await db.webhook_orders.update_one(
            {"id": order_id},
            {"$set": {
                "status": "pending_approval",
                "payment_request_id": payment_request_id
            }}
        )

        logger.info(f"Created walletless order {order_id} for user {user['id']} from {source}")
    else:
        logger.info(f"Created pending webhook order {order_id} - user not linked yet")

    # PATCH 6: Log successful webhook event
    await log_webhook_event(
        db,
        event_type="order_created",
        external_order_id=request.external_order_id,
        source=source,
        webhook_client_id=client_id,
        payload_summary=payload_summary,
        result_status="success",
        related_ids={
            "order_id": order_id,
            "user_id": user["id"] if user else None,
            "payment_request_id": payment_request_id
        }
    )

    return WebhookOrderResponse(
        order_id=order_id,
        external_order_id=request.external_order_id,
        status=webhook_order["status"],
        user_id=user["id"] if user else None,
        payment_request_id=payment_request_id,
        message="Order created and pending approval" if user else "Order created - waiting for user link"
    )


# ========================================
# ENDPOINT: GET ORDER STATUS
# ========================================

@router.get("/orders/{external_order_id}")
async def get_order_status(
    external_order_id: str,
    source: str = Query(..., description="Source identifier"),
    webhook_client: dict = Depends(verify_webhook_token)
):
    """
    Get status of a webhook order by external_order_id.
    """
    db = get_db()

    order = await db.webhook_orders.find_one({
        "external_order_id": external_order_id,
        "source": source.lower()
    }, {"_id": 0})

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Enrich with payment request status if available
    payment_request = None
    if order.get("payment_request_id"):
        payment_request = await db.payment_requests.find_one(
            {"id": order["payment_request_id"]},
            {"_id": 0}
        )

    return {
        "order_id": order["id"],
        "external_order_id": order["external_order_id"],
        "status": order["status"],
        "user_id": order.get("user_id"),
        "payment_request_id": order.get("payment_request_id"),
        "payment_request_status": payment_request.get("status") if payment_request else None,
        "amount": order["amount"],
        "order_type": order["order_type"],
        "game_id": order.get("game_id"),
        "is_walletless": order.get("is_walletless", True),
        "created_at": order["created_at"]
    }


# ========================================
# ENDPOINT: LIST PAYMENT METHODS
# ========================================

@router.get("/payment-methods", response_model=List[PaymentMethodWebhookResponse])
async def list_payment_methods(
    flow: str = Query("deposit", regex="^(deposit|withdraw)$"),
    webhook_client: dict = Depends(verify_webhook_token)
):
    """
    List enabled payment methods with QR images and details.
    For external clients to display payment options.
    """
    db = get_db()

    # Support both legacy (enabled, deposit_enabled) and new (is_enabled, flow) patterns
    query = {
        "$or": [
            {"is_enabled": True, "flow": flow},
            {"is_enabled": True, "flow": "both"},
            {"enabled": True, f"{flow}_enabled": True, "flow": {"$exists": False}},
            {"enabled": True, "flow": {"$exists": False}}  # Legacy without flow field
        ]
    }

    methods = await db.payment_methods.find(query, {"_id": 0}).to_list(50)

    import os
    backend_url = os.environ.get("REACT_APP_BACKEND_URL", "")

    result = []
    for m in methods:
        # Filter out methods that don't support this flow
        if flow == "deposit" and m.get("deposit_enabled") is False:
            continue
        if flow == "withdraw" and m.get("withdraw_enabled") is False:
            continue

        # Build full QR image URL if exists
        qr_url = m.get("qr_image_url") or m.get("qr_code_url")
        if qr_url and not qr_url.startswith("http"):
            qr_url = f"{backend_url}{qr_url}"

        result.append(PaymentMethodWebhookResponse(
            id=m.get("id", ""),
            code=m.get("code", m.get("method", "")),
            name=m.get("name", m.get("title", "")),
            flow=m.get("flow", flow),
            qr_image_url=qr_url,
            details=m.get("details", m.get("method_details")),
            instructions=m.get("instructions"),
            min_amount=m.get("min_amount"),
            max_amount=m.get("max_amount")
        ))

    return result


# ========================================
# REVIEWER DECISION CALLBACK
# ========================================

@router.post("/reviewers/{reviewer_target_id}/decision")
async def reviewer_decision_callback(
    reviewer_target_id: str,
    decision: str = Body(..., embed=True),
    request_id: str = Body(..., embed=True),
    reason: Optional[str] = Body(None, embed=True),
    x_signature: Optional[str] = Header(None, alias="X-Signature"),
    x_timestamp: Optional[str] = Header(None, alias="X-Timestamp")
):
    """
    Callback endpoint for external reviewer systems to approve/reject payment requests.

    Security:
    - Verifies HMAC signature if secret is configured
    - Replay protection via timestamp validation
    - Idempotent - safe to retry

    Decision: 'approve' or 'reject'
    """
    db = get_db()

    # 1. Get reviewer target configuration
    target = await db.reviewer_targets.find_one({"id": reviewer_target_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Reviewer target not found")

    if not target.get("enabled"):
        raise HTTPException(status_code=403, detail="Reviewer target is disabled")

    # 2. SECURITY: Verify signature if secret exists
    webhook_config = target.get("webhook_config", {})
    secret = webhook_config.get("secret")

    if secret:
        if not x_signature or not x_timestamp:
            raise HTTPException(status_code=401, detail="Missing signature or timestamp headers")

        # Verify timestamp to prevent replay attacks (max 5 minutes old)
        try:
            timestamp_dt = datetime.fromisoformat(x_timestamp.replace("Z", "+00:00"))
            age_seconds = (datetime.now(timezone.utc) - timestamp_dt).total_seconds()
            if age_seconds > 300:  # 5 minutes
                raise HTTPException(status_code=401, detail="Request timestamp too old (replay protection)")
            if age_seconds < -30:  # Allow 30 seconds clock skew
                raise HTTPException(status_code=401, detail="Request timestamp in future")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid timestamp format: {e}")

        # Verify HMAC signature
        import hmac
        import hashlib
        signature_data = f"{x_timestamp}.{request_id}"
        expected_signature = hmac.new(
            secret.encode(),
            signature_data.encode(),
            hashlib.sha256
        ).hexdigest()

        if not hmac.compare_digest(x_signature, expected_signature):
            logger.warning(f"Invalid signature for reviewer decision: {request_id}")
            raise HTTPException(status_code=401, detail="Invalid signature")

    # 3. Process decision via ReviewerDispatcher
    from services.reviewer_dispatcher import ReviewerDispatcher
    ReviewerDispatcher.set_db(db)

    # Normalize action
    if decision == "approve":
        action = "approve"
    elif decision == "reject":
        action = "reject"
    else:
        raise HTTPException(status_code=400, detail=f"Invalid decision: {decision}")

    success, message = await ReviewerDispatcher.process_decision(
        request_id=request_id,
        action=action,
        reason=reason,
        actor_type="webhook_reviewer",
        actor_id=reviewer_target_id
    )

    if not success:
        # Check if it's an idempotent response (already processed)
        if "already" in message.lower() or "idempotent" in message.lower():
            return {"success": True, "message": message, "idempotent": True}
        raise HTTPException(status_code=400, detail=message)

    return {"success": True, "message": message, "request_id": request_id}


# ========================================
# ADMIN: REGISTER WEBHOOK CLIENT
# ========================================

@router.post("/admin/clients/register")
async def register_webhook_client(
    data: WebhookClientRegisterRequest,
    request: Request,
    admin_id: str = Depends(require_admin_bearer),
    idempotency_key: str | None = Depends(get_idempotency_key),
    db=Depends(get_db),
):
    """Register a webhook client.

    This endpoint creates a bearer token for the webhook client. Because callers may retry on timeouts,
    it requires an Idempotency-Key. Repeated calls with the same key will return the same token.
    """
    if not idempotency_key:
        raise HTTPException(status_code=400, detail="X-Idempotency-Key header is required")

    cached = await check_idempotency(idempotency_key, admin_id, request.url.path)
    if cached is not None:
        return cached

    # Optional natural-key guard (prevents accidental duplicate names for the same source)
    existing = await db.webhook_clients.find_one({"name": data.name, "source": data.source})
    if existing:
        raise HTTPException(status_code=409, detail="Webhook client with this name/source already exists")

    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)

    doc = {
        "name": data.name,
        "source": data.source,
        "token": token,
        "enabled": True,
        "created_at": now,
        "updated_at": now,
    }

    res = await db.webhook_clients.insert_one(doc)

    response = {
        "id": str(res.inserted_id),
        "name": data.name,
        "source": data.source,
        "token": token,
        "enabled": True,
        "created_at": now.isoformat(),
    }

    await save_idempotency(idempotency_key, admin_id, request.url.path, response)
    return response
