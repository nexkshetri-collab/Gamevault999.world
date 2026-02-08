"""
Auth Router - /api/auth/* endpoints
"""
from fastapi import APIRouter, HTTPException, Header, Depends
from pydantic import BaseModel, EmailStr
from typing import Optional
from .service import AuthService
from shared.auth_deps import get_current_user

router = APIRouter(prefix="/api/auth", tags=["Auth"])


class LoginRequest(BaseModel):
    username: str
    password: str


class SignupRequest(BaseModel):
    username: str
    password: str
    email: Optional[EmailStr] = None
    referral_code: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    current_password: Optional[str] = None  # Frontend uses this
    old_password: Optional[str] = None  # Backend alias
    new_password: str


@router.post("/login")
async def login(request: LoginRequest):
    """Login with username and password"""
    user, session_id, error = await AuthService.login(request.username, request.password)
    
    if error:
        raise HTTPException(status_code=401, detail=error)
    
    return {
        "user": user,
        "token": session_id,
        "session_id": session_id  # For frontend compatibility
    }


@router.post("/signup")
async def signup(request: SignupRequest):
    """Create new account"""
    user, session_id, error = await AuthService.signup(
        username=request.username,
        password=request.password,
        email=request.email,
        referral_code=request.referral_code
    )
    
    if error:
        raise HTTPException(status_code=400, detail=error)
    
    return {
        "user": user,
        "token": session_id,
        "session_id": session_id  # For frontend compatibility
    }


@router.post("/logout")
async def logout(authorization: str = Header(None)):
    """Logout current session"""
    if not authorization:
        return {"success": True}
    
    parts = authorization.strip().split()
    if len(parts) == 2:
        session_id = parts[1]
        await AuthService.logout(session_id)
    
    return {"success": True}


@router.get("/me")
async def get_me(user_id: str = Depends(get_current_user)):
    """Get current user info"""
    user = await AuthService.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


class UpdateProfileRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None


@router.patch("/me")
async def update_profile(
    request: UpdateProfileRequest,
    user_id: str = Depends(get_current_user)
):
    """Update user profile (username and/or email)"""
    from database import get_db
    
    db = get_db()
    
    # Get current user
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    updates = {}
    
    # Handle username update
    if request.username:
        if len(request.username) < 3:
            raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
        if not request.username.replace('_', '').isalnum():
            raise HTTPException(status_code=400, detail="Username can only contain letters, numbers, and underscores")
        
        # Check if username is taken
        existing = await db.users.find_one({"username": request.username, "id": {"$ne": user_id}})
        if existing:
            raise HTTPException(status_code=400, detail="Username already taken")
        
        # Check if user already changed username (one-time only)
        if user.get("username_changed"):
            raise HTTPException(status_code=400, detail="Username can only be changed once")
        
        updates["username"] = request.username
        updates["username_changed"] = True
    
    # Handle email update
    if request.email:
        # Check if email is taken
        existing = await db.users.find_one({"email": request.email, "id": {"$ne": user_id}})
        if existing:
            raise HTTPException(status_code=400, detail="Email already in use")
        
        updates["email"] = request.email
    
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    
    # Perform update
    await db.users.update_one({"id": user_id}, {"$set": updates})
    
    # Return updated user
    updated_user = await AuthService.get_user_by_id(user_id)
    return {"success": True, "user": updated_user, "message": "Profile updated successfully"}


@router.post("/change-password")
async def change_password(
    request: ChangePasswordRequest,
    user_id: str = Depends(get_current_user)
):
    """Change password"""
    # Support both field names
    old_pwd = request.current_password or request.old_password
    if not old_pwd:
        raise HTTPException(status_code=400, detail="Current password is required")
    
    success, message = await AuthService.change_password(
        user_id, old_pwd, request.new_password
    )
    
    if not success:
        raise HTTPException(status_code=400, detail=message)
    
    return {"success": True, "message": message}


@router.post("/link-code/generate")
async def generate_link_code(user_id: str = Depends(get_current_user)):
    """
    Generate a link code for the current user.
    Used to link external identities (Chatwoot, etc.) to this account.
    
    Code is valid for 5 minutes and single-use.
    Generating a new code invalidates any previous active codes.
    """
    from modules.webhooks.service import WebhookService
    from database import get_db
    
    db = get_db()
    WebhookService.set_db(db)
    
    code, result = await WebhookService.generate_link_code(user_id)
    
    return {
        "success": True,
        "link_code": code,
        **result
    }


@router.get("/link-code/status")
async def get_link_code_status(user_id: str = Depends(get_current_user)):
    """
    Get status of current user's active link code and linked external identities.
    """
    from database import get_db
    
    db = get_db()
    
    # Get active link code
    active_code = await db.link_codes.find_one(
        {"user_id": user_id, "status": "active"},
        {"_id": 0}
    )
    
    # Get linked external identities
    identities = await db.external_identities.find(
        {"user_id": user_id},
        {"_id": 0}
    ).to_list(20)
    
    return {
        "active_link_code": active_code.get("code") if active_code else None,
        "link_code_expires_at": active_code.get("expires_at") if active_code else None,
        "linked_identities": identities,
        "linked_count": len(identities)
    }
