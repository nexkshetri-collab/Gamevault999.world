"""
RBAC (Role-Based Access Control) Foundation - Phase 10
Static permission catalog and permission enforcement dependencies
"""
import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import Depends, Header
from database import get_db

from shared.exceptions import ForbiddenException
from shared.auth_deps import get_admin_user_from_bearer, get_staff_user_from_bearer

logger = logging.getLogger(__name__)


# ========================================
# Permission Catalog (Static)
# ========================================

PERMISSION_CATALOG = {
    # Payments
    "payments:view": {
        "name": "View Payments",
        "description": "View payment requests and history",
        "category": "payments",
        "risk_level": "low"
    },
    "payments:approve": {
        "name": "Approve Payments",
        "description": "Approve deposit and withdrawal requests",
        "category": "payments",
        "risk_level": "high"
    },
    "payments:reject": {
        "name": "Reject Payments",
        "description": "Reject payment requests",
        "category": "payments",
        "risk_level": "high"
    },
    
    # Users
    "users:view": {
        "name": "View Users",
        "description": "View user profiles and lists",
        "category": "users",
        "risk_level": "low"
    },
    "users:edit": {
        "name": "Edit Users",
        "description": "Modify user profiles",
        "category": "users",
        "risk_level": "medium"
    },
    "users:disable": {
        "name": "Disable Users",
        "description": "Disable/enable user accounts",
        "category": "users",
        "risk_level": "high"
    },
    "users:wallet": {
        "name": "Adjust Wallets",
        "description": "Adjust user wallet balances",
        "category": "users",
        "risk_level": "critical"
    },
    "users:manage": {
        "name": "Manage Users",
        "description": "Full user management access",
        "category": "users",
        "risk_level": "high"
    },
    
    # Integrations
    "integrations:view": {
        "name": "View Integrations",
        "description": "View integration status and settings",
        "category": "integrations",
        "risk_level": "low"
    },
    "integrations:configure": {
        "name": "Configure Integrations",
        "description": "Configure Telegram, Email, and other integrations",
        "category": "integrations",
        "risk_level": "high"
    },
    
    # Notifications
    "notifications:broadcast": {
        "name": "Broadcast Notifications",
        "description": "Send broadcast messages to users",
        "category": "notifications",
        "risk_level": "medium"
    },
    
    # Promotions
    "promotions:view": {
        "name": "View Promotions",
        "description": "View promotion configurations",
        "category": "promotions",
        "risk_level": "low"
    },
    "promotions:manage": {
        "name": "Manage Promotions",
        "description": "Create, edit, delete promotions",
        "category": "promotions",
        "risk_level": "medium"
    },
    "promotions:notify": {
        "name": "Send Promotion Notifications",
        "description": "Send promotional notifications to users",
        "category": "promotions",
        "risk_level": "medium"
    },
    
    # Security
    "security:view": {
        "name": "View Security",
        "description": "View security logs and alerts",
        "category": "security",
        "risk_level": "low"
    },
    "security:manage": {
        "name": "Manage Security",
        "description": "Manage IP blocks, security settings",
        "category": "security",
        "risk_level": "critical"
    },
    
    # Audit
    "audit:view": {
        "name": "View Audit Logs",
        "description": "Access audit logs",
        "category": "audit",
        "risk_level": "low"
    },
    
    # Permissions
    "permissions:manage": {
        "name": "Manage Permissions",
        "description": "Manage user roles and permissions",
        "category": "permissions",
        "risk_level": "critical"
    },
    
    # Settings
    "settings:view": {
        "name": "View Settings",
        "description": "View platform settings",
        "category": "settings",
        "risk_level": "low"
    },
    "settings:edit": {
        "name": "Edit Settings",
        "description": "Modify platform settings",
        "category": "settings",
        "risk_level": "high"
    },
    
    # Games
    "games:view": {
        "name": "View Games",
        "description": "View game configurations",
        "category": "games",
        "risk_level": "low"
    },
    "games:manage": {
        "name": "Manage Games",
        "description": "Configure games and providers",
        "category": "games",
        "risk_level": "medium"
    },
    
    # Analytics
    "analytics:view": {
        "name": "View Analytics",
        "description": "View platform analytics and reports",
        "category": "analytics",
        "risk_level": "low"
    },
    
    # Providers
    "providers:view": {
        "name": "View Providers",
        "description": "View game provider configurations",
        "category": "providers",
        "risk_level": "low"
    },
    "providers:manage": {
        "name": "Manage Providers",
        "description": "Configure game providers",
        "category": "providers",
        "risk_level": "high"
    },
    
    # Transactions
    "transactions:view": {
        "name": "View Transactions",
        "description": "View transaction history",
        "category": "transactions",
        "risk_level": "low"
    },
    "transactions:export": {
        "name": "Export Transactions",
        "description": "Export transaction data",
        "category": "transactions",
        "risk_level": "medium"
    },
}

# Role-based default permissions
ROLE_PERMISSIONS = {
    "admin": list(PERMISSION_CATALOG.keys()),  # All permissions
    "moderator": [
        "users:view", "users:edit",
        "payments:view", "payments:approve", "payments:reject",
        "security:view",
        "audit:view",
        "analytics:view",
        "transactions:view",
        "promotions:view",
        "integrations:view",
    ],
    "support": [
        "users:view",
        "payments:view",
        "audit:view",
        "analytics:view",
        "transactions:view",
    ],
    "user": []  # No admin permissions
}


def get_permission_catalog() -> Dict[str, Any]:
    """Get the full permission catalog"""
    return PERMISSION_CATALOG


def get_permissions_by_category(category: str) -> Dict[str, Any]:
    """Get permissions filtered by category"""
    return {
        k: v for k, v in PERMISSION_CATALOG.items()
        if v.get("category") == category
    }


def get_high_risk_permissions() -> List[str]:
    """Get list of high-risk and critical permissions"""
    return [
        k for k, v in PERMISSION_CATALOG.items()
        if v.get("risk_level") in ("high", "critical")
    ]


async def get_user_permissions(user_id: str, db=None) -> List[str]:
    """Get effective permissions for a user (role-based + explicit)"""
    if db is None:
        db = get_db()
    
    user = await db.users.find_one(
        {"id": user_id},
        {"_id": 0, "role": 1, "admin_permissions": 1, "permissions": 1}
    )
    
    if not user:
        return []
    
    role = user.get("role", "user")
    
    # Get role-based permissions
    role_perms = set(ROLE_PERMISSIONS.get(role, []))
    
    # Get explicit permissions (from admin_permissions or legacy permissions field)
    explicit_perms = set(user.get("admin_permissions", []) or user.get("permissions", []))
    
    # Combine (explicit permissions can override role-based)
    return list(role_perms | explicit_perms)


async def check_permission(user_id: str, permission_key: str, db=None) -> bool:
    """Check if user has a specific permission"""
    permissions = await get_user_permissions(user_id, db)
    return permission_key in permissions


async def log_permission_denied(
    admin_id: str,
    permission_key: str,
    endpoint: str,
    db=None
):
    """Log permission denied event for audit"""
    if db is None:
        db = get_db()
    
    await db.audit_logs.insert_one({
        "id": f"audit_{datetime.now(timezone.utc).timestamp()}",
        "admin_id": admin_id,
        "action": "permission_denied",
        "target_type": "permission",
        "target_id": permission_key,
        "details": {
            "endpoint": endpoint,
            "permission_required": permission_key,
            "timestamp": datetime.now(timezone.utc).isoformat()
        },
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    logger.warning(f"Permission denied: admin={admin_id}, permission={permission_key}, endpoint={endpoint}")


# ========================================
# Permission Enforcement Dependencies
# ========================================

def require_admin_permission(permission_key: str):
    """
    FastAPI dependency factory to enforce specific permission.
    
    Usage:
        @router.post("/high-risk-endpoint")
        async def endpoint(admin_id: str = Depends(require_admin_permission("payments:approve"))):
            ...
    
    Returns 403 Forbidden if permission is not granted, with audit logging.
    Phase 10: Works with staff roles (admin, moderator, support) + permission checking.
    """
    async def permission_checker(
        authorization: str = Header(None)
    ) -> str:
        db = get_db()
        
        # Authenticate staff user (admin, moderator, or support)
        staff_user = await get_staff_user_from_bearer(authorization)
        staff_id = staff_user["id"]
        
        # Check permission
        has_permission = await check_permission(staff_id, permission_key, db)
        
        if not has_permission:
            # Log the denied access attempt
            await log_permission_denied(
                staff_id,
                permission_key,
                f"permission_check:{permission_key}",
                db
            )
            
            raise ForbiddenException(
                message=f"Permission denied: {permission_key}",
                details={
                    "required_permission": permission_key,
                    "permission_name": PERMISSION_CATALOG.get(permission_key, {}).get("name", permission_key)
                }
            )
        
        return staff_id
    
    return permission_checker


def require_any_permission(*permission_keys: str):
    """
    FastAPI dependency factory to enforce any of the specified permissions.
    
    Usage:
        @router.get("/endpoint")
        async def endpoint(admin_id: str = Depends(require_any_permission("users:view", "users:edit"))):
            ...
    """
    async def permission_checker(
        authorization: str = Header(None)
    ) -> str:
        db = get_db()
        
        # Authenticate staff user
        staff_user = await get_staff_user_from_bearer(authorization)
        staff_id = staff_user["id"]
        
        # Get all user permissions
        user_permissions = await get_user_permissions(staff_id, db)
        
        # Check if any required permission is present
        if not any(perm in user_permissions for perm in permission_keys):
            await log_permission_denied(
                staff_id,
                ",".join(permission_keys),
                f"permission_check_any:{','.join(permission_keys)}",
                db
            )
            
            raise ForbiddenException(
                message=f"Permission denied: requires one of {permission_keys}",
                details={"required_permissions": list(permission_keys)}
            )
        
        return staff_id
    
    return permission_checker


def require_all_permissions(*permission_keys: str):
    """
    FastAPI dependency factory to enforce ALL of the specified permissions.
    
    Usage:
        @router.post("/critical-endpoint")
        async def endpoint(admin_id: str = Depends(require_all_permissions("payments:approve", "security:manage"))):
            ...
    """
    async def permission_checker(
        authorization: str = Header(None)
    ) -> str:
        db = get_db()
        
        # Authenticate staff user
        staff_user = await get_staff_user_from_bearer(authorization)
        staff_id = staff_user["id"]
        
        # Get all user permissions
        user_permissions = await get_user_permissions(staff_id, db)
        
        # Check all required permissions
        missing = [perm for perm in permission_keys if perm not in user_permissions]
        
        if missing:
            await log_permission_denied(
                staff_id,
                ",".join(missing),
                f"permission_check_all:{','.join(permission_keys)}",
                db
            )
            
            raise ForbiddenException(
                message=f"Permission denied: missing {missing}",
                details={"missing_permissions": missing}
            )
        
        return staff_id
    
    return permission_checker
