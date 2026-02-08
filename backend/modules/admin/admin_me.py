"""
Admin Me Endpoint - Phase 10
GET /api/admin/me - Returns current admin user info with permissions
"""
from fastapi import APIRouter, Depends, Header
from database import get_db
from shared.auth_deps import get_admin_user_from_bearer, get_staff_user_from_bearer
from shared.rbac import get_user_permissions, PERMISSION_CATALOG, ROLE_PERMISSIONS

admin_me_router = APIRouter(prefix="/api/admin", tags=["Admin Me"])


@admin_me_router.get("/me")
async def get_admin_me(authorization: str = Header(None)):
    """
    Get current admin user info including permissions.
    
    Phase 10: Returns comprehensive admin profile for frontend RBAC.
    Accepts staff roles (admin, moderator, support).
    
    Returns:
        {
            "id": str,
            "username": str,
            "email": str,
            "role": str,
            "permissions": [str],
            "permission_details": [{id, name, category}],
            "created_at": str
        }
    """
    db = get_db()
    
    # Get authenticated staff user (admin, moderator, support)
    staff_user = await get_staff_user_from_bearer(authorization)
    staff_id = staff_user["id"]
    
    # Get effective permissions
    permissions = await get_user_permissions(staff_id, db)
    
    # Build permission details
    permission_details = []
    for perm_key in permissions:
        if perm_key in PERMISSION_CATALOG:
            perm_info = PERMISSION_CATALOG[perm_key]
            permission_details.append({
                "id": perm_key,
                "name": perm_info["name"],
                "category": perm_info["category"],
                "risk_level": perm_info.get("risk_level", "low")
            })
    
    # Get role info
    role = staff_user.get("role", "user")
    role_permissions = ROLE_PERMISSIONS.get(role, [])
    
    return {
        "ok": True,
        "data": {
            "id": staff_user["id"],
            "username": staff_user.get("username"),
            "email": staff_user.get("email"),
            "role": role,
            "role_permissions_count": len(role_permissions),
            "permissions": permissions,
            "permission_details": permission_details,
            "admin_permissions": staff_user.get("admin_permissions", []),  # Explicit permissions
            "created_at": staff_user.get("created_at"),
            "last_login": staff_user.get("last_login")
        }
    }


@admin_me_router.get("/me/permissions")
async def get_my_permissions(authorization: str = Header(None)):
    """
    Get just the permission list for current staff user.
    Lightweight endpoint for quick permission checks.
    """
    db = get_db()
    staff_user = await get_staff_user_from_bearer(authorization)
    permissions = await get_user_permissions(staff_user["id"], db)
    
    return {
        "ok": True,
        "data": {
            "permissions": permissions
        }
    }


@admin_me_router.get("/me/can/{permission}")
async def check_my_permission(permission: str, authorization: str = Header(None)):
    """
    Check if current staff user has a specific permission.
    
    Usage: GET /api/admin/me/can/payments:approve
    """
    db = get_db()
    staff_user = await get_staff_user_from_bearer(authorization)
    permissions = await get_user_permissions(staff_user["id"], db)
    
    has_permission = permission in permissions
    
    return {
        "ok": True,
        "data": {
            "permission": permission,
            "allowed": has_permission,
            "permission_info": PERMISSION_CATALOG.get(permission)
        }
    }
