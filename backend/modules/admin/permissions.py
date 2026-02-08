"""
Admin Permissions & Audit - Role management and audit logs
Phase 8: Added permissions list, user permissions, role management
Phase 12: Enhanced with permission overrides, request workflow, rate limiting
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer
from shared.rbac import require_admin_permission, PERMISSION_CATALOG, ROLE_PERMISSIONS
from shared.rate_limiter import require_rate_limit

permissions_router = APIRouter(prefix="/api/admin/permissions", tags=["Admin Permissions"])
audit_router = APIRouter(prefix="/api/admin/audit-logs", tags=["Admin Audit"])


# Available permissions - now using RBAC catalog
AVAILABLE_PERMISSIONS = [
    {"id": key, "name": info["name"], "category": info["category"], "risk_level": info.get("risk_level", "low")}
    for key, info in PERMISSION_CATALOG.items()
]


class PermissionsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_roles(cls) -> List[dict]:
        """Get all roles with their default permissions"""
        roles = []
        for role_key, perms in ROLE_PERMISSIONS.items():
            roles.append({
                "id": role_key,
                "name": role_key.capitalize(),
                "description": f"{role_key.capitalize()} role",
                "permissions_count": len(perms),
                "permissions": perms
            })
        return roles
    
    @classmethod
    async def get_staff(cls) -> List[dict]:
        """Get all staff users (admin/moderator/support)"""
        staff = await cls._db.users.find(
            {"role": {"$in": ["admin", "moderator", "support"]}},
            {"_id": 0, "password_hash": 0}
        ).to_list(100)
        
        # Enrich with effective permissions count
        for user in staff:
            role_perms = set(ROLE_PERMISSIONS.get(user.get("role", "user"), []))
            explicit_perms = set(user.get("admin_permissions", []) or user.get("permissions", []))
            denied_perms = set(user.get("denied_permissions", []))
            effective = (role_perms | explicit_perms) - denied_perms
            user["effective_permissions_count"] = len(effective)
            user["has_overrides"] = len(explicit_perms) > 0 or len(denied_perms) > 0
        
        return staff
    
    @classmethod
    async def get_staff_user(cls, user_id: str) -> Optional[dict]:
        """Get a single staff user by ID"""
        user = await cls._db.users.find_one(
            {"id": user_id, "role": {"$in": ["admin", "moderator", "support"]}},
            {"_id": 0, "password_hash": 0}
        )
        return user
    
    @classmethod
    async def log_action(cls, admin_id: str, action: str, target_type: str, 
                         target_id: str, details: dict = None):
        log = {
            "id": str(uuid.uuid4()),
            "admin_id": admin_id,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "details": details,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.audit_logs.insert_one(log)
        log.pop("_id", None)
        return log
    
    @classmethod
    async def get_audit_logs(cls, admin_id: str = None, action: str = None,
                              target_type: str = None, limit: int = 100) -> List[dict]:
        query = {}
        if admin_id:
            query["admin_id"] = admin_id
        if action:
            query["action"] = action
        if target_type:
            query["target_type"] = target_type
        
        logs = await cls._db.audit_logs.find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
        
        # Enrich with admin username
        for log in logs:
            admin = await cls._db.users.find_one({"id": log.get("admin_id")}, {"_id": 0, "username": 1})
            log["admin_username"] = admin.get("username") if admin else "Unknown"
        
        return logs
    
    @classmethod
    async def get_user_permissions_detailed(cls, user_id: str) -> dict:
        """Get detailed permissions for a user including overrides"""
        user = await cls._db.users.find_one(
            {"id": user_id}, 
            {"_id": 0, "permissions": 1, "admin_permissions": 1, "denied_permissions": 1, "role": 1}
        )
        if not user:
            return {"role_permissions": [], "explicit_grants": [], "explicit_denies": [], "effective": []}
        
        role = user.get("role", "user")
        role_perms = ROLE_PERMISSIONS.get(role, [])
        explicit_grants = user.get("admin_permissions", []) or user.get("permissions", [])
        explicit_denies = user.get("denied_permissions", [])
        
        # Calculate effective permissions
        effective = set(role_perms) | set(explicit_grants)
        effective -= set(explicit_denies)
        
        return {
            "role": role,
            "role_permissions": role_perms,
            "explicit_grants": explicit_grants,
            "explicit_denies": explicit_denies,
            "effective": list(effective)
        }
    
    @classmethod
    async def toggle_permission(cls, user_id: str, permission: str, action: str) -> dict:
        """
        Toggle a permission for a user.
        action: "grant" | "deny" | "reset"
        """
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "role": 1})
        if not user:
            return {"success": False, "error": "User not found"}
        
        if action == "grant":
            # Add to explicit grants, remove from denies
            await cls._db.users.update_one(
                {"id": user_id},
                {
                    "$addToSet": {"admin_permissions": permission},
                    "$pull": {"denied_permissions": permission}
                }
            )
        elif action == "deny":
            # Add to explicit denies, remove from grants
            await cls._db.users.update_one(
                {"id": user_id},
                {
                    "$addToSet": {"denied_permissions": permission},
                    "$pull": {"admin_permissions": permission}
                }
            )
        elif action == "reset":
            # Remove from both grants and denies (use role default)
            await cls._db.users.update_one(
                {"id": user_id},
                {
                    "$pull": {
                        "admin_permissions": permission,
                        "denied_permissions": permission
                    }
                }
            )
        
        return {"success": True, "action": action, "permission": permission}
    
    @classmethod
    async def set_user_role(cls, user_id: str, role: str) -> bool:
        """Update user role"""
        valid_roles = ["user", "support", "moderator", "admin"]
        if role not in valid_roles:
            return False
        
        result = await cls._db.users.update_one(
            {"id": user_id},
            {"$set": {"role": role, "role_updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        return result.modified_count > 0
    
    # ========================================
    # Permission Request Workflow (Phase 12)
    # ========================================
    
    @classmethod
    async def create_permission_request(cls, user_id: str, permissions: List[str], reason: str) -> dict:
        """Create a permission elevation request"""
        request = {
            "id": str(uuid.uuid4()),
            "requester_id": user_id,
            "permissions": permissions,
            "reason": reason,
            "status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": None,
            "reviewed_by": None,
            "review_notes": None
        }
        await cls._db.permission_requests.insert_one(request)
        request.pop("_id", None)
        return request
    
    @classmethod
    async def get_permission_requests(cls, status: str = None) -> List[dict]:
        """Get permission requests, optionally filtered by status"""
        query = {}
        if status:
            query["status"] = status
        
        requests = await cls._db.permission_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
        
        # Enrich with requester info
        for req in requests:
            user = await cls._db.users.find_one({"id": req.get("requester_id")}, {"_id": 0, "username": 1, "role": 1})
            req["requester_username"] = user.get("username") if user else "Unknown"
            req["requester_role"] = user.get("role") if user else "Unknown"
        
        return requests
    
    @classmethod
    async def review_permission_request(cls, request_id: str, reviewer_id: str, action: str, notes: str = None) -> dict:
        """Approve or reject a permission request"""
        request = await cls._db.permission_requests.find_one({"id": request_id}, {"_id": 0})
        if not request:
            return {"success": False, "error": "Request not found"}
        
        if request["status"] != "pending":
            return {"success": False, "error": "Request already processed"}
        
        update = {
            "status": action,  # "approved" or "rejected"
            "reviewed_by": reviewer_id,
            "review_notes": notes,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.permission_requests.update_one({"id": request_id}, {"$set": update})
        
        # If approved, grant the permissions
        if action == "approved":
            for perm in request["permissions"]:
                await cls.toggle_permission(request["requester_id"], perm, "grant")
        
        return {"success": True, "status": action}
    
    @classmethod
    async def get_target_types(cls) -> List[str]:
        """Get distinct target types from audit logs"""
        types = await cls._db.audit_logs.distinct("target_type")
        return types or ["user", "payment_request", "integration", "system", "ip", "risk_alert", "permission"]


# ========================================
# Roles Endpoints
# ========================================

@permissions_router.get("/roles")
async def get_roles(_: str = Depends(require_admin_bearer)):
    """Get all available roles with their default permissions"""
    roles = await PermissionsService.get_roles()
    return {"ok": True, "data": {"items": roles, "total": len(roles)}}


# ========================================
# Staff Users Endpoints
# ========================================

@permissions_router.get("/users")
async def get_staff_users(_: str = Depends(require_admin_bearer)):
    """Get all staff users (admin/moderator/support)"""
    staff = await PermissionsService.get_staff()
    return {"ok": True, "data": {"items": staff, "total": len(staff)}}


@permissions_router.get("/users/{user_id}")
async def get_staff_user(user_id: str, _: str = Depends(require_admin_bearer)):
    """Get a single staff user by ID"""
    user = await PermissionsService.get_staff_user(user_id)
    if not user:
        from shared.exceptions import NotFoundException
        raise NotFoundException("Staff user not found")
    return {"ok": True, "data": user}


@permissions_router.get("/users/{user_id}/permissions")
async def get_user_permissions_detail(user_id: str, _: str = Depends(require_admin_bearer)):
    """Get detailed permissions for a user including overrides"""
    permissions = await PermissionsService.get_user_permissions_detailed(user_id)
    return {"ok": True, "data": permissions}


class TogglePermissionRequest(BaseModel):
    permission: str
    action: str  # "grant" | "deny" | "reset"


@permissions_router.post("/users/{user_id}/permissions")
async def toggle_user_permission(
    user_id: str,
    request: TogglePermissionRequest,
    admin_id: str = Depends(require_admin_permission("permissions:manage")),
    _rate: str = Depends(require_rate_limit("permissions:toggle"))
):
    """Toggle a specific permission for a user (grant/deny/reset)"""
    if request.permission not in PERMISSION_CATALOG:
        from shared.exceptions import BadRequestException
        raise BadRequestException(f"Invalid permission: {request.permission}")
    
    if request.action not in ["grant", "deny", "reset"]:
        from shared.exceptions import BadRequestException
        raise BadRequestException(f"Invalid action: {request.action}. Use grant/deny/reset")
    
    result = await PermissionsService.toggle_permission(user_id, request.permission, request.action)
    
    if not result.get("success"):
        from shared.exceptions import BadRequestException
        raise BadRequestException(result.get("error", "Failed to toggle permission"))
    
    # Audit log
    audit = await PermissionsService.log_action(
        admin_id, f"permission_{request.action}", "user", user_id,
        {"permission": request.permission, "action": request.action}
    )
    
    return {"ok": True, "data": result, "audit_id": audit["id"]}


class SetRoleRequest(BaseModel):
    role: str  # "user", "support", "moderator", "admin"


@permissions_router.put("/users/{user_id}/role")
async def set_user_role(
    user_id: str,
    role: str = None,  # Query param support for QA compatibility
    request: SetRoleRequest = None,
    admin_id: str = Depends(require_admin_permission("permissions:manage"))
):
    """Update user role (accepts role via query param or request body)"""
    # Support both query param and body
    target_role = role or (request.role if request else None)
    
    if not target_role:
        from shared.exceptions import BadRequestException
        raise BadRequestException("Role is required (via query param or request body)")
    
    success = await PermissionsService.set_user_role(user_id, target_role)
    
    if not success:
        from shared.exceptions import BadRequestException
        raise BadRequestException(f"Invalid role or user not found")
    
    # Audit log
    audit = await PermissionsService.log_action(
        admin_id, "change_role", "user", user_id, {"role": target_role}
    )
    
    return {"ok": True, "data": {"user_id": user_id, "role": target_role}, "audit_id": audit["id"]}


# ========================================
# Permissions List & Matrix Endpoints
# ========================================

@permissions_router.get("/list")
async def get_permissions_list(_: str = Depends(require_admin_bearer)):
    """Get list of all available permissions"""
    return {"ok": True, "data": {"items": AVAILABLE_PERMISSIONS, "total": len(AVAILABLE_PERMISSIONS)}}


@permissions_router.get("")
async def get_permissions_matrix(_: str = Depends(require_admin_bearer)):
    """Get permissions matrix with all roles"""
    roles = await PermissionsService.get_roles()
    return {
        "ok": True,
        "data": {
            "permissions": AVAILABLE_PERMISSIONS,
            "roles": roles
        }
    }


# ========================================
# Permission Request Workflow Endpoints (Phase 12)
# ========================================

class CreatePermissionRequestBody(BaseModel):
    permissions: List[str]
    reason: str


@permissions_router.post("/requests")
async def create_permission_request(
    request: CreatePermissionRequestBody,
    staff_id: str = Depends(require_admin_bearer)
):
    """Create a permission elevation request (any staff can request)"""
    # Validate permissions
    for perm in request.permissions:
        if perm not in PERMISSION_CATALOG:
            from shared.exceptions import BadRequestException
            raise BadRequestException(f"Invalid permission: {perm}")
    
    result = await PermissionsService.create_permission_request(
        staff_id, request.permissions, request.reason
    )
    
    # Audit log
    audit = await PermissionsService.log_action(
        staff_id, "permission_request_created", "permission_request", result["id"],
        {"permissions": request.permissions, "reason": request.reason}
    )
    
    return {"ok": True, "data": result, "audit_id": audit["id"]}


@permissions_router.get("/requests")
async def get_permission_requests(
    status: Optional[str] = Query(None, description="Filter by status: pending/approved/rejected"),
    _: str = Depends(require_admin_bearer)
):
    """Get permission requests (all staff can view)"""
    requests = await PermissionsService.get_permission_requests(status)
    return {"ok": True, "data": {"items": requests, "total": len(requests)}}


class ReviewPermissionRequestBody(BaseModel):
    action: str  # "approved" | "rejected"
    notes: Optional[str] = None


@permissions_router.post("/requests/{request_id}/review")
async def review_permission_request(
    request_id: str,
    request: ReviewPermissionRequestBody,
    admin_id: str = Depends(require_admin_permission("permissions:manage"))
):
    """Approve or reject a permission request (admin only)"""
    if request.action not in ["approved", "rejected"]:
        from shared.exceptions import BadRequestException
        raise BadRequestException(f"Invalid action: {request.action}. Use approved/rejected")
    
    result = await PermissionsService.review_permission_request(
        request_id, admin_id, request.action, request.notes
    )
    
    if not result.get("success"):
        from shared.exceptions import BadRequestException
        raise BadRequestException(result.get("error", "Failed to process request"))
    
    # Audit log
    audit = await PermissionsService.log_action(
        admin_id, f"permission_request_{request.action}", "permission_request", request_id,
        {"action": request.action, "notes": request.notes}
    )
    
    return {"ok": True, "data": result, "audit_id": audit["id"]}


# ========================================
# Legacy Staff Endpoint (backward compat)
# ========================================

@permissions_router.get("/staff")
async def get_staff(_: str = Depends(require_admin_bearer)):
    """Legacy endpoint - redirects to /users"""
    staff = await PermissionsService.get_staff()
    return {"items": staff, "total": len(staff), "has_more": False}


# ========================================
# Audit Routes
# ========================================

@audit_router.get("")
async def get_audit_logs(
    admin_id: Optional[str] = None,
    action: Optional[str] = None,
    target_type: Optional[str] = None,
    limit: int = Query(100, le=500),
    _: str = Depends(require_admin_bearer)
):
    logs = await PermissionsService.get_audit_logs(admin_id, action, target_type, limit)
    return {"ok": True, "data": {"logs": logs, "total": len(logs)}}


@audit_router.get("/action-types")
async def get_action_types(_: str = Depends(require_admin_bearer)):
    """Get list of available audit action types"""
    action_types = [
        {"id": "login", "name": "Login"},
        {"id": "logout", "name": "Logout"},
        {"id": "wallet_adjustment", "name": "Wallet Adjustment"},
        {"id": "deposit_approve", "name": "Deposit Approve"},
        {"id": "deposit_reject", "name": "Deposit Reject"},
        {"id": "withdrawal_approve", "name": "Withdrawal Approve"},
        {"id": "withdrawal_reject", "name": "Withdrawal Reject"},
        {"id": "user_update", "name": "User Update"},
        {"id": "disable_user", "name": "Disable User"},
        {"id": "reset_password", "name": "Reset Password"},
        {"id": "change_role", "name": "Role Change"},
        {"id": "permission_grant", "name": "Permission Grant"},
        {"id": "permission_deny", "name": "Permission Deny"},
        {"id": "permission_reset", "name": "Permission Reset"},
        {"id": "permission_request_created", "name": "Permission Request Created"},
        {"id": "permission_request_approved", "name": "Permission Request Approved"},
        {"id": "permission_request_rejected", "name": "Permission Request Rejected"},
        {"id": "set_commission_rate", "name": "Set Commission Rate"},
        {"id": "game_config", "name": "Game Configuration"},
        {"id": "payment_method", "name": "Payment Method Change"},
        {"id": "settings_change", "name": "Settings Change"},
    ]
    return {"ok": True, "data": {"items": action_types, "total": len(action_types)}}


@audit_router.get("/target-types")
async def get_target_types(_: str = Depends(require_admin_bearer)):
    """Get list of target types from audit logs"""
    types = await PermissionsService.get_target_types()
    return {"ok": True, "data": {"items": types, "total": len(types)}}
