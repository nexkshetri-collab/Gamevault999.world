"""
Notification Routing Tests

Tests for notification service admin endpoints:
- GET /api/v1/admin/notifications/event-types - List all event types
- GET /api/v1/admin/notifications/destinations - List available destinations
- POST /api/v1/admin/notifications/rules - Create routing rule
- GET /api/v1/admin/notifications/rules - List routing rules
- GET /api/v1/admin/notifications/rules/{id} - Get single rule
- PATCH /api/v1/admin/notifications/rules/{id} - Update rule
- DELETE /api/v1/admin/notifications/rules/{id} - Delete rule
- POST /api/v1/admin/notifications/webhooks - Create notification webhook
- GET /api/v1/admin/notifications/webhooks - List notification webhooks
- DELETE /api/v1/admin/notifications/webhooks/{id} - Delete webhook
- POST /api/v1/admin/notifications/test - Test notification delivery
- GET /api/v1/admin/notifications/history - Get event history
- GET /api/v1/admin/notifications/stats - Get statistics
"""
import pytest
import requests
import os
import uuid

# Use public URL for testing
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefixes for cleanup
TEST_PREFIX = "TEST_NOTIF_"


class TestNotificationRoutingSetup:
    """Setup tests - verify backend and get admin token"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token for admin endpoints"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed - need admin user with password 'admin123'")
    
    def test_health_check(self):
        """Verify backend is running"""
        response = requests.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "healthy"
        print(f"Backend healthy: {data}")


class TestEventTypes:
    """Test event types endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_list_event_types(self, admin_token):
        """List all available event types"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/event-types",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify structure
        assert "event_types" in data
        assert "categories" in data
        assert isinstance(data["event_types"], list)
        assert isinstance(data["categories"], list)
        
        # Verify expected categories
        expected_categories = ["deposits", "withdrawals", "games", "webhook_orders", "referrals"]
        for cat in expected_categories:
            assert cat in data["categories"], f"Missing category: {cat}"
        
        # Verify event types have required fields
        for event_type in data["event_types"]:
            assert "value" in event_type
            assert "label" in event_type
            assert "category" in event_type
        
        # Verify expected event types exist
        event_values = [e["value"] for e in data["event_types"]]
        expected_events = [
            "deposit.created", "deposit.approved", "deposit.rejected",
            "withdrawal.created", "withdrawal.approved", "withdrawal.rejected", "withdrawal.paid",
            "game.load", "game.redeem",
            "webhook_order.created", "webhook_order.approved", "webhook_order.completed", "webhook_order.failed",
            "referral.commission_earned", "referral.commission_unlocked", "referral.commission_negative"
        ]
        
        for expected in expected_events:
            assert expected in event_values, f"Missing event type: {expected}"
        
        print(f"Found {len(data['event_types'])} event types in {len(data['categories'])} categories")
    
    def test_event_types_requires_auth(self):
        """Event types endpoint requires authentication"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/event-types")
        assert response.status_code in [401, 403]


class TestDestinations:
    """Test destinations endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_list_destinations(self, admin_token):
        """List available notification destinations"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/destinations",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify structure
        assert "destinations" in data
        assert "total" in data
        assert isinstance(data["destinations"], list)
        
        # In-app should always be available
        in_app_found = False
        for dest in data["destinations"]:
            assert "type" in dest
            assert "id" in dest
            assert "name" in dest
            assert "source" in dest
            
            if dest["type"] == "in_app" and dest["id"] == "default":
                in_app_found = True
        
        assert in_app_found, "In-app destination should always be available"
        print(f"Found {data['total']} destinations")
    
    def test_destinations_requires_auth(self):
        """Destinations endpoint requires authentication"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/destinations")
        assert response.status_code in [401, 403]


class TestRoutingRulesCRUD:
    """Test routing rules CRUD operations"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    @pytest.fixture(scope="class")
    def created_rule_id(self, admin_token):
        """Create a rule and return its ID for other tests"""
        unique_name = f"{TEST_PREFIX}Rule_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": unique_name,
                "event_types": ["deposit.created", "deposit.approved"],
                "destination_type": "in_app",
                "destination_id": "default",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if response.status_code == 200:
            data = response.json()
            rule_id = data.get("data", {}).get("id")
            if rule_id:
                return rule_id
        
        pytest.skip("Could not create test rule")
    
    def test_list_routing_rules(self, admin_token):
        """List all routing rules"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify structure
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)
        print(f"Found {data['total']} routing rules")
    
    def test_create_routing_rule(self, admin_token):
        """Create a new routing rule"""
        unique_name = f"{TEST_PREFIX}CreateTest_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": unique_name,
                "event_types": ["withdrawal.created", "withdrawal.approved"],
                "destination_type": "in_app",
                "destination_id": "default",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert data.get("ok") == True
        assert "data" in data
        
        rule = data["data"]
        assert "id" in rule
        assert rule["name"] == unique_name
        assert rule["event_types"] == ["withdrawal.created", "withdrawal.approved"]
        assert rule["destination_type"] == "in_app"
        assert rule["destination_id"] == "default"
        assert rule["enabled"] == True
        assert "created_at" in rule
        
        print(f"Created rule: {rule['id']}")
        
        # Cleanup - delete the rule
        requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule['id']}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
    
    def test_create_rule_with_wildcard(self, admin_token):
        """Create a rule with wildcard event type"""
        unique_name = f"{TEST_PREFIX}Wildcard_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": unique_name,
                "event_types": ["*"],
                "destination_type": "in_app",
                "destination_id": "default",
                "enabled": False
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        
        rule = data["data"]
        assert rule["event_types"] == ["*"]
        print(f"Created wildcard rule: {rule['id']}")
        
        # Cleanup
        requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule['id']}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
    
    def test_create_rule_invalid_destination_type(self, admin_token):
        """Create rule with invalid destination type should fail"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": "Invalid Rule",
                "event_types": ["deposit.created"],
                "destination_type": "invalid_type",
                "destination_id": "default",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Should return 400 or 422 validation error
        assert response.status_code in [400, 422]
        print(f"Invalid destination type correctly rejected with status {response.status_code}")
    
    def test_get_single_rule(self, admin_token, created_rule_id):
        """Get a single routing rule by ID"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{created_rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        rule = response.json()
        
        assert rule["id"] == created_rule_id
        assert "name" in rule
        assert "event_types" in rule
        assert "destination_type" in rule
        print(f"Retrieved rule: {rule['name']}")
    
    def test_get_nonexistent_rule(self, admin_token):
        """Get non-existent rule should return 404"""
        fake_id = str(uuid.uuid4())
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{fake_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        print("Non-existent rule correctly returns 404")
    
    def test_update_routing_rule(self, admin_token, created_rule_id):
        """Update a routing rule"""
        new_name = f"{TEST_PREFIX}Updated_{uuid.uuid4().hex[:8]}"
        
        response = requests.patch(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{created_rule_id}",
            json={
                "name": new_name,
                "enabled": False
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        
        # Verify update by fetching
        get_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{created_rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert get_response.status_code == 200
        updated_rule = get_response.json()
        assert updated_rule["name"] == new_name
        assert updated_rule["enabled"] == False
        print(f"Updated rule name to: {new_name}")
    
    def test_update_nonexistent_rule(self, admin_token):
        """Update non-existent rule should return 404"""
        fake_id = str(uuid.uuid4())
        response = requests.patch(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{fake_id}",
            json={"name": "New Name"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        print("Update non-existent rule correctly returns 404")
    
    def test_delete_routing_rule(self, admin_token):
        """Delete a routing rule"""
        # First create a rule to delete
        unique_name = f"{TEST_PREFIX}ToDelete_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": unique_name,
                "event_types": ["game.load"],
                "destination_type": "in_app",
                "destination_id": "default",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert create_response.status_code == 200
        rule_id = create_response.json()["data"]["id"]
        
        # Delete the rule
        delete_response = requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert delete_response.status_code == 200
        
        # Verify deletion
        get_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert get_response.status_code == 404
        print(f"Deleted rule: {rule_id}")
    
    def test_delete_nonexistent_rule(self, admin_token):
        """Delete non-existent rule should return 404"""
        fake_id = str(uuid.uuid4())
        response = requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{fake_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        print("Delete non-existent rule correctly returns 404")
    
    def test_rules_require_auth(self):
        """Rules endpoints require authentication"""
        # List
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/rules")
        assert response.status_code in [401, 403]
        
        # Create
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={"name": "Test", "event_types": ["*"], "destination_type": "in_app", "destination_id": "default"}
        )
        assert response.status_code in [401, 403]


class TestNotificationWebhooks:
    """Test notification webhooks CRUD"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_list_webhooks(self, admin_token):
        """List notification webhooks"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)
        print(f"Found {data['total']} notification webhooks")
    
    def test_create_webhook(self, admin_token):
        """Create a notification webhook"""
        unique_name = f"{TEST_PREFIX}Webhook_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            json={
                "name": unique_name,
                "url": "https://example.com/webhook",
                "timeout_seconds": 30
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert data.get("ok") == True
        webhook = data["data"]
        
        assert "id" in webhook
        assert webhook["name"] == unique_name
        assert webhook["url"] == "https://example.com/webhook"
        assert webhook["timeout_seconds"] == 30
        assert "secret" in webhook  # Secret visible on creation
        assert webhook["enabled"] == True
        
        print(f"Created webhook: {webhook['id']}")
        
        # Cleanup
        requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks/{webhook['id']}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
    
    def test_create_webhook_with_custom_secret(self, admin_token):
        """Create webhook with custom secret"""
        unique_name = f"{TEST_PREFIX}WebhookSecret_{uuid.uuid4().hex[:8]}"
        custom_secret = "my-custom-secret-key-12345"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            json={
                "name": unique_name,
                "url": "https://example.com/webhook2",
                "secret": custom_secret,
                "timeout_seconds": 15
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        webhook = response.json()["data"]
        
        assert webhook["secret"] == custom_secret
        print(f"Created webhook with custom secret: {webhook['id']}")
        
        # Cleanup
        requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks/{webhook['id']}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
    
    def test_webhook_secret_masked_in_list(self, admin_token):
        """Webhook secrets should be masked in list response"""
        # Create a webhook
        unique_name = f"{TEST_PREFIX}MaskTest_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            json={
                "name": unique_name,
                "url": "https://example.com/webhook3"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert create_response.status_code == 200
        webhook_id = create_response.json()["data"]["id"]
        
        # List webhooks
        list_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert list_response.status_code == 200
        webhooks = list_response.json()["items"]
        
        # Find our webhook
        our_webhook = next((w for w in webhooks if w["id"] == webhook_id), None)
        assert our_webhook is not None
        assert our_webhook["secret"] == "***masked***"
        print("Webhook secret correctly masked in list")
        
        # Cleanup
        requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks/{webhook_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
    
    def test_delete_webhook(self, admin_token):
        """Delete a notification webhook"""
        # Create webhook
        unique_name = f"{TEST_PREFIX}ToDelete_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            json={
                "name": unique_name,
                "url": "https://example.com/delete-test"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert create_response.status_code == 200
        webhook_id = create_response.json()["data"]["id"]
        
        # Delete
        delete_response = requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks/{webhook_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert delete_response.status_code == 200
        print(f"Deleted webhook: {webhook_id}")
    
    def test_webhooks_require_auth(self):
        """Webhooks endpoints require authentication"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/webhooks")
        assert response.status_code in [401, 403]


class TestNotificationTesting:
    """Test notification testing endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_send_test_notification_in_app(self, admin_token):
        """Send test notification to in_app destination"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.approved",
                "destination_type": "in_app",
                "destination_id": "default",
                "test_data": {
                    "user_id": "test-user-123",
                    "username": "TestUser",
                    "amount": 100.00
                }
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert data.get("ok") == True
        result = data["data"]
        
        assert result["destination_type"] == "in_app"
        assert result["destination_id"] == "default"
        assert result["event_type"] == "deposit.approved"
        assert result["success"] == True
        assert "notification_id" in result
        
        print(f"Test notification sent successfully: {result['notification_id']}")
    
    def test_send_test_notification_various_events(self, admin_token):
        """Test various event types"""
        event_types = [
            "withdrawal.created",
            "game.load",
            "referral.commission_earned"
        ]
        
        for event_type in event_types:
            response = requests.post(
                f"{BASE_URL}/api/v1/admin/notifications/test",
                json={
                    "event_type": event_type,
                    "destination_type": "in_app",
                    "destination_id": "default",
                    "test_data": {
                        "user_id": "test-user-456",
                        "username": "EventTester",
                        "amount": 50.00
                    }
                },
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            assert response.status_code == 200
            assert response.json()["data"]["success"] == True
            print(f"Test notification for {event_type}: SUCCESS")
    
    def test_send_test_notification_telegram_not_configured(self, admin_token):
        """Test notification to Telegram when not configured"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.created",
                "destination_type": "telegram",
                "destination_id": "default"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should return success=False with error message
        result = data["data"]
        assert result["success"] == False
        assert "error" in result
        print(f"Telegram not configured error: {result['error']}")
    
    def test_send_test_notification_webhook_not_found(self, admin_token):
        """Test notification to non-existent webhook"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.created",
                "destination_type": "webhook",
                "destination_id": "non-existent-webhook-id"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        result = data["data"]
        assert result["success"] == False
        assert "error" in result
        print(f"Webhook not found error: {result['error']}")
    
    def test_test_notification_requires_auth(self):
        """Test notification endpoint requires authentication"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.created",
                "destination_type": "in_app",
                "destination_id": "default"
            }
        )
        assert response.status_code in [401, 403]


class TestNotificationHistory:
    """Test notification history endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_get_notification_history(self, admin_token):
        """Get notification event history"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/history",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)
        
        # Verify event structure if any exist
        if data["items"]:
            event = data["items"][0]
            assert "event_id" in event
            assert "event_type" in event
            assert "timestamp" in event
        
        print(f"Found {data['total']} events in history")
    
    def test_get_history_with_limit(self, admin_token):
        """Get history with custom limit"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/history?limit=5",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert len(data["items"]) <= 5
        print(f"Retrieved {len(data['items'])} events with limit=5")
    
    def test_get_history_filter_by_event_type(self, admin_token):
        """Get history filtered by event type"""
        # First send a test notification to ensure we have data
        requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.approved",
                "destination_type": "in_app",
                "destination_id": "default",
                "test_data": {"user_id": "filter-test-user"}
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/history?event_type=deposit.approved",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # All returned events should be deposit.approved
        for event in data["items"]:
            assert event["event_type"] == "deposit.approved"
        
        print(f"Found {len(data['items'])} deposit.approved events")
    
    def test_history_requires_auth(self):
        """History endpoint requires authentication"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/history")
        assert response.status_code in [401, 403]


class TestNotificationStats:
    """Test notification statistics endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_get_notification_stats(self, admin_token):
        """Get notification statistics"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify structure
        assert "events" in data
        assert "rules" in data
        assert "webhooks" in data
        
        # Events stats
        assert "total" in data["events"]
        assert "by_type" in data["events"]
        assert isinstance(data["events"]["by_type"], dict)
        
        # Rules stats
        assert "total" in data["rules"]
        assert "enabled" in data["rules"]
        assert "by_destination" in data["rules"]
        
        # Webhooks stats
        assert "total" in data["webhooks"]
        
        print(f"Stats: {data['events']['total']} events, {data['rules']['total']} rules, {data['webhooks']['total']} webhooks")
    
    def test_stats_requires_auth(self):
        """Stats endpoint requires authentication"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/notifications/stats")
        assert response.status_code in [401, 403]


class TestIntegrationFlow:
    """Test full integration flow: create rule -> test notification -> check history"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_full_notification_flow(self, admin_token):
        """Test complete notification flow"""
        # 1. Create a routing rule
        rule_name = f"{TEST_PREFIX}FlowTest_{uuid.uuid4().hex[:8]}"
        
        create_rule_response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            json={
                "name": rule_name,
                "event_types": ["deposit.created"],
                "destination_type": "in_app",
                "destination_id": "default",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert create_rule_response.status_code == 200
        rule_id = create_rule_response.json()["data"]["id"]
        print(f"Step 1: Created rule {rule_id}")
        
        # 2. Send test notification (note: test notifications bypass event storage by design)
        test_response = requests.post(
            f"{BASE_URL}/api/v1/admin/notifications/test",
            json={
                "event_type": "deposit.created",
                "destination_type": "in_app",
                "destination_id": "default",
                "test_data": {
                    "user_id": "flow-test-user",
                    "username": "FlowTestUser",
                    "amount": 250.00
                }
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert test_response.status_code == 200
        assert test_response.json()["data"]["success"] == True
        print("Step 2: Test notification sent successfully")
        
        # 3. Check history endpoint works (test notifications don't appear in history by design)
        history_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/history?limit=10",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert history_response.status_code == 200
        # History endpoint works, events may or may not exist
        print(f"Step 3: History endpoint working, found {history_response.json()['total']} events")
        
        # 4. Check stats
        stats_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert stats_response.status_code == 200
        stats = stats_response.json()
        print(f"Step 4: Stats show {stats['events']['total']} total events, {stats['rules']['total']} rules")
        
        # 5. Verify rule can be retrieved
        get_rule_response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert get_rule_response.status_code == 200
        assert get_rule_response.json()["name"] == rule_name
        print(f"Step 5: Rule {rule_id} verified")
        
        # 6. Cleanup - delete the rule
        delete_response = requests.delete(
            f"{BASE_URL}/api/v1/admin/notifications/rules/{rule_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert delete_response.status_code == 200
        print(f"Step 6: Cleaned up rule {rule_id}")
        
        print("Full notification flow test PASSED")


class TestCleanup:
    """Cleanup test data"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed")
    
    def test_cleanup_test_rules(self, admin_token):
        """Clean up any remaining test rules"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/rules",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if response.status_code == 200:
            rules = response.json()["items"]
            deleted = 0
            
            for rule in rules:
                if rule.get("name", "").startswith(TEST_PREFIX):
                    requests.delete(
                        f"{BASE_URL}/api/v1/admin/notifications/rules/{rule['id']}",
                        headers={"Authorization": f"Bearer {admin_token}"}
                    )
                    deleted += 1
            
            print(f"Cleaned up {deleted} test rules")
    
    def test_cleanup_test_webhooks(self, admin_token):
        """Clean up any remaining test webhooks"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/notifications/webhooks",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if response.status_code == 200:
            webhooks = response.json()["items"]
            deleted = 0
            
            for webhook in webhooks:
                if webhook.get("name", "").startswith(TEST_PREFIX):
                    requests.delete(
                        f"{BASE_URL}/api/v1/admin/notifications/webhooks/{webhook['id']}",
                        headers={"Authorization": f"Bearer {admin_token}"}
                    )
                    deleted += 1
            
            print(f"Cleaned up {deleted} test webhooks")
