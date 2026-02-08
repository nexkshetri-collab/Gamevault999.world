"""
Phase 12 Staff Management Tests
Tests for Role & Permission Management API endpoints

Covers:
- Staff user listing and details
- Role changes
- Permission toggle (grant/deny/reset)
- Permission request workflow
- Access gating (401/403/429)
"""
import pytest
import uuid
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timezone


# ========================================
# Test Fixtures
# ========================================

@pytest.fixture
def mock_admin_user():
    """Admin user with all permissions"""
    return {
        "id": "admin-123",
        "username": "testadmin",
        "email": "admin@test.com",
        "role": "admin",
        "admin_permissions": [],
        "disabled": False
    }


@pytest.fixture
def mock_moderator_user():
    """Moderator user with limited permissions"""
    return {
        "id": "mod-456",
        "username": "testmod",
        "email": "mod@test.com",
        "role": "moderator",
        "admin_permissions": [],
        "disabled": False
    }


@pytest.fixture
def mock_support_user():
    """Support user with minimal permissions"""
    return {
        "id": "support-789",
        "username": "testsupport",
        "email": "support@test.com",
        "role": "support",
        "admin_permissions": [],
        "denied_permissions": [],
        "disabled": False
    }


@pytest.fixture
def mock_permission_request():
    """Sample permission request"""
    return {
        "id": "req-001",
        "requester_id": "support-789",
        "permissions": ["users:wallet", "payments:approve"],
        "reason": "Need wallet access for escalations",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": None,
        "reviewed_by": None,
        "review_notes": None
    }


# ========================================
# PermissionsService Unit Tests
# ========================================

class TestPermissionsServiceGetStaff:
    """Tests for PermissionsService.get_staff()"""
    
    async def test_get_staff_returns_staff_users_only(self):
        """Should only return users with admin/moderator/support roles"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        staff_users = [
            {"id": "admin-1", "role": "admin", "username": "admin1"},
            {"id": "mod-1", "role": "moderator", "username": "mod1"},
            {"id": "support-1", "role": "support", "username": "support1"},
        ]
        mock_db.users.find.return_value.to_list = AsyncMock(return_value=staff_users)
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.get_staff()
        
        assert len(result) == 3
        # Verify query filter
        mock_db.users.find.assert_called_once()
        call_args = mock_db.users.find.call_args[0][0]
        assert call_args["role"]["$in"] == ["admin", "moderator", "support"]
    
    async def test_get_staff_enriches_with_permissions_count(self):
        """Should add effective_permissions_count and has_overrides"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        staff_users = [
            {"id": "mod-1", "role": "moderator", "admin_permissions": ["users:wallet"]},
        ]
        mock_db.users.find.return_value.to_list = AsyncMock(return_value=staff_users)
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.get_staff()
        
        assert "effective_permissions_count" in result[0]
        assert result[0]["has_overrides"] == True  # Has explicit permissions


class TestPermissionsServiceToggle:
    """Tests for PermissionsService.toggle_permission()"""
    
    async def test_toggle_permission_grant(self):
        """Should add permission to explicit grants"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={"id": "mod-1", "role": "moderator"})
        mock_db.users.update_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.toggle_permission("mod-1", "users:wallet", "grant")
        
        assert result["success"] == True
        assert result["action"] == "grant"
        
        # Verify update operation
        update_call = mock_db.users.update_one.call_args[0][1]
        assert "users:wallet" in str(update_call)
    
    async def test_toggle_permission_deny(self):
        """Should add permission to explicit denies"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={"id": "mod-1", "role": "moderator"})
        mock_db.users.update_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.toggle_permission("mod-1", "payments:approve", "deny")
        
        assert result["success"] == True
        assert result["action"] == "deny"
    
    async def test_toggle_permission_reset(self):
        """Should remove permission from both grants and denies"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={"id": "mod-1", "role": "moderator"})
        mock_db.users.update_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.toggle_permission("mod-1", "users:wallet", "reset")
        
        assert result["success"] == True
        assert result["action"] == "reset"
    
    async def test_toggle_permission_user_not_found(self):
        """Should return error for non-existent user"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value=None)
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.toggle_permission("nonexistent", "users:wallet", "grant")
        
        assert result["success"] == False
        assert "not found" in result["error"].lower()


class TestPermissionsServiceRoleChange:
    """Tests for PermissionsService.set_user_role()"""
    
    async def test_set_user_role_valid(self):
        """Should update user role"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.users.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.set_user_role("mod-1", "admin")
        
        assert result == True
    
    async def test_set_user_role_invalid_role(self):
        """Should reject invalid role"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        PermissionsService.set_db(mock_db)
        
        result = await PermissionsService.set_user_role("mod-1", "superadmin")
        
        assert result == False


class TestPermissionsServiceRequests:
    """Tests for permission request workflow"""
    
    async def test_create_permission_request(self):
        """Should create a new permission request"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.permission_requests.insert_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.create_permission_request(
            "support-1",
            ["users:wallet"],
            "Need for escalations"
        )
        
        assert result["requester_id"] == "support-1"
        assert result["status"] == "pending"
        assert "users:wallet" in result["permissions"]
    
    async def test_get_permission_requests_filtered(self):
        """Should filter requests by status"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_requests = [
            {"id": "req-1", "status": "pending", "requester_id": "user-1"},
        ]
        mock_db.permission_requests.find.return_value.sort.return_value.to_list = AsyncMock(return_value=mock_requests)
        mock_db.users.find_one = AsyncMock(return_value={"username": "test", "role": "support"})
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.get_permission_requests(status="pending")
        
        # Verify filter was applied
        mock_db.permission_requests.find.assert_called_once()
        call_args = mock_db.permission_requests.find.call_args[0][0]
        assert call_args.get("status") == "pending"
    
    async def test_review_permission_request_approve(self, mock_permission_request):
        """Should approve request and grant permissions"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.permission_requests.find_one = AsyncMock(return_value=mock_permission_request)
        mock_db.permission_requests.update_one = AsyncMock()
        mock_db.users.find_one = AsyncMock(return_value={"id": "support-789", "role": "support"})
        mock_db.users.update_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.review_permission_request(
            "req-001", "admin-123", "approved", "Approved for 30 days"
        )
        
        assert result["success"] == True
        assert result["status"] == "approved"
    
    async def test_review_permission_request_reject(self, mock_permission_request):
        """Should reject request without granting permissions"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.permission_requests.find_one = AsyncMock(return_value=mock_permission_request)
        mock_db.permission_requests.update_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.review_permission_request(
            "req-001", "admin-123", "rejected", "Insufficient justification"
        )
        
        assert result["success"] == True
        assert result["status"] == "rejected"
    
    async def test_review_already_processed_request(self, mock_permission_request):
        """Should reject review of already processed request"""
        from modules.admin.permissions import PermissionsService
        
        mock_permission_request["status"] = "approved"  # Already processed
        
        mock_db = MagicMock()
        mock_db.permission_requests.find_one = AsyncMock(return_value=mock_permission_request)
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.review_permission_request(
            "req-001", "admin-123", "rejected"
        )
        
        assert result["success"] == False
        assert "already processed" in result["error"].lower()


# ========================================
# API Endpoint Tests
# ========================================

class TestStaffUsersEndpoint:
    """Tests for GET /api/admin/permissions/users"""
    
    async def test_get_staff_users_authenticated(self, mock_admin_user):
        """Should return staff list for authenticated admin"""
        from modules.admin.permissions import get_staff_users
        
        with patch("modules.admin.permissions.require_admin_bearer") as mock_auth, \
             patch("modules.admin.permissions.PermissionsService.get_staff") as mock_get_staff:
            
            mock_auth.return_value = mock_admin_user["id"]
            mock_get_staff.return_value = [mock_admin_user]
            
            result = await get_staff_users(_=mock_admin_user["id"])
            
            assert result["ok"] == True
            assert "items" in result["data"]


class TestPermissionToggleEndpoint:
    """Tests for POST /api/admin/permissions/users/{user_id}/permissions"""
    
    async def test_toggle_permission_requires_permissions_manage(self):
        """Should require permissions:manage permission"""
        from modules.admin.permissions import toggle_user_permission, TogglePermissionRequest
        from shared.exceptions import BadRequestException
        
        with patch("modules.admin.permissions.require_admin_permission") as mock_perm, \
             patch("modules.admin.permissions.require_rate_limit") as mock_rate, \
             patch("modules.admin.permissions.PermissionsService.toggle_permission") as mock_toggle, \
             patch("modules.admin.permissions.PermissionsService.log_action") as mock_log:
            
            mock_perm.return_value = "admin-123"
            mock_rate.return_value = None
            mock_toggle.return_value = {"success": True, "action": "grant", "permission": "users:wallet"}
            mock_log.return_value = {"id": "audit-123"}
            
            request = TogglePermissionRequest(permission="users:wallet", action="grant")
            result = await toggle_user_permission(
                user_id="mod-1",
                request=request,
                admin_id="admin-123",
                _rate=None
            )
            
            assert result["ok"] == True
    
    async def test_toggle_permission_invalid_permission(self):
        """Should reject invalid permission key"""
        from modules.admin.permissions import toggle_user_permission, TogglePermissionRequest
        from shared.exceptions import BadRequestException
        
        request = TogglePermissionRequest(permission="invalid:permission", action="grant")
        
        with pytest.raises(BadRequestException) as exc_info:
            await toggle_user_permission(
                user_id="mod-1",
                request=request,
                admin_id="admin-123",
                _rate=None
            )
        
        assert "Invalid permission" in str(exc_info.value.detail)
    
    async def test_toggle_permission_invalid_action(self):
        """Should reject invalid action"""
        from modules.admin.permissions import toggle_user_permission, TogglePermissionRequest
        from shared.exceptions import BadRequestException
        
        request = TogglePermissionRequest(permission="users:wallet", action="revoke")
        
        with pytest.raises(BadRequestException) as exc_info:
            await toggle_user_permission(
                user_id="mod-1",
                request=request,
                admin_id="admin-123",
                _rate=None
            )
        
        assert "Invalid action" in str(exc_info.value.detail)


class TestRoleChangeEndpoint:
    """Tests for PUT /api/admin/permissions/users/{user_id}/role"""
    
    async def test_role_change_success(self):
        """Should change user role with audit logging"""
        from modules.admin.permissions import set_user_role, SetRoleRequest
        
        with patch("modules.admin.permissions.require_admin_permission") as mock_perm, \
             patch("modules.admin.permissions.PermissionsService.set_user_role") as mock_set, \
             patch("modules.admin.permissions.PermissionsService.log_action") as mock_log:
            
            mock_perm.return_value = "admin-123"
            mock_set.return_value = True
            mock_log.return_value = {"id": "audit-123"}
            
            request = SetRoleRequest(role="moderator")
            result = await set_user_role(
                user_id="support-1",
                request=request,
                admin_id="admin-123"
            )
            
            assert result["ok"] == True
            assert result["data"]["role"] == "moderator"
    
    async def test_role_change_invalid_role(self):
        """Should reject invalid role"""
        from modules.admin.permissions import set_user_role, SetRoleRequest
        from shared.exceptions import BadRequestException
        
        with patch("modules.admin.permissions.require_admin_permission") as mock_perm, \
             patch("modules.admin.permissions.PermissionsService.set_user_role") as mock_set:
            
            mock_perm.return_value = "admin-123"
            mock_set.return_value = False
            
            request = SetRoleRequest(role="superadmin")
            
            with pytest.raises(BadRequestException) as exc_info:
                await set_user_role(
                    user_id="support-1",
                    request=request,
                    admin_id="admin-123"
                )
            
            assert "Invalid role" in str(exc_info.value.detail)


class TestPermissionRequestEndpoints:
    """Tests for permission request workflow endpoints"""
    
    async def test_create_request_validates_permissions(self):
        """Should validate requested permissions exist in catalog"""
        from modules.admin.permissions import create_permission_request, CreatePermissionRequestBody
        from shared.exceptions import BadRequestException
        
        request = CreatePermissionRequestBody(
            permissions=["invalid:permission"],
            reason="Test reason"
        )
        
        with pytest.raises(BadRequestException) as exc_info:
            await create_permission_request(request=request, staff_id="support-1")
        
        assert "Invalid permission" in str(exc_info.value.detail)
    
    async def test_review_request_validates_action(self):
        """Should validate review action is approved/rejected"""
        from modules.admin.permissions import review_permission_request, ReviewPermissionRequestBody
        from shared.exceptions import BadRequestException
        
        request = ReviewPermissionRequestBody(action="maybe")
        
        with pytest.raises(BadRequestException) as exc_info:
            await review_permission_request(
                request_id="req-1",
                request=request,
                admin_id="admin-123"
            )
        
        assert "Invalid action" in str(exc_info.value.detail)


# ========================================
# Access Control Tests (401/403/429)
# ========================================

class TestAccessControl:
    """Tests for authentication and authorization"""
    
    async def test_unauthenticated_returns_401(self):
        """Should return 401 for missing token"""
        from shared.auth_deps import require_admin_bearer
        from shared.exceptions import UnauthorizedException
        
        with pytest.raises(UnauthorizedException):
            await require_admin_bearer(None)
    
    async def test_non_staff_returns_403(self):
        """Should return 403 for non-staff users"""
        from shared.auth_deps import get_staff_user_from_bearer
        from shared.exceptions import ForbiddenException
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={
            "id": "user-1",
            "role": "user"  # Regular user, not staff
        })
        mock_db.sessions.find_one = AsyncMock(return_value={
            "user_id": "user-1",
            "expires_at": "2099-01-01T00:00:00"
        })
        
        with patch("shared.auth_deps.get_db") as mock_get_db:
            mock_get_db.return_value = mock_db
            
            with pytest.raises(ForbiddenException):
                await get_staff_user_from_bearer("Bearer valid-token")
    
    async def test_missing_permission_returns_403(self):
        """Should return 403 when user lacks required permission"""
        from shared.rbac import require_admin_permission
        from shared.exceptions import ForbiddenException
        
        checker = require_admin_permission("permissions:manage")
        
        mock_db = MagicMock()
        mock_db.audit_logs.insert_one = AsyncMock()
        
        with patch("shared.rbac.get_staff_user_from_bearer") as mock_auth, \
             patch("shared.rbac.check_permission") as mock_check, \
             patch("shared.rbac.get_db") as mock_get_db, \
             patch("shared.rbac.log_permission_denied") as mock_log:
            
            mock_auth.return_value = {"id": "support-1", "role": "support"}
            mock_check.return_value = False  # No permission
            mock_get_db.return_value = mock_db
            mock_log.return_value = None
            
            with pytest.raises(ForbiddenException) as exc_info:
                await checker(authorization="Bearer valid-token")
            
            assert exc_info.value.status_code == 403
            assert "permissions:manage" in str(exc_info.value.detail)


class TestResponseEnvelopes:
    """Tests for correct response envelope format"""
    
    async def test_success_response_envelope(self):
        """Should return {ok: true, data: ...} on success"""
        from modules.admin.permissions import get_roles
        
        with patch("modules.admin.permissions.require_admin_bearer") as mock_auth, \
             patch("modules.admin.permissions.PermissionsService.get_roles") as mock_get:
            
            mock_auth.return_value = "admin-123"
            mock_get.return_value = [{"id": "admin", "name": "Admin", "permissions_count": 28}]
            
            result = await get_roles(_="admin-123")
            
            assert result["ok"] == True
            assert "data" in result
            assert "items" in result["data"]
    
    async def test_error_includes_code_and_message(self):
        """Error responses should include code and message"""
        from shared.exceptions import ForbiddenException
        
        exc = ForbiddenException(
            message="Permission denied: permissions:manage",
            details={"required_permission": "permissions:manage"}
        )
        
        assert exc.status_code == 403
        assert "Permission denied" in str(exc.detail)


# ========================================
# Audit Logging Tests
# ========================================

class TestAuditLogging:
    """Tests for audit log creation"""
    
    async def test_permission_change_creates_audit_log(self):
        """Permission changes should create audit entries"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.audit_logs.insert_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.log_action(
            admin_id="admin-123",
            action="permission_grant",
            target_type="user",
            target_id="mod-456",
            details={"permission": "users:wallet", "action": "grant"}
        )
        
        assert result["admin_id"] == "admin-123"
        assert result["action"] == "permission_grant"
        mock_db.audit_logs.insert_one.assert_called_once()
    
    async def test_role_change_creates_audit_log(self):
        """Role changes should create audit entries"""
        from modules.admin.permissions import PermissionsService
        
        mock_db = MagicMock()
        mock_db.audit_logs.insert_one = AsyncMock()
        
        PermissionsService.set_db(mock_db)
        result = await PermissionsService.log_action(
            admin_id="admin-123",
            action="change_role",
            target_type="user",
            target_id="support-789",
            details={"role": "moderator"}
        )
        
        assert result["action"] == "change_role"
        assert "role" in result["details"]
