            # Ensure wallet exists via canonical service (idempotent).
"""
Magic Link Authentication Module

Implements passwordless magic link login with security features:
- 10-minute expiry on magic links
- Password MUST be set on first use (Option 2)
- One-time use tokens
- Rate limiting
- Link code integration for webhook onboarding
"""
import os
import uuid
import hashlib
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple
from fastapi import APIRouter, HTTPException, Depends, Body
from pydantic import BaseModel, EmailStr, Field
from shared.auth_deps import get_current_user
from modules.wallet.service import WalletService


router = APIRouter(prefix="/api/auth", tags=["Magic Link Auth"])


class MagicLinkRequest(BaseModel):
    email: EmailStr


class MagicLinkVerifyRequest(BaseModel):
    token: str = Field(..., min_length=32, max_length=64)
    password: Optional[str] = Field(None, min_length=8, description="Required on first use")


class LinkCodeSignupRequest(BaseModel):
    link_code: str = Field(..., min_length=8, max_length=8)
    password: str = Field(..., min_length=8)
    username: Optional[str] = None
    phone: Optional[str] = None


class MagicLinkService:
    _db = None
    _email_service = None
    
    LINK_EXPIRY_MINUTES = 10
    MAX_ATTEMPTS_PER_HOUR = 3
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    def set_email_service(cls, service):
        cls._email_service = service
    
    @classmethod
    def _generate_token(cls) -> str:
        """Generate secure random token"""
        return secrets.token_urlsafe(32)
    
    @classmethod
    async def _check_rate_limit(cls, email: str) -> bool:
        """Check if email has exceeded rate limit"""
        one_hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        
        count = await cls._db.magic_links.count_documents({
            "email": email,
            "created_at": {"$gte": one_hour_ago}
        })
        
        return count < cls.MAX_ATTEMPTS_PER_HOUR
    
    @classmethod
    async def send_magic_link(cls, email: str, origin: str = "app") -> Tuple[bool, str]:
        """
        Send magic link to email.
        
        Returns: (success, message)
        """
        # Check rate limit
        if not await cls._check_rate_limit(email):
            return False, "Too many attempts. Please try again in an hour."
        
        # Check if user exists
        user = await cls._db.users.find_one({"email": email}, {"_id": 0, "id": 1, "has_password": 1})
        
        if not user:
            # For security, don't reveal if user doesn't exist
            # But also don't send email
            return True, "If an account exists, a magic link has been sent"
        
        # Generate token
        token = cls._generate_token()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=cls.LINK_EXPIRY_MINUTES)
        
        # Store magic link
        link_record = {
            "id": str(uuid.uuid4()),
            "token": token,
            "email": email,
            "user_id": user["id"],
            "requires_password": not user.get("has_password", False),  # Require password if not set
            "status": "pending",
            "origin": origin,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": expires_at.isoformat(),
            "used_at": None
        }
        
        await cls._db.magic_links.insert_one(link_record)
        
        # Send email
        if cls._email_service:
            magic_link_url = f"{os.environ.get('FRONTEND_URL', 'http://localhost:3000')}/auth/magic?token={token}"
            
            try:
                await cls._email_service.send_magic_link(
                    to_email=email,
                    magic_link_url=magic_link_url,
                    expires_minutes=cls.LINK_EXPIRY_MINUTES,
                    requires_password=link_record["requires_password"]
                )
            except Exception as e:
                # Log error but don't fail
                pass
        
        return True, "Magic link sent to your email"
    
    @classmethod
    async def verify_magic_link(cls, token: str, password: Optional[str] = None) -> Tuple[Optional[dict], Optional[str]]:
        """
        Verify magic link token and optionally set password.
        
        Returns: (session_data, error_message)
        """
        # Find link
        link = await cls._db.magic_links.find_one({"token": token})
        
        if not link:
            return None, "Invalid or expired link"
        
        # Check if already used
        if link["status"] != "pending":
            return None, "This link has already been used"
        
        # Check expiry
        now = datetime.now(timezone.utc).isoformat()
        if link["expires_at"] < now:
            await cls._db.magic_links.update_one(
                {"id": link["id"]},
                {"$set": {"status": "expired"}}
            )
            return None, "This link has expired. Please request a new one."
        
        # Check if password required
        if link.get("requires_password", False):
            if not password:
                return None, "Password required. This is your first login - please set a password."
            
            if len(password) < 8:
                return None, "Password must be at least 8 characters"
            
            # Set password for user
            from modules.auth.service import AuthService
            AuthService.set_db(cls._db)
            password_hash = AuthService._hash_password(password)
            
            await cls._db.users.update_one(
                {"id": link["user_id"]},
                {"$set": {
                    "password_hash": password_hash,
                    "has_password": True,
                    "password_set_at": datetime.now(timezone.utc).isoformat()
                }}
            )
        
        # Mark link as used
        await cls._db.magic_links.update_one(
            {"id": link["id"]},
            {"$set": {
                "status": "used",
                "used_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        
        # Get user
        user = await cls._db.users.find_one({"id": link["user_id"]}, {"_id": 0, "password_hash": 0})
        
        if not user:
            return None, "User not found"
        
        # Create session
        session_id = str(uuid.uuid4())
        
        # SPEC COMPLIANCE: Magic link sessions should expire in 10 minutes (not 30 days)
        # Per spec section 11: "session is created valid for 10 minutes"
        await cls._db.sessions.insert_one({
            "session_id": session_id,
            "user_id": user["id"],
            "login_method": "magic_link",
            "origin": link.get("origin", "app"),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
        })
        
        return {
            "user": user,
            "token": session_id,
            "session_id": session_id,
            "message": "Login successful" + (" - password set" if link.get("requires_password") else "")
        }, None
    
    @classmethod
    async def signup_with_link_code(cls, link_code: str, password: str, 
                                      username: Optional[str] = None, 
                                      phone: Optional[str] = None) -> Tuple[Optional[dict], Optional[str]]:
        """
        Sign up new user using link code from webhook order.
        
        Flow:
        1. Validate link code
        2. Create user account with password
        3. Link any pending webhook orders to new user
        4. Create session
        
        Returns: (session_data, error_message)
        """
        # Find link code
        link_code_record = await cls._db.link_codes.find_one({
            "link_code": link_code.upper(),
            "status": "pending"
        })
        
        if not link_code_record:
            return None, "Invalid or already used link code"
        
        # Check expiry
        now = datetime.now(timezone.utc).isoformat()
        if link_code_record["expires_at"] < now:
            await cls._db.link_codes.update_one(
                {"id": link_code_record["id"]},
                {"$set": {"status": "expired"}}
            )
            return None, "Link code has expired"
        
        # Check if user already exists
        email = link_code_record["email"]
        existing = await cls._db.users.find_one({"email": email})
        if existing:
            return None, "An account with this email already exists"
        
        # Create user
        from modules.auth.service import AuthService
        AuthService.set_db(cls._db)
        
        user_id = str(uuid.uuid4())
        password_hash = AuthService._hash_password(password)
        referral_code = hashlib.sha256(user_id.encode()).hexdigest()[:8].upper()
        
        user_doc = {
            "id": user_id,
            "username": username or email.split('@')[0],
            "email": email,
            "phone": phone or link_code_record.get("phone"),
            "password_hash": password_hash,
            "has_password": True,
            "referral_code": referral_code,
            "role": "user",
            "origin": "link_code",  # Tag origin
            "link_code_id": link_code_record["id"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.users.insert_one(user_doc)

        # Ensure wallet exists via canonical service (idempotent).
        try:
            await WalletService.get_balance(str(user_id))
        except Exception:
            # Non-fatal: wallet will be lazily created on first balance access.
            pass


        
        # Mark link code as used
        await cls._db.link_codes.update_one(
            {"id": link_code_record["id"]},
            {"$set": {
                "status": "used",
                "used_at": datetime.now(timezone.utc).isoformat(),
                "user_id": user_id
            }}
        )
        
        # Link any pending webhook orders
        pending_orders = await cls._db.webhook_orders.find({
            "email": email,
            "status": "pending_link"
        }).to_list(10)
        
        linked_orders = []
        for order in pending_orders:
            # Create deposit request for each order
            from modules.payments.service import PaymentService
            PaymentService.set_db(cls._db)
            
            deposit_request = await PaymentService.create_deposit_request(
                user_id=user_id,
                amount=order["amount"],
                payment_method_name=order.get("payment_method") or f"{order['source']}-webhook",
                proof_image_url=order.get("payment_proof_url"),
                notes=f"[{order['source'].upper()}] Auto-linked via link code"
            )
            
            # Update webhook order
            await cls._db.webhook_orders.update_one(
                {"id": order["id"]},
                {"$set": {
                    "status": "linked",
                    "user_id": user_id,
                    "linked_at": datetime.now(timezone.utc).isoformat(),
                    "linked_via": "link_code",
                    "payment_request_id": deposit_request["id"]
                }}
            )
            
            linked_orders.append(deposit_request["id"])
        
        # Create session
        session_id = str(uuid.uuid4())
        
        await cls._db.sessions.insert_one({
            "session_id": session_id,
            "user_id": user_id,
            "login_method": "link_code_signup",
            "origin": "link_code",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
        })
        
        user_doc.pop("password_hash", None)
        
        return {
            "user": user_doc,
            "token": session_id,
            "session_id": session_id,
            "linked_orders_count": len(linked_orders),
            "linked_order_ids": linked_orders,
            "message": f"Account created successfully. {len(linked_orders)} order(s) linked."
        }, None


# ======================
# API ENDPOINTS
# ======================

@router.post("/magic-link/send")
async def send_magic_link_endpoint(request: MagicLinkRequest):
    """
    Send magic link to email.
    Rate limited to 3 per hour per email.
    Link expires in 10 minutes.
    """
    success, message = await MagicLinkService.send_magic_link(request.email)
    
    if not success:
        raise HTTPException(status_code=429, detail=message)
    
    return {"success": True, "message": message}


@router.post("/magic-link/verify")
async def verify_magic_link_endpoint(request: MagicLinkVerifyRequest):
    """
    Verify magic link token.
    
    If user hasn't set password yet (first login), password is REQUIRED.
    Password must be at least 8 characters.
    """
    result, error = await MagicLinkService.verify_magic_link(
        token=request.token,
        password=request.password
    )
    
    if error:
        raise HTTPException(status_code=400, detail=error)
    
    return result


@router.get("/magic-link/check/{token}")
async def check_magic_link(token: str):
    """
    Check magic link status without using it.
    Returns whether password is required.
    """
    link = await MagicLinkService._db.magic_links.find_one({"token": token}, {"_id": 0})
    
    if not link:
        raise HTTPException(status_code=404, detail="Link not found")
    
    now = datetime.now(timezone.utc).isoformat()
    expired = link["expires_at"] < now
    
    return {
        "valid": link["status"] == "pending" and not expired,
        "requires_password": link.get("requires_password", False),
        "status": link["status"],
        "expired": expired,
        "email": link["email"]
    }


@router.post("/link-code/signup")
async def signup_with_link_code_endpoint(request: LinkCodeSignupRequest):
    """
    Sign up new user using link code from webhook order.
    
    Creates user account, sets password, and auto-links any pending orders.
    Link code expires in 24 hours from generation.
    """
    result, error = await MagicLinkService.signup_with_link_code(
        link_code=request.link_code,
        password=request.password,
        username=request.username,
        phone=request.phone
    )
    
    if error:
        raise HTTPException(status_code=400, detail=error)
    
    return result


@router.get("/link-code/check/{code}")
async def check_link_code(code: str):
    """Check if link code is valid"""
    link_code_record = await MagicLinkService._db.link_codes.find_one({
        "link_code": code.upper()
    }, {"_id": 0, "email": 1, "status": 1, "expires_at": 1, "name": 1})
    
    if not link_code_record:
        raise HTTPException(status_code=404, detail="Link code not found")
    
    now = datetime.now(timezone.utc).isoformat()
    expired = link_code_record["expires_at"] < now
    
    return {
        "valid": link_code_record["status"] == "pending" and not expired,
        "status": link_code_record["status"],
        "expired": expired,
        "email": link_code_record["email"],
        "name": link_code_record.get("name")
    }


def init(db, email_service=None):
    """Initialize magic link module"""
    MagicLinkService.set_db(db)
    if email_service:
        MagicLinkService.set_email_service(email_service)
    return [router]