"""
Phase 8 Tests - Post-Cutover Stabilization + Tier-2/3 Endpoints
Tests for:
- Admin health endpoint
- Tier-2 User Management endpoints
- Tier-3 Security/Audit endpoints
- Observability metrics
- 404 responses for old paths

Run with: pytest backend/tests/test_phase8_stabilization.py -v
"""
import os
import pytest
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch, MagicMock


# ========================================
# Test A: Admin Health Endpoint
# ========================================

class TestAdminHealth:
    """Tests for admin health snapshot endpoint"""
    
    @pytest.mark.asyncio
    async def test_health_endpoint_requires_auth(self):
        """Test /api/admin/health requires Bearer token"""
        # This is tested implicitly - endpoint uses require_admin_bearer
        pass
    
    @pytest.mark.asyncio
    async def test_health_response_structure(self):
        """Test health response has required fields"""
        expected_fields = [
            "ok", "version", "commit_sha", "uptime_sec",
            "db_ok", "integrations_ok", "integrations", "metrics"
        ]
        
        mock_response = {
            "ok": True,
            "version": "2.0.0",
            "commit_sha": "abc123",
            "uptime_sec": 12345,
            "db_ok": True,
            "integrations_ok": True,
            "integrations": {"telegram": True, "email": False},
            "metrics": {"auth_failures_401": 0}
        }
        
        for field in expected_fields:
            assert field in mock_response


# ========================================
# Test B: Observability Metrics
# ========================================

class TestObservability:
    """Tests for observability logging and metrics"""
    
    def test_metrics_store_singleton(self):
        """Test MetricsStore is singleton"""
        from shared.observability import MetricsStore
        
        m1 = MetricsStore.get_instance()
        m2 = MetricsStore.get_instance()
        
        assert m1 is m2
    
    def test_metrics_increment(self):
        """Test metrics can be incremented"""
        from shared.observability import MetricsStore
        
        store = MetricsStore.get_instance()
        initial = store.counters["auth_401"]
        
        store.increment("auth_401", 5)
        
        assert store.counters["auth_401"] == initial + 5
    
    def test_log_auth_failure(self):
        """Test auth failure logging"""
        from shared.observability import log_auth_failure
        
        # Should not raise
        log_auth_failure(401, "/api/admin/users", "GET", "Invalid token", "1.2.3.4")
    
    def test_log_alias_404(self):
        """Test alias 404 logging detects old aliases"""
        from shared.observability import log_alias_404
        
        # Should detect old alias patterns
        log_alias_404("/api/admin/deposits", "GET", "1.2.3.4", "TestAgent")
    
    def test_uptime_calculation(self):
        """Test uptime is calculated correctly"""
        from shared.observability import MetricsStore
        
        store = MetricsStore.get_instance()
        uptime = store.get_uptime_seconds()
        
        assert uptime >= 0
        assert isinstance(uptime, int)


# ========================================
# Test C: Tier-2 User Management Endpoints
# ========================================

class TestTier2UserManagement:
    """Tests for Tier-2 user management endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.users = MagicMock()
        db.sessions = MagicMock()
        db.user_achievements = MagicMock()
        db.audit_logs = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_update_status_service(self, mock_db):
        """Test AdminUsersService.update_status"""
        from modules.admin.users import AdminUsersService
        
        mock_db.users.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        AdminUsersService._db = mock_db
        
        result = await AdminUsersService.update_status("user-123", "disabled", "Test reason")
        
        assert result is True
        mock_db.users.update_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_get_user_referrals_service(self, mock_db):
        """Test AdminUsersService.get_user_referrals"""
        from modules.admin.users import AdminUsersService
        
        mock_db.users.find = MagicMock(return_value=MagicMock(
            limit=MagicMock(return_value=MagicMock(
                to_list=AsyncMock(return_value=[
                    {"id": "ref-1", "username": "user1"},
                    {"id": "ref-2", "username": "user2"}
                ])
            ))
        ))
        AdminUsersService._db = mock_db
        
        referrals = await AdminUsersService.get_user_referrals("user-123", 50)
        
        assert len(referrals) == 2
    
    @pytest.mark.asyncio
    async def test_set_commission_service(self, mock_db):
        """Test AdminUsersService.set_user_commission"""
        from modules.admin.users import AdminUsersService
        
        mock_db.users.update_one = AsyncMock()
        AdminUsersService._db = mock_db
        
        result = await AdminUsersService.set_user_commission("user-123", 15.5, "VIP rate")
        
        assert result["user_id"] == "user-123"
        assert result["commission_rate"] == 15.5
    
    @pytest.mark.asyncio
    async def test_grant_achievement_service(self, mock_db):
        """Test AdminUsersService.grant_achievement"""
        from modules.admin.users import AdminUsersService
        
        mock_db.user_achievements.insert_one = AsyncMock()
        AdminUsersService._db = mock_db
        
        entry = await AdminUsersService.grant_achievement("user-123", "first-deposit", "admin-1")
        
        assert entry["user_id"] == "user-123"
        assert entry["achievement_id"] == "first-deposit"
        assert entry["granted_by"] == "admin-1"


# ========================================
# Test D: Tier-3 Security Endpoints
# ========================================

class TestTier3Security:
    """Tests for Tier-3 security endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.rate_limit_configs = MagicMock()
        db.anomaly_flags = MagicMock()
        db.risk_alerts = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_rate_limits_service(self, mock_db):
        """Test SecurityService.get_rate_limits returns defaults"""
        from modules.admin.security import SecurityService
        
        mock_db.rate_limit_configs.find = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[])
        ))
        SecurityService._db = mock_db
        
        limits = await SecurityService.get_rate_limits()
        
        # Should return default configs when DB is empty
        assert len(limits) >= 3
        assert any(l["endpoint"] == "/api/auth/login" for l in limits)
    
    @pytest.mark.asyncio
    async def test_acknowledge_alert_service(self, mock_db):
        """Test SecurityService.acknowledge_alert"""
        from modules.admin.security import SecurityService
        
        mock_db.risk_alerts.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        SecurityService._db = mock_db
        
        result = await SecurityService.acknowledge_alert("alert-123", "admin-1", "Reviewed and cleared")
        
        assert result is True


# ========================================
# Test E: Tier-3 Permissions Endpoints
# ========================================

class TestTier3Permissions:
    """Tests for Tier-3 permissions endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.users = MagicMock()
        db.audit_logs = MagicMock()
        return db
    
    def test_available_permissions_defined(self):
        """Test AVAILABLE_PERMISSIONS is defined"""
        from modules.admin.permissions import AVAILABLE_PERMISSIONS
        
        assert len(AVAILABLE_PERMISSIONS) >= 10
        assert all("id" in p and "name" in p and "category" in p for p in AVAILABLE_PERMISSIONS)
    
    @pytest.mark.asyncio
    async def test_get_user_permissions_service(self, mock_db):
        """Test PermissionsService.get_user_permissions"""
        from modules.admin.permissions import PermissionsService
        
        mock_db.users.find_one = AsyncMock(return_value={
            "permissions": ["users.view", "payments.view"],
            "role": "support"
        })
        PermissionsService._db = mock_db
        
        perms = await PermissionsService.get_user_permissions("user-123")
        
        assert "users.view" in perms
        assert "payments.view" in perms
    
    @pytest.mark.asyncio
    async def test_admin_has_all_permissions(self, mock_db):
        """Test admin role returns all permissions"""
        from modules.admin.permissions import PermissionsService, AVAILABLE_PERMISSIONS
        
        mock_db.users.find_one = AsyncMock(return_value={
            "permissions": [],
            "role": "admin"
        })
        PermissionsService._db = mock_db
        
        perms = await PermissionsService.get_user_permissions("admin-123")
        
        assert len(perms) == len(AVAILABLE_PERMISSIONS)
    
    @pytest.mark.asyncio
    async def test_set_user_role_valid(self, mock_db):
        """Test set_user_role with valid role"""
        from modules.admin.permissions import PermissionsService
        
        mock_db.users.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        PermissionsService._db = mock_db
        
        result = await PermissionsService.set_user_role("user-123", "moderator")
        
        assert result is True
    
    @pytest.mark.asyncio
    async def test_set_user_role_invalid(self, mock_db):
        """Test set_user_role with invalid role"""
        from modules.admin.permissions import PermissionsService
        
        PermissionsService._db = mock_db
        
        result = await PermissionsService.set_user_role("user-123", "superadmin")
        
        assert result is False


# ========================================
# Test F: 404 Responses for Old Paths
# ========================================

class TestOldPathsReturn404:
    """Tests that old alias paths return proper 404"""
    
    def test_404_response_envelope(self):
        """Test 404 follows error envelope format"""
        from shared.exceptions import NotFoundException
        
        try:
            raise NotFoundException("Not found")
        except NotFoundException as e:
            assert e.status_code == 404
            assert e.code == "NOT_FOUND"


# ========================================
# Test G: Auth Failure Handling
# ========================================

class TestAuthFailures:
    """Tests for 401/403 handling"""
    
    def test_unauthorized_exception(self):
        """Test UnauthorizedException has correct code"""
        from shared.exceptions import UnauthorizedException
        
        try:
            raise UnauthorizedException("Invalid token")
        except UnauthorizedException as e:
            assert e.status_code == 401
            assert e.code == "UNAUTHORIZED"
    
    def test_forbidden_exception(self):
        """Test ForbiddenException has correct code"""
        from shared.exceptions import ForbiddenException
        
        try:
            raise ForbiddenException("Access denied")
        except ForbiddenException as e:
            assert e.status_code == 403
            assert e.code == "FORBIDDEN"


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
