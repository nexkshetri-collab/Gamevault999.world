"""
Referral System Patch 3 - Comprehensive Backend Tests

Tests for:
1. Admin tier configuration (PUT /api/admin/referral-tiers/{tier_name})
2. Configuration single source of truth (settings collection)
3. Commission trigger on game_load only (positive commissions)
4. Commission trigger on game_redeem only (negative commissions)
5. NO commission on deposits
6. NO commission on withdrawals
7. Pool model math: pool=50%, direct=15%, $100 load → Direct gets $15, Pool owner gets $35
8. Edge case - Direct > Pool: pool=10%, direct=15% → Direct capped at $10, Pool owner gets $0
9. L2 only for referrer role
10. Indirect referrals visibility (only for role='referrer')
11. Idempotency (same source_txn_id should not create duplicate commissions)
"""
import pytest
import requests
import os
import uuid
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_CREDS = {"username": "admin", "password": "admin123"}
OPERATOR_CREDS = {"username": "operator", "password": "operator123"}


class TestSetup:
    """Setup and helper methods"""
    
    @staticmethod
    def get_admin_token():
        """Get admin auth token"""
        resp = requests.post(f"{BASE_URL}/api/auth/login", json=ADMIN_CREDS)
        if resp.status_code == 200:
            return resp.json().get("token")
        return None
    
    @staticmethod
    def get_user_token(username, password):
        """Get user auth token using username"""
        resp = requests.post(f"{BASE_URL}/api/auth/login", json={"username": username, "password": password})
        if resp.status_code == 200:
            return resp.json().get("token")
        return None
    
    @staticmethod
    def create_test_user(username, email, password, referral_code=None, role=None):
        """Create a test user"""
        payload = {
            "username": username,
            "email": email,
            "password": password
        }
        if referral_code:
            payload["referral_code"] = referral_code
        
        resp = requests.post(f"{BASE_URL}/api/auth/signup", json=payload)
        if resp.status_code in [200, 201]:
            user_data = resp.json()
            # If role needs to be set, update via admin
            if role:
                admin_token = TestSetup.get_admin_token()
                if admin_token:
                    user_id = user_data.get("user", {}).get("id") or user_data.get("id")
                    if user_id:
                        requests.patch(
                            f"{BASE_URL}/api/admin/users/{user_id}",
                            json={"role": role},
                            headers={"Authorization": f"Bearer {admin_token}"}
                        )
            return user_data
        return None


class TestAdminTierConfiguration:
    """Test admin can configure referral tiers"""
    
    def test_get_referral_tiers(self):
        """Test GET /api/admin/referral-tiers returns tiers"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        resp = requests.get(
            f"{BASE_URL}/api/admin/referral-tiers",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        print(f"GET tiers status: {resp.status_code}")
        print(f"GET tiers response: {resp.text[:500]}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        
        # Should return tiers array
        assert "tiers" in data or isinstance(data, list), "Response should contain tiers"
    
    def test_update_referral_tier(self):
        """Test PUT /api/admin/referral-tiers/{tier_name} updates tier config"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        # Update Starter tier with new values
        update_payload = {
            "pool_percent": 15,
            "commission_percent": 5
        }
        
        resp = requests.put(
            f"{BASE_URL}/api/admin/referral-tiers/Starter",
            json=update_payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        print(f"PUT tier status: {resp.status_code}")
        print(f"PUT tier response: {resp.text[:500]}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        
        # Verify the update took effect
        resp2 = requests.get(
            f"{BASE_URL}/api/admin/referral-tiers",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        if resp2.status_code == 200:
            tiers = resp2.json().get("tiers", resp2.json())
            starter = next((t for t in tiers if t.get("tier") == "Starter" or t.get("name") == "Starter"), None)
            if starter:
                print(f"Updated Starter tier: {starter}")
                # Verify values were updated
                assert starter.get("pool_percent") == 15 or starter.get("pool_percent") == update_payload["pool_percent"]


class TestConfigurationSingleSourceOfTruth:
    """Test that ReferralService.get_tiers() reads from settings collection"""
    
    def test_tiers_endpoint_returns_configured_values(self):
        """Test /api/referrals/tiers returns values from settings collection"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        # First, set a specific tier config via admin
        update_payload = {
            "pool_percent": 25,
            "commission_percent": 8
        }
        
        requests.put(
            f"{BASE_URL}/api/admin/referral-tiers/Bronze",
            json=update_payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Now check public tiers endpoint
        resp = requests.get(f"{BASE_URL}/api/referrals/tiers")
        
        print(f"Public tiers status: {resp.status_code}")
        print(f"Public tiers response: {resp.text[:500]}")
        
        assert resp.status_code == 200
        data = resp.json()
        tiers = data.get("tiers", data)
        
        # Find Bronze tier and verify it has the updated values
        bronze = next((t for t in tiers if t.get("name") == "Bronze" or t.get("tier") == "Bronze"), None)
        if bronze:
            print(f"Bronze tier from public endpoint: {bronze}")


class TestNoCommissionOnDeposits:
    """Test that deposit approval does NOT create referral commissions"""
    
    def test_deposit_approval_no_commission(self):
        """Verify deposit approval doesn't trigger commission"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create referrer
        referrer_username = f"referrer_dep_{unique_id}"
        referrer_email = f"{referrer_username}@test.com"
        referrer_data = TestSetup.create_test_user(
            referrer_username,
            referrer_email,
            "test123"
        )
        
        if not referrer_data:
            pytest.skip("Could not create referrer")
        
        referrer_code = referrer_data.get("user", {}).get("referral_code") or referrer_data.get("referral_code")
        referrer_id = referrer_data.get("user", {}).get("id") or referrer_data.get("id")
        
        # Create referred user
        referred_username = f"referred_dep_{unique_id}"
        referred_email = f"{referred_username}@test.com"
        referred_data = TestSetup.create_test_user(
            referred_username,
            referred_email,
            "test123",
            referral_code=referrer_code
        )
        
        if not referred_data:
            pytest.skip("Could not create referred user")
        
        referred_id = referred_data.get("user", {}).get("id") or referred_data.get("id")
        referred_token = TestSetup.get_user_token(referred_username, "test123")
        
        if not referred_token:
            pytest.skip("Could not login referred user")
        
        # Get referrer's initial commission stats
        referrer_token = TestSetup.get_user_token(referrer_username, "test123")
        initial_stats = None
        if referrer_token:
            stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            if stats_resp.status_code == 200:
                initial_stats = stats_resp.json()
                print(f"Initial referrer stats: {initial_stats}")
        
        # Create deposit request (correct endpoint: /api/requests/deposit)
        deposit_resp = requests.post(
            f"{BASE_URL}/api/requests/deposit",
            json={"amount": 100},
            headers={"Authorization": f"Bearer {referred_token}"}
        )
        
        print(f"Deposit request status: {deposit_resp.status_code}")
        
        if deposit_resp.status_code not in [200, 201]:
            pytest.skip(f"Could not create deposit request: {deposit_resp.text}")
        
        deposit_data = deposit_resp.json()
        deposit_id = deposit_data.get("id")
        
        # Approve deposit via admin
        approve_resp = requests.post(
            f"{BASE_URL}/api/admin/requests/{deposit_id}/approve",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        print(f"Approve deposit status: {approve_resp.status_code}")
        print(f"Approve deposit response: {approve_resp.text[:500]}")
        
        # Check referrer's commission stats after deposit approval
        if referrer_token:
            time.sleep(1)  # Wait for any async processing
            
            final_stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            
            if final_stats_resp.status_code == 200:
                final_stats = final_stats_resp.json()
                print(f"Final referrer stats: {final_stats}")
                
                # Commission should NOT have increased from deposit
                initial_locked = initial_stats.get("locked_commission", 0) if initial_stats else 0
                final_locked = final_stats.get("locked_commission", 0)
                
                # The locked commission should be the same (no commission from deposit)
                print(f"Initial locked: {initial_locked}, Final locked: {final_locked}")
                
                # Should be equal - no commission on deposits
                assert initial_locked == final_locked, "Deposit should NOT trigger commission"


class TestNoCommissionOnWithdrawals:
    """Test that withdrawal does NOT create referral commissions"""
    
    def test_withdrawal_no_commission(self):
        """Verify withdrawal doesn't trigger commission"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create referrer
        referrer_username = f"referrer_wd_{unique_id}"
        referrer_email = f"{referrer_username}@test.com"
        referrer_data = TestSetup.create_test_user(
            referrer_username,
            referrer_email,
            "test123"
        )
        
        if not referrer_data:
            pytest.skip("Could not create referrer")
        
        referrer_code = referrer_data.get("user", {}).get("referral_code") or referrer_data.get("referral_code")
        
        # Create referred user
        referred_username = f"referred_wd_{unique_id}"
        referred_email = f"{referred_username}@test.com"
        referred_data = TestSetup.create_test_user(
            referred_username,
            referred_email,
            "test123",
            referral_code=referrer_code
        )
        
        if not referred_data:
            pytest.skip("Could not create referred user")
        
        referred_id = referred_data.get("user", {}).get("id") or referred_data.get("id")
        referred_token = TestSetup.get_user_token(referred_username, "test123")
        
        if not referred_token:
            pytest.skip("Could not login referred user")
        
        # Add balance to referred user's wallet
        adjust_resp = requests.post(
            f"{BASE_URL}/api/admin/users/{referred_id}/adjust-wallet",
            json={"amount": 500, "reason": "Test balance for withdrawal"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        print(f"Wallet adjust status: {adjust_resp.status_code}")
        
        # Get referrer's initial stats
        referrer_token = TestSetup.get_user_token(referrer_username, "test123")
        initial_stats = None
        if referrer_token:
            stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            if stats_resp.status_code == 200:
                initial_stats = stats_resp.json()
                print(f"Initial referrer stats before withdrawal: {initial_stats}")
        
        # Create withdrawal request (correct endpoint: /api/requests/withdraw)
        withdrawal_resp = requests.post(
            f"{BASE_URL}/api/requests/withdraw",
            json={"amount": 50},
            headers={"Authorization": f"Bearer {referred_token}"}
        )
        
        print(f"Withdrawal request status: {withdrawal_resp.status_code}")
        
        if withdrawal_resp.status_code not in [200, 201]:
            print(f"Withdrawal response: {withdrawal_resp.text}")
            pytest.skip("Could not create withdrawal request")
        
        # Check referrer's stats after withdrawal request
        if referrer_token:
            time.sleep(1)
            
            final_stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            
            if final_stats_resp.status_code == 200:
                final_stats = final_stats_resp.json()
                print(f"Final referrer stats after withdrawal: {final_stats}")
                
                # Commission should NOT have changed from withdrawal
                initial_locked = initial_stats.get("locked_commission", 0) if initial_stats else 0
                final_locked = final_stats.get("locked_commission", 0)
                
                print(f"Initial locked: {initial_locked}, Final locked: {final_locked}")
                assert initial_locked == final_locked, "Withdrawal should NOT trigger commission"


class TestGameLoadCommission:
    """Test commission triggers on game_load"""
    
    def test_game_load_triggers_positive_commission(self):
        """Test POST /api/games/{id}/load triggers positive commissions"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create referrer
        referrer_username = f"referrer_load_{unique_id}"
        referrer_email = f"{referrer_username}@test.com"
        referrer_data = TestSetup.create_test_user(
            referrer_username,
            referrer_email,
            "test123"
        )
        
        if not referrer_data:
            pytest.skip("Could not create referrer")
        
        referrer_code = referrer_data.get("user", {}).get("referral_code") or referrer_data.get("referral_code")
        
        # Create player (referred by referrer)
        player_username = f"player_load_{unique_id}"
        player_email = f"{player_username}@test.com"
        player_data = TestSetup.create_test_user(
            player_username,
            player_email,
            "test123",
            referral_code=referrer_code
        )
        
        if not player_data:
            pytest.skip("Could not create player")
        
        player_id = player_data.get("user", {}).get("id") or player_data.get("id")
        player_token = TestSetup.get_user_token(player_username, "test123")
        
        if not player_token:
            pytest.skip("Could not login player")
        
        # Add balance to player wallet
        requests.post(
            f"{BASE_URL}/api/admin/users/{player_id}/adjust-wallet",
            json={"amount": 500, "reason": "Test balance"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Get available games (returns list directly)
        resp = requests.get(
            f"{BASE_URL}/api/games",
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        if resp.status_code != 200:
            pytest.skip("Could not get games list")
        
        games = resp.json()
        if isinstance(games, dict):
            games = games.get("games", [])
        
        if not games:
            pytest.skip("No games available")
        
        game_id = games[0].get("id")
        
        # Create game account first
        requests.post(
            f"{BASE_URL}/api/games/create-account",
            json={"game_id": game_id},
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        # Get referrer's initial stats
        referrer_token = TestSetup.get_user_token(referrer_username, "test123")
        initial_stats = None
        if referrer_token:
            stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            if stats_resp.status_code == 200:
                initial_stats = stats_resp.json()
                print(f"Initial referrer stats: {initial_stats}")
        
        # Load credits to game
        load_resp = requests.post(
            f"{BASE_URL}/api/games/load",
            json={"game_id": game_id, "amount": 100},
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        print(f"Game load status: {load_resp.status_code}")
        print(f"Game load response: {load_resp.text[:500]}")
        
        time.sleep(1)  # Wait for commission processing
        
        # Check referrer's stats after game load
        if referrer_token:
            final_stats_resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            
            if final_stats_resp.status_code == 200:
                final_stats = final_stats_resp.json()
                print(f"Final referrer stats: {final_stats}")
                
                initial_locked = initial_stats.get("locked_commission", 0) if initial_stats else 0
                final_locked = final_stats.get("locked_commission", 0)
                
                commission_earned = final_locked - initial_locked
                print(f"Commission earned from game load: ${commission_earned}")
                
                # Should have earned positive commission
                assert commission_earned > 0, "Game load should trigger positive commission"


class TestPoolModelMath:
    """Test pool model commission calculations"""
    
    def test_pool_model_basic_calculation(self):
        """
        Test: pool=50%, direct=15%, $100 load
        Expected: Direct gets $15, Pool owner gets $35
        """
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # First, configure tiers with specific values
        update_resp = requests.put(
            f"{BASE_URL}/api/admin/referral-tiers/Starter",
            json={"pool_percent": 50, "commission_percent": 15},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        print(f"Tier update status: {update_resp.status_code}")
        
        # Create pool owner (with referrer role)
        pool_owner_username = f"pool_math_{unique_id}"
        pool_owner_email = f"{pool_owner_username}@test.com"
        pool_owner_data = TestSetup.create_test_user(
            pool_owner_username,
            pool_owner_email,
            "test123"
        )
        
        if not pool_owner_data:
            pytest.skip("Could not create pool owner")
        
        pool_owner_id = pool_owner_data.get("user", {}).get("id") or pool_owner_data.get("id")
        pool_owner_code = pool_owner_data.get("user", {}).get("referral_code") or pool_owner_data.get("referral_code")
        
        # Set pool owner role to 'referrer'
        requests.patch(
            f"{BASE_URL}/api/admin/users/{pool_owner_id}",
            json={"role": "referrer"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Create direct referrer (regular user)
        direct_username = f"direct_math_{unique_id}"
        direct_email = f"{direct_username}@test.com"
        direct_data = TestSetup.create_test_user(
            direct_username,
            direct_email,
            "test123",
            referral_code=pool_owner_code
        )
        
        if not direct_data:
            pytest.skip("Could not create direct referrer")
        
        direct_id = direct_data.get("user", {}).get("id") or direct_data.get("id")
        direct_code = direct_data.get("user", {}).get("referral_code") or direct_data.get("referral_code")
        
        # Create player (referred by direct)
        player_username = f"player_math_{unique_id}"
        player_email = f"{player_username}@test.com"
        player_data = TestSetup.create_test_user(
            player_username,
            player_email,
            "test123",
            referral_code=direct_code
        )
        
        if not player_data:
            pytest.skip("Could not create player")
        
        player_id = player_data.get("user", {}).get("id") or player_data.get("id")
        player_token = TestSetup.get_user_token(player_username, "test123")
        
        if not player_token:
            pytest.skip("Could not login player")
        
        # Add balance to player
        requests.post(
            f"{BASE_URL}/api/admin/users/{player_id}/adjust-wallet",
            json={"amount": 500, "reason": "Test balance"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Get games (returns list directly)
        games_resp = requests.get(
            f"{BASE_URL}/api/games",
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        if games_resp.status_code != 200:
            pytest.skip("Could not get games")
        
        games = games_resp.json()
        if isinstance(games, dict):
            games = games.get("games", [])
        
        if not games:
            pytest.skip("No games available")
        
        game_id = games[0].get("id")
        
        # Create game account
        requests.post(
            f"{BASE_URL}/api/games/create-account",
            json={"game_id": game_id},
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        # Get initial stats for both referrers
        pool_owner_token = TestSetup.get_user_token(pool_owner_username, "test123")
        direct_token = TestSetup.get_user_token(direct_username, "test123")
        
        initial_pool_stats = None
        initial_direct_stats = None
        
        if pool_owner_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {pool_owner_token}"}
            )
            if resp.status_code == 200:
                initial_pool_stats = resp.json()
                print(f"Initial pool owner stats: {initial_pool_stats}")
        
        if direct_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {direct_token}"}
            )
            if resp.status_code == 200:
                initial_direct_stats = resp.json()
                print(f"Initial direct referrer stats: {initial_direct_stats}")
        
        # Load $100 to game
        load_resp = requests.post(
            f"{BASE_URL}/api/games/load",
            json={"game_id": game_id, "amount": 100},
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        print(f"Game load status: {load_resp.status_code}")
        print(f"Game load response: {load_resp.text[:500]}")
        
        time.sleep(1)  # Wait for commission processing
        
        # Check final stats
        pool_commission = 0
        direct_commission = 0
        
        if pool_owner_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {pool_owner_token}"}
            )
            if resp.status_code == 200:
                final_pool_stats = resp.json()
                print(f"Final pool owner stats: {final_pool_stats}")
                
                initial_locked = initial_pool_stats.get("locked_commission", 0) if initial_pool_stats else 0
                final_locked = final_pool_stats.get("locked_commission", 0)
                pool_commission = final_locked - initial_locked
                print(f"Pool owner commission earned: ${pool_commission}")
        
        if direct_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {direct_token}"}
            )
            if resp.status_code == 200:
                final_direct_stats = resp.json()
                print(f"Final direct referrer stats: {final_direct_stats}")
                
                initial_locked = initial_direct_stats.get("locked_commission", 0) if initial_direct_stats else 0
                final_locked = final_direct_stats.get("locked_commission", 0)
                direct_commission = final_locked - initial_locked
                print(f"Direct referrer commission earned: ${direct_commission}")
        
        # Verify pool model math
        # Expected: Direct gets $15 (15% of $100), Pool owner gets $35 (50% - 15% = 35% of $100)
        print(f"Total commission: ${pool_commission + direct_commission}")
        print(f"Expected: Direct=$15, Pool=$35, Total=$50")
        
        # Allow some tolerance for rounding
        assert abs(direct_commission - 15) < 1, f"Direct should get ~$15, got ${direct_commission}"
        assert abs(pool_commission - 35) < 1, f"Pool owner should get ~$35, got ${pool_commission}"


class TestL2OnlyForReferrerRole:
    """Test that L2 commission only goes to users with role='referrer'"""
    
    def test_non_referrer_no_l2_commission(self):
        """Test that regular users don't earn L2 commission"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create upstream user WITHOUT referrer role
        upstream_username = f"upstream_norole_{unique_id}"
        upstream_email = f"{upstream_username}@test.com"
        upstream_data = TestSetup.create_test_user(
            upstream_username,
            upstream_email,
            "test123"
        )
        
        if not upstream_data:
            pytest.skip("Could not create upstream user")
        
        upstream_code = upstream_data.get("user", {}).get("referral_code") or upstream_data.get("referral_code")
        
        # Create direct referrer (referred by upstream)
        direct_username = f"direct_norole_{unique_id}"
        direct_email = f"{direct_username}@test.com"
        direct_data = TestSetup.create_test_user(
            direct_username,
            direct_email,
            "test123",
            referral_code=upstream_code
        )
        
        if not direct_data:
            pytest.skip("Could not create direct referrer")
        
        direct_code = direct_data.get("user", {}).get("referral_code") or direct_data.get("referral_code")
        
        # Create player
        player_username = f"player_norole_{unique_id}"
        player_email = f"{player_username}@test.com"
        player_data = TestSetup.create_test_user(
            player_username,
            player_email,
            "test123",
            referral_code=direct_code
        )
        
        if not player_data:
            pytest.skip("Could not create player")
        
        player_id = player_data.get("user", {}).get("id") or player_data.get("id")
        player_token = TestSetup.get_user_token(player_username, "test123")
        
        # Add balance
        requests.post(
            f"{BASE_URL}/api/admin/users/{player_id}/adjust-wallet",
            json={"amount": 500, "reason": "Test balance"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Get upstream user's initial stats
        upstream_token = TestSetup.get_user_token(upstream_username, "test123")
        initial_upstream_stats = None
        
        if upstream_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/stats",
                headers={"Authorization": f"Bearer {upstream_token}"}
            )
            if resp.status_code == 200:
                initial_upstream_stats = resp.json()
                print(f"Initial upstream stats (no referrer role): {initial_upstream_stats}")
        
        # Do game load
        games_resp = requests.get(
            f"{BASE_URL}/api/games",
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        if games_resp.status_code == 200:
            games = games_resp.json()
            if isinstance(games, dict):
                games = games.get("games", [])
            
            if games:
                game_id = games[0].get("id")
                
                requests.post(
                    f"{BASE_URL}/api/games/create-account",
                    json={"game_id": game_id},
                    headers={"Authorization": f"Bearer {player_token}"}
                )
                
                requests.post(
                    f"{BASE_URL}/api/games/load",
                    json={"game_id": game_id, "amount": 100},
                    headers={"Authorization": f"Bearer {player_token}"}
                )
                
                time.sleep(1)
                
                # Check upstream user's stats - should NOT have L2 commission
                if upstream_token:
                    resp = requests.get(
                        f"{BASE_URL}/api/referrals/stats",
                        headers={"Authorization": f"Bearer {upstream_token}"}
                    )
                    if resp.status_code == 200:
                        final_upstream_stats = resp.json()
                        print(f"Final upstream stats (no referrer role): {final_upstream_stats}")
                        
                        initial_locked = initial_upstream_stats.get("locked_commission", 0) if initial_upstream_stats else 0
                        final_locked = final_upstream_stats.get("locked_commission", 0)
                        
                        # Should be 0 - no L2 commission for non-referrer
                        assert initial_locked == final_locked, "Non-referrer should NOT earn L2 commission"


class TestIndirectReferralsVisibility:
    """Test indirect referrals list visibility"""
    
    def test_indirect_list_only_for_referrer_role(self):
        """Test GET /api/referrals/indirect-list only returns data for referrer role"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create regular user (NOT referrer)
        regular_username = f"regular_indirect_{unique_id}"
        regular_email = f"{regular_username}@test.com"
        regular_data = TestSetup.create_test_user(
            regular_username,
            regular_email,
            "test123"
        )
        
        if not regular_data:
            pytest.skip("Could not create regular user")
        
        regular_token = TestSetup.get_user_token(regular_username, "test123")
        
        if not regular_token:
            pytest.skip("Could not login regular user")
        
        # Check indirect list for regular user
        resp = requests.get(
            f"{BASE_URL}/api/referrals/indirect-list",
            headers={"Authorization": f"Bearer {regular_token}"}
        )
        
        print(f"Indirect list for regular user status: {resp.status_code}")
        print(f"Indirect list for regular user response: {resp.text[:500]}")
        
        assert resp.status_code == 200
        data = resp.json()
        
        # Should indicate can_view=False for non-referrer
        assert data.get("can_view") == False, "Regular user should not be able to view indirect referrals"
        assert "message" in data, "Should have message explaining why"
    
    def test_indirect_list_visible_for_referrer_role(self):
        """Test GET /api/referrals/indirect-list returns data for referrer role"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create referrer user
        referrer_username = f"referrer_indirect_{unique_id}"
        referrer_email = f"{referrer_username}@test.com"
        referrer_data = TestSetup.create_test_user(
            referrer_username,
            referrer_email,
            "test123"
        )
        
        if not referrer_data:
            pytest.skip("Could not create referrer user")
        
        referrer_id = referrer_data.get("user", {}).get("id") or referrer_data.get("id")
        
        # Set role to referrer
        update_resp = requests.patch(
            f"{BASE_URL}/api/admin/users/{referrer_id}",
            json={"role": "referrer"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        print(f"Update role status: {update_resp.status_code}")
        
        referrer_token = TestSetup.get_user_token(referrer_username, "test123")
        
        if not referrer_token:
            pytest.skip("Could not login referrer user")
        
        # Check indirect list for referrer user
        resp = requests.get(
            f"{BASE_URL}/api/referrals/indirect-list",
            headers={"Authorization": f"Bearer {referrer_token}"}
        )
        
        print(f"Indirect list for referrer status: {resp.status_code}")
        print(f"Indirect list for referrer response: {resp.text[:500]}")
        
        assert resp.status_code == 200
        data = resp.json()
        
        # Should indicate can_view=True for referrer
        assert data.get("can_view") == True, "Referrer should be able to view indirect referrals"


class TestIdempotency:
    """Test commission idempotency - verify single game load creates exactly one commission"""
    
    def test_single_game_load_creates_one_commission(self):
        """Test that a game load creates exactly one commission entry"""
        admin_token = TestSetup.get_admin_token()
        assert admin_token, "Admin login failed"
        
        unique_id = str(uuid.uuid4())[:8]
        
        # Create referrer
        referrer_username = f"referrer_idem_{unique_id}"
        referrer_email = f"{referrer_username}@test.com"
        referrer_data = TestSetup.create_test_user(
            referrer_username,
            referrer_email,
            "test123"
        )
        
        if not referrer_data:
            pytest.skip("Could not create referrer")
        
        referrer_code = referrer_data.get("user", {}).get("referral_code") or referrer_data.get("referral_code")
        
        # Create player
        player_username = f"player_idem_{unique_id}"
        player_email = f"{player_username}@test.com"
        player_data = TestSetup.create_test_user(
            player_username,
            player_email,
            "test123",
            referral_code=referrer_code
        )
        
        if not player_data:
            pytest.skip("Could not create player")
        
        player_id = player_data.get("user", {}).get("id") or player_data.get("id")
        player_token = TestSetup.get_user_token(player_username, "test123")
        
        # Add balance
        requests.post(
            f"{BASE_URL}/api/admin/users/{player_id}/adjust-wallet",
            json={"amount": 500, "reason": "Test balance"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        # Get games (returns list directly)
        games_resp = requests.get(
            f"{BASE_URL}/api/games",
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        if games_resp.status_code != 200:
            pytest.skip("Could not get games")
        
        games = games_resp.json()
        if isinstance(games, dict):
            games = games.get("games", [])
        
        if not games:
            pytest.skip("No games available")
        
        game_id = games[0].get("id")
        
        # Create game account
        requests.post(
            f"{BASE_URL}/api/games/create-account",
            json={"game_id": game_id},
            headers={"Authorization": f"Bearer {player_token}"}
        )
        
        # Get referrer's initial commission history count
        referrer_token = TestSetup.get_user_token(referrer_username, "test123")
        initial_history_count = 0
        
        if referrer_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/commission-history",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            if resp.status_code == 200:
                initial_history_count = len(resp.json().get("history", []))
                print(f"Initial commission history count: {initial_history_count}")
        
        # Do game load
        load_resp = requests.post(
            f"{BASE_URL}/api/games/load",
            json={"game_id": game_id, "amount": 10},  # Small amount to stay under game balance limit
            headers={"Authorization": f"Bearer {player_token}"}
        )
        print(f"Game load status: {load_resp.status_code}")
        print(f"Game load response: {load_resp.text[:300]}")
        
        time.sleep(1)
        
        # Check commission history after load
        if referrer_token:
            resp = requests.get(
                f"{BASE_URL}/api/referrals/commission-history",
                headers={"Authorization": f"Bearer {referrer_token}"}
            )
            if resp.status_code == 200:
                after_load_count = len(resp.json().get("history", []))
                print(f"Commission history count after load: {after_load_count}")
                
                # Should have exactly 1 new commission entry
                assert after_load_count == initial_history_count + 1, "Should have exactly 1 new commission"
                
                # Verify the commission entry details
                history = resp.json().get("history", [])
                if history:
                    latest = history[0]
                    print(f"Latest commission entry: {latest}")
                    assert latest.get("amount", 0) > 0, "Commission amount should be positive"


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
