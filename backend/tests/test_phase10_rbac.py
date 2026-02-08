"""
Phase 10 RBAC Tests
Tests for Role-Based Access Control foundation
"""
import pytest
import uuid
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException

# Configure pytest-asyncio
pytestmark = pytest.mark.asyncio


# Test permission catalog
def test_permission_catalog_structure():
    """Test that permission catalog has required structure"""
    from shared.rbac import PERMISSION_CATALOG
    
    assert len(PERMISSION_CATALOG) > 0
    
    # Check required high-risk permissions exist
    required_permissions = [
        "payments:approve",
        "payments:view",
        "users:disable",
        "users:wallet",
        "users:manage",
        "integrations:configure",
        "notifications:broadcast",
        "promotions:notify",
        "security:manage",
        "permissions:manage"
    ]
    
    for perm in required_permissions:
        assert perm in PERMISSION_CATALOG, f"Missing permission: {perm}"
        assert "name" in PERMISSION_CATALOG[perm]
        assert "category" in PERMISSION_CATALOG[perm]
        assert "risk_level" in PERMISSION_CATALOG[perm]


def test_role_permissions_mapping():
    """Test that role permissions are properly defined"""
    from shared.rbac import ROLE_PERMISSIONS, PERMISSION_CATALOG
    
    # Admin should have all permissions
    assert ROLE_PERMISSIONS["admin"] == list(PERMISSION_CATALOG.keys())
    
    # Moderator should have subset
    assert len(ROLE_PERMISSIONS["moderator"]) > 0
    assert len(ROLE_PERMISSIONS["moderator"]) < len(ROLE_PERMISSIONS["admin"])
    
    # Support should have limited permissions
    assert len(ROLE_PERMISSIONS["support"]) > 0
    assert len(ROLE_PERMISSIONS["support"]) < len(ROLE_PERMISSIONS["moderator"])
    
    # User should have no admin permissions
    assert ROLE_PERMISSIONS["user"] == []


@pytest.mark.asyncio
async def test_get_user_permissions_admin():
    """Test that admin users get all permissions"""
    from shared.rbac import get_user_permissions, PERMISSION_CATALOG
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value={
        "id": "admin-123",
        "role": "admin",
        "admin_permissions": []
    })
    
    permissions = await get_user_permissions("admin-123", mock_db)
    
    # Admin should have all permissions
    assert set(permissions) == set(PERMISSION_CATALOG.keys())


@pytest.mark.asyncio
async def test_get_user_permissions_moderator():
    """Test that moderator users get correct permissions"""
    from shared.rbac import get_user_permissions, ROLE_PERMISSIONS
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value={
        "id": "mod-123",
        "role": "moderator",
        "admin_permissions": []
    })
    
    permissions = await get_user_permissions("mod-123", mock_db)
    
    # Moderator should have moderator permissions
    expected = set(ROLE_PERMISSIONS["moderator"])
    assert expected.issubset(set(permissions))


@pytest.mark.asyncio
async def test_get_user_permissions_with_explicit():
    """Test that explicit permissions are added to role permissions"""
    from shared.rbac import get_user_permissions
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value={
        "id": "support-123",
        "role": "support",
        "admin_permissions": ["payments:approve"]  # Extra permission
    })
    
    permissions = await get_user_permissions("support-123", mock_db)
    
    # Should have both role and explicit permissions
    assert "payments:approve" in permissions
    assert "users:view" in permissions  # From support role


@pytest.mark.asyncio
async def test_get_user_permissions_user_not_found():
    """Test that non-existent user returns empty permissions"""
    from shared.rbac import get_user_permissions
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value=None)
    
    permissions = await get_user_permissions("nonexistent-123", mock_db)
    
    assert permissions == []


@pytest.mark.asyncio
async def test_check_permission_true():
    """Test check_permission returns True when user has permission"""
    from shared.rbac import check_permission
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value={
        "id": "admin-123",
        "role": "admin",
        "admin_permissions": []
    })
    
    result = await check_permission("admin-123", "payments:approve", mock_db)
    
    assert result is True


@pytest.mark.asyncio
async def test_check_permission_false():
    """Test check_permission returns False when user lacks permission"""
    from shared.rbac import check_permission
    
    mock_db = MagicMock()
    mock_db.users.find_one = AsyncMock(return_value={
        "id": "support-123",
        "role": "support",
        "admin_permissions": []
    })
    
    # Support doesn't have wallet adjustment permission
    result = await check_permission("support-123", "users:wallet", mock_db)
    
    assert result is False


@pytest.mark.asyncio
async def test_log_permission_denied():
    """Test that permission denied events are logged"""
    from shared.rbac import log_permission_denied
    
    mock_db = MagicMock()
    mock_db.audit_logs.insert_one = AsyncMock()
    
    await log_permission_denied("admin-123", "users:wallet", "/api/admin/users/adjust-wallet", mock_db)
    
    # Verify audit log was created
    mock_db.audit_logs.insert_one.assert_called_once()
    call_args = mock_db.audit_logs.insert_one.call_args[0][0]
    
    assert call_args["admin_id"] == "admin-123"
    assert call_args["action"] == "permission_denied"
    assert call_args["target_type"] == "permission"
    assert call_args["target_id"] == "users:wallet"


def test_get_high_risk_permissions():
    """Test getting high risk permissions"""
    from shared.rbac import get_high_risk_permissions
    
    high_risk = get_high_risk_permissions()
    
    # Should contain known high-risk permissions
    assert "payments:approve" in high_risk
    assert "users:wallet" in high_risk
    assert "security:manage" in high_risk
    assert "permissions:manage" in high_risk
    
    # Should not contain low-risk permissions
    assert "users:view" not in high_risk
    assert "audit:view" not in high_risk


def test_get_permissions_by_category():
    """Test filtering permissions by category"""
    from shared.rbac import get_permissions_by_category
    
    payments_perms = get_permissions_by_category("payments")
    
    assert len(payments_perms) > 0
    for key, perm in payments_perms.items():
        assert perm["category"] == "payments"


@pytest.mark.asyncio
async def test_require_admin_permission_success():
    """Test require_admin_permission allows access with correct permission"""
    from shared.rbac import require_admin_permission
    from shared.auth_deps import get_staff_user_from_bearer
    
    # Create checker
    checker = require_admin_permission("payments:approve")
    
    # Mock dependencies
    with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
         patch("shared.rbac.check_permission") as mock_check, \
         patch("shared.rbac.get_db") as mock_get_db:
        
        mock_auth.return_value = {"id": "admin-123", "role": "admin"}
        mock_check.return_value = True
        mock_get_db.return_value = MagicMock()
        
        result = await checker(authorization="Bearer valid-token")
        
        assert result == "admin-123"


@pytest.mark.asyncio
async def test_require_admin_permission_denied():
    """Test require_admin_permission raises 403 when permission denied"""
    from shared.rbac import require_admin_permission
    from shared.exceptions import ForbiddenException
    
    checker = require_admin_permission("users:wallet")
    
    mock_db = MagicMock()
    mock_db.audit_logs.insert_one = AsyncMock()
    
    with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
         patch("shared.rbac.check_permission") as mock_check, \
         patch("shared.rbac.get_db") as mock_get_db, \
         patch("shared.rbac.log_permission_denied") as mock_log:
        
        mock_auth.return_value = {"id": "support-123", "role": "support"}
        mock_check.return_value = False
        mock_get_db.return_value = mock_db
        mock_log.return_value = None
        
        with pytest.raises(ForbiddenException) as exc_info:
            await checker(authorization="Bearer valid-token")
        
        assert exc_info.value.status_code == 403
        assert "users:wallet" in str(exc_info.value.detail)


@pytest.mark.asyncio
async def test_require_any_permission_success():
    """Test require_any_permission allows access with any matching permission"""
    from shared.rbac import require_any_permission
    
    checker = require_any_permission("users:view", "users:edit")
    
    with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
         patch("shared.rbac.get_user_permissions") as mock_perms, \
         patch("shared.rbac.get_db") as mock_get_db:
        
        mock_auth.return_value = {"id": "mod-123", "role": "moderator"}
        mock_perms.return_value = ["users:view"]  # Has one of the required
        mock_get_db.return_value = MagicMock()
        
        result = await checker(authorization="Bearer valid-token")
        
        assert result == "mod-123"


@pytest.mark.asyncio
async def test_require_all_permissions_success():
    """Test require_all_permissions allows access with all permissions"""
    from shared.rbac import require_all_permissions
    
    checker = require_all_permissions("payments:view", "payments:approve")
    
    with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
         patch("shared.rbac.get_user_permissions") as mock_perms, \
         patch("shared.rbac.get_db") as mock_get_db:
        
        mock_auth.return_value = {"id": "admin-123", "role": "admin"}
        mock_perms.return_value = ["payments:view", "payments:approve", "users:view"]
        mock_get_db.return_value = MagicMock()
        
        result = await checker(authorization="Bearer valid-token")
        
        assert result == "admin-123"


@pytest.mark.asyncio
async def test_require_all_permissions_missing_one():
    """Test require_all_permissions fails when missing any permission"""
    from shared.rbac import require_all_permissions
    from shared.exceptions import ForbiddenException
    
    checker = require_all_permissions("payments:view", "payments:approve")
    
    mock_db = MagicMock()
    mock_db.audit_logs.insert_one = AsyncMock()
    
    with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
         patch("shared.rbac.get_user_permissions") as mock_perms, \
         patch("shared.rbac.get_db") as mock_get_db, \
         patch("shared.rbac.log_permission_denied") as mock_log:
        
        mock_auth.return_value = {"id": "support-123", "role": "support"}
        mock_perms.return_value = ["payments:view"]  # Missing payments:approve
        mock_get_db.return_value = mock_db
        mock_log.return_value = None
        
        with pytest.raises(ForbiddenException) as exc_info:
            await checker(authorization="Bearer valid-token")
        
        assert exc_info.value.status_code == 403
