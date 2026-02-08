"""
Payment Platform (Neon Hub) - Comprehensive Backend Tests
Tests: Auth, Wallet, Payments (Deposit/Withdrawal), Admin Operations
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials - discovered from database
ADMIN_USER = {"username": "admin", "password": "Admin@123456"}
TEST_USER = {"username": "testuser", "password": "Test@123456"}


class TestHealthEndpoint:
    """Health check endpoint tests"""
    
    def test_health_endpoint_returns_healthy(self):
        """GET /api/health should return healthy status"""
        response = requests.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "version" in data
        print(f"✓ Health check passed: {data}")


class TestAuthentication:
    """Authentication endpoint tests"""
    
    def test_admin_login_success(self):
        """Admin user can login with correct credentials"""
        response = requests.post(
            f"{BASE_URL}/api/auth/login",
            json=ADMIN_USER
        )
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert "user" in data
        assert data["user"]["role"] == "admin"
        assert data["user"]["username"] == "admin"
        print(f"✓ Admin login successful: {data['user']['username']}")
    
    def test_regular_user_login_success(self):
        """Regular user can login with correct credentials"""
        response = requests.post(
            f"{BASE_URL}/api/auth/login",
            json=TEST_USER
        )
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert "user" in data
        assert data["user"]["role"] == "user"
        print(f"✓ User login successful: {data['user']['username']}")
    
    def test_login_invalid_credentials(self):
        """Login fails with invalid credentials"""
        response = requests.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": "invalid", "password": "wrong"}
        )
        assert response.status_code == 401
        print("✓ Invalid credentials rejected correctly")
    
    def test_signup_new_user(self):
        """New user can signup"""
        unique_username = f"test_user_{uuid.uuid4().hex[:8]}"
        response = requests.post(
            f"{BASE_URL}/api/auth/signup",
            json={
                "username": unique_username,
                "password": "TestPass123!",
                "email": f"{unique_username}@test.com"
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert "user" in data
        assert data["user"]["username"] == unique_username
        assert "referral_code" in data["user"]
        print(f"✓ Signup successful: {unique_username}")
    
    def test_get_current_user(self):
        """Authenticated user can get their profile"""
        # Login first
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
        token = login_resp.json()["token"]
        
        # Get profile
        response = requests.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["username"] == TEST_USER["username"]
        print(f"✓ Get current user successful: {data['username']}")


class TestWallet:
    """Wallet endpoint tests"""
    
    @pytest.fixture
    def user_token(self):
        """Get authenticated user token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
        return response.json()["token"]
    
    def test_get_wallet_balance(self, user_token):
        """User can get wallet balance"""
        response = requests.get(
            f"{BASE_URL}/api/wallet/balance",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "balance" in data
        assert "play_credits" in data or "pending" in data
        print(f"✓ Wallet balance retrieved: {data}")
    
    def test_get_wallet_transactions(self, user_token):
        """User can get transaction history"""
        response = requests.get(
            f"{BASE_URL}/api/wallet/transactions",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "transactions" in data
        print(f"✓ Transactions retrieved: {len(data['transactions'])} transactions")
    
    def test_get_wallet_stats(self, user_token):
        """User can get wallet statistics"""
        response = requests.get(
            f"{BASE_URL}/api/wallet/stats",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        print(f"✓ Wallet stats retrieved")


class TestPaymentRequests:
    """Payment request (deposit/withdrawal) tests"""
    
    @pytest.fixture
    def user_token(self):
        """Get authenticated user token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
        return response.json()["token"]
    
    @pytest.fixture
    def admin_token(self):
        """Get admin token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN_USER)
        return response.json()["token"]
    
    def test_create_deposit_request(self, user_token):
        """User can create deposit request"""
        response = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "amount": 100.0,
                "payment_method_name": "Bank Transfer",
                "notes": "Test deposit"
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["type"] == "deposit"
        assert data["status"] == "pending"
        assert data["amount"] == 100.0
        print(f"✓ Deposit request created: {data['id']}")
        return data["id"]
    
    def test_create_deposit_invalid_amount(self, user_token):
        """Deposit with invalid amount is rejected"""
        response = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"amount": -50.0}
        )
        assert response.status_code == 400
        print("✓ Invalid deposit amount rejected")
    
    def test_get_my_requests(self, user_token):
        """User can get their payment requests"""
        response = requests.get(
            f"{BASE_URL}/api/requests/my-requests",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "requests" in data
        print(f"✓ User requests retrieved: {len(data['requests'])} requests")
    
    def test_get_request_history(self, user_token):
        """User can get request history"""
        response = requests.get(
            f"{BASE_URL}/api/requests/history",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "requests" in data or "history" in data
        print("✓ Request history retrieved")


class TestAdminPaymentOperations:
    """Admin payment operations tests"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN_USER)
        return response.json()["token"]
    
    @pytest.fixture
    def user_token(self):
        """Get user token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
        return response.json()["token"]
    
    def test_admin_get_all_requests(self, admin_token):
        """Admin can get all payment requests"""
        response = requests.get(
            f"{BASE_URL}/api/admin/requests",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "items" in data or "requests" in data or isinstance(data, list)
        print(f"✓ Admin retrieved all requests")
    
    def test_admin_get_pending_requests(self, admin_token):
        """Admin can get pending requests"""
        response = requests.get(
            f"{BASE_URL}/api/admin/requests/pending",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        print("✓ Admin retrieved pending requests")
    
    def test_admin_get_pending_count(self, admin_token):
        """Admin can get pending request counts"""
        response = requests.get(
            f"{BASE_URL}/api/admin/requests/pending-count",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "deposits" in data
        assert "withdrawals" in data
        print(f"✓ Pending counts: deposits={data['deposits']}, withdrawals={data['withdrawals']}")
    
    def test_admin_get_request_stats(self, admin_token):
        """Admin can get request statistics"""
        response = requests.get(
            f"{BASE_URL}/api/admin/requests/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "pending_deposits" in data
        assert "pending_withdrawals" in data
        print(f"✓ Request stats retrieved")
    
    def test_admin_approve_deposit_flow(self, admin_token, user_token):
        """Admin can approve a deposit request"""
        # Create deposit request
        create_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"amount": 50.0, "payment_method_name": "Test Method"}
        )
        assert create_resp.status_code == 200
        request_id = create_resp.json()["id"]
        
        # Admin approves
        approve_resp = requests.post(
            f"{BASE_URL}/api/admin/requests/{request_id}/approve",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert approve_resp.status_code == 200
        data = approve_resp.json()
        assert data.get("ok") == True or data.get("data", {}).get("status") == "approved"
        print(f"✓ Deposit approved: {request_id}")
    
    def test_admin_reject_deposit_flow(self, admin_token, user_token):
        """Admin can reject a deposit request"""
        # Create deposit request
        create_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"amount": 25.0, "payment_method_name": "Test Method"}
        )
        assert create_resp.status_code == 200
        request_id = create_resp.json()["id"]
        
        # Admin rejects
        reject_resp = requests.post(
            f"{BASE_URL}/api/admin/requests/{request_id}/reject",
            headers={"Authorization": f"Bearer {admin_token}"},
            params={"reason": "invalid_proof"}
        )
        assert reject_resp.status_code == 200
        print(f"✓ Deposit rejected: {request_id}")


class TestWithdrawalFlow:
    """Withdrawal flow tests - requires wallet balance"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN_USER)
        return response.json()["token"]
    
    @pytest.fixture
    def user_token(self):
        """Get user token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
        return response.json()["token"]
    
    def test_withdrawal_insufficient_funds(self, user_token):
        """Withdrawal fails with insufficient funds"""
        response = requests.post(
            f"{BASE_URL}/api/requests/withdraw",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"amount": 999999.0}
        )
        # Should fail due to insufficient funds
        assert response.status_code == 400
        print("✓ Withdrawal with insufficient funds rejected")
    
    def test_full_withdrawal_flow(self, admin_token, user_token):
        """Test complete withdrawal flow: deposit -> approve -> withdraw -> approve -> complete"""
        # 1. Create and approve deposit to add funds
        deposit_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"amount": 200.0, "payment_method_name": "Test"}
        )
        assert deposit_resp.status_code == 200
        deposit_id = deposit_resp.json()["id"]
        
        # Approve deposit
        approve_resp = requests.post(
            f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert approve_resp.status_code == 200
        print(f"✓ Deposit approved, funds added")
        
        # 2. Check balance
        balance_resp = requests.get(
            f"{BASE_URL}/api/wallet/balance",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        balance = balance_resp.json().get("balance", 0)
        print(f"✓ Current balance: ${balance}")
        
        # 3. Create withdrawal request (if balance allows)
        if balance >= 20:  # Min withdrawal
            withdraw_resp = requests.post(
                f"{BASE_URL}/api/requests/withdraw",
                headers={"Authorization": f"Bearer {user_token}"},
                json={"amount": 20.0, "payment_method_name": "Bank Transfer"}
            )
            assert withdraw_resp.status_code == 200
            withdraw_id = withdraw_resp.json()["id"]
            print(f"✓ Withdrawal request created: {withdraw_id}")
            
            # 4. Admin approves withdrawal
            approve_withdraw = requests.post(
                f"{BASE_URL}/api/admin/requests/{withdraw_id}/approve",
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            assert approve_withdraw.status_code == 200
            print(f"✓ Withdrawal approved")
            
            # 5. Admin completes withdrawal (Set Paid)
            complete_resp = requests.post(
                f"{BASE_URL}/api/admin/requests/{withdraw_id}/complete",
                headers={"Authorization": f"Bearer {admin_token}"}
            )
            assert complete_resp.status_code == 200
            print(f"✓ Withdrawal completed (Set Paid)")
        else:
            print(f"⚠ Skipping withdrawal test - insufficient balance: ${balance}")


class TestAdminOps:
    """Admin operations tests"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN_USER)
        return response.json()["token"]
    
    def test_get_available_jobs(self, admin_token):
        """Admin can get available background jobs"""
        response = requests.get(
            f"{BASE_URL}/api/admin/ops/jobs",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "jobs" in data
        print(f"✓ Available jobs: {len(data['jobs'])}")
    
    def test_get_rejection_reasons(self, admin_token):
        """Admin can get rejection reasons"""
        response = requests.get(
            f"{BASE_URL}/api/admin/requests/rejection-reasons",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        print("✓ Rejection reasons retrieved")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
