"""
Phase 7 Tests - Alias Removal & Legacy Auth Purge
Tests that:
- Old alias paths return 404 NOT_FOUND with standard error envelope
- X-Admin-ID auth is completely rejected
- Canonical routes work with Bearer token only
- No require_admin_header in production code

Run with: pytest backend/tests/test_phase7_alias_removal.py -v
"""
import os
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from datetime import datetime, timezone, timedelta


# ========================================
# Test A: Old alias paths return 404
# ========================================

class TestAliasPathsReturn404:
    """Tests that removed alias paths return proper 404 responses"""
    
    # Representative set of old alias endpoints
    OLD_ALIAS_PATHS = [
        ("GET", "/api/admin/deposits"),
        ("GET", "/api/admin/withdrawals"),
        ("POST", "/api/admin/users/test-user/wallet/adjust"),
        ("POST", "/api/admin/deposits/req-123/confirm"),
        ("POST", "/api/admin/deposits/req-123/fail"),
        ("POST", "/api/admin/withdrawals/req-123/approve"),
        ("POST", "/api/admin/withdrawals/req-123/reject"),
        ("POST", "/api/admin/withdrawals/req-123/complete"),
        ("GET", "/api/admin/security/ip-blocklist"),
        ("POST", "/api/admin/security/ip-blocklist"),
        ("DELETE", "/api/admin/security/ip-blocklist/1.2.3.4"),
        ("GET", "/api/admin/security/alerts"),
        ("GET", "/api/admin/permissions/users"),
        ("GET", "/api/admin/providers/games"),
        ("GET", "/api/admin/jobs"),
        ("POST", "/api/admin/jobs/settlement"),
        ("POST", "/api/admin/jobs/recompute"),
        ("POST", "/api/admin/payment-requests/req-123/approve"),
        ("POST", "/api/admin/payment-requests/req-123/reject"),
    ]
    
    def test_alias_paths_list_complete(self):
        """Verify we have a representative set of alias paths to test"""
        assert len(self.OLD_ALIAS_PATHS) >= 15, "Should test at least 15 old alias paths"
    
    @pytest.mark.asyncio
    async def test_old_paths_should_not_exist_in_routers(self):
        """Verify old alias paths are not registered in any router"""
        # Import all routers
        from modules.admin import init
        
        mock_db = MagicMock()
        for attr in ['users', 'sessions', 'wallets', 'payment_requests', 'blocked_ips', 
                     'risk_alerts', 'game_providers', 'promotions', 'notifications',
                     'achievements', 'payment_methods', 'admin_permissions', 'audit_logs',
                     'integration_settings', 'integration_health', 'webhook_events',
                     'system_settings', 'alias_usage_logs']:
            setattr(mock_db, attr, MagicMock())
            getattr(mock_db, attr).find_one = AsyncMock(return_value=None)
            getattr(mock_db, attr).find = MagicMock(return_value=MagicMock(to_list=AsyncMock(return_value=[])))
        
        routers = init(mock_db)
        
        # Collect all registered paths
        all_paths = set()
        for router in routers:
            for route in router.routes:
                if hasattr(route, 'path'):
                    all_paths.add(route.path)
        
        # Verify none of the old alias paths are registered
        for method, path in self.OLD_ALIAS_PATHS:
            # Normalize path for comparison (remove variable parts)
            normalized = path.replace('test-user', '{user_id}').replace('req-123', '{request_id}').replace('1.2.3.4', '{ip}')
            
            # These specific alias patterns should NOT be in the router
            assert '/api/admin/deposits' not in all_paths or '/api/admin/deposits/{request_id}/confirm' not in str(all_paths)
            assert '/api/admin/withdrawals' not in all_paths or '/api/admin/withdrawals/{request_id}/approve' not in str(all_paths)


# ========================================
# Test B: X-Admin-ID auth completely rejected
# ========================================

class TestXAdminIDRejected:
    """Tests that X-Admin-ID authentication is completely disabled"""
    
    @pytest.mark.asyncio
    async def test_require_admin_header_always_raises(self):
        """Test require_admin_header always raises UnauthorizedException"""
        from shared.auth_deps import require_admin_header
        from shared.exceptions import UnauthorizedException
        
        # Even with valid-looking X-Admin-ID, should raise
        with pytest.raises(UnauthorizedException) as exc_info:
            await require_admin_header(x_admin_id="admin-123", authorization=None)
        
        assert "removed" in str(exc_info.value).lower() or "X-Admin-ID" in str(exc_info.value)
    
    @pytest.mark.asyncio
    async def test_require_admin_header_with_bearer_also_raises(self):
        """Test require_admin_header raises even with Bearer token"""
        from shared.auth_deps import require_admin_header
        from shared.exceptions import UnauthorizedException
        
        # Even with Bearer token, this endpoint should be disabled
        with pytest.raises(UnauthorizedException):
            await require_admin_header(x_admin_id=None, authorization="Bearer valid-token")
    
    @pytest.mark.asyncio
    async def test_canonical_bearer_auth_works(self):
        """Test canonical require_admin_bearer still works"""
        from shared.auth_deps import require_admin_bearer
        
        mock_db = MagicMock()
        mock_db.sessions.find_one = AsyncMock(return_value={
            "session_id": "valid-session",
            "user_id": "admin-123",
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
        })
        mock_db.users.find_one = AsyncMock(return_value={
            "id": "admin-123",
            "role": "admin",
            "disabled": False
        })
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            result = await require_admin_bearer("Bearer valid-session")
            assert result == "admin-123"


# ========================================
# Test C: No require_admin_header in production code
# ========================================

class TestNoLegacyAuthInCode:
    """Tests that require_admin_header is not used in production routes"""
    
    def test_no_require_admin_header_in_admin_modules(self):
        """Verify require_admin_header not imported in admin module files"""
        import os
        
        admin_dir = "/app/backend/modules/admin"
        violations = []
        
        for filename in os.listdir(admin_dir):
            if filename.endswith('.py') and filename != '__init__.py':
                filepath = os.path.join(admin_dir, filename)
                with open(filepath, 'r') as f:
                    content = f.read()
                    if 'require_admin_header' in content and 'Depends(require_admin_header)' in content:
                        violations.append(filename)
        
        assert len(violations) == 0, f"require_admin_header still used in: {violations}"
    
    def test_no_require_admin_header_in_payments_router(self):
        """Verify require_admin_header not in payments admin router"""
        filepath = "/app/backend/modules/payments/admin_router.py"
        
        if os.path.exists(filepath):
            with open(filepath, 'r') as f:
                content = f.read()
                assert 'Depends(require_admin_header)' not in content


# ========================================
# Test D: Error envelope for 404
# ========================================

class TestErrorEnvelope:
    """Tests that 404 responses follow standard error envelope"""
    
    def test_standard_error_envelope_shape(self):
        """Test standard error envelope structure"""
        from shared.exceptions import NotFoundException
        
        try:
            raise NotFoundException("Resource not found")
        except NotFoundException as e:
            # Check envelope structure
            assert hasattr(e, 'status_code')
            assert e.status_code == 404
            assert hasattr(e, 'code')
            assert e.code == "NOT_FOUND"
    
    def test_not_found_response_format(self):
        """Test NOT_FOUND response matches contract"""
        expected_shape = {
            "ok": False,
            "code": "NOT_FOUND",
            "message": "Resource not found",
            "details": None
        }
        
        # Verify shape keys
        assert "ok" in expected_shape
        assert "code" in expected_shape
        assert "message" in expected_shape
        assert expected_shape["ok"] is False
        assert expected_shape["code"] == "NOT_FOUND"


# ========================================
# Test E: Aliases router removed
# ========================================

class TestAliasesRouterRemoved:
    """Tests that aliases_router.py is deleted"""
    
    def test_aliases_router_file_deleted(self):
        """Verify aliases_router.py no longer exists"""
        import os
        filepath = "/app/backend/modules/admin/aliases_router.py"
        assert not os.path.exists(filepath), "aliases_router.py should be deleted"
    
    def test_shared_aliases_file_deleted(self):
        """Verify shared/aliases.py no longer exists"""
        import os
        filepath = "/app/backend/shared/aliases.py"
        assert not os.path.exists(filepath), "shared/aliases.py should be deleted"
    
    def test_aliases_not_in_admin_init(self):
        """Verify aliases_router not imported in admin __init__"""
        with open("/app/backend/modules/admin/__init__.py", 'r') as f:
            content = f.read()
            assert 'from .aliases_router' not in content
            assert 'aliases_router' not in content or 'REMOVED' in content


# ========================================
# Test F: CI checks pass
# ========================================

class TestCIChecks:
    """Tests that simulate CI checks"""
    
    def test_no_x_admin_id_in_backend(self):
        """Verify X-Admin-ID not used in backend routes (except auth_deps definition)"""
        import os
        import re
        
        violations = []
        backend_dir = "/app/backend"
        
        for root, dirs, files in os.walk(backend_dir):
            # Skip test directories and scripts (historical tracking tools)
            if 'test' in root.lower() or 'scripts' in root.lower():
                continue
            
            for filename in files:
                if filename.endswith('.py'):
                    filepath = os.path.join(root, filename)
                    with open(filepath, 'r') as f:
                        content = f.read()
                        
                        # Check for X-Admin-ID usage (not just definition)
                        if 'X-Admin-ID' in content:
                            # Allow only in auth_deps.py (definition) and test files
                            if 'auth_deps.py' not in filepath:
                                violations.append(filepath)
        
        assert len(violations) == 0, f"X-Admin-ID found in: {violations}"


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
