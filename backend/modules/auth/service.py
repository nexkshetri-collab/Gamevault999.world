"""
Auth Service - Business Logic
"""
import uuid
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple
import bcrypt

from modules.wallet.service import WalletService


class AuthService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    def hash_password(cls, password: str) -> str:
        return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    
    @classmethod
    def verify_password(cls, password: str, hashed: str) -> bool:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    
    @classmethod
    def generate_referral_code(cls) -> str:
        return ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(8))
    
    @classmethod
    async def login(cls, username: str, password: str) -> Tuple[Optional[dict], Optional[str], Optional[str]]:
        """Login user, returns (user, session_id, error)"""
        # Try case-insensitive lookup (fallback to exact match if regex fails)
        user = await cls._db.users.find_one(
            {"username": username},
            {"_id": 0}
        )
        
        # If not found, try case-insensitive
        if not user:
            user = await cls._db.users.find_one(
                {"username": {"$regex": f"^{username}$", "$options": "i"}},
                {"_id": 0}
            )
        
        if not user:
            return None, None, "Invalid credentials"
        
        if user.get("disabled"):
            return None, None, "Account disabled"
        
        if not cls.verify_password(password, user.get("password_hash", "")):
            return None, None, "Invalid credentials"
        
        # Create session
        session_id = str(uuid.uuid4())
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        
        await cls._db.sessions.insert_one({
            "session_id": session_id,
            "user_id": user["id"],
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": expires_at.isoformat()
        })
        
        # Update last login
        await cls._db.users.update_one(
            {"id": user["id"]},
            {"$set": {"last_login": datetime.now(timezone.utc).isoformat()}}
        )
        
        # Remove sensitive data
        user.pop("password_hash", None)
        
        return user, session_id, None
    
    @classmethod
    async def signup(cls, username: str, password: str, email: str = None, 
                     referral_code: str = None) -> Tuple[Optional[dict], Optional[str], Optional[str]]:
        """Signup new user, returns (user, session_id, error)"""
        # Check existing
        existing = await cls._db.users.find_one(
            {"username": {"$regex": f"^{username}$", "$options": "i"}},
            {"_id": 0, "id": 1}
        )
        if existing:
            return None, None, "Username already exists"
        
        if email:
            existing_email = await cls._db.users.find_one({"email": email}, {"_id": 0, "id": 1})
            if existing_email:
                return None, None, "Email already registered"
        
        # Find referrer
        referrer_id = None
        if referral_code:
            referrer = await cls._db.users.find_one(
                {"referral_code": referral_code.upper()},
                {"_id": 0, "id": 1}
            )
            if referrer:
                referrer_id = referrer["id"]
        
        # Create user
        user_id = str(uuid.uuid4())
        new_referral_code = cls.generate_referral_code()
        
        user = {
            "id": user_id,
            "username": username,
            "email": email,
            "password_hash": cls.hash_password(password),
            "role": "user",
            "referral_code": new_referral_code,
            "referred_by": referrer_id,
            "tier": "starter",
            "disabled": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.users.insert_one(user)
        # Ensure wallet exists via canonical service (idempotent).
        try:
            await WalletService.get_balance(str(user_id))
        except Exception:
            # Non-fatal: wallet will be lazily created on first balance access.
            pass

        
        # Update referrer stats and check tier upgrade
        if referrer_id:
            await cls._db.users.update_one(
                {"id": referrer_id},
                {"$inc": {"referral_count": 1}}
            )
            # Check if referrer should be upgraded to next tier
            from modules.referrals.service import ReferralService
            ReferralService.set_db(cls._db)
            await ReferralService.check_and_upgrade_tier(referrer_id)
        
        # Create session
        session_id = str(uuid.uuid4())
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        
        await cls._db.sessions.insert_one({
            "session_id": session_id,
            "user_id": user_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": expires_at.isoformat()
        })
        
        # Return clean user
        user.pop("password_hash", None)
        user.pop("_id", None)
        
        return user, session_id, None
    
    @classmethod
    async def logout(cls, session_id: str) -> bool:
        """Logout user by deleting session"""
        result = await cls._db.sessions.delete_one({"session_id": session_id})
        return result.deleted_count > 0
    
    @classmethod
    async def cleanup_expired_sessions(cls) -> int:
        """Remove expired sessions"""
        now = datetime.now(timezone.utc).isoformat()
        result = await cls._db.sessions.delete_many({"expires_at": {"$lt": now}})
        return result.deleted_count
    
    @classmethod
    async def invalidate_user_sessions(cls, user_id: str) -> int:
        """Invalidate all sessions for a user (e.g., when disabled)"""
        result = await cls._db.sessions.delete_many({"user_id": user_id})
        return result.deleted_count
    
    @classmethod
    async def get_user_by_id(cls, user_id: str) -> Optional[dict]:
        """Get user by ID"""
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
        return user
    
    @classmethod
    async def change_password(cls, user_id: str, old_password: str, new_password: str) -> Tuple[bool, str]:
        """Change password, returns (success, message)"""
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 1})
        if not user:
            return False, "User not found"
        
        if not cls.verify_password(old_password, user.get("password_hash", "")):
            return False, "Invalid current password"
        
        await cls._db.users.update_one(
            {"id": user_id},
            {"$set": {"password_hash": cls.hash_password(new_password)}}
        )
        
        return True, "Password changed successfully"