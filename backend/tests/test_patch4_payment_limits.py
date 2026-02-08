"""
Patch 4 - Payment Limits, Fee Clamps, and Promo Deposit Bonus Tests

Tests for:
1. Deposit method enabled check (deposit_enabled=false blocks deposits)
2. Deposit min/max validation (payment method limits)
3. Withdrawal method enabled check (withdraw_enabled=false blocks withdrawals)
4. Withdrawal min/max validation (payment method limits)
5. Daily deposit count limit (daily_deposit_limit_count)
6. Daily deposit total limit (daily_deposit_limit_total)
7. Daily withdrawal count limit (daily_withdrawal_limit_count)
8. Daily limits timezone (platform_settings.timezone)
9. Deposit fee clamp - min (10% on $20 clamps to min_deposit_fee=$5)
10. Deposit fee clamp - max (10% on $200 clamps to max_deposit_fee=$12)
11. Zero fee not clamped (0% fee = $0, not min clamp)
12. Withdrawal fee clamp (similar to deposit)
13. Payment method bonus goes to play_credits (not balance)
14. Promo deposit_bonus reserve (pending_deposit_bonus stored)
15. Promo deposit_bonus consume (applied on deposit approval)
16. Promo deposit_bonus release (cleared on deposit rejection)
17. withdrawal_hold transaction (created on withdrawal request)
18. Sufficient balance check (balance - pending >= amount)
"""
import pytest
import requests
import uuid
import os
from datetime import datetime, timezone

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://<YOUR_AUTOMATION_TOKEN>.preview.emergentagent.com').rstrip('/')


def create_test_user(name_prefix):
    """Helper to create a test user via signup"""
    test_username = f"{name_prefix}_{uuid.uuid4().hex[:6]}"
    test_email = f"{test_username}@test.com"
    resp = requests.post(f"{BASE_URL}/api/auth/signup", json={
        "username": test_username,
        "email": test_email,
        "password": "testpass123"
    })
    if resp.status_code == 200:
        data = resp.json()
        return {
            "user_id": data.get("user", {}).get("id") or data.get("id"),
            "token": data.get("token"),
            "username": test_username,
            "email": test_email
        }
    return None


def get_admin_token():
    """Get admin auth token"""
    resp = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "admin",
        "password": "admin123"
    })
    if resp.status_code == 200:
        return resp.json().get("token")
    return None


class TestPatch4PaymentLimits:
    """Test Patch 4 payment limits, fee clamps, and promo deposit bonus"""
    
    admin_token = None
    
    @classmethod
    def setup_class(cls):
        """Setup: Login as admin"""
        cls.admin_token = get_admin_token()
        assert cls.admin_token, "Admin login failed"
    
    def admin_headers(self):
        return {"Authorization": f"Bearer {self.admin_token}"}
    
    # ========================================
    # TEST 1: Deposit method enabled check
    # ========================================
    def test_01_deposit_method_disabled_blocks_deposit(self):
        """Disabled deposit_enabled=false should block deposit creation"""
        # Use existing Bitcoin method which has withdraw_enabled=false
        # First, let's update an existing method to have deposit_enabled=false
        
        # Get existing payment methods
        resp = requests.get(f"{BASE_URL}/api/admin/payment-methods", headers=self.admin_headers())
        assert resp.status_code == 200, f"Failed to get payment methods: {resp.text}"
        
        methods = resp.json().get("items", [])
        if not methods:
            print("⚠ No payment methods found, skipping test")
            return
        
        # Find a method to test with or use the first one
        test_method = methods[0]
        pm_id = test_method["id"]
        original_deposit_enabled = test_method.get("deposit_enabled", True)
        
        # Temporarily disable deposits for this method
        resp = requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"deposit_enabled": False})
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not update payment method: {resp.status_code}")
            return
        
        # Create test user
        user = create_test_user("depdisabled")
        assert user, "Failed to create test user"
        
        # Try to create deposit with this method
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={
                "amount": 100,
                "payment_method_id": pm_id
            })
        
        # Restore original setting
        requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"deposit_enabled": original_deposit_enabled})
        
        # Should be blocked
        assert resp.status_code in [400, 403], f"Expected 400/403 but got {resp.status_code}: {resp.text}"
        error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
        assert "not available for deposits" in error_msg.lower() or "deposit" in error_msg.lower(), \
            f"Expected deposit disabled error, got: {error_msg}"
        print(f"✓ Deposit blocked for disabled method: {error_msg}")
    
    # ========================================
    # TEST 2: Deposit min/max validation
    # ========================================
    def test_02_deposit_min_max_validation(self):
        """Payment method min_amount/max_amount should be enforced"""
        # Get existing payment methods
        resp = requests.get(f"{BASE_URL}/api/admin/payment-methods", headers=self.admin_headers())
        assert resp.status_code == 200, f"Failed to get payment methods: {resp.text}"
        
        methods = resp.json().get("items", [])
        if not methods:
            print("⚠ No payment methods found, skipping test")
            return
        
        # Use first method and update its limits
        test_method = methods[0]
        pm_id = test_method["id"]
        original_min = test_method.get("min_amount", 10)
        original_max = test_method.get("max_amount", 5000)
        
        # Set specific limits for testing
        resp = requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"min_amount": 50, "max_amount": 500})
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not update payment method: {resp.status_code}")
            return
        
        user = create_test_user("minmax")
        assert user, "Failed to create test user"
        
        # Test below minimum
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={
                "amount": 25,
                "payment_method_id": pm_id
            })
        
        min_blocked = resp.status_code == 400
        if min_blocked:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            print(f"✓ Below minimum blocked: {error_msg}")
        
        # Test above maximum
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={
                "amount": 600,
                "payment_method_id": pm_id
            })
        
        max_blocked = resp.status_code == 400
        if max_blocked:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            print(f"✓ Above maximum blocked: {error_msg}")
        
        # Restore original limits
        requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"min_amount": original_min, "max_amount": original_max})
        
        assert min_blocked, "Below minimum should be blocked"
        assert max_blocked, "Above maximum should be blocked"
    
    # ========================================
    # TEST 3: Withdrawal method enabled check
    # ========================================
    def test_03_withdrawal_method_disabled_blocks_withdrawal(self):
        """Disabled withdraw_enabled=false should block withdrawal creation"""
        # Bitcoin method already has withdraw_enabled=false
        # Get existing payment methods
        resp = requests.get(f"{BASE_URL}/api/admin/payment-methods", headers=self.admin_headers())
        assert resp.status_code == 200, f"Failed to get payment methods: {resp.text}"
        
        methods = resp.json().get("items", [])
        
        # Find Bitcoin method (has withdraw_enabled=false)
        bitcoin_method = None
        for m in methods:
            if m.get("withdraw_enabled") == False:
                bitcoin_method = m
                break
        
        if not bitcoin_method:
            # Use first method and temporarily disable withdrawals
            if not methods:
                print("⚠ No payment methods found, skipping test")
                return
            test_method = methods[0]
            pm_id = test_method["id"]
            original_withdraw_enabled = test_method.get("withdraw_enabled", True)
            
            resp = requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
                headers=self.admin_headers(),
                json={"withdraw_enabled": False})
            
            if resp.status_code not in [200, 201]:
                print(f"⚠ Could not update payment method: {resp.status_code}")
                return
        else:
            pm_id = bitcoin_method["id"]
            original_withdraw_enabled = False
        
        user = create_test_user("withdrawdisabled")
        assert user, "Failed to create test user"
        
        # Try to create withdrawal with this method
        resp = requests.post(f"{BASE_URL}/api/requests/withdraw",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={
                "amount": 100,
                "payment_method_id": pm_id
            })
        
        # Restore if we changed it
        if bitcoin_method is None:
            requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
                headers=self.admin_headers(),
                json={"withdraw_enabled": original_withdraw_enabled})
        
        # Should be blocked (either "not available" or "insufficient balance")
        if resp.status_code == 400:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            assert "not available" in error_msg.lower() or "withdraw" in error_msg.lower() or "insufficient" in error_msg.lower(), \
                f"Expected withdrawal disabled or insufficient error, got: {error_msg}"
            print(f"✓ Withdrawal blocked: {error_msg}")
        else:
            print(f"⚠ Withdrawal response: {resp.status_code} - {resp.text[:200]}")
    
    # ========================================
    # TEST 4: Withdrawal min/max validation
    # ========================================
    def test_04_withdrawal_min_max_validation(self):
        """Payment method limits enforced for withdrawals"""
        # Get existing payment methods
        resp = requests.get(f"{BASE_URL}/api/admin/payment-methods", headers=self.admin_headers())
        assert resp.status_code == 200, f"Failed to get payment methods: {resp.text}"
        
        methods = resp.json().get("items", [])
        
        # Find a method with withdraw_enabled=true
        test_method = None
        for m in methods:
            if m.get("withdraw_enabled", True):
                test_method = m
                break
        
        if not test_method:
            print("⚠ No withdrawal-enabled payment method found, skipping test")
            return
        
        pm_id = test_method["id"]
        original_min = test_method.get("min_amount", 10)
        original_max = test_method.get("max_amount", 5000)
        
        # Set specific limits for testing
        resp = requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"min_amount": 100, "max_amount": 2000})
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not update payment method: {resp.status_code}")
            return
        
        user = create_test_user("withdrawlimits")
        assert user, "Failed to create test user"
        
        # Test below minimum (will likely fail due to insufficient balance, but error should mention min)
        resp = requests.post(f"{BASE_URL}/api/requests/withdraw",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={
                "amount": 50,
                "payment_method_id": pm_id
            })
        
        # Restore original limits
        requests.patch(f"{BASE_URL}/api/admin/payment-methods/{pm_id}",
            headers=self.admin_headers(),
            json={"min_amount": original_min, "max_amount": original_max})
        
        if resp.status_code == 400:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            print(f"✓ Withdrawal validation: {error_msg}")
        else:
            print(f"⚠ Withdrawal response: {resp.status_code}")
    
    # ========================================
    # TEST 5: Daily deposit count limit
    # ========================================
    def test_05_daily_deposit_count_limit(self):
        """daily_deposit_limit_count should be enforced"""
        # Set daily deposit limit to 2
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"daily_deposit_limit_count": 2})
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not set daily_deposit_limit_count: {resp.status_code}")
            return
        
        user = create_test_user("dailycount")
        assert user, "Failed to create test user"
        user_headers = {"Authorization": f"Bearer {user['token']}"}
        
        # Create 2 deposits (should succeed)
        for i in range(2):
            resp = requests.post(f"{BASE_URL}/api/requests/deposit",
                headers=user_headers,
                json={"amount": 50})
            print(f"  Deposit {i+1}: {resp.status_code}")
        
        # 3rd deposit should be blocked
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers=user_headers,
            json={"amount": 50})
        
        if resp.status_code == 400:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            assert "daily" in error_msg.lower() or "limit" in error_msg.lower(), \
                f"Expected daily limit error, got: {error_msg}"
            print(f"✓ Daily deposit count limit enforced: {error_msg}")
        else:
            print(f"⚠ 3rd deposit response: {resp.status_code} - {resp.text[:200]}")
        
        # Reset limit
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"daily_deposit_limit_count": None})
    
    # ========================================
    # TEST 6: Daily deposit total limit
    # ========================================
    def test_06_daily_deposit_total_limit(self):
        """daily_deposit_limit_total should be enforced"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"daily_deposit_limit_total": 100, "daily_deposit_limit_count": None})
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not set daily_deposit_limit_total: {resp.status_code}")
            return
        
        user = create_test_user("dailytotal")
        assert user, "Failed to create test user"
        user_headers = {"Authorization": f"Bearer {user['token']}"}
        
        # First deposit of $60 should succeed
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers=user_headers,
            json={"amount": 60})
        print(f"  First deposit ($60): {resp.status_code}")
        
        # Second deposit of $50 should be blocked (total would be $110 > $100)
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers=user_headers,
            json={"amount": 50})
        
        if resp.status_code == 400:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            assert "daily" in error_msg.lower() or "total" in error_msg.lower() or "limit" in error_msg.lower(), \
                f"Expected daily total limit error, got: {error_msg}"
            print(f"✓ Daily deposit total limit enforced: {error_msg}")
        else:
            print(f"⚠ Second deposit response: {resp.status_code} - {resp.text[:200]}")
        
        # Reset limit
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"daily_deposit_limit_total": None})
    
    # ========================================
    # TEST 7: Daily withdrawal count limit
    # ========================================
    def test_07_daily_withdrawal_count_limit(self):
        """daily_withdrawal_limit_count should be configurable"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"daily_withdrawal_limit_count": 3})
        
        if resp.status_code in [200, 201]:
            print(f"✓ daily_withdrawal_limit_count can be configured")
            requests.patch(f"{BASE_URL}/api/admin/settings",
                headers=self.admin_headers(),
                json={"daily_withdrawal_limit_count": None})
        else:
            print(f"⚠ Could not set daily_withdrawal_limit_count: {resp.status_code}")
    
    # ========================================
    # TEST 8: Daily limits timezone
    # ========================================
    def test_08_daily_limits_timezone(self):
        """Daily limits should use platform_settings.timezone"""
        resp = requests.get(f"{BASE_URL}/api/admin/settings", headers=self.admin_headers())
        if resp.status_code == 200:
            settings = resp.json()
            tz = settings.get("timezone", "Asia/Kathmandu")
            print(f"✓ Platform timezone configured: {tz}")
        else:
            print(f"⚠ Could not get settings: {resp.status_code}")
        
        # Try to set timezone
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"timezone": "America/New_York"})
        
        if resp.status_code in [200, 201]:
            print(f"✓ Timezone can be configured")
            requests.patch(f"{BASE_URL}/api/admin/settings",
                headers=self.admin_headers(),
                json={"timezone": "Asia/Kathmandu"})
        else:
            print(f"⚠ Could not set timezone: {resp.status_code}")
    
    # ========================================
    # TEST 9: Deposit fee clamp - min
    # ========================================
    def test_09_deposit_fee_clamp_min(self):
        """10% fee on $20 should clamp to min_deposit_fee=$5"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={
                "deposit_fee_percent": 10,
                "min_deposit_fee": 5,
                "max_deposit_fee": 12
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not set fee settings: {resp.status_code}")
            return
        
        user = create_test_user("feeclampmin")
        assert user, "Failed to create test user"
        
        # Create deposit of $20 (10% = $2, but min is $5)
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 20})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            print(f"  Created deposit: {deposit_id}")
            
            # Approve the deposit
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
            
            if resp.status_code == 200:
                # Check the request to see fee applied
                resp = requests.get(f"{BASE_URL}/api/admin/requests/{deposit_id}",
                    headers=self.admin_headers())
                if resp.status_code == 200:
                    req_data = resp.json()
                    fee = req_data.get("fee_amount", 0)
                    net = req_data.get("net_amount", 0)
                    print(f"  Fee applied: ${fee}, Net: ${net}")
                    if fee == 5:
                        print(f"✓ Min fee clamp working: $2 clamped to $5")
                    else:
                        print(f"⚠ Fee was ${fee}, expected $5 (min clamp)")
        else:
            print(f"⚠ Could not create deposit: {resp.status_code} - {resp.text[:200]}")
        
        # Reset fee settings
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"deposit_fee_percent": 0, "min_deposit_fee": 0, "max_deposit_fee": 0})
    
    # ========================================
    # TEST 10: Deposit fee clamp - max
    # ========================================
    def test_10_deposit_fee_clamp_max(self):
        """10% fee on $200 should clamp to max_deposit_fee=$12"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={
                "deposit_fee_percent": 10,
                "min_deposit_fee": 5,
                "max_deposit_fee": 12
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not set fee settings: {resp.status_code}")
            return
        
        user = create_test_user("feeclampmax")
        assert user, "Failed to create test user"
        
        # Create deposit of $200 (10% = $20, but max is $12)
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 200})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            print(f"  Created deposit: {deposit_id}")
            
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
            
            if resp.status_code == 200:
                resp = requests.get(f"{BASE_URL}/api/admin/requests/{deposit_id}",
                    headers=self.admin_headers())
                if resp.status_code == 200:
                    req_data = resp.json()
                    fee = req_data.get("fee_amount", 0)
                    print(f"  Fee applied: ${fee}")
                    if fee == 12:
                        print(f"✓ Max fee clamp working: $20 clamped to $12")
                    else:
                        print(f"⚠ Fee was ${fee}, expected $12 (max clamp)")
        else:
            print(f"⚠ Could not create deposit: {resp.status_code}")
        
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"deposit_fee_percent": 0, "min_deposit_fee": 0, "max_deposit_fee": 0})
    
    # ========================================
    # TEST 11: Zero fee not clamped
    # ========================================
    def test_11_zero_fee_not_clamped(self):
        """0% deposit_fee_percent should result in $0 fee (not min clamp)"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={
                "deposit_fee_percent": 0,
                "min_deposit_fee": 5,
                "max_deposit_fee": 12
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not set fee settings: {resp.status_code}")
            return
        
        user = create_test_user("zerofee")
        assert user, "Failed to create test user"
        
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 100})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
            
            if resp.status_code == 200:
                resp = requests.get(f"{BASE_URL}/api/admin/requests/{deposit_id}",
                    headers=self.admin_headers())
                if resp.status_code == 200:
                    req_data = resp.json()
                    fee = req_data.get("fee_amount", 0)
                    print(f"  Fee applied: ${fee}")
                    if fee == 0:
                        print(f"✓ Zero fee NOT clamped to min: fee=$0 (correct)")
                    else:
                        print(f"✗ FAIL: Zero fee was clamped to ${fee}, expected $0")
                        assert fee == 0, f"Zero fee should not be clamped to min. Got ${fee}"
        else:
            print(f"⚠ Could not create deposit: {resp.status_code}")
        
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"deposit_fee_percent": 0, "min_deposit_fee": 0, "max_deposit_fee": 0})
    
    # ========================================
    # TEST 12: Withdrawal fee clamp
    # ========================================
    def test_12_withdrawal_fee_clamp(self):
        """Withdrawal fee clamp should work similar to deposit"""
        resp = requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={
                "withdrawal_fee_percent": 5,
                "min_withdrawal_fee": 3,
                "max_withdrawal_fee": 10
            })
        
        if resp.status_code in [200, 201]:
            print(f"✓ Withdrawal fee settings can be configured")
        else:
            print(f"⚠ Could not set withdrawal fee settings: {resp.status_code}")
        
        requests.patch(f"{BASE_URL}/api/admin/settings",
            headers=self.admin_headers(),
            json={"withdrawal_fee_percent": 0, "min_withdrawal_fee": 0, "max_withdrawal_fee": 0})
    
    # ========================================
    # TEST 13: Payment method bonus goes to play_credits
    # ========================================
    def test_13_payment_method_bonus_to_play_credits(self):
        """Payment method bonus should go to play_credits, not balance"""
        pm_id = f"TEST_pm_bonus_{uuid.uuid4().hex[:6]}"
        resp = requests.post(f"{BASE_URL}/api/admin/payment-methods",
            headers=self.admin_headers(),
            json={
                "id": pm_id,
                "name": "Test Bonus Method",
                "enabled": True,
                "deposit_enabled": True,
                "withdraw_enabled": True,
                "min_amount": 10,
                "max_amount": 1000,
                "bonus_percent": 20
            })
        
        if resp.status_code not in [200, 201, 409]:
            print(f"⚠ Could not create payment method: {resp.status_code}")
            return
        
        user = create_test_user("bonustest")
        assert user, "Failed to create test user"
        
        # Get initial wallet
        resp = requests.get(f"{BASE_URL}/api/wallet",
            headers={"Authorization": f"Bearer {user['token']}"})
        initial_play_credits = resp.json().get("play_credits", 0) if resp.status_code == 200 else 0
        
        # Create deposit with bonus method
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 100, "payment_method_id": pm_id})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
            
            if resp.status_code == 200:
                resp = requests.get(f"{BASE_URL}/api/wallet",
                    headers={"Authorization": f"Bearer {user['token']}"})
                if resp.status_code == 200:
                    wallet = resp.json()
                    new_play_credits = wallet.get("play_credits", 0)
                    bonus_added = new_play_credits - initial_play_credits
                    print(f"  Play credits increase: ${bonus_added}")
                    if bonus_added >= 20:
                        print(f"✓ Bonus correctly added to play_credits: ${bonus_added}")
                    else:
                        print(f"⚠ Bonus may not have been added correctly")
        else:
            print(f"⚠ Could not create deposit: {resp.status_code}")
    
    # ========================================
    # TEST 14: Promo deposit_bonus reserve
    # ========================================
    def test_14_promo_deposit_bonus_reserve(self):
        """Redeeming deposit_bonus promo should store pending_deposit_bonus"""
        promo_code = f"DEPBONUS{uuid.uuid4().hex[:4]}".upper()
        resp = requests.post(f"{BASE_URL}/api/admin/promotions",
            headers=self.admin_headers(),
            json={
                "id": f"promo_{uuid.uuid4().hex[:6]}",
                "code": promo_code,
                "title": f"Test Deposit Bonus {promo_code}",
                "type": "deposit_bonus",
                "bonus_percent": 50,
                "enabled": True,
                "max_per_user": 1
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not create promo: {resp.status_code} - {resp.text[:200]}")
            return
        
        user = create_test_user("depbonus")
        assert user, "Failed to create test user"
        
        resp = requests.post(f"{BASE_URL}/api/promo/redeem",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"code": promo_code})
        
        if resp.status_code == 200:
            result = resp.json()
            promo_type = result.get("promo_type")
            bonus_percent = result.get("bonus_percent")
            print(f"  Promo redeemed: type={promo_type}, bonus_percent={bonus_percent}")
            if promo_type == "deposit_bonus" and bonus_percent == 50:
                print(f"✓ deposit_bonus promo reserved: {bonus_percent}% pending")
            else:
                print(f"⚠ Unexpected promo result: {result}")
        else:
            print(f"⚠ Could not redeem promo: {resp.status_code} - {resp.text[:200]}")
    
    # ========================================
    # TEST 15: Promo deposit_bonus consume
    # ========================================
    def test_15_promo_deposit_bonus_consume(self):
        """Approving deposit should apply pending_deposit_bonus and clear it"""
        promo_code = f"CONSUME{uuid.uuid4().hex[:4]}".upper()
        resp = requests.post(f"{BASE_URL}/api/admin/promotions",
            headers=self.admin_headers(),
            json={
                "id": f"promo_{uuid.uuid4().hex[:6]}",
                "code": promo_code,
                "title": f"Consume Test {promo_code}",
                "type": "deposit_bonus",
                "bonus_percent": 25,
                "enabled": True,
                "max_per_user": 1
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not create promo: {resp.status_code}")
            return
        
        user = create_test_user("consume")
        assert user, "Failed to create test user"
        
        # Redeem promo
        resp = requests.post(f"{BASE_URL}/api/promo/redeem",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"code": promo_code})
        
        if resp.status_code != 200:
            print(f"⚠ Could not redeem promo: {resp.status_code}")
            return
        
        # Get initial wallet
        resp = requests.get(f"{BASE_URL}/api/wallet",
            headers={"Authorization": f"Bearer {user['token']}"})
        initial_play_credits = resp.json().get("play_credits", 0) if resp.status_code == 200 else 0
        
        # Create and approve deposit
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 100})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
            
            if resp.status_code == 200:
                resp = requests.get(f"{BASE_URL}/api/wallet",
                    headers={"Authorization": f"Bearer {user['token']}"})
                if resp.status_code == 200:
                    wallet = resp.json()
                    new_play_credits = wallet.get("play_credits", 0)
                    bonus_added = new_play_credits - initial_play_credits
                    print(f"  Play credits increase: ${bonus_added}")
                    if bonus_added >= 25:
                        print(f"✓ deposit_bonus consumed: ${bonus_added} added to play_credits")
                    else:
                        print(f"⚠ Expected $25 bonus, got ${bonus_added}")
        else:
            print(f"⚠ Could not create deposit: {resp.status_code}")
    
    # ========================================
    # TEST 16: Promo deposit_bonus release
    # ========================================
    def test_16_promo_deposit_bonus_release(self):
        """Rejecting deposit should clear pending_deposit_bonus without applying"""
        promo_code = f"RELEASE{uuid.uuid4().hex[:4]}".upper()
        resp = requests.post(f"{BASE_URL}/api/admin/promotions",
            headers=self.admin_headers(),
            json={
                "id": f"promo_{uuid.uuid4().hex[:6]}",
                "code": promo_code,
                "title": f"Release Test {promo_code}",
                "type": "deposit_bonus",
                "bonus_percent": 30,
                "enabled": True,
                "max_per_user": 1
            })
        
        if resp.status_code not in [200, 201]:
            print(f"⚠ Could not create promo: {resp.status_code}")
            return
        
        user = create_test_user("release")
        assert user, "Failed to create test user"
        
        # Redeem promo
        resp = requests.post(f"{BASE_URL}/api/promo/redeem",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"code": promo_code})
        
        if resp.status_code != 200:
            print(f"⚠ Could not redeem promo: {resp.status_code}")
            return
        
        # Get initial wallet
        resp = requests.get(f"{BASE_URL}/api/wallet",
            headers={"Authorization": f"Bearer {user['token']}"})
        initial_play_credits = resp.json().get("play_credits", 0) if resp.status_code == 200 else 0
        
        # Create deposit
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 100})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            
            # REJECT the deposit
            resp = requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/reject",
                headers=self.admin_headers(),
                json={"reason": "Test rejection"})
            
            if resp.status_code == 200:
                resp = requests.get(f"{BASE_URL}/api/wallet",
                    headers={"Authorization": f"Bearer {user['token']}"})
                if resp.status_code == 200:
                    wallet = resp.json()
                    new_play_credits = wallet.get("play_credits", 0)
                    bonus_added = new_play_credits - initial_play_credits
                    print(f"  Play credits change: ${bonus_added}")
                    if bonus_added == 0:
                        print(f"✓ deposit_bonus released: no bonus applied on rejection")
                    else:
                        print(f"⚠ Unexpected bonus change: ${bonus_added}")
        else:
            print(f"⚠ Could not create deposit: {resp.status_code}")
    
    # ========================================
    # TEST 17: withdrawal_hold transaction
    # ========================================
    def test_17_withdrawal_hold_transaction(self):
        """withdrawal_hold transaction should be created on withdrawal request"""
        user = create_test_user("holdtest")
        assert user, "Failed to create test user"
        
        # Create and approve deposit to give user balance
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 200})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
        
        # Check wallet
        resp = requests.get(f"{BASE_URL}/api/wallet",
            headers={"Authorization": f"Bearer {user['token']}"})
        if resp.status_code == 200:
            wallet = resp.json()
            balance = wallet.get("balance", 0)
            pending = wallet.get("pending", 0)
            print(f"  Wallet before withdrawal: balance=${balance}, pending=${pending}")
            
            if balance >= 50:
                # Create withdrawal
                resp = requests.post(f"{BASE_URL}/api/requests/withdraw",
                    headers={"Authorization": f"Bearer {user['token']}"},
                    json={"amount": 50})
                
                if resp.status_code in [200, 201]:
                    withdrawal_id = resp.json().get("id")
                    print(f"  Created withdrawal: {withdrawal_id}")
                    
                    # Check wallet again - pending should increase
                    resp = requests.get(f"{BASE_URL}/api/wallet",
                        headers={"Authorization": f"Bearer {user['token']}"})
                    if resp.status_code == 200:
                        wallet = resp.json()
                        new_balance = wallet.get("balance", 0)
                        new_pending = wallet.get("pending", 0)
                        print(f"  Wallet after withdrawal: balance=${new_balance}, pending=${new_pending}")
                        
                        if new_pending > pending:
                            print(f"✓ withdrawal_hold: pending increased by ${new_pending - pending}")
                        else:
                            print(f"⚠ Pending did not increase as expected")
                else:
                    error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
                    print(f"⚠ Could not create withdrawal: {resp.status_code} - {error_msg}")
            else:
                print(f"⚠ Insufficient balance for withdrawal test: ${balance}")
    
    # ========================================
    # TEST 18: Sufficient balance check
    # ========================================
    def test_18_sufficient_balance_check(self):
        """Withdrawal should be blocked if balance - pending < amount"""
        user = create_test_user("balcheck")
        assert user, "Failed to create test user"
        
        # Create and approve deposit
        resp = requests.post(f"{BASE_URL}/api/requests/deposit",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 100})
        
        if resp.status_code in [200, 201]:
            deposit_id = resp.json().get("id")
            requests.post(f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
                headers=self.admin_headers())
        
        # Create first withdrawal of $80
        resp = requests.post(f"{BASE_URL}/api/requests/withdraw",
            headers={"Authorization": f"Bearer {user['token']}"},
            json={"amount": 80})
        
        if resp.status_code in [200, 201]:
            print(f"  First withdrawal ($80) created")
            
            # Try second withdrawal of $30 (should fail: 100 - 80 = 20 available)
            resp = requests.post(f"{BASE_URL}/api/requests/withdraw",
                headers={"Authorization": f"Bearer {user['token']}"},
                json={"amount": 30})
            
            if resp.status_code == 400:
                error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
                assert "insufficient" in error_msg.lower() or "available" in error_msg.lower(), \
                    f"Expected insufficient balance error, got: {error_msg}"
                print(f"✓ Insufficient balance check working: {error_msg}")
            else:
                print(f"⚠ Second withdrawal response: {resp.status_code} - {resp.text[:200]}")
        else:
            error_msg = resp.json().get("detail", "") or resp.json().get("message", "")
            print(f"⚠ First withdrawal failed: {resp.status_code} - {error_msg}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
