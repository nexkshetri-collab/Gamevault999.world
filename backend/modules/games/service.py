"""
Games Service - Game Account Operations
Connects to provider automation API for real game operations.
"""
import os
import uuid
import httpx
import logging
from datetime import datetime, timezone
from typing import Optional, Tuple, List

logger = logging.getLogger(__name__)

# Games are now fully dynamic - no hardcoded defaults
DEFAULT_GAMES = []
AVAILABLE_GAMES = DEFAULT_GAMES


class GameService:
    _db = None
    _get_rules = None
    _games_cache = None
    _cache_time = None
    
    # These will be loaded from DB
    AUTOMATION_BASE_URL = ""
    AUTOMATION_TOKEN = ""
    
    @classmethod
    async def _get_provider_config(cls, provider_code: str) -> dict:
        """Get provider API configuration from database"""
        if cls._db is None:
            return {}
        
        # First check provider-specific config
        provider = await cls._db.game_providers.find_one({"code": provider_code})
        if provider:
            return {
                "base_url": provider.get("api_base_url", ""),
                "token": provider.get("api_token", ""),
                "use_global": provider.get("use_global_api", True)
            }
        return {}
    
    @classmethod
    async def _get_global_automation_config(cls) -> dict:
        """Get global automation API config from integration_settings"""
        if cls._db is None:
            return {}
        
        # Check integration_settings first (where UI saves to)
        integration = await cls._db.integration_settings.find_one({"key": "game_automation"})
        if integration and integration.get("value"):
            value = integration["value"]
            return {
                "base_url": value.get("base_url", ""),
                "token": value.get("token", ""),
                "create_endpoint": value.get("create_endpoint", "/api/game/create-account/"),
                "load_endpoint": value.get("load_endpoint", "/api/game/recharge/"),
                "redeem_endpoint": value.get("redeem_endpoint", "/api/game/redeem/"),
                "balance_endpoint": value.get("balance_endpoint", "/api/game/get-balance/{game_id}/{user_id}/"),
                "timeout_ms": value.get("timeout_ms", 100000)
            }
        
        # Fallback to settings collection (legacy)
        settings = await cls._db.settings.find_one({"key": "game_automation"})
        if settings:
            return {
                "base_url": settings.get("base_url", ""),
                "token": settings.get("api_token", "")
            }
        
        # Fallback: check first provider's config
        provider = await cls._db.game_providers.find_one({})
        if provider:
            return {
                "base_url": provider.get("api_base_url", ""),
                "token": provider.get("api_token", "")
            }
        return {}
    
    @classmethod
    async def _call_provider_api(cls, provider_code: str, endpoint: str, method: str = "POST", data: dict = None) -> Tuple[bool, dict]:
        """Call the provider's automation API"""
        # Get provider config
        config = await cls._get_provider_config(provider_code)
        
        # Use global API if provider uses it
        if not config.get("base_url") or config.get("use_global", True):
            config = await cls._get_global_automation_config()
        
        base_url = config.get("base_url", "")
        token = config.get("token", "")
        
        if not base_url or not token:
            logger.warning(f"No automation API configured for provider {provider_code}")
            return False, {"error": "Automation API not configured"}
        
        # Token goes in query parameter for this API
        url = f"{base_url.rstrip('/')}{endpoint}?token={token}"
        headers = {"Content-Type": "application/json"}
        
        # Request data without token (token is in URL)
        request_data = data.copy() if data else {}
        
        try:
            timeout_ms = config.get("timeout_ms", 30000)
            async with httpx.AsyncClient(timeout=timeout_ms / 1000) as client:
                if method == "GET":
                    resp = await client.get(url, headers=headers, params=data)
                else:
                    resp = await client.post(url, headers=headers, json=request_data)
                
                logger.info(f"Provider API {method} {endpoint}: {resp.status_code}")
                
                if resp.status_code in [200, 201]:
                    return True, resp.json()
                else:
                    logger.error(f"Provider API error: {resp.status_code} - {resp.text[:200]}")
                    return False, {"error": f"API returned {resp.status_code}", "details": resp.text[:200]}
        except Exception as e:
            logger.error(f"Provider API call failed: {e}")
            return False, {"error": str(e)}
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    def set_rules_fn(cls, fn):
        cls._get_rules = fn
    
    @classmethod
    async def _get_available_games(cls) -> List[dict]:
        """Get games from DB or fallback to defaults. Caches for 5 minutes."""
        from datetime import timedelta
        now = datetime.now(timezone.utc)
        
        # Return cache if valid
        if cls._games_cache and cls._cache_time and (now - cls._cache_time) < timedelta(seconds=0): # disable cache
            return cls._games_cache
        
        # Try DB first - check for both 'enabled' and 'is_enabled' fields (admin uses is_enabled)
        # Query: either is_enabled=True OR enabled=True (and not explicitly disabled)
        db_games = await cls._db.games.find(
            {"$or": [
                {"is_enabled": True},
                {"enabled": True},
                # Include games where neither field is set (default to enabled)
                {"is_enabled": {"$exists": False}, "enabled": {"$exists": False}}
            ]},
            {"_id": 0}
        ).to_list(100)
        
        if db_games:
            cls._games_cache = db_games
        else:
            cls._games_cache = []  # No fallback to hardcoded - games come only from DB
        
        cls._cache_time = now
        return cls._games_cache
    
    @classmethod
    async def get_games_list(cls, user_id: str) -> List[dict]:
        """Get list of available games with user's account status"""
        games = []
        available_games = await cls._get_available_games()
        
        for game in available_games:
            game_copy = game.copy()
            
            # Check if user has account for this game
            account = await cls._db.game_accounts.find_one(
                {"user_id": user_id, "game_id": game["id"]},
                {"_id": 0}
            )
            
            game_copy["has_account"] = account is not None
            game_copy["account"] = account
            games.append(game_copy)
        
        return games
    
    @classmethod
    async def get_user_game_accounts(cls, user_id: str) -> List[dict]:
        """Get all game accounts for user"""
        accounts = await cls._db.game_accounts.find(
            {"user_id": user_id},
            {"_id": 0}
        ).to_list(50)
        return accounts
    
    @classmethod
    async def create_game_account(cls, user_id: str, game_id: str) -> Tuple[Optional[dict], Optional[str]]:
        """Create game account via provider API"""
        # Check if account exists
        existing = await cls._db.game_accounts.find_one(
            {"user_id": user_id, "game_id": game_id}
        )
        if existing:
            return None, "Account already exists for this game"
        
        # Find game info from DB/cache
        available_games = await cls._get_available_games()
        game_info = next((g for g in available_games if g["id"] == game_id), None)
        if not game_info:
            return None, "Game not found"
        
        # Get user info to derive game username from app username
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "username": 1})
        app_username = user.get("username", "") if user else ""
        
        # Generate credentials - use app username prefix for consistency
        account_id = str(uuid.uuid4())[:8]
        if app_username:
            game_username = f"{app_username}_{account_id}"
        else:
            game_username = f"user_{account_id}"
        game_password = str(uuid.uuid4())[:12]
        
        # Get provider info for this game
        provider_code = game_info.get("provider_code") or game_info.get("provider")
        provider_game_id = game_info.get("provider_game_id")
        
        # Call provider API to create account
        provider_account_id = None
        provider_synced = False
        provider_response = None
        provider_error = None
        
        if provider_code:
            # Get configured endpoint for create account
            config = await cls._get_global_automation_config()
            create_endpoint = config.get("create_endpoint", "/api/game/create-account/")
            
            # The API requires:
            # - game_id: one of the enum values (firekirin, orionstars, etc - without underscore)
            # - username_hint: a hint for username generation
            api_game_id = (provider_game_id or provider_code or "").replace("_", "")
            
            success, response = await cls._call_provider_api(
                provider_code,
                create_endpoint,
                "POST",
                {
                    "game_id": api_game_id,
                    "username_hint": game_username
                }
            )
            if success:
                # API returns: username, password, user_id
                provider_account_id = response.get("user_id")
                # Use credentials from API response
                game_username = response.get("username", game_username)
                game_password = response.get("password", game_password)
                provider_synced = True
                provider_response = response
                logger.info(f"Provider account created: {provider_account_id} - username: {game_username}")
            else:
                provider_error = response.get("error", "Unknown error")
                logger.warning(f"Provider API create account failed: {response}")
        
        # Save account
        account = {
            "id": account_id,
            "user_id": user_id,
            "game_id": game_id,
            "game_name": game_info["name"],
            "username": game_username,
            "password": game_password,
            "provider_code": provider_code,
            "provider_game_id": provider_game_id,
            "provider_account_id": provider_account_id,
            "provider_synced": provider_synced,
            "provider_response": provider_response,
            "provider_error": provider_error,
            "last_provider_sync_at": datetime.now(timezone.utc).isoformat() if provider_synced or provider_error else None,
            "balance": 0,
            "first_load_used": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await cls._db.game_accounts.insert_one(account)
        account.pop("_id", None)
        
        return account, None
    
    @classmethod
    async def load_credits(cls, user_id: str, game_id: str, amount: float) -> Tuple[Optional[dict], Optional[str]]:
        """Load credits to game account with full validation"""
        if amount <= 0:
            return None, "Amount must be positive"
        
        # ========================================
        # 1. GET SETTINGS & GAME RULES
        # ========================================
        # SETTINGS PRIORITY ORDER (ISSUE-002 documented):
        # 1. settings.type="game_rules" (canonical for multipliers/redeem)
        # 2. platform_settings (for fees/limits)
        # 3. Hardcoded defaults (last resort)
        # 4. Per-game settings in games collection (overrides for specific games)
        # ========================================
        game_rules = await cls._db.settings.find_one({"type": "game_rules"}, {"_id": 0})
        platform_settings = await cls._db.platform_settings.find_one({}, {"_id": 0})
        
        # Use game_rules first, then platform_settings, then defaults
        min_load = (game_rules.get("min_load") if game_rules else None) or \
                   (platform_settings.get("min_game_load") if platform_settings else None) or 10
        max_load = (game_rules.get("max_load") if game_rules else None) or \
                   (platform_settings.get("max_game_load") if platform_settings else None) or 5000
        load_fee_percent = (platform_settings.get("game_load_fee_percent") if platform_settings else None) or 0
        max_game_balance = (platform_settings.get("max_game_balance") if platform_settings else None) or 5
        
        # Get game-specific rules (may override platform defaults)
        available_games = await cls._get_available_games()
        game_info = next((g for g in available_games if g["id"] == game_id), {})
        
        if not game_info:
            return None, f"Game '{game_id}' not found"
        
        # Game-specific min/max (override platform defaults if set)
        game_min_load = game_info.get("min_load", min_load)
        game_max_load = game_info.get("max_load", max_load)
        
        # ========================================
        # 2. GET/VERIFY GAME ACCOUNT & CHECK BALANCE
        # ========================================
        account = await cls._db.game_accounts.find_one(
            {"user_id": user_id, "game_id": game_id}
        )
        if not account:
            return None, "Game account not found. Please create an account first."
        
        # *** BLOCK IF GAME BALANCE EXCEEDS MAX ***
        current_game_balance = account.get("balance", 0)
        if current_game_balance > max_game_balance:
            return None, f"Cannot load: Game balance (${current_game_balance:.2f}) exceeds maximum (${max_game_balance:.2f}). Please redeem first."
        
        # Check if game/provider is enabled
        if not game_info.get("enabled", True):
            return None, f"Game '{game_info.get('name', game_id)}' is currently disabled"
        
        # ========================================
        # 3. VALIDATE AMOUNT
        # ========================================
        if amount < game_min_load:
            return None, f"Minimum load amount is ${game_min_load}"
        if amount > game_max_load:
            return None, f"Maximum load amount is ${game_max_load}"
        
        # ========================================
        # 4. CHECK WALLET BALANCE
        # ========================================
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})
        cash_balance = wallet.get("balance", 0) if wallet else 0
        bonus_balance = wallet.get("play_credits", 0) if wallet else 0
        
        # Calculate fee first
        fee_amount = amount * (load_fee_percent / 100) if load_fee_percent > 0 else 0
        total_deduct = amount + fee_amount
        
        # Check if user has enough (cash only for game loads)
        if cash_balance < total_deduct:
            return None, f"Insufficient cash balance. Need ${total_deduct:.2f} (${amount} + ${fee_amount:.2f} fee), have ${cash_balance:.2f}"
        
        # ========================================
        # 5. CALCULATE BONUS
        # ========================================
        is_first_load = not account.get("first_load_used", False)
        bonus_percent = game_info.get("first_time_bonus", 100) if is_first_load else game_info.get("regular_bonus", 20)
        bonus_amount = amount * (bonus_percent / 100)
        total_credits = amount + bonus_amount
        
        # ========================================
        # 6. PROCESS LOAD
        # ========================================
        # Deduct from wallet (amount + fee)
        await cls._db.wallets.update_one(
            {"user_id": user_id},
            {"$inc": {"balance": -total_deduct}}
        )
        
        # Add to game account (amount + bonus, NOT fee)
        # Also record last_load_amount for multiplier calculation on redeem
        await cls._db.game_accounts.update_one(
            {"user_id": user_id, "game_id": game_id},
            {
                "$inc": {"balance": total_credits},
                "$set": {
                    "first_load_used": True,
                    "last_load_at": datetime.now(timezone.utc).isoformat(),
                    "last_load_amount": amount  # Track for multiplier validation
                }
            }
        )
        
        # ========================================
        # 7. RECORD TRANSACTIONS
        # ========================================
        txn_id = str(uuid.uuid4())
        
        # Main load transaction
        txn = {
            "id": txn_id,
            "user_id": user_id,
            "type": "game_load",
            "game_id": game_id,
            "game_name": game_info.get("name"),
            "amount": -total_deduct,  # LEDGER: Net wallet impact (negative)
            "gross_amount": amount,
            "fee_amount": fee_amount,
            "fee_percent": load_fee_percent,
            "net_amount": amount,  # What goes to game
            "bonus_amount": bonus_amount,
            "bonus_percent": bonus_percent,
            "total_credits": total_credits,
            "wallet_deducted": total_deduct,
            "is_first_load": is_first_load,
            "status": "completed",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.transactions.insert_one(txn)
        
        # Fee transaction (if applicable)
        if fee_amount > 0:
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": "game_load_fee",
                "game_id": game_id,
                "amount": -fee_amount,
                "description": f"Game load fee ({load_fee_percent}%)",
                "parent_txn_id": txn_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        # ========================================
        # 8. PROCESS REFERRAL COMMISSION
        # Commission is calculated on game load (positive)
        # ========================================
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "referred_by": 1})
        if user and user.get("referred_by"):
            from modules.referrals.service import ReferralService
            ReferralService.set_db(cls._db)
            await ReferralService.process_game_commission(
                client_user_id=user_id,
                amount=amount,  # Net amount loaded (before bonus)
                transaction_type="game_load",
                source_txn_id=txn_id
            )
        
        # ========================================
        # 9. CALL PROVIDER API TO LOAD CREDITS
        # FIX E: Persist provider sync status
        # ========================================
        provider_synced = False
        provider_response = None
        provider_error = None
        provider_code = game_info.get("provider_code") or game_info.get("provider")
        
        if provider_code and account.get("username"):
            success, response = await cls._call_provider_api(
                provider_code,
                "/api/game/load/",
                "POST",
                {
                    "game_id": game_info.get("provider_game_id") or provider_code,
                    "provider": provider_code,
                    "username": account.get("username"),
                    "amount": total_credits  # Load including bonus
                }
            )
            provider_synced = success
            provider_response = response
            provider_error = None if success else response.get("error", "Unknown error")
            
            # PERSIST PROVIDER SYNC STATUS ON GAME ACCOUNT
            await cls._db.game_accounts.update_one(
                {"user_id": user_id, "game_id": game_id},
                {"$set": {
                    "provider_synced": provider_synced,
                    "provider_code": provider_code,
                    "provider_response": provider_response,
                    "provider_error": provider_error,
                    "last_provider_sync_at": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            if success:
                logger.info(f"Provider load successful: {response}")
            else:
                logger.warning(f"Provider load failed (local balance updated): {response}")
        
        return {
            "success": True,
            "amount_loaded": total_credits,
            "wallet_deducted": total_deduct,
            "gross_amount": amount,
            "fee": fee_amount,
            "fee_percent": load_fee_percent,
            "bonus": bonus_amount,
            "bonus_percent": bonus_percent,
            "is_first_load": is_first_load,
            "provider_synced": provider_synced,
            "provider_response": provider_response
        }, None
    
    @classmethod
    async def redeem_credits(cls, user_id: str, game_id: str, amount: float = None) -> Tuple[Optional[dict], Optional[str]]:
        """
        Redeem credits from game account to wallet.
        
        ⚠️ IMPORTANT: Full redemption only - no partial amounts allowed.
        When balance >= 3x of last load, the ENTIRE balance is redeemed.
        
        MULTIPLIER RULES:
        - Min 3x of last load required to redeem
        - Max 10x of last load (balance above 10x is VOIDED)
        - Client cannot choose amount - full balance is redeemed automatically
        """
        
        # ========================================
        # 1. GET SETTINGS (CANONICAL SOURCE: settings.type=game_rules)
        # ========================================
        # IMPORTANT: All game rules (multipliers, redeem fee) are stored in
        # settings.type=game_rules collection (NOT platform_settings).
        # This ensures a single source of truth for admin configuration.
        game_rules = await cls._db.settings.find_one({"type": "game_rules"}, {"_id": 0})
        
        if not game_rules:
            # Create default game rules if not exists
            game_rules = {
                "type": "game_rules",
                "min_multiplier": 3,
                "max_multiplier": 10,
                "redeem_fee_percent": 5
            }
            await cls._db.settings.insert_one(game_rules)
            logger.info("Created default game_rules in settings collection")
        
        redeem_fee_percent = game_rules.get("redeem_fee_percent", 5)
        min_multiplier = game_rules.get("min_multiplier", 3)
        max_multiplier = game_rules.get("max_multiplier", 10)
        
        # ========================================
        # 2. GET GAME ACCOUNT & CHECK BALANCE
        # ========================================
        account = await cls._db.game_accounts.find_one(
            {"user_id": user_id, "game_id": game_id}
        )
        if not account:
            return None, "Game account not found"
        
        game_balance = account.get("balance", 0)
        last_load_amount = account.get("last_load_amount", 0)
        
        if game_balance <= 0:
            return None, "No balance to redeem"
        
        # ========================================
        # 3. MULTIPLIER VALIDATION
        # ========================================
        if last_load_amount > 0:
            min_required = last_load_amount * min_multiplier
            max_allowed = last_load_amount * max_multiplier
            
            # Check minimum multiplier requirement
            if game_balance < min_required:
                return None, f"Cannot redeem yet. Balance must reach ${min_required:.2f} ({min_multiplier}x of last load ${last_load_amount:.2f}). Current: ${game_balance:.2f}"
        else:
            # No last load recorded - allow full redemption
            max_allowed = game_balance
        
        # ========================================
        # 4. CALCULATE VOID & REDEEM AMOUNTS
        # ⚠️ FULL REDEMPTION - No partial amounts
        # ========================================
        voided_amount = 0
        
        if last_load_amount > 0 and game_balance > max_allowed:
            # Void excess over max multiplier
            voided_amount = game_balance - max_allowed
            redeem_amount = max_allowed
        else:
            redeem_amount = game_balance
        
        # ========================================
        # 5. PROCESS VOID (if applicable)
        # ========================================
        if voided_amount > 0:
            # Deduct voided amount from game account
            await cls._db.game_accounts.update_one(
                {"user_id": user_id, "game_id": game_id},
                {"$inc": {"balance": -voided_amount}}
            )
            
            # Record void transaction (game-only, doesn't affect wallet)
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": "game_void",
                "game_id": game_id,
                "amount": 0,  # LEDGER: No wallet impact (game balance only)
                "voided_amount": voided_amount,
                "description": f"Balance voided (exceeded {max_multiplier}x multiplier cap of ${max_allowed:.2f})",
                "note": "Game-only transaction - does not affect wallet balance",
                "last_load_amount": last_load_amount,
                "max_allowed": max_allowed,
                "original_balance": game_balance,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        # ========================================
        # 6. CALCULATE FEE
        # ========================================
        fee_amount = redeem_amount * (redeem_fee_percent / 100) if redeem_fee_percent > 0 else 0
        net_amount = redeem_amount - fee_amount
        
        # ========================================
        # 7. PROCESS FULL REDEMPTION
        # ========================================
        # Deduct FULL remaining balance from game account
        await cls._db.game_accounts.update_one(
            {"user_id": user_id, "game_id": game_id},
            {
                "$set": {
                    "balance": 0,  # Always zero after redeem
                    "last_redeem_at": datetime.now(timezone.utc).isoformat(),
                    "last_load_amount": 0  # Reset for next cycle
                }
            }
        )
        
        # Add to wallet (net amount after fee)
        await cls._db.wallets.update_one(
            {"user_id": user_id},
            {"$inc": {"balance": net_amount}},
            upsert=True
        )
        
        # ========================================
        # 8. RECORD TRANSACTIONS
        # ========================================
        txn_id = str(uuid.uuid4())
        
        # Main redeem transaction
        txn = {
            "id": txn_id,
            "user_id": user_id,
            "type": "game_redeem",
            "game_id": game_id,
            "amount": net_amount,  # LEDGER: Net wallet impact (positive)
            "original_balance": game_balance,
            "gross_amount": redeem_amount,
            "fee_amount": fee_amount,
            "fee_percent": redeem_fee_percent,
            "net_amount": net_amount,
            "voided_amount": voided_amount,
            "last_load_amount": last_load_amount,
            "note": "Full redemption - partial amounts not allowed",
            "status": "completed",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.transactions.insert_one(txn)
        
        # Fee transaction (if applicable)
        if fee_amount > 0:
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": "game_redeem_fee",
                "game_id": game_id,
                "amount": -fee_amount,
                "description": f"Redeem fee ({redeem_fee_percent}%)",
                "parent_txn_id": txn_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        # ========================================
        # 9. PROCESS REFERRAL COMMISSION (NEGATIVE)
        # Commission is calculated on game redeem (negative)
        # ========================================
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "referred_by": 1})
        if user and user.get("referred_by"):
            from modules.referrals.service import ReferralService
            ReferralService.set_db(cls._db)
            await ReferralService.process_game_commission(
                client_user_id=user_id,
                amount=net_amount,  # Net amount redeemed (after fees)
                transaction_type="game_redeem",
                source_txn_id=txn_id
            )
        
        # ========================================
        # 10. CALL PROVIDER API TO REDEEM
        # FIX E: Persist provider sync status
        # ========================================
        provider_synced = False
        provider_response = None
        provider_error = None
        
        # Get game_info first
        available_games = await cls._get_available_games()
        game_info = next((g for g in available_games if g["id"] == game_id), {})
        provider_code = game_info.get("provider_code") or game_info.get("provider")
        
        if provider_code and account.get("username"):
            success, response = await cls._call_provider_api(
                provider_code,
                "/api/game/redeem/",
                "POST",
                {
                    "game_id": game_info.get("provider_game_id") or provider_code,
                    "provider": provider_code,
                    "username": account.get("username"),
                    "amount": redeem_amount
                }
            )
            provider_synced = success
            provider_response = response
            provider_error = None if success else response.get("error", "Unknown error")
            
            # PERSIST PROVIDER SYNC STATUS ON GAME ACCOUNT
            await cls._db.game_accounts.update_one(
                {"user_id": user_id, "game_id": game_id},
                {"$set": {
                    "provider_synced": provider_synced,
                    "provider_code": provider_code,
                    "provider_response": provider_response,
                    "provider_error": provider_error,
                    "last_provider_sync_at": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            if success:
                logger.info(f"Provider redeem successful: {response}")
            else:
                logger.warning(f"Provider redeem failed (local balance updated): {response}")
        
        return {
            "success": True,
            "note": "Full balance redeemed - partial redemption not allowed",
            "original_balance": game_balance,
            "voided_amount": voided_amount,
            "gross_redeemed": redeem_amount,
            "fee": fee_amount,
            "fee_percent": redeem_fee_percent,
            "wallet_credited": net_amount,
            "game_balance_after": 0,
            "last_load_amount": last_load_amount,
            "multiplier_min": min_multiplier,
            "multiplier_max": max_multiplier,
            "provider_synced": provider_synced,
            "provider_response": provider_response
        }, None
    
    @classmethod
    async def get_game_balance(cls, user_id: str, game_id: str, check_provider: bool = False) -> Optional[float]:
        """Get game account balance. If check_provider=True, also queries provider API."""
        account = await cls._db.game_accounts.find_one(
            {"user_id": user_id, "game_id": game_id},
            {"_id": 0, "balance": 1, "provider_code": 1, "username": 1, "provider_game_id": 1}
        )
        
        if not account:
            return None
        
        local_balance = account.get("balance", 0)
        
        # Optionally check provider for real balance
        if check_provider and account.get("provider_code") and account.get("username"):
            provider_code = account.get("provider_code")
            success, response = await cls._call_provider_api(
                provider_code,
                "/api/game/balance/",
                "POST",
                {
                    "game_id": account.get("provider_game_id") or provider_code,
                    "provider": provider_code,
                    "username": account.get("username")
                }
            )
            if success and "balance" in response:
                provider_balance = response.get("balance", 0)
                # Update local if different
                if provider_balance != local_balance:
                    await cls._db.game_accounts.update_one(
                        {"user_id": user_id, "game_id": game_id},
                        {"$set": {"balance": provider_balance, "balance_synced_at": datetime.now(timezone.utc).isoformat()}}
                    )
                    return provider_balance
        
        return local_balance
