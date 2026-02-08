"""
Phase 4 Alias Deprecation Tests
Tests for alias observability, deprecation headers, kill switch, and security hardening.

NOTE: Phase 7 removed aliases_router.py - tests importing from it are skipped.
Legacy functionality tested here is no longer active.

Run with: pytest backend/tests/test_phase4_alias_deprecation.py -v
"""
import os
import pytest
import json
import re
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi.testclient import TestClient

# Phase 7 removed aliases_router - mark tests as skipped
ALIASES_REMOVED = True
skip_aliases_removed = pytest.mark.skipif(
    ALIASES_REMOVED,
    reason="Phase 7 removed aliases_router.py - legacy functionality no longer exists"
)


# ========================================
# Fixtures
# ========================================

@pytest.fixture
def mock_db():
    """Mock database fixture"""
    db = MagicMock()
    db.users = MagicMock()
    db.sessions = MagicMock()
    db.payment_requests = MagicMock()
    db.transactions = MagicMock()
    db.blocked_ips = MagicMock()
    db.wallets = MagicMock()
    db.risk_alerts = MagicMock()
    return db


@pytest.fixture
def admin_user():
    """Admin user fixture"""
    return {
        "id": "admin-user-123",
        "username": "admin",
        "email": "admin@test.com",
        "role": "admin",
        "disabled": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }


@pytest.fixture
def valid_session(admin_user):
    """Valid admin session fixture"""
    return {
        "session_id": "valid-bearer-token-abc",
        "user_id": admin_user["id"],
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }


# ========================================
# Test A: Canonical endpoints reject X-Admin-ID (401/403)
# ========================================

class TestCanonicalRejectsLegacyAuth:
    """Tests that canonical admin endpoints reject X-Admin-ID header"""
    
    @pytest.mark.asyncio
    async def test_canonical_users_endpoint_rejects_x_admin_id(self, mock_db, admin_user):
        """Test canonical /api/admin/users endpoint rejects X-Admin-ID header"""
        from shared.auth_deps import require_admin_bearer
        from shared.exceptions import UnauthorizedException
        
        # X-Admin-ID only (no Bearer) should be rejected
        with pytest.raises(UnauthorizedException) as exc_info:
            await require_admin_bearer(authorization=None)
        
        assert exc_info.value.status_code == 401
        assert exc_info.value.code == "UNAUTHORIZED"
    
    @pytest.mark.asyncio
    async def test_canonical_security_endpoint_rejects_x_admin_id(self, mock_db):
        """Test canonical /api/admin/security/* endpoints require Bearer token"""
        from shared.auth_deps import require_admin_bearer
        from shared.exceptions import UnauthorizedException
        
        # Passing X-Admin-ID style header (non-Bearer format) should fail
        with pytest.raises(UnauthorizedException):
            await require_admin_bearer(authorization="X-Admin-ID admin-user-123")
    
    @pytest.mark.asyncio
    async def test_canonical_accepts_bearer_token(self, mock_db, admin_user, valid_session):
        """Test canonical endpoints accept valid Bearer token"""
        from shared.auth_deps import require_admin_bearer
        
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            result = await require_admin_bearer(f"Bearer {valid_session['session_id']}")
            assert result == admin_user["id"]


# ========================================
# Test B: Alias endpoints accept X-Admin-ID only when ADMIN_ALIASES_ENABLED=true
# NOTE: Phase 7 removed X-Admin-ID auth - these tests are skipped
# ========================================

@skip_aliases_removed
class TestAliasLegacyAuthWhenEnabled:
    """Tests that alias routes accept X-Admin-ID when enabled"""
    
    @pytest.mark.asyncio
    async def test_alias_accepts_x_admin_id_when_enabled(self, mock_db, admin_user):
        """Test alias endpoint accepts X-Admin-ID when ADMIN_ALIASES_ENABLED=true"""
        from shared.auth_deps import require_admin_header
        
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            with patch('shared.auth_deps.is_production', return_value=False):
                with patch('shared.auth_deps.allow_insecure_admin_header', return_value=True):
                    result = await require_admin_header(
                        x_admin_id=admin_user["id"],
                        authorization=None
                    )
                    assert result == admin_user["id"]
    
    @pytest.mark.asyncio
    async def test_alias_prefers_bearer_over_x_admin_id(self, mock_db, admin_user, valid_session):
        """Test alias endpoint prefers Bearer token when both provided"""
        from shared.auth_deps import require_admin_header
        
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            result = await require_admin_header(
                x_admin_id="some-other-id",
                authorization=f"Bearer {valid_session['session_id']}"
            )
            assert result == admin_user["id"]


# ========================================
# Test C: Alias endpoints return 404 when ADMIN_ALIASES_ENABLED=false
# NOTE: Phase 7 removed aliases_router - these tests are skipped
# ========================================

@skip_aliases_removed
class TestAliasKillSwitch:
    """Tests for ADMIN_ALIASES_ENABLED kill switch"""
    
    def test_get_aliases_enabled_default_true(self):
        """Test aliases are enabled by default"""
        from modules.admin.aliases_router import get_aliases_enabled
        
        # Clear any existing env var
        with patch.dict(os.environ, {}, clear=True):
            assert get_aliases_enabled() is True
    
    def test_get_aliases_enabled_false_when_disabled(self):
        """Test aliases can be disabled via env var"""
        from modules.admin.aliases_router import get_aliases_enabled
        
        with patch.dict(os.environ, {"ADMIN_ALIASES_ENABLED": "false"}):
            assert get_aliases_enabled() is False
    
    def test_alias_disabled_response_returns_404(self):
        """Test disabled alias returns 404 (not 403) to avoid leaking existence"""
        from modules.admin.aliases_router import alias_disabled_response
        
        response = alias_disabled_response()
        
        assert response.status_code == 404
        
        # Check body
        import json
        body = json.loads(response.body)
        assert body["ok"] is False
        assert body["code"] == "NOT_FOUND"
        assert "not found" in body["message"].lower()


# ========================================
# Test D: Alias responses contain Deprecation/Sunset/Link headers when enabled
# NOTE: Phase 7 removed aliases_router - these tests are skipped
# ========================================

@skip_aliases_removed
class TestDeprecationHeaders:
    """Tests for deprecation response headers on alias routes"""
    
    def test_add_deprecation_headers(self):
        """Test deprecation headers are added correctly"""
        from modules.admin.aliases_router import add_deprecation_headers, get_sunset_date
        from fastapi.responses import JSONResponse
        
        response = JSONResponse(content={"test": "data"})
        canonical_path = "/api/admin/transactions/deposits"
        
        result = add_deprecation_headers(response, canonical_path)
        
        assert result.headers.get("Deprecation") == "true"
        assert result.headers.get("Sunset") == get_sunset_date()
        assert f'<{canonical_path}>' in result.headers.get("Link", "")
        assert 'rel="successor-version"' in result.headers.get("Link", "")
    
    def test_sunset_date_from_env(self):
        """Test sunset date can be set via env var"""
        from modules.admin.aliases_router import get_sunset_date
        
        test_date = "2025-06-15"
        with patch.dict(os.environ, {"ADMIN_ALIASES_SUNSET_DATE": test_date}):
            assert get_sunset_date() == test_date
    
    def test_sunset_date_computed_default(self):
        """Test sunset date is computed as today + 30 days by default"""
        from modules.admin.aliases_router import get_sunset_date
        
        with patch.dict(os.environ, {}, clear=True):
            # Remove the env var if set
            if "ADMIN_ALIASES_SUNSET_DATE" in os.environ:
                del os.environ["ADMIN_ALIASES_SUNSET_DATE"]
            
            result = get_sunset_date()
            
            # Should be a valid date string
            assert re.match(r'\d{4}-\d{2}-\d{2}', result)
            
            # Parse and verify it's approximately 30 days from now
            sunset = datetime.strptime(result, "%Y-%m-%d")
            expected = datetime.now(timezone.utc) + timedelta(days=30)
            
            # Allow 1 day tolerance for edge cases
            diff = abs((sunset.date() - expected.date()).days)
            assert diff <= 1


# ========================================
# Test E: Structured logging for alias hits
# NOTE: Phase 7 removed aliases_router - these tests are skipped
# ========================================

@skip_aliases_removed
class TestAliasLogging:
    """Tests for structured JSON logging on alias routes"""
    
    def test_log_alias_hit_structure(self):
        """Test log_alias_hit emits correct JSON structure"""
        from modules.admin.aliases_router import log_alias_hit
        from unittest.mock import MagicMock
        import json
        
        # Create mock request
        mock_request = MagicMock()
        mock_request.method = "GET"
        mock_request.url.path = "/api/admin/deposits"
        mock_request.client.host = "192.168.1.1"
        mock_request.headers.get = MagicMock(side_effect=lambda k: {
            "user-agent": "TestAgent/1.0",
            "x-request-id": "req-123"
        }.get(k))
        
        # Capture log output
        logged_messages = []
        with patch('modules.admin.aliases_router.alias_logger') as mock_logger:
            mock_logger.info = lambda msg: logged_messages.append(msg)
            
            log_alias_hit(
                request=mock_request,
                alias_route="deposits",
                canonical_path="/api/admin/transactions/deposits",
                auth_type="bearer",
                admin_user_id="admin-123"
            )
        
        # Verify log was emitted
        assert len(logged_messages) == 1
        
        # Parse and verify structure
        log_entry = json.loads(logged_messages[0])
        
        assert log_entry["event"] == "admin_alias_hit"
        assert log_entry["method"] == "GET"
        assert log_entry["path"] == "/api/admin/deposits"
        assert log_entry["canonical_path"] == "/api/admin/transactions/deposits"
        assert log_entry["alias_route"] == "deposits"
        assert log_entry["auth_type"] == "bearer"
        assert log_entry["admin_user_id"] == "admin-123"
        assert log_entry["ip"] == "192.168.1.1"
        assert log_entry["user_agent"] == "TestAgent/1.0"
        assert "ts" in log_entry
        assert log_entry["request_id"] == "req-123"
    
    def test_log_does_not_contain_secrets(self):
        """Test that log entries never contain bearer tokens or secrets"""
        from modules.admin.aliases_router import log_alias_hit
        from unittest.mock import MagicMock
        import json
        
        mock_request = MagicMock()
        mock_request.method = "POST"
        mock_request.url.path = "/api/admin/deposits/123/confirm"
        mock_request.client.host = "10.0.0.1"
        mock_request.headers.get = MagicMock(side_effect=lambda k: {
            "user-agent": "SecretAgent",
            "authorization": "Bearer super-secret-token-12345",
            "x-admin-id": "admin-456"
        }.get(k))
        
        logged_messages = []
        with patch('modules.admin.aliases_router.alias_logger') as mock_logger:
            mock_logger.info = lambda msg: logged_messages.append(msg)
            
            log_alias_hit(
                request=mock_request,
                alias_route="deposits/confirm",
                canonical_path="/api/admin/requests/123/approve",
                auth_type="bearer",
                admin_user_id="admin-456"
            )
        
        log_str = logged_messages[0]
        
        # Verify no secrets in log
        assert "super-secret-token" not in log_str
        assert "Bearer" not in log_str


# ========================================
# Test F: Verify require_admin_header is NOT used outside aliases_router.py
# ========================================

class TestSecurityHardening:
    """Tests for security hardening - require_admin_header isolation"""
    
    def test_require_admin_header_not_in_canonical_routers(self):
        """Test that require_admin_header is not imported in canonical admin routers"""
        import ast
        import os
        
        canonical_router_files = [
            "/app/backend/modules/admin/users.py",
            "/app/backend/modules/admin/security.py",
            "/app/backend/modules/admin/analytics.py",
            "/app/backend/modules/admin/settings.py",
            "/app/backend/modules/admin/transactions.py",
            "/app/backend/modules/admin/providers.py",
            "/app/backend/modules/admin/promotions.py",
            "/app/backend/modules/admin/permissions.py",
            "/app/backend/modules/admin/integrations.py",
            "/app/backend/modules/admin/achievements.py",
            "/app/backend/modules/admin/payment_methods.py",
            "/app/backend/modules/admin/games_admin.py",
            "/app/backend/modules/admin/ops.py",
            "/app/backend/modules/payments/admin_router.py",
            "/app/backend/modules/referrals/router.py",
            "/app/backend/modules/referrals/admin_router.py",
            "/app/backend/modules/notifications/router.py",
        ]
        
        violations = []
        
        for filepath in canonical_router_files:
            if os.path.exists(filepath):
                with open(filepath, "r") as f:
                    content = f.read()
                    
                    # Check for require_admin_header usage (not just import)
                    if "require_admin_header" in content:
                        violations.append(filepath)
        
        # aliases_router.py is the ONLY file allowed to use require_admin_header
        assert len(violations) == 0, f"require_admin_header found in canonical routers: {violations}"
    
    def test_canonical_routers_use_require_admin_bearer(self):
        """Test that canonical routers use require_admin_bearer"""
        import os
        
        canonical_files_to_check = [
            "/app/backend/modules/admin/users.py",
            "/app/backend/modules/admin/security.py",
            "/app/backend/modules/payments/admin_router.py",
        ]
        
        for filepath in canonical_files_to_check:
            if os.path.exists(filepath):
                with open(filepath, "r") as f:
                    content = f.read()
                    assert "require_admin_bearer" in content, f"require_admin_bearer not found in {filepath}"


# ========================================
# Test G: Auth type detection
# NOTE: Phase 7 removed aliases_router - these tests are skipped
# ========================================

@skip_aliases_removed
class TestAuthTypeDetection:
    """Tests for authentication type detection"""
    
    def test_detect_auth_type_bearer(self):
        """Test detection of Bearer token auth"""
        from modules.admin.aliases_router import detect_auth_type
        from unittest.mock import MagicMock
        
        mock_request = MagicMock()
        mock_request.headers.get = MagicMock(side_effect=lambda k, default="": {
            "authorization": "Bearer abc123",
            "x-admin-id": None
        }.get(k, default))
        
        assert detect_auth_type(mock_request) == "bearer"
    
    def test_detect_auth_type_x_admin_id(self):
        """Test detection of X-Admin-ID header auth"""
        from modules.admin.aliases_router import detect_auth_type
        from unittest.mock import MagicMock
        
        mock_request = MagicMock()
        mock_request.headers.get = MagicMock(side_effect=lambda k, default="": {
            "authorization": "",
            "x-admin-id": "admin-123"
        }.get(k, default))
        
        assert detect_auth_type(mock_request) == "x_admin_id"
    
    def test_detect_auth_type_none(self):
        """Test detection when no auth provided"""
        from modules.admin.aliases_router import detect_auth_type
        from unittest.mock import MagicMock
        
        mock_request = MagicMock()
        mock_request.headers.get = MagicMock(side_effect=lambda k, default="": default)
        
        assert detect_auth_type(mock_request) == "none"


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
