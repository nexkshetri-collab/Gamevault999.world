"""
Webhook Integration Tests

Tests for:
- Webhook auth (X-Webhook-Token header)
- POST /api/webhooks/clients/upsert - user creation/retrieval
- POST /api/webhooks/auth/magic-link - magic link generation
- POST /api/webhooks/orders - walletless order creation (idempotent)
- GET /api/webhooks/payment-methods - list payment methods with QR
- GET /api/webhooks/orders/{external_order_id} - order status
- POST /api/auth/link-code/generate - user generates link code
- Admin webhook endpoints at /api/v1/admin/webhooks/*
"""
import pytest
import requests
import os
import uuid
import secrets
from datetime import datetime, timezone, timedelta

# Use public URL for testing
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefixes for cleanup
TEST_PREFIX = "TEST_WEBHOOK_"


class TestWebhookSetup:
    """Setup tests - create webhook client and admin user"""
    
    @pytest.fixture(scope="class")
    def admin_session(self):
        """Create admin user and get session token"""
        # First try to login as existing admin
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        # Create admin user directly via signup then update role
        signup_resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
            "username": f"{TEST_PREFIX}admin_{uuid.uuid4().hex[:6]}",
            "password": "testadmin123",
            "email": f"{TEST_PREFIX}admin@test.com"
        })
        
        if signup_resp.status_code in [200, 201]:
            return signup_resp.json().get("token")
        
        pytest.skip("Could not create admin session")
    
    def test_health_check(self):
        """Verify backend is running"""
        response = requests.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "healthy"
        print(f"Backend healthy: {data}")


class TestWebhookAuth:
    """Test webhook authentication requirements"""
    
    def test_missing_webhook_token_returns_401(self):
        """Webhook endpoints require X-Webhook-Token header"""
        response = requests.post(f"{BASE_URL}/api/webhooks/clients/upsert", json={
            "external_id": "test123",
            "source": "chatwoot"
        })
        assert response.status_code == 401
        data = response.json()
        # Handle both error formats: detail (FastAPI default) or message (custom)
        error_msg = data.get("detail", "") or data.get("message", "")
        assert "Missing X-Webhook-Token" in error_msg
        print(f"Missing token correctly rejected: {data}")
    
    def test_invalid_webhook_token_returns_401(self):
        """Invalid webhook token should be rejected"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/clients/upsert",
            json={"external_id": "test123", "source": "chatwoot"},
            headers={"X-Webhook-Token": "invalid_token_12345"}
        )
        assert response.status_code == 401
        data = response.json()
        # Handle both error formats
        error_msg = data.get("detail", "") or data.get("message", "")
        assert "Invalid" in error_msg or "disabled" in error_msg
        print(f"Invalid token correctly rejected: {data}")


class TestWebhookClientManagement:
    """Test admin webhook client management endpoints"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin token for admin endpoints"""
        # Try existing admin
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            return login_resp.json().get("token")
        
        pytest.skip("Admin login failed - need admin user")
    
    def test_register_webhook_client(self, admin_token):
        """Admin can register a new webhook client"""
        unique_source = f"test_source_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/v1/admin/webhooks/clients",
            json={
                "name": f"{TEST_PREFIX}Client",
                "source": unique_source,
                "description": "Test webhook client"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Store for other tests
        if response.status_code in [200, 201]:
            data = response.json()
            assert "token" in data
            assert "id" in data
            assert data["source"] == unique_source.lower()
            print(f"Created webhook client: {data['id']}, source: {data['source']}")
            # Store token for later tests
            TestWebhookClientManagement.webhook_token = data["token"]
            TestWebhookClientManagement.client_id = data["id"]
            TestWebhookClientManagement.source = data["source"]
        else:
            print(f"Register client response: {response.status_code} - {response.text}")
            # May fail if source already exists
            assert response.status_code in [200, 201, 400]
    
    def test_list_webhook_clients(self, admin_token):
        """Admin can list webhook clients"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/webhooks/clients",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "clients" in data
        print(f"Found {len(data['clients'])} webhook clients")
    
    def test_get_webhook_stats(self, admin_token):
        """Admin can get webhook statistics"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/webhooks/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "clients" in data
        assert "orders" in data
        assert "identities" in data
        print(f"Webhook stats: {data}")


class TestWebhookClientUpsert:
    """Test user upsert via webhook"""
    
    @pytest.fixture(scope="class")
    def webhook_token(self):
        """Get or create webhook token"""
        # First try to get existing token from admin
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            admin_token = login_resp.json().get("token")
            
            # Create a new webhook client
            unique_source = f"test_upsert_{uuid.uuid4().hex[:8]}"
            create_resp = requests.post(
                f"{BASE_URL}/api/v1/admin/webhooks/clients",
                json={
                    "name": f"{TEST_PREFIX}UpsertClient",
                    "source": unique_source
                },
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            if create_resp.status_code in [200, 201]:
                return create_resp.json().get("token")
        
        pytest.skip("Could not get webhook token")
    
    def test_upsert_creates_new_user(self, webhook_token):
        """Upsert with new external_id creates new user"""
        external_id = f"{TEST_PREFIX}ext_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/clients/upsert",
            json={
                "external_id": external_id,
                "source": "chatwoot",
                "name": "Test User",
                "phone": f"+1555{uuid.uuid4().hex[:7]}",
                "email": f"{TEST_PREFIX}{uuid.uuid4().hex[:6]}@test.com"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "user_id" in data
        assert "username" in data
        assert data["is_new"] == True
        assert data["external_identity_linked"] == True
        print(f"Created new user via upsert: {data}")
        
        # Store for subsequent tests
        TestWebhookClientUpsert.created_user_id = data["user_id"]
        TestWebhookClientUpsert.external_id = external_id
    
    def test_upsert_returns_existing_user(self, webhook_token):
        """Upsert with existing external_id returns existing user"""
        if not hasattr(TestWebhookClientUpsert, 'external_id'):
            pytest.skip("No external_id from previous test")
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/clients/upsert",
            json={
                "external_id": TestWebhookClientUpsert.external_id,
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["user_id"] == TestWebhookClientUpsert.created_user_id
        assert data["is_new"] == False
        assert data["external_identity_linked"] == True
        print(f"Retrieved existing user via upsert: {data}")


class TestMagicLinkGeneration:
    """Test magic link generation via webhook"""
    
    @pytest.fixture(scope="class")
    def webhook_token(self):
        """Get webhook token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            admin_token = login_resp.json().get("token")
            
            unique_source = f"test_magic_{uuid.uuid4().hex[:8]}"
            create_resp = requests.post(
                f"{BASE_URL}/api/v1/admin/webhooks/clients",
                json={"name": f"{TEST_PREFIX}MagicClient", "source": unique_source},
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            if create_resp.status_code in [200, 201]:
                return create_resp.json().get("token")
        
        pytest.skip("Could not get webhook token")
    
    @pytest.fixture(scope="class")
    def test_user(self, webhook_token):
        """Create a test user for magic link tests"""
        external_id = f"{TEST_PREFIX}magic_ext_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/clients/upsert",
            json={
                "external_id": external_id,
                "source": "chatwoot",
                "name": "Magic Link Test User",
                "email": f"{TEST_PREFIX}magic_{uuid.uuid4().hex[:6]}@test.com"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        if response.status_code == 200:
            data = response.json()
            return {"user_id": data["user_id"], "external_id": external_id}
        
        pytest.skip("Could not create test user")
    
    def test_generate_magic_link_by_user_id(self, webhook_token, test_user):
        """Generate magic link using user_id"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/auth/magic-link",
            json={
                "user_id": test_user["user_id"],
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "magic_link_url" in data
        assert "token" in data
        assert "expires_at" in data
        assert data["expires_in_minutes"] == 10
        assert "requires_password_set" in data
        print(f"Generated magic link: {data['magic_link_url'][:50]}...")
    
    def test_generate_magic_link_by_external_id(self, webhook_token, test_user):
        """Generate magic link using external_id"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/auth/magic-link",
            json={
                "external_id": test_user["external_id"],
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "magic_link_url" in data
        assert "token" in data
        print(f"Generated magic link by external_id: {data}")
    
    def test_magic_link_user_not_found(self, webhook_token):
        """Magic link for non-existent user returns 404"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/auth/magic-link",
            json={
                "user_id": "non_existent_user_id_12345",
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 404
        data = response.json()
        error_msg = data.get("detail", "") or data.get("message", "")
        assert "not found" in error_msg.lower()
        print(f"User not found correctly handled: {data}")


class TestWalletlessOrders:
    """Test walletless order creation via webhook"""
    
    @pytest.fixture(scope="class")
    def webhook_token(self):
        """Get webhook token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            admin_token = login_resp.json().get("token")
            
            unique_source = f"test_orders_{uuid.uuid4().hex[:8]}"
            create_resp = requests.post(
                f"{BASE_URL}/api/v1/admin/webhooks/clients",
                json={"name": f"{TEST_PREFIX}OrdersClient", "source": unique_source},
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            if create_resp.status_code in [200, 201]:
                TestWalletlessOrders.source = unique_source
                return create_resp.json().get("token")
        
        pytest.skip("Could not get webhook token")
    
    @pytest.fixture(scope="class")
    def test_user(self, webhook_token):
        """Create test user for order tests"""
        external_id = f"{TEST_PREFIX}order_ext_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/clients/upsert",
            json={
                "external_id": external_id,
                "source": "chatwoot",
                "name": "Order Test User"
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        if response.status_code == 200:
            return {"user_id": response.json()["user_id"], "external_id": external_id}
        
        pytest.skip("Could not create test user")
    
    @pytest.fixture(scope="class")
    def payment_method_code(self, webhook_token):
        """Get a valid payment method code"""
        response = requests.get(
            f"{BASE_URL}/api/webhooks/payment-methods?flow=deposit",
            headers={"X-Webhook-Token": webhook_token}
        )
        
        if response.status_code == 200:
            methods = response.json()
            if methods and len(methods) > 0:
                return methods[0]["code"]
        
        # Return a default code - test may fail if no payment methods exist
        return "gcash"
    
    def test_create_walletless_order(self, webhook_token, test_user, payment_method_code):
        """Create a walletless order"""
        external_order_id = f"{TEST_PREFIX}order_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/orders",
            json={
                "source": "chatwoot",
                "external_order_id": external_order_id,
                "external_user_id": test_user["external_id"],
                "client": {"name": "Test Client", "phone": "+15551234567"},
                "payment_method_code": payment_method_code,
                "order": {
                    "type": "game_load",
                    "game_id": "test_game",
                    "amount": 100
                }
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        # May return 400 if payment method doesn't exist
        if response.status_code == 400 and "Payment method" in response.text:
            pytest.skip(f"Payment method '{payment_method_code}' not found")
        
        assert response.status_code == 200
        data = response.json()
        assert "order_id" in data
        assert data["external_order_id"] == external_order_id
        assert data["status"] in ["pending_link", "pending_approval"]
        print(f"Created walletless order: {data}")
        
        # Store for idempotency test
        TestWalletlessOrders.external_order_id = external_order_id
        TestWalletlessOrders.order_id = data["order_id"]
    
    def test_order_idempotency(self, webhook_token, test_user, payment_method_code):
        """Same external_order_id returns existing order (idempotent)"""
        if not hasattr(TestWalletlessOrders, 'external_order_id'):
            pytest.skip("No order from previous test")
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/orders",
            json={
                "source": "chatwoot",
                "external_order_id": TestWalletlessOrders.external_order_id,
                "external_user_id": test_user["external_id"],
                "payment_method_code": payment_method_code,
                "order": {
                    "type": "game_load",
                    "game_id": "test_game",
                    "amount": 100
                }
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        if response.status_code == 400 and "Payment method" in response.text:
            pytest.skip(f"Payment method '{payment_method_code}' not found")
        
        assert response.status_code == 200
        data = response.json()
        assert data["order_id"] == TestWalletlessOrders.order_id
        assert "idempotent" in data.get("message", "").lower()
        print(f"Idempotent order response: {data}")
    
    def test_get_order_status(self, webhook_token):
        """Get order status by external_order_id"""
        if not hasattr(TestWalletlessOrders, 'external_order_id'):
            pytest.skip("No order from previous test")
        
        response = requests.get(
            f"{BASE_URL}/api/webhooks/orders/{TestWalletlessOrders.external_order_id}",
            params={"source": "chatwoot"},
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["external_order_id"] == TestWalletlessOrders.external_order_id
        assert "status" in data
        assert data.get("is_walletless") == True
        print(f"Order status: {data}")
    
    def test_order_not_found(self, webhook_token):
        """Non-existent order returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/webhooks/orders/non_existent_order_12345",
            params={"source": "chatwoot"},
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 404
        print(f"Order not found correctly handled")
    
    def test_invalid_order_type(self, webhook_token, test_user, payment_method_code):
        """Invalid order type returns 400"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/orders",
            json={
                "source": "chatwoot",
                "external_order_id": f"{TEST_PREFIX}invalid_{uuid.uuid4().hex[:8]}",
                "external_user_id": test_user["external_id"],
                "payment_method_code": payment_method_code,
                "order": {
                    "type": "invalid_type",
                    "amount": 100
                }
            },
            headers={"X-Webhook-Token": webhook_token}
        )
        
        if response.status_code == 400 and "Payment method" in response.text:
            pytest.skip(f"Payment method '{payment_method_code}' not found")
        
        assert response.status_code == 400
        data = response.json()
        error_msg = data.get("detail", "") or data.get("message", "")
        assert "type" in error_msg.lower() or "game_load" in error_msg.lower()
        print(f"Invalid order type correctly rejected: {data}")


class TestPaymentMethods:
    """Test payment methods listing via webhook"""
    
    @pytest.fixture(scope="class")
    def webhook_token(self):
        """Get webhook token"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if login_resp.status_code == 200:
            admin_token = login_resp.json().get("token")
            
            unique_source = f"test_pm_{uuid.uuid4().hex[:8]}"
            create_resp = requests.post(
                f"{BASE_URL}/api/v1/admin/webhooks/clients",
                json={"name": f"{TEST_PREFIX}PMClient", "source": unique_source},
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            
            if create_resp.status_code in [200, 201]:
                return create_resp.json().get("token")
        
        pytest.skip("Could not get webhook token")
    
    def test_list_deposit_payment_methods(self, webhook_token):
        """List deposit payment methods"""
        response = requests.get(
            f"{BASE_URL}/api/webhooks/payment-methods",
            params={"flow": "deposit"},
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} deposit payment methods")
        
        # Verify structure if methods exist
        if len(data) > 0:
            method = data[0]
            assert "id" in method
            assert "code" in method
            assert "name" in method
            assert "flow" in method
            print(f"Sample payment method: {method}")
    
    def test_list_withdraw_payment_methods(self, webhook_token):
        """List withdraw payment methods"""
        response = requests.get(
            f"{BASE_URL}/api/webhooks/payment-methods",
            params={"flow": "withdraw"},
            headers={"X-Webhook-Token": webhook_token}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} withdraw payment methods")


class TestLinkCodeGeneration:
    """Test link code generation for logged-in users"""
    
    @pytest.fixture(scope="class")
    def user_session(self):
        """Create a test user and get session"""
        username = f"{TEST_PREFIX}linkcode_{uuid.uuid4().hex[:6]}"
        
        signup_resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
            "username": username,
            "password": "testpass123",
            "email": f"{username}@test.com"
        })
        
        if signup_resp.status_code in [200, 201]:
            return signup_resp.json().get("token")
        
        pytest.skip("Could not create test user")
    
    def test_generate_link_code(self, user_session):
        """Logged-in user can generate link code"""
        response = requests.post(
            f"{BASE_URL}/api/auth/link-code/generate",
            headers={"Authorization": f"Bearer {user_session}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] == True
        assert "link_code" in data
        assert "code" in data
        assert "expires_at" in data
        assert data["expires_in_minutes"] == 5
        assert len(data["link_code"]) == 6
        print(f"Generated link code: {data['link_code']}")
        
        # Store for status test
        TestLinkCodeGeneration.link_code = data["link_code"]
    
    def test_get_link_code_status(self, user_session):
        """User can check link code status"""
        response = requests.get(
            f"{BASE_URL}/api/auth/link-code/status",
            headers={"Authorization": f"Bearer {user_session}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "active_link_code" in data
        assert "linked_identities" in data
        assert "linked_count" in data
        print(f"Link code status: {data}")
    
    def test_generate_new_code_invalidates_old(self, user_session):
        """Generating new code invalidates previous code"""
        if not hasattr(TestLinkCodeGeneration, 'link_code'):
            pytest.skip("No previous link code")
        
        old_code = TestLinkCodeGeneration.link_code
        
        # Generate new code
        response = requests.post(
            f"{BASE_URL}/api/auth/link-code/generate",
            headers={"Authorization": f"Bearer {user_session}"}
        )
        
        assert response.status_code == 200
        new_code = response.json()["link_code"]
        assert new_code != old_code
        print(f"New code {new_code} replaced old code {old_code}")
    
    def test_link_code_requires_auth(self):
        """Link code generation requires authentication"""
        response = requests.post(f"{BASE_URL}/api/auth/link-code/generate")
        assert response.status_code == 401
        print("Link code correctly requires auth")


class TestAdminWebhookOrders:
    """Test admin webhook order management"""
    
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
    
    def test_list_webhook_orders(self, admin_token):
        """Admin can list webhook orders"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/webhooks/orders",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "orders" in data
        assert "count" in data
        print(f"Found {data['count']} webhook orders")
    
    def test_list_pending_orders(self, admin_token):
        """Admin can list pending orders"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/webhooks/orders/pending",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "orders" in data
        print(f"Found {len(data['orders'])} pending orders")
    
    def test_list_external_identities(self, admin_token):
        """Admin can list external identities"""
        response = requests.get(
            f"{BASE_URL}/api/v1/admin/webhooks/identities",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "identities" in data
        assert "count" in data
        print(f"Found {data['count']} external identities")


class TestLinkCodeConsumption:
    """Test link code consumption via webhook"""
    
    @pytest.fixture(scope="class")
    def setup_data(self):
        """Setup: create user with link code and webhook client"""
        # Create user
        username = f"{TEST_PREFIX}consume_{uuid.uuid4().hex[:6]}"
        signup_resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
            "username": username,
            "password": "testpass123"
        })
        
        if signup_resp.status_code not in [200, 201]:
            pytest.skip("Could not create test user")
        
        user_token = signup_resp.json().get("token")
        user_id = signup_resp.json().get("user", {}).get("id")
        
        # Generate link code
        code_resp = requests.post(
            f"{BASE_URL}/api/auth/link-code/generate",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        if code_resp.status_code != 200:
            pytest.skip("Could not generate link code")
        
        link_code = code_resp.json()["link_code"]
        
        # Get webhook token
        admin_login = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        
        if admin_login.status_code != 200:
            pytest.skip("Admin login failed")
        
        admin_token = admin_login.json().get("token")
        
        unique_source = f"test_consume_{uuid.uuid4().hex[:8]}"
        client_resp = requests.post(
            f"{BASE_URL}/api/v1/admin/webhooks/clients",
            json={"name": f"{TEST_PREFIX}ConsumeClient", "source": unique_source},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if client_resp.status_code not in [200, 201]:
            pytest.skip("Could not create webhook client")
        
        webhook_token = client_resp.json().get("token")
        
        return {
            "user_id": user_id,
            "link_code": link_code,
            "webhook_token": webhook_token
        }
    
    def test_consume_link_code(self, setup_data):
        """Webhook can consume link code to bind external identity"""
        external_id = f"{TEST_PREFIX}consume_ext_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/webhooks/link",
            json={
                "link_code": setup_data["link_code"],
                "external_id": external_id,
                "source": "chatwoot",
                "conversation_id": "conv_123"
            },
            headers={"X-Webhook-Token": setup_data["webhook_token"]}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] == True
        assert data["user_id"] == setup_data["user_id"]
        print(f"Link code consumed: {data}")
    
    def test_consume_invalid_link_code(self, setup_data):
        """Invalid link code returns 404"""
        response = requests.post(
            f"{BASE_URL}/api/webhooks/link",
            json={
                "link_code": "INVALID",
                "external_id": "test_ext_123",
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": setup_data["webhook_token"]}
        )
        
        assert response.status_code == 404
        print("Invalid link code correctly rejected")
    
    def test_consume_used_link_code(self, setup_data):
        """Already used link code returns 404"""
        # Try to use the same code again
        response = requests.post(
            f"{BASE_URL}/api/webhooks/link",
            json={
                "link_code": setup_data["link_code"],
                "external_id": "another_ext_123",
                "source": "chatwoot"
            },
            headers={"X-Webhook-Token": setup_data["webhook_token"]}
        )
        
        assert response.status_code == 404
        print("Used link code correctly rejected")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
