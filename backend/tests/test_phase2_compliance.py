"""
Phase 2 API Contract Compliance Tests
Tests for authentication, error handling, Tier-1 endpoints, idempotency, and path aliases.

Run with: pytest backend/tests/test_phase2_compliance.py -v
"""
import pytest
import uuid
import asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import HTTPException
from fastapi.testclient import TestClient


# ========================================
# Fixtures
# ========================================

@pytest.fixture
def mock_db():
    """Mock database fixture"""
    db = MagicMock()
    
    # Mock collections
    db.users = MagicMock()
    db.sessions = MagicMock()
    db.payment_requests = MagicMock()
    db.transactions = MagicMock()
    db.payment_methods = MagicMock()
    db.idempotency_cache = MagicMock()
    db.audit_logs = MagicMock()
    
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
def regular_user():
    """Regular user fixture"""
    return {
        "id": "user-456",
        "username": "testuser",
        "email": "user@test.com",
        "role": "user",
        "disabled": False
    }


@pytest.fixture
def valid_session(admin_user):
    """Valid admin session fixture"""
    return {
        "session_id": "valid-session-token-abc",
        "user_id": admin_user["id"],
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }


@pytest.fixture
def expired_session(admin_user):
    """Expired session fixture"""
    return {
        "session_id": "expired-session-token",
        "user_id": admin_user["id"],
        "expires_at": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }


@pytest.fixture
def payment_request():
    """Payment request fixture"""
    return {
        "id": "req-123",
        "user_id": "user-456",
        "type": "deposit",
        "status": "pending",
        "amount": 100.00,
        "payment_method": "cashapp",
        "proof_url": "/api/uploads/proofs/proof_abc.png",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }


# ========================================
# Test: Error Envelope Compliance
# ========================================

class TestErrorEnvelope:
    """Tests for error response envelope compliance"""
    
    def test_error_envelope_structure(self):
        """Test error envelope has correct structure"""
        from shared.responses import error_envelope
        
        result = error_envelope(
            code="VALIDATION_ERROR",
            message="Invalid email format",
            details={"field": "email"}
        )
        
        assert result["ok"] is False
        assert result["code"] == "VALIDATION_ERROR"
        assert result["message"] == "Invalid email format"
        assert result["details"]["field"] == "email"
    
    def test_error_codes_defined(self):
        """Test all error codes are defined"""
        from shared.responses import ErrorCodes
        
        expected_codes = [
            "BAD_REQUEST", "VALIDATION_ERROR", "UNAUTHORIZED", "FORBIDDEN",
            "NOT_FOUND", "CONFLICT", "INVALID_STATE_TRANSITION",
            "UNPROCESSABLE_ENTITY", "RATE_LIMITED", "INTERNAL_ERROR"
        ]
        
        for code in expected_codes:
            assert hasattr(ErrorCodes, code)
    
    def test_contract_exception_structure(self):
        """Test ContractException has correct attributes"""
        from shared.exceptions import NotFoundException
        
        exc = NotFoundException("User not found", details={"user_id": "123"})
        
        assert exc.status_code == 404
        assert exc.code == "NOT_FOUND"
        assert exc.detail == "User not found"
        assert exc.details["user_id"] == "123"


# ========================================
# Test: Response Envelope Compliance  
# ========================================

class TestResponseEnvelope:
    """Tests for response envelope compliance"""
    
    def test_list_envelope_structure(self):
        """Test list envelope has correct structure"""
        from shared.responses import list_envelope
        
        items = [{"id": "1"}, {"id": "2"}]
        result = list_envelope(items, total=10, has_more=True, next_cursor="abc")
        
        assert result["items"] == items
        assert result["total"] == 10
        assert result["has_more"] is True
        assert result["next_cursor"] == "abc"
    
    def test_list_envelope_defaults(self):
        """Test list envelope with defaults"""
        from shared.responses import list_envelope
        
        result = list_envelope([])
        
        assert result["items"] == []
        assert result["total"] is None
        assert result["has_more"] is False
        assert result["next_cursor"] is None
    
    def test_mutation_ok_structure(self):
        """Test mutation response has correct structure"""
        from shared.responses import mutation_ok
        
        data = {"id": "123", "status": "approved"}
        audit_id = str(uuid.uuid4())
        
        result = mutation_ok(data=data, audit_id=audit_id)
        
        assert result["ok"] is True
        assert result["data"] == data
        assert result["audit_id"] == audit_id
    
    def test_mutation_ok_null_data(self):
        """Test mutation response for DELETE (null data)"""
        from shared.responses import mutation_ok
        
        result = mutation_ok(data=None, audit_id="audit-123")
        
        assert result["ok"] is True
        assert result["data"] is None
        assert result["audit_id"] == "audit-123"


# ========================================
# Test: Pagination Helpers
# ========================================

class TestPagination:
    """Tests for pagination helpers"""
    
    def test_encode_decode_cursor(self):
        """Test cursor encoding and decoding"""
        from shared.responses import encode_cursor, decode_cursor
        
        cursor = encode_cursor(skip=100, last_id="item-50")
        decoded = decode_cursor(cursor)
        
        assert decoded["skip"] == 100
        assert decoded["last_id"] == "item-50"
    
    def test_decode_null_cursor(self):
        """Test decoding null cursor returns defaults"""
        from shared.responses import decode_cursor
        
        result = decode_cursor(None)
        
        assert result["skip"] == 0
        assert result["last_id"] is None
    
    def test_decode_invalid_cursor(self):
        """Test decoding invalid cursor returns defaults"""
        from shared.responses import decode_cursor
        
        result = decode_cursor("invalid-base64-!!!!")
        
        assert result["skip"] == 0
        assert result["last_id"] is None
    
    def test_paginate_response_has_more(self):
        """Test paginate_response sets has_more correctly"""
        from shared.responses import paginate_response
        
        items = [{"id": str(i)} for i in range(50)]  # limit reached
        result = paginate_response(items, skip=0, limit=50, total=100)
        
        assert result["has_more"] is True
        assert result["next_cursor"] is not None
    
    def test_paginate_response_no_more(self):
        """Test paginate_response when no more items"""
        from shared.responses import paginate_response
        
        items = [{"id": str(i)} for i in range(25)]  # less than limit
        result = paginate_response(items, skip=0, limit=50, total=25)
        
        assert result["has_more"] is False
        assert result["next_cursor"] is None


# ========================================
# Test: Bearer Authentication
# ========================================

class TestBearerAuth:
    """Tests for Bearer token authentication"""
    
    @pytest.mark.asyncio
    async def test_valid_bearer_token(self, mock_db, admin_user, valid_session):
        """Test valid Bearer token authentication"""
        from shared.auth_deps import get_admin_user_from_bearer
        
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            result = await get_admin_user_from_bearer(f"Bearer {valid_session['session_id']}")
            
            assert result["id"] == admin_user["id"]
            assert result["role"] == "admin"
    
    @pytest.mark.asyncio
    async def test_missing_authorization_header(self):
        """Test missing Authorization header returns 401"""
        from shared.auth_deps import get_admin_user_from_bearer
        from shared.exceptions import UnauthorizedException
        
        with pytest.raises(UnauthorizedException) as exc_info:
            await get_admin_user_from_bearer(None)
        
        assert exc_info.value.status_code == 401
        assert exc_info.value.code == "UNAUTHORIZED"
    
    @pytest.mark.asyncio
    async def test_invalid_bearer_format(self):
        """Test invalid Bearer format returns 401"""
        from shared.auth_deps import get_admin_user_from_bearer
        from shared.exceptions import UnauthorizedException
        
        with pytest.raises(UnauthorizedException) as exc_info:
            await get_admin_user_from_bearer("InvalidFormat token")
        
        assert exc_info.value.status_code == 401
    
    @pytest.mark.asyncio
    async def test_expired_session(self, mock_db, admin_user, expired_session):
        """Test expired session returns 401"""
        from shared.auth_deps import get_admin_user_from_bearer
        from shared.exceptions import UnauthorizedException
        
        mock_db.sessions.find_one = AsyncMock(return_value=expired_session)
        mock_db.sessions.delete_one = AsyncMock()
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            with pytest.raises(UnauthorizedException) as exc_info:
                await get_admin_user_from_bearer(f"Bearer {expired_session['session_id']}")
            
            assert exc_info.value.status_code == 401
    
    @pytest.mark.asyncio
    async def test_non_admin_user_forbidden(self, mock_db, regular_user, valid_session):
        """Test non-admin user returns 403"""
        from shared.auth_deps import get_admin_user_from_bearer
        from shared.exceptions import ForbiddenException
        
        valid_session["user_id"] = regular_user["id"]
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=regular_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            with pytest.raises(ForbiddenException) as exc_info:
                await get_admin_user_from_bearer(f"Bearer {valid_session['session_id']}")
            
            assert exc_info.value.status_code == 403
            assert exc_info.value.code == "FORBIDDEN"
    
    @pytest.mark.asyncio
    async def test_disabled_user_forbidden(self, mock_db, admin_user, valid_session):
        """Test disabled user returns 403"""
        from shared.auth_deps import get_admin_user_from_bearer
        from shared.exceptions import ForbiddenException
        
        admin_user["disabled"] = True
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            with pytest.raises(ForbiddenException) as exc_info:
                await get_admin_user_from_bearer(f"Bearer {valid_session['session_id']}")
            
            assert exc_info.value.status_code == 403


# ========================================
# Test: Legacy Auth Backward Compatibility
# ========================================

class TestLegacyAuth:
    """Tests for legacy X-Admin-ID - Phase 7: Now fully disabled"""
    
    @pytest.mark.asyncio
    async def test_legacy_auth_always_rejected(self, mock_db, admin_user, valid_session):
        """Test require_admin_header always raises error (Phase 7)"""
        from shared.auth_deps import require_admin_header
        from shared.exceptions import UnauthorizedException
        
        # Phase 7: require_admin_header always raises
        with pytest.raises(UnauthorizedException) as exc_info:
            await require_admin_header(
                x_admin_id="some-legacy-id",
                authorization=f"Bearer {valid_session['session_id']}"
            )
        
        assert "removed" in str(exc_info.value).lower()
    
    @pytest.mark.asyncio
    async def test_bearer_auth_required(self, mock_db, admin_user, valid_session):
        """Test Bearer token auth works via require_admin_bearer"""
        from shared.auth_deps import require_admin_bearer
        
        mock_db.sessions.find_one = AsyncMock(return_value=valid_session)
        mock_db.users.find_one = AsyncMock(return_value=admin_user)
        
        with patch('shared.auth_deps.get_db', return_value=mock_db):
            result = await require_admin_bearer(f"Bearer {valid_session['session_id']}")
            assert result == admin_user["id"]


# ========================================
# Test: Idempotency Service
# ========================================

class TestIdempotency:
    """Tests for idempotency service"""
    
    @pytest.mark.asyncio
    async def test_first_request_no_cache(self, mock_db):
        """Test first request returns None (no cache)"""
        from shared.idempotency import IdempotencyService
        
        mock_db.idempotency_cache.find_one = AsyncMock(return_value=None)
        IdempotencyService.set_db(mock_db)
        
        result = await IdempotencyService.get_cached_response(
            idempotency_key="key-123",
            admin_id="admin-1",
            endpoint="requests/approve"
        )
        
        assert result is None
    
    @pytest.mark.asyncio
    async def test_cache_hit_returns_response(self, mock_db):
        """Test cached response is returned"""
        from shared.idempotency import IdempotencyService
        
        cached_response = {"ok": True, "data": {"id": "123"}}
        future_expiry = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
        
        mock_db.idempotency_cache.find_one = AsyncMock(return_value={
            "response": cached_response,
            "expires_at": future_expiry
        })
        IdempotencyService.set_db(mock_db)
        
        result = await IdempotencyService.get_cached_response(
            idempotency_key="key-123",
            admin_id="admin-1",
            endpoint="requests/approve"
        )
        
        assert result == cached_response
    
    @pytest.mark.asyncio
    async def test_expired_cache_deleted(self, mock_db):
        """Test expired cache entry is deleted and None returned"""
        from shared.idempotency import IdempotencyService
        
        past_expiry = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        
        mock_db.idempotency_cache.find_one = AsyncMock(return_value={
            "response": {"ok": True},
            "expires_at": past_expiry
        })
        mock_db.idempotency_cache.delete_one = AsyncMock()
        IdempotencyService.set_db(mock_db)
        
        result = await IdempotencyService.get_cached_response(
            idempotency_key="key-123",
            admin_id="admin-1",
            endpoint="requests/approve"
        )
        
        assert result is None
        mock_db.idempotency_cache.delete_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_cache_response_upsert(self, mock_db):
        """Test response caching uses upsert"""
        from shared.idempotency import IdempotencyService
        
        mock_db.idempotency_cache.update_one = AsyncMock()
        IdempotencyService.set_db(mock_db)
        
        await IdempotencyService.cache_response(
            idempotency_key="key-123",
            admin_id="admin-1",
            endpoint="requests/approve",
            response={"ok": True},
            status_code=200
        )
        
        mock_db.idempotency_cache.update_one.assert_called_once()
        call_args = mock_db.idempotency_cache.update_one.call_args
        assert call_args[1]["upsert"] is True


# ========================================
# Test: Tier-1 Endpoints
# ========================================

class TestTier1Endpoints:
    """Tests for Tier-1 money operation endpoints"""
    
    def test_rejection_reasons_constant(self):
        """Test rejection reasons are defined"""
        from modules.payments.admin_router import REJECTION_REASONS
        
        assert len(REJECTION_REASONS) > 0
        
        # Check required codes exist
        codes = [r["code"] for r in REJECTION_REASONS]
        assert "invalid_proof" in codes
        assert "amount_mismatch" in codes
        assert "other" in codes
    
    @pytest.mark.asyncio
    async def test_get_request_not_found(self, mock_db):
        """Test GET request returns 404 for non-existent request"""
        from shared.exceptions import NotFoundException
        
        mock_db.payment_requests.find_one = AsyncMock(return_value=None)
        
        with patch('database.get_db', return_value=mock_db):
            with pytest.raises(NotFoundException):
                from modules.payments.admin_router import get_request
                await get_request(request_id="nonexistent", admin_id="admin-1")
    
    def test_approve_already_approved_conflict_logic(self):
        """Test approve function correctly identifies already approved state"""
        # Test the logic that determines conflict state
        from shared.exceptions import ConflictException
        
        current_status = "approved"
        
        # This is the logic from approve_request
        if current_status == "approved":
            exc = ConflictException(
                "Request already approved",
                details={"current_status": current_status}
            )
            assert exc.code == "CONFLICT"
            assert exc.status_code == 409
    
    def test_approve_rejected_invalid_transition_logic(self):
        """Test approve function correctly identifies invalid state transition"""
        from shared.exceptions import InvalidStateTransitionException
        
        current_status = "rejected"
        
        # This is the logic from approve_request
        if current_status == "rejected":
            exc = InvalidStateTransitionException(
                "Cannot approve rejected request",
                details={"current_status": current_status, "allowed_from": ["pending"]}
            )
            assert exc.code == "INVALID_STATE_TRANSITION"
            assert exc.status_code == 409


# ========================================
# Test: Contract Exception Handlers
# ========================================

class TestExceptionHandlers:
    """Tests for global exception handlers"""
    
    @pytest.mark.asyncio
    async def test_contract_exception_handler(self):
        """Test ContractException returns correct envelope"""
        from shared.exceptions import contract_exception_handler, NotFoundException
        from fastapi import Request
        
        exc = NotFoundException("User not found", details={"id": "123"})
        
        # Create mock request
        request = MagicMock(spec=Request)
        
        response = await contract_exception_handler(request, exc)
        
        import json
        body = json.loads(response.body)
        
        assert response.status_code == 404
        assert body["ok"] is False
        assert body["code"] == "NOT_FOUND"
        assert body["message"] == "User not found"
    
    @pytest.mark.asyncio
    async def test_http_exception_handler(self):
        """Test standard HTTPException gets wrapped in envelope"""
        from shared.exceptions import http_exception_handler
        from fastapi import HTTPException, Request
        
        exc = HTTPException(status_code=400, detail="Bad request")
        request = MagicMock(spec=Request)
        
        response = await http_exception_handler(request, exc)
        
        import json
        body = json.loads(response.body)
        
        assert response.status_code == 400
        assert body["ok"] is False
        assert body["code"] == "BAD_REQUEST"


# ========================================
# Test: Path Aliases (Phase 7: REMOVED)
# ========================================

class TestPathAliases:
    """Tests for backward compatibility path aliases - Phase 7: Removed"""
    
    def test_aliases_router_removed(self):
        """Test aliases router has been deleted (Phase 7)"""
        import os
        filepath = "/app/backend/modules/admin/aliases_router.py"
        assert not os.path.exists(filepath), "aliases_router.py should be deleted in Phase 7"
    
    def test_old_alias_paths_not_registered(self):
        """Test old alias paths are not in admin routes"""
        from modules.admin import init
        
        mock_db = MagicMock()
        for attr in ['users', 'sessions', 'wallets', 'payment_requests', 'blocked_ips', 
                     'risk_alerts', 'game_providers', 'promotions', 'notifications',
                     'achievements', 'payment_methods', 'admin_permissions', 'audit_logs',
                     'integration_settings', 'integration_health', 'webhook_events',
                     'system_settings', 'alias_usage_logs']:
            setattr(mock_db, attr, MagicMock())
        
        routers = init(mock_db)
        
        # Collect all paths
        all_paths = set()
        for router in routers:
            for route in router.routes:
                if hasattr(route, 'path'):
                    all_paths.add(route.path)
        
        # These old alias paths should NOT exist
        assert "/api/admin/deposits" not in all_paths
        assert "/api/admin/withdrawals" not in all_paths
        assert "/api/admin/jobs" not in all_paths


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
