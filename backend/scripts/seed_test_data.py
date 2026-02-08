"""
Seed Test Data Script for Admin UI Testing
Creates deterministic test data for QA verification

Run: python -m scripts.seed_test_data
"""
import asyncio
import os
import sys
import uuid
import hashlib
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
load_dotenv()

# Add parent directory to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from motor.motor_asyncio import AsyncIOMotorClient

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "mvp_db")


def hash_password(password: str) -> str:
    import bcrypt
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def make_id():
    return str(uuid.uuid4())


async def seed_database():
    """Seed all test data"""
    print("🌱 Starting seed...")
    
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    
    now = datetime.now(timezone.utc).isoformat()
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    
    # ============================================
    # 1. Admin Users (in users collection with role=admin)
    # ============================================
    print("Creating admin users...")
    admin_id = make_id()
    operator_id = make_id()
    
    # Admin users go in `users` collection with role="admin"
    admin_users = [
        {
            "id": admin_id,
            "username": "admin",
            "password_hash": hash_password("admin123"),  # Uses bcrypt
            "email": "admin@test.com",
            "role": "admin",
            "referral_code": "ADMIN001",
            "referred_by": None,
            "referral_count": 0,
            "tier": "Diamond",
            "permissions": ["*"],  # All permissions
            "disabled": False,
            "created_at": now,
            "test": True
        },
        {
            "id": operator_id,
            "username": "operator",
            "password_hash": hash_password("operator123"),
            "email": "operator@test.com",
            "role": "moderator",  # Staff role
            "referral_code": "OPER001",
            "referred_by": None,
            "referral_count": 0,
            "tier": "Starter",
            "permissions": ["deposits.view", "deposits.approve", "withdrawals.view", "withdrawals.approve"],
            "disabled": False,
            "created_at": now,
            "test": True
        }
    ]
    
    for admin in admin_users:
        await db.users.update_one({"username": admin["username"]}, {"$set": admin}, upsert=True)
    
    # Create wallets for admins too
    for admin in admin_users:
        await db.wallets.update_one(
            {"user_id": admin["id"]},
            {"$set": {"user_id": admin["id"], "balance": 0, "play_credits": 0, "pending": 0, "locked_commission": 0, "created_at": now, "test": True}},
            upsert=True
        )
    
    # ============================================
    # 2. Users in Referral Chain A → B → C
    # ============================================
    print("Creating referral chain users A → B → C...")
    
    user_a_id = make_id()
    user_b_id = make_id()
    user_c_id = make_id()
    
    users = [
        {
            "id": user_a_id,
            "username": "user_a_referrer",
            "email": "user_a@test.com",
            "phone": "+1111111111",
            "password_hash": hash_password("test123"),
            "referral_code": "USERA001",
            "referred_by": None,
            "referral_count": 1,  # User B
            "tier": "Silver",
            "role": "user",
            "created_at": (datetime.now(timezone.utc) - timedelta(days=30)).isoformat(),
            "disabled": False,
            "test": True
        },
        {
            "id": user_b_id,
            "username": "user_b_middleman",
            "email": "user_b@test.com",
            "phone": "+2222222222",
            "password_hash": hash_password("test123"),
            "referral_code": "USERB001",
            "referred_by": user_a_id,
            "referrer_code": "USERA001",
            "referral_count": 1,  # User C
            "tier": "Bronze",
            "role": "user",
            "created_at": (datetime.now(timezone.utc) - timedelta(days=15)).isoformat(),
            "disabled": False,
            "test": True
        },
        {
            "id": user_c_id,
            "username": "user_c_bottom",
            "email": "user_c@test.com",
            "phone": "+3333333333",
            "password_hash": hash_password("test123"),
            "referral_code": "USERC001",
            "referred_by": user_b_id,
            "referrer_code": "USERB001",
            "referral_count": 0,
            "tier": "Starter",
            "role": "user",
            "created_at": (datetime.now(timezone.utc) - timedelta(days=5)).isoformat(),
            "disabled": False,
            "test": True
        },
        # Extra blocked user for testing
        {
            "id": make_id(),
            "username": "blocked_user",
            "email": "blocked@test.com",
            "phone": "+4444444444",
            "password_hash": hash_password("test123"),
            "referral_code": "BLOCKED01",
            "referred_by": None,
            "referral_count": 0,
            "tier": "Starter",
            "role": "user",
            "created_at": yesterday,
            "disabled": True,
            "test": True
        }
    ]
    
    for user in users:
        await db.users.update_one({"id": user["id"]}, {"$set": user}, upsert=True)
    
    # ============================================
    # 3. Wallets for users
    # ============================================
    print("Creating user wallets...")
    
    wallets = [
        {
            "user_id": user_a_id,
            "balance": 150.00,
            "play_credits": 25.00,
            "pending": 0,
            "locked_commission": 15.00,  # Has locked commissions to unlock
            "created_at": users[0]["created_at"],
            "test": True
        },
        {
            "user_id": user_b_id,
            "balance": 75.00,
            "play_credits": 10.00,
            "pending": 20.00,
            "locked_commission": 5.00,
            "created_at": users[1]["created_at"],
            "test": True
        },
        {
            "user_id": user_c_id,
            "balance": 30.00,
            "play_credits": 5.00,
            "pending": 0,
            "locked_commission": 0,
            "created_at": users[2]["created_at"],
            "test": True
        }
    ]
    
    for wallet in wallets:
        await db.wallets.update_one({"user_id": wallet["user_id"]}, {"$set": wallet}, upsert=True)
    
    # ============================================
    # 4. Referral Tiers Configuration
    # ============================================
    print("Creating referral tier configuration...")
    
    referral_tiers = [
        {"tier": "Starter", "min_referrals": 0, "commission_percent": 5, "unlocks_2layer": False, "l2_percent": 0},
        {"tier": "Bronze", "min_referrals": 3, "commission_percent": 7, "unlocks_2layer": False, "l2_percent": 0},
        {"tier": "Silver", "min_referrals": 10, "commission_percent": 10, "unlocks_2layer": True, "l2_percent": 3},
        {"tier": "Gold", "min_referrals": 25, "commission_percent": 12, "unlocks_2layer": True, "l2_percent": 4},
        {"tier": "Platinum", "min_referrals": 50, "commission_percent": 15, "unlocks_2layer": True, "l2_percent": 5},
        {"tier": "Diamond", "min_referrals": 100, "commission_percent": 20, "unlocks_2layer": True, "l2_percent": 7},
    ]
    
    await db.settings.update_one(
        {"key": "referral_tiers"},
        {"$set": {"key": "referral_tiers", "tiers": referral_tiers, "updated_at": now}},
        upsert=True
    )
    
    # ============================================
    # 5. Payment Methods
    # ============================================
    print("Creating payment methods...")
    
    payment_methods = [
        {
            "id": make_id(),
            "name": "Zelle",
            "type": "bank_transfer",
            "is_enabled": True,
            "fee_percent": 2.5,
            "fee_fixed": 1.00,
            "min_amount": 10.00,
            "max_amount": 1000.00,
            "bonus_percent": 5.0,  # 5% wallet deposit bonus
            "instructions": "Send to zelle@test.com",
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "name": "CashApp",
            "type": "mobile_payment",
            "is_enabled": True,
            "fee_percent": 2.0,
            "fee_fixed": 0.50,
            "min_amount": 5.00,
            "max_amount": 500.00,
            "bonus_percent": 3.0,
            "instructions": "Send to $TestCashApp",
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "name": "Bitcoin",
            "type": "crypto",
            "is_enabled": False,  # Disabled for testing
            "fee_percent": 1.0,
            "fee_fixed": 0,
            "min_amount": 20.00,
            "max_amount": 5000.00,
            "bonus_percent": 0,
            "instructions": "Send to wallet address",
            "created_at": now,
            "test": True
        }
    ]
    
    for method in payment_methods:
        await db.payment_methods.update_one({"name": method["name"]}, {"$set": method}, upsert=True)
    
    # ============================================
    # 6. Pending Deposit Request
    # ============================================
    print("Creating pending deposit request...")
    
    pending_deposit_id = make_id()
    deposit_requests = [
        {
            "id": pending_deposit_id,
            "user_id": user_c_id,
            "type": "deposit",
            "amount": 50.00,
            "payment_method_id": payment_methods[0]["id"],
            "payment_method_name": "Zelle",
            "status": "pending",
            "telegram_message_id": None,
            "telegram_status": "pending",
            "proof_url": None,
            "has_proof": False,
            "created_at": now,
            "test": True
        },
        # Approved deposit for history
        {
            "id": make_id(),
            "user_id": user_a_id,
            "type": "deposit",
            "amount": 100.00,
            "payment_method_id": payment_methods[0]["id"],
            "payment_method_name": "Zelle",
            "status": "approved",
            "bonus_amount": 5.00,  # 5% bonus
            "telegram_message_id": "12345",
            "telegram_status": "sent",
            "approved_at": yesterday,
            "approved_by": admin_id,
            "created_at": yesterday,
            "test": True
        }
    ]
    
    for req in deposit_requests:
        await db.payment_requests.update_one({"id": req["id"]}, {"$set": req}, upsert=True)
    
    # ============================================
    # 7. Pending Withdrawal Request
    # ============================================
    print("Creating pending withdrawal request...")
    
    pending_withdrawal_id = make_id()
    withdrawal_requests = [
        {
            "id": pending_withdrawal_id,
            "user_id": user_a_id,
            "type": "withdrawal",
            "amount": 75.00,
            "payment_method_id": payment_methods[1]["id"],
            "payment_method_name": "CashApp",
            "status": "pending",
            "fee": 0,  # Fee applied on set-paid
            "voided_amount": 0,
            "payout_details": {"cashapp_tag": "$UserATest"},
            "telegram_message_id": None,
            "telegram_status": "pending",
            "created_at": now,
            "test": True
        },
        # Approved withdrawal (ready for set-paid)
        {
            "id": make_id(),
            "user_id": user_b_id,
            "type": "withdrawal",
            "amount": 30.00,
            "payment_method_id": payment_methods[0]["id"],
            "payment_method_name": "Zelle",
            "status": "approved",
            "fee": 0,
            "voided_amount": 0,
            "payout_details": {"email": "user_b@test.com"},
            "telegram_message_id": "67890",
            "telegram_status": "sent",
            "approved_at": yesterday,
            "approved_by": admin_id,
            "created_at": yesterday,
            "test": True
        }
    ]
    
    for req in withdrawal_requests:
        await db.payment_requests.update_one({"id": req["id"]}, {"$set": req}, upsert=True)
    
    # ============================================
    # 8. Game Providers (7 providers as specified)
    # ============================================
    print("Creating game providers...")
    
    provider_id = make_id()
    automation_base = os.environ.get("AUTOMATION_BASE_URL", "https://automation.joycegames.vip")
    automation_token = os.environ.get("AUTOMATION_TOKEN", "<YOUR_AUTOMATION_TOKEN>")
    
    providers = [
        {
            "id": provider_id,
            "code": "fire_kirin",
            "name": "Fire Kirin",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "orion_stars",
            "name": "Orion Stars",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "milky_way",
            "name": "Milky Way",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "panda_master",
            "name": "Panda Master",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "ultra_panda",
            "name": "Ultra Panda",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "game_vault",
            "name": "Game Vault",
            "is_enabled": True,
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "vblink",
            "name": "VBLink",
            "is_enabled": False,  # One disabled for testing
            "adapter_type": "automation_api",
            "api_base_url": automation_base,
            "api_token": automation_token,
            "multiplier_min": 3,
            "multiplier_max": 10,
            "balance_block_threshold": 5,
            "created_at": now,
            "test": True
        }
    ]
    
    for provider in providers:
        await db.game_providers.update_one({"code": provider["code"]}, {"$set": provider}, upsert=True)
    
    # ============================================
    # 9. Games (linked to first provider - Fire Kirin)
    # ============================================
    print("Creating games...")
    
    game_ids = [make_id() for _ in range(3)]
    games = [
        {
            "id": game_ids[0],
            "code": "fire_kirin_game",
            "name": "Fire Kirin",
            "provider_id": provider_id,
            "provider_code": "fire_kirin",
            "is_enabled": True,
            "bonus_percent": 10,
            "image_url": "/images/games/fire_kirin.png",
            "created_at": now,
            "test": True
        },
        {
            "id": game_ids[1],
            "code": "orion_stars_game",
            "name": "Orion Stars",
            "provider_id": provider_id,
            "provider_code": "fire_kirin",
            "is_enabled": True,
            "bonus_percent": 15,
            "image_url": "/images/games/orion_stars.png",
            "created_at": now,
            "test": True
        },
        {
            "id": game_ids[2],
            "code": "milky_way_game",
            "name": "Milky Way",
            "provider_id": provider_id,
            "provider_code": "fire_kirin",
            "is_enabled": False,
            "bonus_percent": 5,
            "image_url": "/images/games/milky_way.png",
            "created_at": now,
            "test": True
        }
    ]
    
    for game in games:
        await db.games.update_one({"code": game["code"]}, {"$set": game}, upsert=True)
    
    # ============================================
    # 10. User Game Accounts
    # ============================================
    print("Creating user game accounts...")
    
    user_game_accounts = [
        {
            "user_id": user_a_id,
            "game_id": game_ids[0],
            "game_code": "fire_kirin",
            "game_username": "UserA_FK",
            "game_password": "testpass123",
            "provider_balance": 2.50,  # Under threshold
            "created_at": now,
            "test": True
        },
        {
            "user_id": user_b_id,
            "game_id": game_ids[0],
            "game_code": "fire_kirin",
            "game_username": "UserB_FK",
            "game_password": "testpass456",
            "provider_balance": 8.00,  # Over threshold (> 5) - should block
            "created_at": now,
            "test": True
        },
        {
            "user_id": user_c_id,
            "game_id": game_ids[1],
            "game_code": "orion_stars",
            "game_username": "UserC_OS",
            "game_password": "testpass789",
            "provider_balance": 0,
            "created_at": now,
            "test": True
        }
    ]
    
    for account in user_game_accounts:
        await db.user_game_accounts.update_one(
            {"user_id": account["user_id"], "game_id": account["game_id"]},
            {"$set": account},
            upsert=True
        )
    
    # ============================================
    # 11. Webhook Game Orders (from AI/Chatwoot)
    # ============================================
    print("Creating webhook game orders...")
    
    # Created order (webhook origin - no wallet touch)
    webhook_order_created_id = make_id()
    # Blocked order (balance > 5)
    webhook_order_blocked_id = make_id()
    
    game_orders = [
        {
            "id": webhook_order_created_id,
            "user_id": user_a_id,
            "game_id": game_ids[0],
            "game_code": "fire_kirin",
            "type": "game_load",
            "amount": 25.00,
            "bonus_amount": 2.50,  # 10% bonus
            "multiplier_applied": 3,  # Multiplier for game load
            "status": "created",
            "source": "webhook",  # From webhook/AI - never touches wallet
            "source_type": "chatwoot",
            "provider_response": None,
            "created_at": now,
            "test": True
        },
        {
            "id": webhook_order_blocked_id,
            "user_id": user_b_id,
            "game_id": game_ids[0],
            "game_code": "fire_kirin",
            "type": "game_load",
            "amount": 50.00,
            "bonus_amount": 0,
            "multiplier_applied": 0,
            "status": "blocked",
            "block_reason": "game_balance_exceeds_threshold",  # Balance > 5
            "source": "webhook",
            "source_type": "ai_bot",
            "provider_balance_at_block": 8.00,
            "provider_response": None,
            "created_at": now,
            "test": True
        },
        # Successful order from direct user action
        {
            "id": make_id(),
            "user_id": user_c_id,
            "game_id": game_ids[1],
            "game_code": "orion_stars",
            "type": "game_load",
            "amount": 20.00,
            "bonus_amount": 3.00,  # 15% bonus
            "multiplier_applied": 3,
            "status": "completed",
            "source": "direct",  # Direct user action
            "wallet_deducted": True,
            "provider_response": {"success": True, "balance": 23.00},
            "created_at": yesterday,
            "test": True
        }
    ]
    
    for order in game_orders:
        await db.game_orders.update_one({"id": order["id"]}, {"$set": order}, upsert=True)
    
    # ============================================
    # 12. Transactions
    # ============================================
    print("Creating transaction records...")
    
    transactions = [
        # Deposit transaction
        {
            "id": make_id(),
            "user_id": user_a_id,
            "type": "deposit",
            "amount": 100.00,
            "description": "Wallet deposit via Zelle",
            "reference_id": deposit_requests[1]["id"],
            "status": "completed",
            "created_at": yesterday,
            "test": True
        },
        # Deposit bonus
        {
            "id": make_id(),
            "user_id": user_a_id,
            "type": "deposit_bonus",
            "amount": 5.00,
            "description": "5% deposit bonus",
            "reference_id": deposit_requests[1]["id"],
            "status": "completed",
            "created_at": yesterday,
            "test": True
        },
        # Game load (from wallet)
        {
            "id": make_id(),
            "user_id": user_c_id,
            "type": "game_load",
            "amount": -20.00,
            "wallet_amount": -20.00,
            "bonus_amount": 3.00,
            "game_code": "orion_stars",
            "description": "Game load to Orion Stars",
            "status": "completed",
            "created_at": yesterday,
            "test": True
        },
        # Referral commission (L1)
        {
            "id": make_id(),
            "user_id": user_b_id,
            "type": "referral_commission",
            "amount": 2.00,
            "description": "L1 referral commission from user_c",
            "source_user_id": user_c_id,
            "commission_level": 1,
            "commission_percent": 7,  # Bronze tier
            "status": "completed",
            "created_at": yesterday,
            "test": True
        },
        # Referral commission (L2)
        {
            "id": make_id(),
            "user_id": user_a_id,
            "type": "referral_commission",
            "amount": 0.60,
            "description": "L2 referral commission from user_c via user_b",
            "source_user_id": user_c_id,
            "via_user_id": user_b_id,
            "commission_level": 2,
            "commission_percent": 3,  # Silver tier L2
            "status": "completed",
            "created_at": yesterday,
            "test": True
        },
        # Webhook order (no wallet change - record only)
        {
            "id": make_id(),
            "user_id": user_a_id,
            "type": "webhook_order",
            "amount": 0,  # No wallet change
            "game_order_amount": 25.00,
            "description": "Webhook game order created (no wallet impact)",
            "reference_id": webhook_order_created_id,
            "source": "webhook",
            "status": "completed",
            "created_at": now,
            "test": True
        },
        # Blocked order transaction
        {
            "id": make_id(),
            "user_id": user_b_id,
            "type": "webhook_order_blocked",
            "amount": 0,
            "requested_amount": 50.00,
            "description": "Game load blocked: balance > 5",
            "reference_id": webhook_order_blocked_id,
            "block_reason": "game_balance_exceeds_threshold",
            "source": "webhook",
            "status": "failed",
            "created_at": now,
            "test": True
        }
    ]
    
    for tx in transactions:
        await db.transactions.insert_one(tx)
    
    # ============================================
    # 13. Promotions
    # ============================================
    print("Creating promotions...")
    
    promotions = [
        {
            "id": make_id(),
            "code": "WELCOME50",
            "name": "Welcome Bonus 50%",
            "type": "deposit_bonus",
            "value": 50,
            "value_type": "percent",
            "max_uses": 100,
            "uses": 5,
            "is_active": True,
            "start_date": yesterday,
            "end_date": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
            "created_at": yesterday,
            "test": True
        },
        {
            "id": make_id(),
            "code": "GAMELOAD20",
            "name": "Game Load 20%",
            "type": "game_bonus",
            "value": 20,
            "value_type": "percent",
            "max_uses": 50,
            "uses": 0,
            "is_active": True,
            "start_date": now,
            "end_date": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
            "created_at": now,
            "test": True
        }
    ]
    
    for promo in promotions:
        await db.promotions.update_one({"code": promo["code"]}, {"$set": promo}, upsert=True)
    
    # ============================================
    # 14. Achievements
    # ============================================
    print("Creating achievements...")
    
    achievements = [
        {
            "id": make_id(),
            "code": "first_deposit",
            "name": "First Deposit",
            "description": "Complete your first deposit",
            "type": "milestone",
            "reward_type": "bonus",
            "reward_value": 10.00,
            "icon": "💰",
            "is_active": True,
            "created_at": now,
            "test": True
        },
        {
            "id": make_id(),
            "code": "referral_master",
            "name": "Referral Master",
            "description": "Refer 10 friends",
            "type": "referral",
            "reward_type": "tier_upgrade",
            "reward_value": 0,
            "required_count": 10,
            "icon": "👥",
            "is_active": True,
            "created_at": now,
            "test": True
        }
    ]
    
    for ach in achievements:
        await db.achievements.update_one({"code": ach["code"]}, {"$set": ach}, upsert=True)
    
    # ============================================
    # 15. Audit Logs
    # ============================================
    print("Creating audit log entries...")
    
    audit_logs = [
        {
            "id": make_id(),
            "admin_id": admin_id,
            "admin_username": "admin",
            "action": "deposit_approved",
            "target_type": "payment_request",
            "target_id": deposit_requests[1]["id"],
            "before": {"status": "pending"},
            "after": {"status": "approved"},
            "metadata": {"amount": 100.00},
            "ip_address": "127.0.0.1",
            "user_agent": "TestAgent/1.0",
            "created_at": yesterday,
            "test": True
        },
        {
            "id": make_id(),
            "admin_id": admin_id,
            "admin_username": "admin",
            "action": "withdrawal_approved",
            "target_type": "payment_request",
            "target_id": withdrawal_requests[1]["id"],
            "before": {"status": "pending"},
            "after": {"status": "approved"},
            "metadata": {"amount": 30.00},
            "ip_address": "127.0.0.1",
            "user_agent": "TestAgent/1.0",
            "created_at": yesterday,
            "test": True
        },
        {
            "id": make_id(),
            "admin_id": admin_id,
            "admin_username": "admin",
            "action": "user_created",
            "target_type": "user",
            "target_id": user_c_id,
            "before": None,
            "after": {"username": "user_c_bottom"},
            "metadata": {},
            "ip_address": "127.0.0.1",
            "user_agent": "TestAgent/1.0",
            "created_at": users[2]["created_at"],
            "test": True
        }
    ]
    
    for log in audit_logs:
        await db.audit_logs.insert_one(log)
    
    # ============================================
    # 16. Wallet Rules
    # ============================================
    print("Creating wallet rules...")
    
    wallet_rules = {
        "key": "wallet_rules",
        "min_deposit": 5.00,
        "max_deposit": 5000.00,
        "min_withdrawal": 10.00,
        "max_withdrawal": 1000.00,
        "withdrawal_fee_percent": 3.0,
        "withdrawal_fee_fixed": 2.00,
        "game_load_min": 5.00,
        "game_load_max": 500.00,
        "balance_block_threshold": 5.00,  # Block if game balance > 5
        "multiplier_min": 3,  # 3x for game withdrawal
        "multiplier_max": 10, # 10x max
        "updated_at": now,
        "test": True
    }
    
    await db.settings.update_one({"key": "wallet_rules"}, {"$set": wallet_rules}, upsert=True)
    
    # ============================================
    # 17. Integration Settings
    # ============================================
    print("Creating integration settings...")
    
    integrations = [
        {
            "key": "telegram",
            "name": "Telegram Bot",
            "is_enabled": True,
            "config": {
                "bot_token": os.environ.get("TELEGRAM_BOT_TOKEN", ""),
                "approval_chat_id": os.environ.get("TELEGRAM_APPROVAL_CHAT_ID", ""),
            },
            "status": "configured",
            "last_test": now,
            "test": True
        },
        {
            "key": "game_automation",
            "name": "Game Automation API",
            "is_enabled": True,
            "config": {
                "base_url": os.environ.get("AUTOMATION_BASE_URL", ""),
                "token": os.environ.get("AUTOMATION_TOKEN", ""),
            },
            "status": "configured",
            "last_test": now,
            "test": True
        }
    ]
    
    for integration in integrations:
        await db.settings.update_one(
            {"key": f"integration_{integration['key']}"},
            {"$set": {**integration, "key": f"integration_{integration['key']}"}},
            upsert=True
        )
    
    # ============================================
    # 18. Notifications
    # ============================================
    print("Creating notifications...")
    
    notifications = [
        {
            "id": make_id(),
            "user_id": user_a_id,
            "title": "Deposit Approved",
            "message": "Your deposit of $100 has been approved",
            "type": "deposit",
            "is_read": False,
            "created_at": yesterday,
            "test": True
        },
        {
            "id": make_id(),
            "user_id": user_b_id,
            "title": "Referral Bonus",
            "message": "You earned $2.00 from a referral",
            "type": "referral",
            "is_read": True,
            "created_at": yesterday,
            "test": True
        }
    ]
    
    for notif in notifications:
        await db.notifications.insert_one(notif)
    
    # ============================================
    # Summary
    # ============================================
    print("\n✅ Seed complete!")
    print("=" * 50)
    print("Test Credentials:")
    print("  Admin: admin / admin123")
    print("  Operator: operator / operator123")
    print("  User A: user_a@test.com / test123")
    print("  User B: user_b@test.com / test123")
    print("  User C: user_c@test.com / test123")
    print("=" * 50)
    print("Test Data Created:")
    print(f"  - {len(admin_users)} admin users")
    print(f"  - {len(users)} users in referral chain (A→B→C)")
    print(f"  - {len(wallets)} wallets")
    print(f"  - {len(payment_methods)} payment methods")
    print(f"  - {len(deposit_requests)} deposit requests (1 pending)")
    print(f"  - {len(withdrawal_requests)} withdrawal requests (1 pending)")
    print(f"  - {len(providers)} game providers")
    print(f"  - {len(games)} games")
    print(f"  - {len(game_orders)} game orders (1 webhook created, 1 blocked)")
    print(f"  - {len(transactions)} transactions")
    print(f"  - {len(promotions)} promotions")
    print(f"  - {len(achievements)} achievements")
    print(f"  - {len(audit_logs)} audit logs")
    print("=" * 50)
    
    client.close()


if __name__ == "__main__":
    asyncio.run(seed_database())
