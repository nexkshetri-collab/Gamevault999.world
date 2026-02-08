"""
Phase 5 Tests - Activity Stream, Integration Health, Security
Run with: pytest backend/tests/test_phase5_activity_stream.py -v
"""
import os
import pytest
import json
import asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch, MagicMock


# ========================================
# Test A: Activity Stream Auth
# ========================================

class TestActivityStreamAuth:
    """Tests that activity stream requires admin authentication"""
    
    @pytest.mark.asyncio
    async def test_activity_stream_requires_auth(self):
        """Test activity stream endpoint requires Authorization header"""
        from modules.admin.activity_stream import verify_admin_auth
        from shared.exceptions import UnauthorizedException
        
        # Create mock request without auth
        mock_request = MagicMock()
        mock_request.headers.get = MagicMock(return_value=None)
        
        with pytest.raises(UnauthorizedException):
            await verify_admin_auth(mock_request)
    
    @pytest.mark.asyncio
    async def test_activity_stream_rejects_invalid_bearer(self):
        """Test activity stream rejects invalid bearer token"""
        from modules.admin.activity_stream import verify_admin_auth
        from shared.exceptions import UnauthorizedException
        
        mock_request = MagicMock()
        mock_request.headers.get = MagicMock(return_value="Bearer invalid-token")
        
        with patch('modules.admin.activity_stream.get_admin_user_from_bearer') as mock_auth:
            mock_auth.side_effect = UnauthorizedException("Invalid token")
            
            with pytest.raises(UnauthorizedException):
                await verify_admin_auth(mock_request)


# ========================================
# Test B: Activity Event Schema
# ========================================

class TestActivityEventSchema:
    """Tests for versioned activity event schema"""
    
    def test_create_activity_event_structure(self):
        """Test activity event has required fields"""
        from modules.admin.activity_stream import create_activity_event
        
        event = create_activity_event(
            event_type="wallet.adjusted",
            actor_admin_id="admin-123",
            target_type="user",
            target_id="user-456",
            payload={"amount": 100, "type": "credit"}
        )
        
        # Check required fields
        assert event["version"] == "1"
        assert event["type"] == "wallet.adjusted"
        assert event["actor_admin_id"] == "admin-123"
        assert event["target_type"] == "user"
        assert event["target_id"] == "user-456"
        assert "id" in event  # UUID
        assert "ts" in event  # ISO timestamp
        assert event["payload"]["amount"] == 100
    
    def test_create_activity_event_masks_secrets(self):
        """Test activity event masks sensitive data"""
        from modules.admin.activity_stream import create_activity_event
        
        event = create_activity_event(
            event_type="integration.config_changed",
            actor_admin_id="admin-123",
            target_type="integration",
            target_id="telegram",
            payload={
                "bot_token": "<YOUR_TELEGRAM_BOT_TOKEN>",
                "api_key": "sk-secret-key-12345",
                "password": "super-secret-password",
                "enabled": True
            }
        )
        
        # Sensitive values should be masked
        assert "****" in event["payload"]["bot_token"]
        assert "****" in event["payload"]["api_key"]
        assert "****" in event["payload"]["password"]
        # Non-sensitive values preserved
        assert event["payload"]["enabled"] is True


# ========================================
# Test C: Mask Sensitive Data
# ========================================

class TestMaskSensitiveData:
    """Tests for sensitive data masking"""
    
    def test_mask_bearer_token(self):
        """Test bearer tokens are masked"""
        from modules.admin.activity_stream import mask_sensitive_data
        
        data = {"authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"}
        result = mask_sensitive_data(data)
        
        assert "****" in result["authorization"]
        assert "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" not in result["authorization"]
    
    def test_mask_nested_secrets(self):
        """Test nested sensitive data is masked"""
        from modules.admin.activity_stream import mask_sensitive_data
        
        data = {
            "config": {
                "telegram_bot_token": "123456:ABC-secret",
                "name": "Test Config"
            }
        }
        result = mask_sensitive_data(data)
        
        assert "****" in result["config"]["telegram_bot_token"]
        assert result["config"]["name"] == "Test Config"
    
    def test_preserves_non_sensitive_data(self):
        """Test non-sensitive data is preserved"""
        from modules.admin.activity_stream import mask_sensitive_data
        
        data = {
            "user_id": "user-123",
            "amount": 100.50,
            "enabled": True,
            "tags": ["vip", "verified"]
        }
        result = mask_sensitive_data(data)
        
        assert result["user_id"] == "user-123"
        assert result["amount"] == 100.50
        assert result["enabled"] is True
        assert result["tags"] == ["vip", "verified"]


# ========================================
# Test D: Event Bus
# ========================================

class TestEventBus:
    """Tests for activity event bus"""
    
    def test_subscribe_returns_queue(self):
        """Test subscribe returns asyncio queue"""
        from modules.admin.activity_stream import ActivityEventBus
        
        bus = ActivityEventBus()
        queue = bus.subscribe()
        
        assert isinstance(queue, asyncio.Queue)
    
    def test_unsubscribe_removes_queue(self):
        """Test unsubscribe removes queue from subscribers"""
        from modules.admin.activity_stream import ActivityEventBus
        
        bus = ActivityEventBus()
        queue = bus.subscribe()
        assert queue in bus._subscribers
        
        bus.unsubscribe(queue)
        assert queue not in bus._subscribers
    
    @pytest.mark.asyncio
    async def test_publish_sends_to_subscribers(self):
        """Test publish sends event to all subscribers"""
        from modules.admin.activity_stream import ActivityEventBus
        
        bus = ActivityEventBus()
        queue1 = bus.subscribe()
        queue2 = bus.subscribe()
        
        event = {"type": "test", "data": "hello"}
        await bus.publish(event)
        
        # Both queues should receive the event
        assert not queue1.empty()
        assert not queue2.empty()
        
        received1 = await queue1.get()
        received2 = await queue2.get()
        
        assert received1 == event
        assert received2 == event
        
        # Cleanup
        bus.unsubscribe(queue1)
        bus.unsubscribe(queue2)
    
    @pytest.mark.asyncio
    async def test_recent_events_stored(self):
        """Test recent events are stored for replay"""
        from modules.admin.activity_stream import ActivityEventBus
        
        bus = ActivityEventBus()
        bus._recent_events = []  # Reset for test
        
        for i in range(5):
            await bus.publish({"id": i, "type": "test"})
        
        recent = bus.get_recent_events()
        assert len(recent) == 5
        assert recent[0]["id"] == 0
        assert recent[4]["id"] == 4


# ========================================
# Test E: Integration Health Endpoints
# ========================================

class TestIntegrationHealth:
    """Tests for integration health status"""
    
    @pytest.mark.asyncio
    async def test_telegram_status_includes_health(self):
        """Test Telegram status includes last_error and last_success_at"""
        from modules.admin.integrations import IntegrationsService
        
        mock_db = MagicMock()
        mock_db.integration_settings.find_one = AsyncMock(return_value=None)
        mock_db.integration_health.find_one = AsyncMock(return_value={
            "last_success_at": "2026-01-30T10:00:00Z",
            "last_error": None,
            "message_count": 42
        })
        
        IntegrationsService._db = mock_db
        
        with patch.dict(os.environ, {"TELEGRAM_BOT_TOKEN": "test", "TELEGRAM_APPROVAL_CHAT_ID": "123"}):
            status = await IntegrationsService.get_telegram_status()
        
        assert "last_success_at" in status
        assert "last_error" in status
        assert status["last_success_at"] == "2026-01-30T10:00:00Z"
        assert status["message_count"] == 42
    
    @pytest.mark.asyncio
    async def test_email_status_includes_health(self):
        """Test email status includes health info"""
        from modules.admin.integrations import IntegrationsService
        
        mock_db = MagicMock()
        mock_db.integration_settings.find_one = AsyncMock(return_value=None)
        mock_db.integration_health.find_one = AsyncMock(return_value={
            "last_success_at": "2026-01-30T12:00:00Z",
            "last_error": "API timeout",
            "last_error_at": "2026-01-30T11:00:00Z",
            "emails_sent": 100
        })
        
        IntegrationsService._db = mock_db
        
        with patch.dict(os.environ, {"RESEND_API_KEY": "test-key"}):
            status = await IntegrationsService.get_email_status()
        
        assert status["last_success_at"] == "2026-01-30T12:00:00Z"
        assert status["last_error"] == "API timeout"
        assert status["emails_sent"] == 100


# ========================================
# Test F: Secrets Never Returned
# ========================================

class TestSecretsNotReturned:
    """Tests that API never returns secrets"""
    
    @pytest.mark.asyncio
    async def test_telegram_status_no_token(self):
        """Test Telegram status does not return bot_token value"""
        from modules.admin.integrations import IntegrationsService
        
        mock_db = MagicMock()
        mock_db.integration_settings.find_one = AsyncMock(return_value={
            "value": {
                "bot_token": "<YOUR_TELEGRAM_BOT_TOKEN>",
                "chat_id": "-100123456",
                "enabled": True
            }
        })
        mock_db.integration_health.find_one = AsyncMock(return_value=None)
        
        IntegrationsService._db = mock_db
        
        status = await IntegrationsService.get_telegram_status()
        
        # Should indicate if set, but not return actual value
        assert status["bot_token_set"] is True
        assert "123456789:ABCDEFGHIJK" not in str(status)
    
    @pytest.mark.asyncio
    async def test_email_status_no_api_key(self):
        """Test email status does not return api_key value"""
        from modules.admin.integrations import IntegrationsService
        
        mock_db = MagicMock()
        mock_db.integration_settings.find_one = AsyncMock(return_value={
            "value": {"api_key": "re_secret_api_key_12345"}
        })
        mock_db.integration_health.find_one = AsyncMock(return_value=None)
        
        IntegrationsService._db = mock_db
        
        status = await IntegrationsService.get_email_status()
        
        assert "re_secret_api_key" not in str(status)


# ========================================
# Test G: Activity Event Types
# ========================================

class TestActivityEventTypes:
    """Tests for activity event types"""
    
    def test_event_types_defined(self):
        """Test all required event types are defined"""
        from modules.admin.activity_stream import EVENT_TYPES
        
        required_types = [
            "payment_request.approved",
            "payment_request.rejected",
            "wallet.adjusted",
            "user.disabled",
            "user.enabled",
            "security.ip_blocked",
            "security.ip_unblocked",
        ]
        
        for event_type in required_types:
            assert event_type in EVENT_TYPES, f"Missing event type: {event_type}"


# ========================================
# Test H: Publish Activity Helper
# ========================================

class TestPublishActivity:
    """Tests for publish_activity helper"""
    
    @pytest.mark.asyncio
    async def test_publish_activity_creates_event(self):
        """Test publish_activity creates and publishes event"""
        from modules.admin.activity_stream import publish_activity, event_bus
        
        # Subscribe to receive events
        queue = event_bus.subscribe()
        
        try:
            await publish_activity(
                event_type="wallet.adjusted",
                actor_admin_id="admin-123",
                target_type="user",
                target_id="user-456",
                payload={"amount": 50}
            )
            
            # Should receive event
            assert not queue.empty()
            event = await queue.get()
            
            assert event["type"] == "wallet.adjusted"
            assert event["actor_admin_id"] == "admin-123"
            assert event["target_id"] == "user-456"
        finally:
            event_bus.unsubscribe(queue)


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
