"""
Admin Users - User management
Phase 10: Added RBAC permissions for high-risk operations
"""
import uuid
import bcrypt
from datetime import datetime, timezone
from typing import Optional, List, Tuple
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer
from shared.rbac import require_admin_permission
from modules.wallet.atomic_service import AtomicWalletService
from shared.idempotency import check_idempotency, save_idempotency

users_router = APIRouter(prefix="/api/admin/users", tags=["Admin Users"])


class AdminUsersService:
    _db = None

    @classmethod
    def set_db(cls, db):
        cls._db = db

    @classmethod
    def hash_password(cls, password: str) -> str:
        return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

    @classmethod
    async def get_users(cls, search: str = None, role: str = None,
                        status: str = None, limit: int = 100) -> List[dict]:
        query = {}
        if search:
            query["$or"] = [
                {"username": {"$regex": search, "$options": "i"}},
                {"email": {"$regex": search, "$options": "i"}}
            ]
        if role:
            query["role"] = role
        if status == "active":
            query["disabled"] = {"$ne": True}
        elif status == "disabled":
            query["disabled"] = True

        users = await cls._db.users.find(query, {"_id": 0, "password_hash": 0}).limit(limit).to_list(limit)
        return users

    @classmethod
    async def get_user(cls, user_id: str) -> Optional[dict]:
        return await cls._db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})

    @classmethod
    async def get_user_wallet(cls, user_id: str) -> Optional[dict]:
        return await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})

    @classmethod
    async def adjust_wallet(cls, user_id: str, amount: float, reason: str, wallet_type: str = "balance", idempotency_key: str = None):
        """Admin wallet adjustment via canonical atomic wallet service.

        This endpoint previously wrote directly to wallets + wallet_transactions.
        We now route through AtomicWalletService to enforce invariants, transaction
        recording, and optional idempotency.
        """
        delta_kwargs = {}
        if wallet_type == "balance":
            delta_kwargs["delta_balance"] = float(amount)
        elif wallet_type == "play_credits":
            delta_kwargs["delta_play_credits"] = float(amount)
        else:
            raise ValueError("Invalid wallet_type")

        txn = await AtomicWalletService.adjust_admin(
            user_id,
            **delta_kwargs,
            reason=reason,
            idempotency_key=idempotency_key,
            tx_type="admin_adjust",
        )
        return txn
    @classmethod
    async def update_user(cls, user_id: str, updates: dict) -> bool:
        result = await cls._db.users.update_one({"id": user_id}, {"$set": updates})
        return result.modified_count > 0

    @classmethod
    async def reset_password(cls, user_id: str, new_password: str) -> bool:
        hashed = cls.hash_password(new_password)
        result = await cls._db.users.update_one(
            {"id": user_id},
            {"$set": {"password_hash": hashed}}
        )
        return result.modified_count > 0

    @classmethod
    async def get_user_transactions(cls, user_id: str, limit: int = 50) -> List[dict]:
        return await cls._db.transactions.find(
            {"user_id": user_id}, {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)

    @classmethod
    async def get_user_game_accounts(cls, user_id: str) -> List[dict]:
        return await cls._db.game_accounts.find({"user_id": user_id}, {"_id": 0}).to_list(20)

    @classmethod
    async def update_game_credentials(cls, user_id: str, game_id: str,
                                       username: str, password: str) -> bool:
        result = await cls._db.game_accounts.update_one(
            {"user_id": user_id, "game_id": game_id},
            {"$set": {"username": username, "password": password}}
        )
        return result.modified_count > 0

    @classmethod
    async def force_logout(cls, user_id: str) -> int:
        """Invalidate all sessions for a user"""
        from modules.auth.service import AuthService
        return await AuthService.invalidate_user_sessions(user_id)

@classmethod
async def update_status(cls, user_id: str, status: str, reason: str = None) -> bool:
    """Update user status with state-machine enforcement."""
    user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "id": 1, "status": 1})
    if not user:
        return False

    current = user.get("status", "active")
    try:
        ensure_transition(USER_STATUS_MACHINE, current, status)
    except ValueError:
        return False

    updates = {
        "status": status,
        "disabled": status != "active",
        "status_updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if reason:
        updates["status_reason"] = reason

    result = await cls._db.users.update_one(
        {"id": user_id, "status": current},
        {"$set": updates},
    )
    return result.modified_count > 0

    @classmethod
    async def get_user_referrals(cls, user_id: str, limit: int = 50) -> List[dict]:
        """Get users referred by this user"""
        referrals = await cls._db.users.find(
            {"referred_by": user_id},
            {"_id": 0, "id": 1, "username": 1, "email": 1, "created_at": 1, "disabled": 1}
        ).limit(limit).to_list(limit)
        return referrals

    @classmethod
    async def set_user_commission(cls, user_id: str, rate: float, reason: str) -> dict:
        """Set custom commission rate for a user"""
        await cls._db.users.update_one(
            {"id": user_id},
            {"$set": {
                "custom_commission_percent": rate,
                "commission_updated_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        return {"user_id": user_id, "commission_rate": rate, "reason": reason}

    @classmethod
    async def delete_user_commission(cls, user_id: str) -> bool:
        """Reset user to default tier commission"""
        result = await cls._db.users.update_one(
            {"id": user_id},
            {"$unset": {"custom_commission_percent": 1}}
        )
        return result.modified_count > 0

    @classmethod
    async def get_user_achievements(cls, user_id: str) -> List[dict]:
        """Get achievements for a user"""
        achievements = await cls._db.user_achievements.find(
            {"user_id": user_id},
            {"_id": 0}
        ).to_list(100)
        return achievements

    @classmethod
    async def grant_achievement(cls, user_id: str, achievement_id: str, admin_id: str) -> dict:
        """Grant achievement to a user"""
        entry = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "achievement_id": achievement_id,
            "granted_by": admin_id,
            "granted_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.user_achievements.insert_one(entry)
        entry.pop("_id", None)
        return entry


# Routes
class AdjustWalletRequest(BaseModel):
    amount: float
    adjust_type: str = "balance" # Modified by  human
    reason: str = "Admin adjustment"


class UpdateUserRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    disabled: Optional[bool] = None
    custom_commission_percent: Optional[float] = None


@users_router.get("")
async def list_users(
    search: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(100, le=500),
    _: str = Depends(require_admin_bearer)
):
    users = await AdminUsersService.get_users(search, role, status, limit)
    return {"users": users}


@users_router.get("/search")
async def search_users(
    q: Optional[str] = None,
    limit: int = Query(50, le=200),
    _: str = Depends(require_admin_bearer)
):
    """Search users by username or email"""
    users = await AdminUsersService.get_users(search=q, limit=limit)
    return {"users": users}


@users_router.get("/{user_id}")
async def get_user(user_id: str, _: str = Depends(require_admin_bearer)):
    user = await AdminUsersService.get_user(user_id)
    if not user:
        raise HTTPException(404, "User not found")
    return user


@users_router.get("/{user_id}/wallet")
async def get_user_wallet(user_id: str, _: str = Depends(require_admin_bearer)):
    wallet = await AdminUsersService.get_user_wallet(user_id)
    return wallet or {"balance": 0, "play_credits": 0, "pending": 0, "locked_commission": 0}


@users_router.post("/{user_id}/adjust-wallet")
async def adjust_wallet(
    user_id: str,
    request: AdjustWalletRequest,
    admin_id: str = Depends(require_admin_permission("users:wallet")),
    x_idempotency_key: Optional[str] = Header(None, alias="X-Idempotency-Key")
):
    """
    Adjust user wallet balance.
    Phase 10: Protected by users:wallet permission (critical risk level).
    """
    # PATCH15: Idempotency check (prevents duplicate admin adjustments)
    endpoint = f"/api/admin/users/{user_id}/adjust-wallet"
    if x_idempotency_key:
        cached = await check_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id=admin_id,
            endpoint=endpoint,
        )
        if cached:
            return cached

    print(request.__dict__)
    txn = await AdminUsersService.adjust_wallet(
        user_id,
        request.amount,
        request.reason,
        request.adjust_type,
        idempotency_key=x_idempotency_key,
    )

    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(
        admin_id, "wallet_adjustment", "user", user_id,
        {"amount": request.amount, "type": request.adjust_type, "reason": request.reason}
    )

    # Publish activity event
    try:
        from .activity_stream import publish_activity
        await publish_activity(
            "wallet.adjusted", admin_id, "user", user_id,
            {"amount": request.amount, "type": request.adjust_type, "reason": request.reason}
        )
    except Exception:
        pass

    # PATCH15: Cache successful response for idempotent replay
    resp = {"success": True, "transaction": txn}
    if x_idempotency_key:
        await save_idempotency(
            idempotency_key=x_idempotency_key,
            admin_id=admin_id,
            endpoint=endpoint,
            response=resp,
            status_code=200,
        )
    return resp


@users_router.patch("/{user_id}")
async def update_user(
    user_id: str,
    request: UpdateUserRequest,
    admin_id: str = Depends(require_admin_permission("users:edit"))
):
    """
    Update user profile.
    Phase 10: Protected by users:edit permission.
    """
    updates = {k: v for k, v in request.dict().items() if v is not None}
    if not updates:
        raise HTTPException(400, "No updates provided")
    success = await AdminUsersService.update_user(user_id, updates)

    # If user is being disabled, invalidate their sessions
    if updates.get("disabled") is True:
        from modules.auth.service import AuthService
        await AuthService.invalidate_user_sessions(user_id)

        # Audit log
        from .permissions import PermissionsService
        await PermissionsService.log_action(admin_id, "disable_user", "user", user_id, {})

        # Publish activity event
        try:
            from .activity_stream import publish_activity
            await publish_activity("user.disabled", admin_id, "user", user_id, {})
        except Exception:
            pass
    elif updates.get("disabled") is False:
        # User re-enabled
        try:
            from .activity_stream import publish_activity
            await publish_activity("user.enabled", admin_id, "user", user_id, {})
        except Exception:
            pass

    return {"success": success}


class ResetPasswordRequest(BaseModel):
    new_password: str


@users_router.post("/{user_id}/reset-password")
async def reset_password(
    user_id: str,
    request: ResetPasswordRequest,
    _: str = Depends(require_admin_bearer)
):
    success = await AdminUsersService.reset_password(user_id, request.new_password)
    return {"success": success, "message": "Password reset successfully"}


@users_router.get("/{user_id}/transactions")
async def get_user_transactions(
    user_id: str,
    limit: int = Query(50, le=200),
    _: str = Depends(require_admin_bearer)
):
    txns = await AdminUsersService.get_user_transactions(user_id, limit)
    return {"transactions": txns}


@users_router.get("/{user_id}/game-accounts")
async def get_user_game_accounts(user_id: str, _: str = Depends(require_admin_bearer)):
    accounts = await AdminUsersService.get_user_game_accounts(user_id)
    return {"accounts": accounts}


@users_router.put("/{user_id}/game-credentials/{game_id}")
async def update_game_credentials(
    user_id: str,
    game_id: str,
    username: str,
    password: str,
    _: str = Depends(require_admin_bearer)
):
    success = await AdminUsersService.update_game_credentials(user_id, game_id, username, password)
    return {"success": success}


# ========================================
# Phase 8: Tier-2 User Management Endpoints
# ========================================

class UpdateStatusRequest(BaseModel):
    status: str  # "active", "disabled", "suspended"
    reason: Optional[str] = None


class SetCommissionRequest(BaseModel):
    rate: float
    reason: str = "Admin override"


class GrantAchievementRequest(BaseModel):
    achievement_id: str


class UpdateChatwootLinkRequest(BaseModel):
    linked: Optional[bool] = None
    page: Optional[str] = None
    name: Optional[str] = None
    connection_code: Optional[str] = None
    contact_id: Optional[str] = None
    conversation_id: Optional[str] = None


class CreateGameAccountRequest(BaseModel):
    provider_code: str


class AmountRequest(BaseModel):
    amount: float


class UpdateGameCredsRequest(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None


@users_router.post("/{user_id}/status")
async def update_user_status(
    user_id: str,
    request: UpdateStatusRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update user status (active/disabled/suspended)"""
    success = await AdminUsersService.update_status(user_id, request.status, request.reason)

    if not success:
        from shared.exceptions import NotFoundException
        raise NotFoundException("User not found")

    # Invalidate sessions if disabling
    if request.status != "active":
        await AdminUsersService.force_logout(user_id)

    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "user_status_change", "user", user_id,
        {"status": request.status, "reason": request.reason}
    ))["id"]

    # Activity event
    try:
        from .activity_stream import publish_activity
        event_type = "user.disabled" if request.status != "active" else "user.enabled"
        await publish_activity(event_type, admin_id, "user", user_id, {"status": request.status})
    except Exception:
        pass

    return {"ok": True, "data": {"user_id": user_id, "status": request.status}, "audit_id": audit_id}


@users_router.post("/{user_id}/force-logout")
async def force_logout_user(
    user_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Force logout user by invalidating all sessions"""
    count = await AdminUsersService.force_logout(user_id)

    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "force_logout", "user", user_id, {"sessions_invalidated": count}
    ))["id"]

    # Activity event
    try:
        from .activity_stream import publish_activity
        await publish_activity("user.force_logout", admin_id, "user", user_id, {"sessions": count})
    except Exception:
        pass

    return {"ok": True, "data": {"user_id": user_id, "sessions_invalidated": count}, "audit_id": audit_id}


@users_router.get("/{user_id}/referrals")
async def get_user_referrals(
    user_id: str,
    limit: int = Query(50, le=200),
    _: str = Depends(require_admin_bearer)
):
    """Get users referred by this user"""
    referrals = await AdminUsersService.get_user_referrals(user_id, limit)
    return {"items": referrals, "total": len(referrals), "has_more": len(referrals) >= limit}


@users_router.post("/{user_id}/commission")
async def set_user_commission(
    user_id: str,
    request: SetCommissionRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Set custom commission rate for a user"""
    result = await AdminUsersService.set_user_commission(user_id, request.rate, request.reason)

    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "set_commission_rate", "user", user_id,
        {"rate": request.rate, "reason": request.reason}
    ))["id"]

    return {"ok": True, "data": result, "audit_id": audit_id}


@users_router.delete("/{user_id}/commission")
async def delete_user_commission(
    user_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Reset user to default tier commission"""
    success = await AdminUsersService.delete_user_commission(user_id)

    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "reset_commission_rate", "user", user_id, {}
    ))["id"]

    return {"ok": True, "data": {"user_id": user_id, "commission_reset": success}, "audit_id": audit_id}


@users_router.get("/{user_id}/achievements")
async def get_user_achievements(
    user_id: str,
    _: str = Depends(require_admin_bearer)
):
    """Get achievements for a user"""
    achievements = await AdminUsersService.get_user_achievements(user_id)
    return {"items": achievements, "total": len(achievements), "has_more": False}


@users_router.post("/{user_id}/achievements")
async def grant_user_achievement(
    user_id: str,
    request: GrantAchievementRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Grant achievement to a user"""
    entry = await AdminUsersService.grant_achievement(user_id, request.achievement_id, admin_id)

    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "grant_achievement", "user", user_id,
        {"achievement_id": request.achievement_id}
    ))["id"]

    return {"ok": True, "data": entry, "audit_id": audit_id}


# ========================================
# Phase 12: Chatwoot, Ledger, Game Ops
# ========================================

@users_router.get("/{user_id}/chatwoot")
async def get_chatwoot_link(user_id: str, _: str = Depends(require_admin_bearer)):
    user = await AdminUsersService._db.users.find_one({"id": user_id}, {"_id": 0, "id": 1, "username": 1, "email": 1})
    if not user:
        raise HTTPException(404, "User not found")

    link = await AdminUsersService._db.chatwoot_links.find_one({"user_id": user_id}, {"_id": 0}) or {}
    connection_code = link.get("connection_code") or (user_id[-6:] if user_id else "N/A")

    payload = {
        "linked": bool(link.get("contact_id") and link.get("conversation_id")) if link else False,
        "page": link.get("page"),
        "name": link.get("name") or user.get("username") or user.get("email"),
        "connection_code": connection_code,
        "contact_id": link.get("contact_id"),
        "conversation_id": link.get("conversation_id"),
    }
    if not link:
        await AdminUsersService._db.chatwoot_links.update_one(
            {"user_id": user_id},
            {"$set": {"user_id": user_id, "connection_code": connection_code}},
            upsert=True
        )
    return payload


@users_router.patch("/{user_id}/chatwoot")
async def update_chatwoot_link(
    user_id: str,
    request: UpdateChatwootLinkRequest,
    _: str = Depends(require_admin_bearer)
):
    updates = {k: v for k, v in request.dict().items() if v is not None}
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    await AdminUsersService._db.chatwoot_links.update_one({"user_id": user_id}, {"$set": {"user_id": user_id, **updates}}, upsert=True)
    return await get_chatwoot_link(user_id, _)


@users_router.delete("/{user_id}/chatwoot")
async def unlink_chatwoot(user_id: str, _: str = Depends(require_admin_bearer)):
    await AdminUsersService._db.chatwoot_links.update_one(
        {"user_id": user_id},
        {"$unset": {"contact_id": "", "conversation_id": ""}, "$set": {"updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    return {"success": True}


@users_router.get("/{user_id}/ledger")
async def get_user_ledger(
    user_id: str,
    limit: int = Query(100, le=500),
    _: str = Depends(require_admin_bearer)
):
    txns = await AdminUsersService._db.transactions.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    reqs = await AdminUsersService._db.payment_requests.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)

    items = []
    for t in txns:
        items.append({**t, "source": "transaction"})
    for r in reqs:
        items.append({**r, "source": "payment_request"})

    items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return {"items": items[:limit], "total": len(items[:limit]), "has_more": False}


@users_router.post("/{user_id}/game-accounts")
async def create_game_account(
    user_id: str,
    request: CreateGameAccountRequest,
    _: str = Depends(require_admin_bearer)
):
    try:
        from modules.games.service import GameService
        account, err = await GameService.create_game_account(user_id, request.provider_code)
        if err:
            raise HTTPException(400, err)
        return {"success": True, "account": account}
    except ImportError:
        # Fallback if GameService doesn't exist
        account = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "game_id": request.provider_code,
            "provider": request.provider_code,
            "username": f"user_{user_id[:8]}",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await AdminUsersService._db.game_accounts.insert_one(account)
        account.pop("_id", None)
        return {"success": True, "account": account}


@users_router.get("/{user_id}/games/{game_id}/balance")
async def admin_game_balance(user_id: str, game_id: str, _: str = Depends(require_admin_bearer)):
    try:
        from modules.games.service import GameService
        balance, err = await GameService.get_game_balance(user_id, game_id)
        if err:
            raise HTTPException(400, err)
        return {"success": True, "balance": balance}
    except ImportError:
        account = await AdminUsersService._db.game_accounts.find_one(
            {"user_id": user_id, "game_id": game_id}, {"_id": 0}
        )
        return {"success": True, "balance": account.get("balance", 0) if account else 0}


@users_router.post("/{user_id}/games/{game_id}/load")
async def admin_game_load(
    user_id: str,
    game_id: str,
    request: AmountRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    try:
        from modules.games.service import GameService
        txn, err = await GameService.load_credits(user_id, game_id, request.amount)
        if err:
            raise HTTPException(400, err)
        return {"success": True, "transaction": txn}
    except ImportError:
        txn = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "game_id": game_id,
            "type": "game_load",
            "amount": request.amount,
            "admin_id": admin_id,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await AdminUsersService._db.transactions.insert_one(txn)
        txn.pop("_id", None)
        return {"success": True, "transaction": txn}


@users_router.post("/{user_id}/games/{game_id}/redeem")
async def admin_game_redeem(
    user_id: str,
    game_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Admin: Redeem user's game credits to wallet.

    ⚠️ FULL REDEMPTION ONLY - No partial amounts.
    The entire game balance is redeemed (up to 10x cap, excess voided).
    """
    try:
        from modules.games.service import GameService
        txn, err = await GameService.redeem_credits(user_id, game_id)
        if err:
            raise HTTPException(400, err)
        return {"success": True, "transaction": txn}
    except ImportError:
        raise HTTPException(500, "Game service not available")


@users_router.patch("/{user_id}/games/{game_id}")
async def patch_game_creds(
    user_id: str,
    game_id: str,
    request: UpdateGameCredsRequest,
    _: str = Depends(require_admin_bearer)
):
    update_fields = {}
    if request.username is not None:
        update_fields["username"] = request.username
    if request.password is not None:
        update_fields["password"] = request.password

    if not update_fields:
        return {"success": False, "message": "No fields to update"}

    res = await AdminUsersService._db.game_accounts.update_one(
        {"user_id": user_id, "game_id": game_id},
        {"$set": update_fields}
    )
    return {"success": res.modified_count > 0, "updated_fields": list(update_fields.keys())}
