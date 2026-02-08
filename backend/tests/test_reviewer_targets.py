"""
Reviewer Targets Tests

Tests for multi-reviewer system:
- GET /api/v1/admin/reviewers - List reviewer targets
- POST /api/v1/admin/reviewers - Create Telegram/webhook reviewer target
- GET /api/v1/admin/reviewers/{id} - Get single reviewer target
- PATCH /api/v1/admin/reviewers/{id} - Update reviewer target
- DELETE /api/v1/admin/reviewers/{id} - Delete reviewer target
- POST /api/v1/admin/reviewers/{id}/rotate-secret - Rotate webhook secret
- POST /api/v1/admin/reviewers/{id}/set-default - Set default reviewer
- POST /api/webhooks/reviewers/{id}/decision - Webhook reviewer decision endpoint with HMAC
"""
import pytest
import requests
import os
import uuid
import hmac
import hashlib
from datetime import datetime, timezone

# Use public URL for testing
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefixes for cleanup
TEST_PREFIX = "TEST_REVIEWER_"


class TestReviewerTargetsSetup:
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


class TestReviewerTargetsCRUD:
    """Test reviewer targets CRUD operations"""
    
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
    
    def test_list_reviewer_targets_empty_or_existing(self, admin_token):
        """List reviewer targets - should return list (may be empty or have existing)"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)
        print(f"Found {data['total']} reviewer targets")
    
    def test_create_telegram_reviewer_target(self, admin_token):
        """Create a Telegram reviewer target"""
        unique_name = f"{TEST_PREFIX}Telegram_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": unique_name,
                "type": "telegram",
                "telegram_config": {
                    "bot_token": "<YOUR_TELEGRAM_BOT_TOKEN>",
                    "chat_id": "-1001234567890",
                    "allowed_user_ids": ["123456789", "987654321"]
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        assert "data" in data
        
        target = data["data"]
        assert "id" in target
        assert target["name"] == unique_name
        assert target["type"] == "telegram"
        assert target["enabled"] == True
        
        # Verify bot_token is masked
        assert target["telegram_config"]["bot_token"] == "***masked***"
        assert target["telegram_config"]["chat_id"] == "-1001234567890"
        
        print(f"Created Telegram target: {target['id']}")
        
        # Store for later tests
        TestReviewerTargetsCRUD.telegram_target_id = target["id"]
    
    def test_create_webhook_reviewer_target(self, admin_token):
        """Create a Webhook reviewer target"""
        unique_name = f"{TEST_PREFIX}Webhook_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": unique_name,
                "type": "webhook",
                "webhook_config": {
                    "url": "https://example.com/webhook/review",
                    "timeout_seconds": 45
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        
        target = data["data"]
        assert "id" in target
        assert target["type"] == "webhook"
        
        # Webhook secret should be auto-generated and returned on creation
        assert "webhook_config" in target
        assert "secret" in target["webhook_config"]
        # Secret is shown on creation (not masked)
        assert target["webhook_config"]["secret"] != "***masked***"
        assert len(target["webhook_config"]["secret"]) > 20
        
        print(f"Created Webhook target: {target['id']}, secret: {target['webhook_config']['secret'][:10]}...")
        
        # Store for later tests
        TestReviewerTargetsCRUD.webhook_target_id = target["id"]
        TestReviewerTargetsCRUD.webhook_secret = target["webhook_config"]["secret"]
    
    def test_get_single_reviewer_target(self, admin_token):
        """Get a single reviewer target by ID"""
        if not hasattr(TestReviewerTargetsCRUD, 'telegram_target_id'):
            pytest.skip("No telegram target from previous test")
        
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers/{TestReviewerTargetsCRUD.telegram_target_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        target = response.json()
        assert target["id"] == TestReviewerTargetsCRUD.telegram_target_id
        assert target["type"] == "telegram"
        
        # Secrets should be masked when fetching
        assert target["telegram_config"]["bot_token"] == "***masked***"
        
        print(f"Retrieved target: {target['name']}")
    
    def test_get_webhook_target_secrets_masked(self, admin_token):
        """Verify webhook secrets are masked in GET response"""
        if not hasattr(TestReviewerTargetsCRUD, 'webhook_target_id'):
            pytest.skip("No webhook target from previous test")
        
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers/{TestReviewerTargetsCRUD.webhook_target_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        target = response.json()
        
        # Secret should be masked in GET response
        assert target["webhook_config"]["secret"] == "***masked***"
        print("Webhook secret correctly masked in GET response")
    
    def test_update_reviewer_target(self, admin_token):
        """Update a reviewer target"""
        if not hasattr(TestReviewerTargetsCRUD, 'telegram_target_id'):
            pytest.skip("No telegram target from previous test")
        
        response = requests.patch(
            f"{BASE_URL}/api/v1/admin/reviewers/{TestReviewerTargetsCRUD.telegram_target_id}",
            json={
                "name": f"{TEST_PREFIX}Updated_Telegram",
                "enabled": False
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        assert data["data"]["updated"] == True
        
        # Verify update
        verify_resp = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers/{TestReviewerTargetsCRUD.telegram_target_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert verify_resp.status_code == 200
        target = verify_resp.json()
        assert target["name"] == f"{TEST_PREFIX}Updated_Telegram"
        assert target["enabled"] == False
        
        print(f"Updated target: {target['name']}, enabled: {target['enabled']}")
    
    def test_list_reviewer_targets_with_filter(self, admin_token):
        """List reviewer targets with type filter"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers",
            params={"type": "telegram"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # All returned items should be telegram type
        for item in data["items"]:
            assert item["type"] == "telegram"
        
        print(f"Found {len(data['items'])} telegram targets")
    
    def test_list_reviewer_targets_enabled_only(self, admin_token):
        """List only enabled reviewer targets"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers",
            params={"enabled_only": "true"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # All returned items should be enabled
        for item in data["items"]:
            assert item["enabled"] == True
        
        print(f"Found {len(data['items'])} enabled targets")
    
    def test_get_nonexistent_target_returns_404(self, admin_token):
        """Get non-existent target returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers/non-existent-id-12345",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        data = response.json()
        assert data.get("ok") == False
        assert "NOT_FOUND" in data.get("code", "")
        print("Non-existent target correctly returns 404")
    
    def test_create_target_missing_config_returns_400(self, admin_token):
        """Create target without required config returns 400"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}Invalid",
                "type": "telegram",
                # Missing telegram_config
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert data.get("ok") == False
        print(f"Missing config correctly rejected: {data.get('message')}")
    
    def test_create_target_invalid_type_returns_error(self, admin_token):
        """Create target with invalid type returns 400 or 422"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}Invalid",
                "type": "invalid_type",
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # API may return 400 (bad request) or 422 (validation error)
        assert response.status_code in [400, 422]
        print(f"Invalid type correctly rejected with {response.status_code}")


class TestWebhookSecretRotation:
    """Test webhook secret rotation"""
    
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
    def webhook_target(self, admin_token):
        """Create a webhook target for rotation tests"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}RotationTest_{uuid.uuid4().hex[:8]}",
                "type": "webhook",
                "webhook_config": {
                    "url": "https://example.com/webhook/rotation-test",
                    "timeout_seconds": 30
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if response.status_code == 200:
            data = response.json()["data"]
            return {
                "id": data["id"],
                "original_secret": data["webhook_config"]["secret"]
            }
        
        pytest.skip("Could not create webhook target")
    
    def test_rotate_webhook_secret(self, admin_token, webhook_target):
        """Rotate webhook secret returns new secret"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers/{webhook_target['id']}/rotate-secret",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        assert "new_secret" in data["data"]
        
        new_secret = data["data"]["new_secret"]
        assert new_secret != webhook_target["original_secret"]
        assert len(new_secret) > 20
        
        print(f"Rotated secret: {new_secret[:10]}... (was: {webhook_target['original_secret'][:10]}...)")
    
    def test_rotate_secret_telegram_target_returns_400(self, admin_token):
        """Rotate secret on telegram target returns 400"""
        # Create telegram target
        create_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}TelegramRotate_{uuid.uuid4().hex[:8]}",
                "type": "telegram",
                "telegram_config": {
                    "bot_token": "test_token",
                    "chat_id": "test_chat"
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if create_resp.status_code != 200:
            pytest.skip("Could not create telegram target")
        
        target_id = create_resp.json()["data"]["id"]
        
        # Try to rotate secret
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers/{target_id}/rotate-secret",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert "webhook" in data.get("message", "").lower()
        print("Rotate secret on telegram target correctly rejected")


class TestSetDefaultReviewer:
    """Test set default reviewer functionality"""
    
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
    
    def test_set_default_reviewer(self, admin_token):
        """Set a reviewer as default"""
        # Create a target
        create_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}Default_{uuid.uuid4().hex[:8]}",
                "type": "telegram",
                "telegram_config": {
                    "bot_token": "test_token",
                    "chat_id": "test_chat"
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if create_resp.status_code != 200:
            pytest.skip("Could not create target")
        
        target_id = create_resp.json()["data"]["id"]
        
        # Set as default
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers/{target_id}/set-default",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        assert data["data"]["is_default"] == True
        
        print(f"Set target {target_id} as default")
    
    def test_set_default_nonexistent_returns_404(self, admin_token):
        """Set default on non-existent target returns 404"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers/non-existent-id/set-default",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        print("Set default on non-existent target correctly returns 404")


class TestDeleteReviewerTarget:
    """Test delete reviewer target"""
    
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
    
    def test_delete_reviewer_target(self, admin_token):
        """Delete a reviewer target"""
        # Create a target to delete
        create_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}ToDelete_{uuid.uuid4().hex[:8]}",
                "type": "telegram",
                "telegram_config": {
                    "bot_token": "test_token",
                    "chat_id": "test_chat"
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if create_resp.status_code != 200:
            pytest.skip("Could not create target")
        
        target_id = create_resp.json()["data"]["id"]
        
        # Delete
        response = requests.delete(
            f"{BASE_URL}/api/v1/admin/reviewers/{target_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") == True
        
        # Verify deletion
        verify_resp = requests.get(
            f"{BASE_URL}/api/v1/admin/reviewers/{target_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert verify_resp.status_code == 404
        print(f"Deleted target {target_id} and verified")
    
    def test_delete_nonexistent_returns_404(self, admin_token):
        """Delete non-existent target returns 404"""
        response = requests.delete(
            f"{BASE_URL}/api/v1/admin/reviewers/non-existent-id",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 404
        print("Delete non-existent target correctly returns 404")


class TestWebhookReviewerDecision:
    """Test webhook reviewer decision endpoint with HMAC signature"""
    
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
    def webhook_target(self, admin_token):
        """Create a webhook target for decision tests"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}DecisionTest_{uuid.uuid4().hex[:8]}",
                "type": "webhook",
                "webhook_config": {
                    "url": "https://example.com/webhook/decision-test",
                    "timeout_seconds": 30
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if response.status_code == 200:
            data = response.json()["data"]
            return {
                "id": data["id"],
                "secret": data["webhook_config"]["secret"]
            }
        
        pytest.skip("Could not create webhook target")
    
    @pytest.fixture(scope="class")
    def payment_request(self, admin_token):
        """Create a payment request for decision tests"""
        # Create test user
        username = f"{TEST_PREFIX}decision_user_{uuid.uuid4().hex[:6]}"
        signup_resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
            "username": username,
            "password": "testpass123"
        })
        
        if signup_resp.status_code not in [200, 201]:
            pytest.skip("Could not create test user")
        
        user_token = signup_resp.json().get("token")
        
        # Create deposit request
        deposit_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            json={
                "amount": 100,
                "payment_method_name": "Test Method"
            },
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        if deposit_resp.status_code == 200:
            return deposit_resp.json()
        
        pytest.skip("Could not create payment request")
    
    def test_decision_missing_signature_returns_401(self, webhook_target, payment_request):
        """Decision without signature headers returns 401"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{webhook_target['id']}/decision",
            json={
                "request_id": payment_request["id"],
                "action": "approve"
            }
        )
        
        assert response.status_code == 401
        data = response.json()
        assert "signature" in data.get("message", "").lower()
        print("Missing signature correctly rejected")
    
    def test_decision_invalid_signature_returns_401(self, webhook_target, payment_request):
        """Decision with invalid signature returns 401"""
        timestamp = datetime.now(timezone.utc).isoformat()
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{webhook_target['id']}/decision",
            json={
                "request_id": payment_request["id"],
                "action": "approve"
            },
            headers={
                "X-Signature": "invalid_signature_12345",
                "X-Timestamp": timestamp
            }
        )
        
        assert response.status_code == 401
        data = response.json()
        assert "signature" in data.get("message", "").lower()
        print("Invalid signature correctly rejected")
    
    def test_decision_approve_with_valid_signature(self, webhook_target, payment_request):
        """Approve decision with valid HMAC signature"""
        timestamp = datetime.now(timezone.utc).isoformat()
        request_id = payment_request["id"]
        
        # Generate HMAC signature
        signature_data = f"{timestamp}.{request_id}"
        signature = hmac.new(
            webhook_target["secret"].encode(),
            signature_data.encode(),
            hashlib.sha256
        ).hexdigest()
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{webhook_target['id']}/decision",
            json={
                "request_id": request_id,
                "action": "approve",
                "reviewer_id": "test_reviewer_123"
            },
            headers={
                "X-Signature": signature,
                "X-Timestamp": timestamp
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] == True
        assert data["action"] == "approve"
        assert "Approved" in data["message"]
        
        print(f"Approved request {request_id} with valid signature")
    
    def test_decision_idempotent_already_approved(self, webhook_target, payment_request):
        """Decision on already approved request is idempotent"""
        timestamp = datetime.now(timezone.utc).isoformat()
        request_id = payment_request["id"]
        
        # Generate HMAC signature
        signature_data = f"{timestamp}.{request_id}"
        signature = hmac.new(
            webhook_target["secret"].encode(),
            signature_data.encode(),
            hashlib.sha256
        ).hexdigest()
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{webhook_target['id']}/decision",
            json={
                "request_id": request_id,
                "action": "approve"
            },
            headers={
                "X-Signature": signature,
                "X-Timestamp": timestamp
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] == True
        assert "idempotent" in data["message"].lower()
        
        print(f"Idempotent response for already approved request")
    
    def test_decision_reject_with_reason(self, admin_token, webhook_target):
        """Reject decision with reason"""
        # Create new payment request for rejection test
        username = f"{TEST_PREFIX}reject_user_{uuid.uuid4().hex[:6]}"
        signup_resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
            "username": username,
            "password": "testpass123"
        })
        
        if signup_resp.status_code not in [200, 201]:
            pytest.skip("Could not create test user")
        
        user_token = signup_resp.json().get("token")
        
        deposit_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            json={"amount": 50, "payment_method_name": "Test"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        if deposit_resp.status_code != 200:
            pytest.skip("Could not create payment request")
        
        request_id = deposit_resp.json()["id"]
        
        # Reject with signature
        timestamp = datetime.now(timezone.utc).isoformat()
        signature_data = f"{timestamp}.{request_id}"
        signature = hmac.new(
            webhook_target["secret"].encode(),
            signature_data.encode(),
            hashlib.sha256
        ).hexdigest()
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{webhook_target['id']}/decision",
            json={
                "request_id": request_id,
                "action": "reject",
                "reason": "Invalid proof image"
            },
            headers={
                "X-Signature": signature,
                "X-Timestamp": timestamp
            }
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] == True
        assert data["action"] == "reject"
        assert "Rejected" in data["message"]
        
        print(f"Rejected request {request_id} with reason")
    
    def test_decision_nonexistent_target_returns_404(self):
        """Decision on non-existent target returns 404"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/non-existent-id/decision",
            json={
                "request_id": "test-request-id",
                "action": "approve"
            }
        )
        
        assert response.status_code == 404
        print("Non-existent target correctly returns 404")
    
    def test_decision_disabled_target_returns_403(self, admin_token):
        """Decision on disabled target returns 403"""
        # Create disabled webhook target
        create_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}Disabled_{uuid.uuid4().hex[:8]}",
                "type": "webhook",
                "webhook_config": {
                    "url": "https://example.com/webhook/disabled",
                    "timeout_seconds": 30
                },
                "enabled": False  # Disabled
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if create_resp.status_code != 200:
            pytest.skip("Could not create disabled target")
        
        target = create_resp.json()["data"]
        
        # Try to submit decision
        timestamp = datetime.now(timezone.utc).isoformat()
        signature_data = f"{timestamp}.test-request"
        signature = hmac.new(
            target["webhook_config"]["secret"].encode(),
            signature_data.encode(),
            hashlib.sha256
        ).hexdigest()
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{target['id']}/decision",
            json={
                "request_id": "test-request",
                "action": "approve"
            },
            headers={
                "X-Signature": signature,
                "X-Timestamp": timestamp
            }
        )
        
        assert response.status_code == 403
        data = response.json()
        assert "disabled" in data.get("message", "").lower()
        print("Disabled target correctly returns 403")
    
    def test_decision_telegram_target_returns_400(self, admin_token):
        """Decision on telegram target returns 400"""
        # Create telegram target
        create_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": f"{TEST_PREFIX}TelegramDecision_{uuid.uuid4().hex[:8]}",
                "type": "telegram",
                "telegram_config": {
                    "bot_token": "test_token",
                    "chat_id": "test_chat"
                },
                "enabled": True
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if create_resp.status_code != 200:
            pytest.skip("Could not create telegram target")
        
        target_id = create_resp.json()["data"]["id"]
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/reviewers/{target_id}/decision",
            json={
                "request_id": "test-request",
                "action": "approve"
            }
        )
        
        assert response.status_code == 400
        data = response.json()
        assert "webhook" in data.get("message", "").lower()
        print("Telegram target correctly returns 400 for decision endpoint")


class TestAuthorizationRequired:
    """Test that admin endpoints require authorization"""
    
    def test_list_reviewers_requires_auth(self):
        """List reviewers without auth returns 401"""
        response = requests.get(f"{BASE_URL}/api/v1/admin/reviewers")
        assert response.status_code == 401
        print("List reviewers correctly requires auth")
    
    def test_create_reviewer_requires_auth(self):
        """Create reviewer without auth returns 401"""
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/reviewers",
            json={
                "name": "Test",
                "type": "telegram",
                "telegram_config": {"bot_token": "test", "chat_id": "test"}
            }
        )
        assert response.status_code == 401
        print("Create reviewer correctly requires auth")
    
    def test_update_reviewer_requires_auth(self):
        """Update reviewer without auth returns 401"""
        response = requests.patch(
            f"{BASE_URL}/api/v1/admin/reviewers/test-id",
            json={"name": "Updated"}
        )
        assert response.status_code == 401
        print("Update reviewer correctly requires auth")
    
    def test_delete_reviewer_requires_auth(self):
        """Delete reviewer without auth returns 401"""
        response = requests.delete(f"{BASE_URL}/api/v1/admin/reviewers/test-id")
        assert response.status_code == 401
        print("Delete reviewer correctly requires auth")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
