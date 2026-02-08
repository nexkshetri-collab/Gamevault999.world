"""
Shared utilities and dependencies
Phase 7: require_admin_header removed from exports
Phase 10: Added RBAC and rate limiting
"""
from .auth_deps import get_current_user, require_admin, require_admin_bearer, get_staff_user_from_bearer
from .exceptions import AppException, NotFoundError, UnauthorizedError, ForbiddenError
from .rbac import (
    require_admin_permission,
    require_any_permission,
    require_all_permissions,
    get_user_permissions,
    check_permission,
    PERMISSION_CATALOG,
    ROLE_PERMISSIONS
)
from .rate_limiter import (
    require_rate_limit,
    check_rate_limit,
    get_rate_limit_info,
    RATE_LIMITS
)

__all__ = [
    'get_current_user', 'require_admin', 'require_admin_bearer', 'get_staff_user_from_bearer',
    'AppException', 'NotFoundError', 'UnauthorizedError', 'ForbiddenError',
    # Phase 10 RBAC
    'require_admin_permission', 'require_any_permission', 'require_all_permissions',
    'get_user_permissions', 'check_permission', 'PERMISSION_CATALOG', 'ROLE_PERMISSIONS',
    # Phase 10 Rate Limiting
    'require_rate_limit', 'check_rate_limit', 'get_rate_limit_info', 'RATE_LIMITS'
]
