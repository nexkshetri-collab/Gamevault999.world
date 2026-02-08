"""
Phase 10 Rate Limiting Tests
Tests for server-side rate limiting
"""
import pytest
import time
from unittest.mock import AsyncMock, MagicMock, patch

# Configure pytest-asyncio
pytestmark = pytest.mark.asyncio


def test_rate_limits_config():
    """Test rate limit configuration structure"""
    from shared.rate_limiter import RATE_LIMITS
    
    assert "promotions:notify" in RATE_LIMITS
    assert "notifications:broadcast" in RATE_LIMITS
    assert "integrations:test" in RATE_LIMITS
    assert "default" in RATE_LIMITS
    
    # Each should be tuple of (max_requests, window_seconds)
    for key, config in RATE_LIMITS.items():
        assert isinstance(config, tuple)
        assert len(config) == 2
        assert isinstance(config[0], int)  # max_requests
        assert isinstance(config[1], int)  # window_seconds


def test_check_rate_limit_allowed():
    """Test that requests within limit are allowed"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit
    
    # Reset state
    reset_rate_limit("test-admin-1")
    
    # First request should be allowed
    is_allowed, remaining, retry_after = check_rate_limit("test-admin-1", "default")
    
    assert is_allowed is True
    assert remaining >= 0
    assert retry_after == 0


def test_check_rate_limit_exceeded():
    """Test that requests exceeding limit are blocked"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit, RATE_LIMITS
    
    # Reset state
    reset_rate_limit("test-admin-2")
    
    # Make requests up to and exceeding limit
    max_requests = RATE_LIMITS["promotions:notify"][0]  # e.g., 10
    
    for i in range(max_requests):
        is_allowed, _, _ = check_rate_limit("test-admin-2", "promotions:notify")
        assert is_allowed is True
    
    # Next request should be blocked
    is_allowed, remaining, retry_after = check_rate_limit("test-admin-2", "promotions:notify")
    
    assert is_allowed is False
    assert remaining == 0
    assert retry_after > 0


def test_check_rate_limit_different_groups():
    """Test that rate limits are separate per endpoint group"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit
    
    # Reset state
    reset_rate_limit("test-admin-3")
    
    # Use up limit for one group
    for _ in range(10):
        check_rate_limit("test-admin-3", "promotions:notify")
    
    # Should still be allowed for different group
    is_allowed, _, _ = check_rate_limit("test-admin-3", "notifications:broadcast")
    assert is_allowed is True


def test_check_rate_limit_different_admins():
    """Test that rate limits are separate per admin"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit
    
    # Reset state
    reset_rate_limit("test-admin-4")
    reset_rate_limit("test-admin-5")
    
    # Use up limit for one admin
    for _ in range(10):
        check_rate_limit("test-admin-4", "promotions:notify")
    
    # Different admin should still be allowed
    is_allowed, _, _ = check_rate_limit("test-admin-5", "promotions:notify")
    assert is_allowed is True


def test_get_rate_limit_info():
    """Test getting rate limit status info"""
    from shared.rate_limiter import get_rate_limit_info, reset_rate_limit, check_rate_limit
    
    # Reset state
    reset_rate_limit("test-admin-6")
    
    # Make a few requests
    for _ in range(3):
        check_rate_limit("test-admin-6", "default")
    
    info = get_rate_limit_info("test-admin-6", "default")
    
    assert "endpoint_group" in info
    assert info["endpoint_group"] == "default"
    assert "limit" in info
    assert "remaining" in info
    assert "used" in info
    assert info["used"] == 3
    assert info["remaining"] == info["limit"] - 3


def test_reset_rate_limit_specific_group():
    """Test resetting rate limit for specific group"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit, get_rate_limit_info
    
    # Use up some quota
    reset_rate_limit("test-admin-7")
    for _ in range(5):
        check_rate_limit("test-admin-7", "promotions:notify")
        check_rate_limit("test-admin-7", "notifications:broadcast")
    
    # Reset only one group
    reset_rate_limit("test-admin-7", "promotions:notify")
    
    # promotions:notify should be reset
    info1 = get_rate_limit_info("test-admin-7", "promotions:notify")
    assert info1["used"] == 0
    
    # notifications:broadcast should still have count
    info2 = get_rate_limit_info("test-admin-7", "notifications:broadcast")
    assert info2["used"] == 5


def test_reset_rate_limit_all_groups():
    """Test resetting all rate limits for an admin"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit, get_rate_limit_info
    
    # Use up some quota in multiple groups
    reset_rate_limit("test-admin-8")
    for _ in range(5):
        check_rate_limit("test-admin-8", "promotions:notify")
        check_rate_limit("test-admin-8", "notifications:broadcast")
    
    # Reset all for this admin
    reset_rate_limit("test-admin-8")
    
    # Both should be reset
    info1 = get_rate_limit_info("test-admin-8", "promotions:notify")
    info2 = get_rate_limit_info("test-admin-8", "notifications:broadcast")
    
    assert info1["used"] == 0
    assert info2["used"] == 0


def test_get_rate_limit_headers():
    """Test rate limit headers generation"""
    from shared.rate_limiter import get_rate_limit_headers, reset_rate_limit
    
    reset_rate_limit("test-admin-9")
    
    headers = get_rate_limit_headers("test-admin-9", "default")
    
    assert "X-RateLimit-Limit" in headers
    assert "X-RateLimit-Remaining" in headers
    assert "X-RateLimit-Reset" in headers


@pytest.mark.asyncio
async def test_require_rate_limit_success():
    """Test require_rate_limit allows requests within limit"""
    from shared.rate_limiter import require_rate_limit, reset_rate_limit
    
    reset_rate_limit("rate-test-admin")
    
    checker = require_rate_limit("default")
    
    with patch("shared.rate_limiter.get_staff_user_from_bearer") as mock_auth:
        mock_auth.return_value = {"id": "rate-test-admin", "role": "admin"}
        
        result = await checker(authorization="Bearer valid-token")
        
        assert result == "rate-test-admin"


@pytest.mark.asyncio
async def test_require_rate_limit_exceeded():
    """Test require_rate_limit raises 429 when limit exceeded"""
    from shared.rate_limiter import require_rate_limit, check_rate_limit, reset_rate_limit, RATE_LIMITS
    from shared.exceptions import RateLimitedException
    
    reset_rate_limit("rate-test-admin-2")
    
    # Use up the limit
    max_requests = RATE_LIMITS["promotions:notify"][0]
    for _ in range(max_requests):
        check_rate_limit("rate-test-admin-2", "promotions:notify")
    
    checker = require_rate_limit("promotions:notify")
    
    with patch("shared.rate_limiter.get_staff_user_from_bearer") as mock_auth:
        mock_auth.return_value = {"id": "rate-test-admin-2", "role": "admin"}
        
        with pytest.raises(RateLimitedException) as exc_info:
            await checker(authorization="Bearer valid-token")
        
        assert exc_info.value.status_code == 429
        assert "retry_after" in exc_info.value.details


def test_rate_limit_window_expiry():
    """Test that rate limits reset after window expires"""
    from shared.rate_limiter import _rate_limit_store, _clean_old_entries
    
    # Create entries with old timestamps
    old_time = time.time() - 120  # 2 minutes ago
    entries = [(old_time, 1), (old_time + 10, 1), (time.time(), 1)]
    
    # Clean entries with 60 second window
    cleaned = _clean_old_entries(entries, 60)
    
    # Only the recent entry should remain
    assert len(cleaned) == 1
    assert cleaned[0][0] == entries[2][0]


def test_rate_limit_retry_after_calculation():
    """Test that retry_after is correctly calculated"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit, RATE_LIMITS
    
    reset_rate_limit("test-admin-retry")
    
    # Use up the limit
    max_requests = RATE_LIMITS["promotions:notify"][0]
    for _ in range(max_requests):
        check_rate_limit("test-admin-retry", "promotions:notify")
    
    # Get the retry after
    _, _, retry_after = check_rate_limit("test-admin-retry", "promotions:notify")
    
    # Should be positive and within reasonable bounds
    assert retry_after > 0
    assert retry_after <= RATE_LIMITS["promotions:notify"][1] + 1


def test_multiple_concurrent_checks():
    """Test rate limiting handles multiple concurrent checks"""
    from shared.rate_limiter import check_rate_limit, reset_rate_limit, RATE_LIMITS
    
    reset_rate_limit("test-admin-concurrent")
    
    max_requests = RATE_LIMITS["default"][0]
    allowed_count = 0
    
    # Simulate concurrent requests
    for _ in range(max_requests + 5):
        is_allowed, _, _ = check_rate_limit("test-admin-concurrent", "default")
        if is_allowed:
            allowed_count += 1
    
    # Should only allow max_requests
    assert allowed_count == max_requests
