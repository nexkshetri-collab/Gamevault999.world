"""
Referral Service - Commission & Tier Operations

Commission Logic (Updated):
- Commission calculated on GAME LOAD (positive) and GAME REDEEM (negative)
- Real-time calculation, can go negative
- Per-day tracking, unlocks exactly 7 days later (FIFO)
- Negative balance carries forward and deducts from future commissions
- L2 commission only for users with role="referrer"
- Pool logic: L2 = pool_rate - L1_rate
"""
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Tuple

logger = logging.getLogger(__name__)

# Default tiers - based on active referrals count
DEFAULT_TIERS = [
    {"name": "Starter", "min_referrals": 0, "l1_commission_percent": 3, "pool_percent": 10},
    {"name": "Bronze", "min_referrals": 3, "l1_commission_percent": 5, "pool_percent": 15},
    {"name": "Silver", "min_referrals": 10, "l1_commission_percent": 7, "pool_percent": 25},
    {"name": "Gold", "min_referrals": 25, "l1_commission_percent": 10, "pool_percent": 35},
    {"name": "Platinum", "min_referrals": 50, "l1_commission_percent": 12, "pool_percent": 45},
    {"name": "Diamond", "min_referrals": 100, "l1_commission_percent": 15, "pool_percent": 50},
]

# Commission lock period in days
COMMISSION_LOCK_DAYS = 7


class ReferralService:
    _db = None

    @classmethod
    def set_db(cls, db):
        cls._db = db

    # =========================================================
    # ✅ NEW: Apply referral code AFTER user exists (one-time)
    # Used for Chatwoot/external upsert flows.
    # =========================================================
    @classmethod
    async def apply_referral_code(cls, *, user_id: str, referral_code: str, source: str = "unknown") -> dict:
        """
        Apply a referral code to an existing user (one-time, lifetime).

        Rules:
        - User can only be referred once (cannot change referred_by)
        - No self-referral
        - referral_code must exist
        - Safe for retries (returns already_linked if set)

        Writes:
        - users.referred_by
        - users.referral_code_used
        - users.referral_applied_source
        - users.referral_applied_at
        """
        if not cls._db:
            raise RuntimeError("DB not initialized")

        code = (referral_code or "").strip().upper()
        if not code or len(code) < 4:
            raise ValueError("Invalid referral code")

        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise ValueError("User not found")

        # Idempotent: already linked
        if user.get("referred_by"):
            return {
                "status": "already_linked",
                "user_id": user_id,
                "referred_by": user.get("referred_by"),
                "referral_code_used": user.get("referral_code_used"),
            }

        referrer = await cls._db.users.find_one({"referral_code": code}, {"_id": 0})
        if not referrer:
            raise ValueError("Referral code not found")

        if referrer.get("id") == user_id:
            raise ValueError("Self-referral is not allowed")

        now_iso = datetime.now(timezone.utc).isoformat()

        # CAS guard: only set if still empty (prevents races)
        res = await cls._db.users.update_one(
            {"id": user_id, "$or": [{"referred_by": {"$exists": False}}, {"referred_by": None}, {"referred_by": ""}]},
            {"$set": {
                "referred_by": referrer["id"],
                "referral_code_used": code,
                "referral_applied_source": source,
                "referral_applied_at": now_iso,
            }},
        )

        if res.modified_count == 0:
            # Another request may have linked it first — return current
            fresh = await cls._db.users.find_one({"id": user_id}, {"_id": 0})
            return {
                "status": "already_linked",
                "user_id": user_id,
                "referred_by": fresh.get("referred_by") if fresh else None,
                "referral_code_used": fresh.get("referral_code_used") if fresh else None,
            }

        return {
            "status": "linked",
            "user_id": user_id,
            "referred_by": referrer["id"],
            "referral_code_used": code,
        }

    @classmethod
    async def get_tiers(cls) -> List[dict]:
        """
        Get referral tiers from DB settings or defaults.

        SINGLE SOURCE OF TRUTH: settings collection with key="referral_tiers"
        This ensures admin panel configuration changes take effect immediately.

        Field mapping for backward compatibility:
        - Admin uses: commission_percent (L1 direct rate), pool_percent
        - Service uses: l1_commission_percent, pool_percent
        """
        # CANONICAL SOURCE: settings collection (same as admin panel)
        config = await cls._db.settings.find_one({"key": "referral_tiers"})

        if config and config.get("tiers"):
            tiers = config["tiers"]
        else:
            # Fallback to defaults if not configured in settings
            return DEFAULT_TIERS

        # Normalize and ensure all required fields exist
        normalized_tiers = []
        for tier in sorted(tiers, key=lambda t: t.get("min_referrals", 0)):
            normalized = {
                "name": tier.get("tier") or tier.get("name", "Unknown"),
                "min_referrals": tier.get("min_referrals", 0),
            }

            # Handle commission_percent -> l1_commission_percent mapping
            # Admin panel uses "commission_percent", service uses "l1_commission_percent"
            if "l1_commission_percent" in tier:
                normalized["l1_commission_percent"] = tier["l1_commission_percent"]
            elif "commission_percent" in tier:
                normalized["l1_commission_percent"] = tier["commission_percent"]
            else:
                normalized["l1_commission_percent"] = 3  # Default

            # Pool percent (for pool owner commission calculation)
            if "pool_percent" in tier:
                normalized["pool_percent"] = tier["pool_percent"]
            else:
                # Default: pool_percent is 3x l1_rate for Gold+, 2x for others
                l1_rate = normalized["l1_commission_percent"]
                if normalized["min_referrals"] >= 25:  # Gold tier and above
                    normalized["pool_percent"] = l1_rate * 3
                else:
                    normalized["pool_percent"] = l1_rate * 2

            # L2 unlock flag (only users with this tier + referrer role get L2)
            normalized["unlocks_2layer"] = tier.get("unlocks_2layer", normalized["min_referrals"] >= 10)

            normalized_tiers.append(normalized)

        return normalized_tiers if normalized_tiers else DEFAULT_TIERS

    @classmethod
    async def seed_default_tiers(cls) -> int:
        """
        Seed default tiers into settings collection (single source of truth).
        Converts DEFAULT_TIERS format to admin panel format for consistency.
        """
        # Convert to admin panel format
        admin_tiers = []
        for tier in DEFAULT_TIERS:
            admin_tiers.append({
                "tier": tier["name"],
                "min_referrals": tier["min_referrals"],
                "commission_percent": tier["l1_commission_percent"],
                "pool_percent": tier["pool_percent"],
                "unlocks_2layer": tier["min_referrals"] >= 10
            })

        # Save to settings collection (same location admin panel uses)
        await cls._db.settings.update_one(
            {"key": "referral_tiers"},
            {
                "$set": {
                    "key": "referral_tiers",
                    "tiers": admin_tiers,
                    "updated_at": datetime.now(timezone.utc).isoformat()
                }
            },
            upsert=True
        )

        return len(DEFAULT_TIERS)

    @classmethod
    async def get_user_tier(cls, user_id: str) -> Tuple[str, float, float]:
        """
        Get user's current tier and commission rates.

        Pool Model:
        - l1_percent = Direct referrer commission rate
        - pool_percent = Pool owner's total rate (pool owner gets: pool_percent - direct's l1_percent)

        Returns: (tier_name, l1_percent, pool_percent)
        """
        referral_count = await cls._db.users.count_documents({"referred_by": user_id})
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0})
        tiers = await cls.get_tiers()

        current_tier = "Starter"
        l1_percent = 3.0
        pool_percent = 10.0  # Default pool rate

        for tier in tiers:
            if referral_count >= tier.get("min_referrals", 0):
                current_tier = tier.get("name") or tier.get("tier") or "Starter"
                l1_percent = tier.get("l1_commission_percent") or tier.get("commission_percent", 3)
                pool_percent = tier.get("pool_percent", l1_percent * 2)  # Default: 2x L1 rate

        # Custom commission override (for L1 only)
        if user and user.get("custom_commission_percent"):
            l1_percent = user["custom_commission_percent"]

        return current_tier, l1_percent, pool_percent

    @classmethod
    async def get_user_stats(cls, user_id: str) -> dict:
        """Get comprehensive referral stats for user"""
        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            return {}

        referral_count = await cls._db.users.count_documents({"referred_by": user_id})
        tier_name, l1_percent, pool_percent = await cls.get_user_tier(user_id)

        tiers = await cls.get_tiers()
        next_tier = None
        referrals_to_next = 0

        for i, tier in enumerate(tiers):
            if referral_count >= tier["min_referrals"]:
                if i + 1 < len(tiers):
                    next_tier = tiers[i + 1]["name"]
                    referrals_to_next = tiers[i + 1]["min_referrals"] - referral_count

        # Get wallet for locked/pending commission
        wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})
        locked_commission = wallet.get("locked_commission", 0) if wallet else 0
        pending_negative = wallet.get("pending_negative_commission", 0) if wallet else 0

        # Calculate total earned (unlocked commissions)
        pipeline = [
            {"$match": {"user_id": user_id, "type": {"$in": ["referral_commission", "referral_commission_l1", "referral_commission_l2", "commission_unlock"]}}},
            {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
        ]
        result = await cls._db.transactions.aggregate(pipeline).to_list(1)
        total_earned = result[0]["total"] if result else 0

        # Get pending daily records count
        pending_count = await cls._db.daily_commissions.count_documents({
            "user_id": user_id,
            "status": "locked"
        })

        return {
            "referral_code": user.get("referral_code"),
            "referral_count": referral_count,
            "current_tier": tier_name,
            "l1_commission_rate": l1_percent,
            "pool_percent": pool_percent,  # Pool owner's total rate
            "commission_rate": l1_percent,  # Backward compatibility
            "custom_rate": user.get("custom_commission_percent"),
            "next_tier": next_tier,
            "referrals_to_next": max(0, referrals_to_next),
            "locked_commission": locked_commission,
            "pending_negative": pending_negative,
            "pending_days_count": pending_count,
            "total_earned": total_earned,
            "is_referrer": user.get("role") == "referrer"
        }

    @classmethod
    async def get_referrals(cls, user_id: str) -> List[dict]:
        """Get list of referred users (L1 only)"""
        referrals = await cls._db.users.find(
            {"referred_by": user_id},
            {"_id": 0, "password_hash": 0}
        ).to_list(100)
        return referrals

    @classmethod
    async def _find_pool_owner(cls, direct_referrer_id: str) -> Optional[dict]:
        """
        Walk upstream from direct referrer to find first user with role='referrer' or 'referrer' in tags.
        This is the pool owner who earns L2 commission.

        Returns: pool owner user dict or None
        Guards against cycles with visited set and max_depth limit.
        """
        current_id = direct_referrer_id
        visited = set()
        max_depth = 10  # Safety limit to prevent infinite loops

        for _ in range(max_depth):
            if current_id in visited:
                # Cycle detected - should not happen in normal data
                logger.warning(f"Referral cycle detected starting from {direct_referrer_id}")
                return None
            visited.add(current_id)

            user = await cls._db.users.find_one({"id": current_id}, {"_id": 0})
            if not user:
                return None

            # Check if this user has "referrer" role or tag → pool owner!
            is_pool_owner = (
                user.get("role") == "referrer" or
                "referrer" in user.get("roles", []) or
                "referrer" in user.get("tags", [])
            )

            if is_pool_owner:
                return user

            # Move upstream to next referrer
            current_id = user.get("referred_by")
            if not current_id:
                break

        return None

    @classmethod
    async def process_game_commission(cls, client_user_id: str, amount: float,
                                      transaction_type: str, source_txn_id: str) -> dict:
        """
        Process referral commission for game load/redeem operations.

        IDEMPOTENT: Safe to call multiple times with same source_txn_id.
        Returns immediately if already processed.

        Args:
            client_user_id: User who performed game operation
            amount: Transaction amount
            transaction_type: "game_load" or "game_redeem"
            source_txn_id: Game transaction ID (for idempotency)

        Returns:
            dict with commission details and breakdown
        """
        # ========================================
        # IDEMPOTENCY CHECK
        # ========================================
        existing = await cls._db.transactions.find_one({
            "source_txn_id": source_txn_id,
            "type": {"$regex": "^commission_"}
        })

        if existing:
            logger.info(f"Commission already processed for transaction {source_txn_id}")
            return {
                "already_processed": True,
                "source_txn_id": source_txn_id,
                "l1_commission": None,
                "l2_commission": None,
                "total_commission": 0
            }

        # Continue with normal processing
        result = {
            "l1_commission": None,
            "l2_commission": None,
            "total_commission": 0,
            "is_negative": False,
            "already_processed": False
        }

        # Get client's referrer chain
        client = await cls._db.users.find_one({"id": client_user_id}, {"_id": 0})
        if not client:
            return result

        l1_referrer_id = client.get("referred_by")
        if not l1_referrer_id:
            return result  # No referrer, no commission

        l1_user = await cls._db.users.find_one({"id": l1_referrer_id}, {"_id": 0})
        if not l1_user:
            return result

        # Determine commission sign
        # game_load = positive (client put money in game)
        # game_redeem = negative (client took money out)
        commission_multiplier = 1 if transaction_type == "game_load" else -1

        # Get today's date for daily tracking
        today = datetime.now(timezone.utc).date()
        today_str = today.isoformat()
        unlock_date = (datetime.now(timezone.utc) + timedelta(days=COMMISSION_LOCK_DAYS)).date()
        unlock_at = datetime.combine(unlock_date, datetime.min.time()).replace(tzinfo=timezone.utc)

        # ======================================
        # LEVEL 1 COMMISSION (Direct Referrer)
        # Get L1's tier info (includes their direct rate)
        # ======================================
        l1_tier, l1_direct_rate, _ = await cls.get_user_tier(l1_referrer_id)

        # ========================================
        # FIND POOL OWNER (Walk upstream for first "referrer" role)
        # Pool owner must have role="referrer" to earn L2 commission
        # ========================================
        pool_owner = await cls._find_pool_owner(l1_referrer_id)
        l2_referrer_id = None
        pool_rate = 0  # Default: no pool owner, no pool rate

        if pool_owner:
            l2_referrer_id = pool_owner["id"]
            # Get pool owner's tier - the 3rd value is pool_percent
            l2_tier, _, pool_rate = await cls.get_user_tier(l2_referrer_id)

        # ========================================
        # POOL MODEL CALCULATION
        # effective_direct = min(l1_direct_rate, pool_rate)
        # pool_owner_gets = max(0, pool_rate - effective_direct)
        # ========================================
        if pool_rate > 0:
            # L1 is capped at pool rate
            effective_l1_percent = min(l1_direct_rate, pool_rate)
        else:
            # No pool owner, L1 gets their full rate
            effective_l1_percent = l1_direct_rate

        # Calculate L1 commission (can be negative)
        l1_commission_amount = amount * (effective_l1_percent / 100) * commission_multiplier

        # Process L1 commission
        await cls._process_daily_commission(
            user_id=l1_referrer_id,
            client_id=client_user_id,
            amount=l1_commission_amount,
            level=1,
            commission_rate=effective_l1_percent,
            source_txn_id=source_txn_id,
            transaction_type=transaction_type,
            today_str=today_str,
            unlock_at=unlock_at
        )

        result["l1_commission"] = {
            "user_id": l1_referrer_id,
            "amount": l1_commission_amount,
            "rate": effective_l1_percent,
            "tier": l1_tier
        }
        result["total_commission"] += l1_commission_amount

        # ======================================
        # LEVEL 2 COMMISSION (Pool Owner)
        # Only if pool owner exists with role="referrer"
        # L2 gets: pool_rate - effective_l1_rate (pool split)
        # ======================================
        if l2_referrer_id and pool_owner and pool_rate > 0:
            # Pool owner gets remainder: pool_rate - direct_rate
            l2_percent = max(0, pool_rate - effective_l1_percent)

            if l2_percent > 0:
                l2_commission_amount = amount * (l2_percent / 100) * commission_multiplier

                await cls._process_daily_commission(
                    user_id=l2_referrer_id,
                    client_id=client_user_id,
                    amount=l2_commission_amount,
                    level=2,
                    commission_rate=l2_percent,
                    source_txn_id=source_txn_id,
                    transaction_type=transaction_type,
                    today_str=today_str,
                    unlock_at=unlock_at,
                    via_user_id=l1_referrer_id
                )

                result["l2_commission"] = {
                    "user_id": l2_referrer_id,
                    "amount": l2_commission_amount,
                    "rate": l2_percent,
                    "pool_rate": pool_rate,
                    "tier": l2_tier
                }
                result["total_commission"] += l2_commission_amount

        result["is_negative"] = result["total_commission"] < 0
        return result

    @classmethod
    async def _process_daily_commission(cls, user_id: str, client_id: str, amount: float,
                                        level: int, commission_rate: float, source_txn_id: str,
                                        transaction_type: str, today_str: str, unlock_at: datetime,
                                        via_user_id: str = None):
        """
        Process commission into daily tracking with FIFO negative handling.

        If amount is negative:
        1. First apply to oldest locked positive commissions (FIFO)
        2. Remaining negative goes to pending_negative_commission

        If amount is positive:
        1. First cover any pending_negative_commission
        2. Remaining goes to today's locked commission
        """

        if amount >= 0:
            # POSITIVE COMMISSION
            # First check if there's negative balance to cover
            wallet = await cls._db.wallets.find_one({"user_id": user_id}, {"_id": 0})
            pending_negative = wallet.get("pending_negative_commission", 0) if wallet else 0

            if pending_negative < 0 and amount > 0:
                # Cover negative first
                cover_amount = min(amount, abs(pending_negative))
                amount -= cover_amount

                await cls._db.wallets.update_one(
                    {"user_id": user_id},
                    {"$inc": {"pending_negative_commission": cover_amount}},
                    upsert=True
                )

                # Log the coverage
                await cls._db.transactions.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": user_id,
                    "type": "commission_negative_cover",
                    "amount": cover_amount,
                    "level": level,
                    "client_id": client_id,
                    "source_txn_id": source_txn_id,
                    "description": "Covered negative commission balance",
                    "created_at": datetime.now(timezone.utc).isoformat()
                })

            if amount > 0:
                # Add remaining to today's daily commission
                await cls._add_to_daily_commission(
                    user_id=user_id,
                    client_id=client_id,
                    amount=amount,
                    level=level,
                    commission_rate=commission_rate,
                    source_txn_id=source_txn_id,
                    transaction_type=transaction_type,
                    today_str=today_str,
                    unlock_at=unlock_at,
                    via_user_id=via_user_id
                )
        else:
            # NEGATIVE COMMISSION (from game_redeem)
            negative_amount = abs(amount)

            # FIFO: Apply to oldest locked commissions first
            locked_records = await cls._db.daily_commissions.find({
                "user_id": user_id,
                "status": "locked",
                "net_amount": {"$gt": 0}
            }).sort("date", 1).to_list(100)

            for record in locked_records:
                if negative_amount <= 0:
                    break

                available = record["net_amount"]
                deduct = min(available, negative_amount)

                new_net = available - deduct
                negative_amount -= deduct

                # Update the daily record
                await cls._db.daily_commissions.update_one(
                    {"id": record["id"]},
                    {
                        "$set": {"net_amount": new_net},
                        "$push": {
                            "adjustments": {
                                "type": "negative_deduction",
                                "amount": -deduct,
                                "source_txn_id": source_txn_id,
                                "client_id": client_id,
                                "created_at": datetime.now(timezone.utc).isoformat()
                            }
                        }
                    }
                )

                # Also update locked_commission in wallet
                await cls._db.wallets.update_one(
                    {"user_id": user_id},
                    {"$inc": {"locked_commission": -deduct}}
                )

            # Any remaining negative goes to pending
            if negative_amount > 0:
                await cls._db.wallets.update_one(
                    {"user_id": user_id},
                    {"$inc": {"pending_negative_commission": -negative_amount}},
                    upsert=True
                )

            # Log the negative commission transaction
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": f"commission_negative_l{level}",
                "amount": amount,  # Negative
                "level": level,
                "client_id": client_id,
                "source_txn_id": source_txn_id,
                "transaction_type": transaction_type,
                "commission_rate": commission_rate,
                "description": "Negative commission from client game redeem",
                "created_at": datetime.now(timezone.utc).isoformat()
            })

    @classmethod
    async def _add_to_daily_commission(cls, user_id: str, client_id: str, amount: float,
                                       level: int, commission_rate: float, source_txn_id: str,
                                       transaction_type: str, today_str: str, unlock_at: datetime,
                                       via_user_id: str = None):
        """Add positive commission to today's daily record."""

        # Find or create today's daily commission record
        daily_key = f"{user_id}_{today_str}_l{level}"

        existing = await cls._db.daily_commissions.find_one({"daily_key": daily_key})

        if existing:
            # Add to existing record
            await cls._db.daily_commissions.update_one(
                {"daily_key": daily_key},
                {
                    "$inc": {"gross_amount": amount, "net_amount": amount},
                    "$push": {
                        "transactions": {
                            "client_id": client_id,
                            "amount": amount,
                            "source_txn_id": source_txn_id,
                            "transaction_type": transaction_type,
                            "created_at": datetime.now(timezone.utc).isoformat()
                        }
                    }
                }
            )
        else:
            # Create new daily record
            await cls._db.daily_commissions.insert_one({
                "id": str(uuid.uuid4()),
                "daily_key": daily_key,
                "user_id": user_id,
                "level": level,
                "date": today_str,
                "gross_amount": amount,
                "net_amount": amount,
                "commission_rate": commission_rate,
                "via_user_id": via_user_id,
                "status": "locked",
                "unlock_at": unlock_at.isoformat(),
                "transactions": [{
                    "client_id": client_id,
                    "amount": amount,
                    "source_txn_id": source_txn_id,
                    "transaction_type": transaction_type,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }],
                "adjustments": [],
                "created_at": datetime.now(timezone.utc).isoformat()
            })

        # Update locked_commission in wallet
        await cls._db.wallets.update_one(
            {"user_id": user_id},
            {"$inc": {"locked_commission": amount}},
            upsert=True
        )

        # Log transaction
        await cls._db.transactions.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "type": f"commission_earned_l{level}",
            "amount": amount,
            "level": level,
            "client_id": client_id,
            "source_txn_id": source_txn_id,
            "transaction_type": transaction_type,
            "commission_rate": commission_rate,
            "daily_key": daily_key,
            "unlock_at": unlock_at.isoformat(),
            "description": f"L{level} commission from client game load",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    @classmethod
    async def process_daily_unlocks(cls) -> dict:
        """
        Process daily commission unlocks.
        Unlocks commissions where unlock_at <= now.
        Each day's commission is unlocked as a single transaction.

        Returns:
            dict with unlock counts and totals
        """
        now = datetime.now(timezone.utc)

        # Find all locked daily records ready to unlock
        ready_to_unlock = await cls._db.daily_commissions.find({
            "status": "locked",
            "unlock_at": {"$lte": now.isoformat()}
        }).to_list(500)

        result = {
            "unlocked_count": 0,
            "total_unlocked": 0,
            "by_level": {1: 0, 2: 0},
            "details": []
        }

        for record in ready_to_unlock:
            net_amount = record.get("net_amount", 0)
            user_id = record["user_id"]
            level = record.get("level", 1)

            if net_amount <= 0:
                # No positive amount to unlock, just mark as processed
                await cls._db.daily_commissions.update_one(
                    {"id": record["id"]},
                    {"$set": {
                        "status": "processed",
                        "processed_at": now.isoformat(),
                        "unlocked_amount": 0
                    }}
                )
                continue

            # Move from locked to main balance
            await cls._db.wallets.update_one(
                {"user_id": user_id},
                {"$inc": {
                    "balance": net_amount,
                    "locked_commission": -net_amount
                }}
            )

            # Mark as unlocked
            await cls._db.daily_commissions.update_one(
                {"id": record["id"]},
                {"$set": {
                    "status": "unlocked",
                    "unlocked_at": now.isoformat(),
                    "unlocked_amount": net_amount
                }}
            )

            # Create unlock transaction
            await cls._db.transactions.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "type": "commission_unlock",
                "amount": net_amount,
                "level": level,
                "date": record["date"],
                "daily_key": record["daily_key"],
                "gross_amount": record.get("gross_amount", net_amount),
                "adjustments_applied": len(record.get("adjustments", [])),
                "description": f"L{level} commission unlock for {record['date']}",
                "created_at": now.isoformat()
            })

            result["unlocked_count"] += 1
            result["total_unlocked"] += net_amount
            result["by_level"][level] = result["by_level"].get(level, 0) + net_amount
            result["details"].append({
                "user_id": user_id,
                "date": record["date"],
                "level": level,
                "amount": net_amount
            })

        return result

    @classmethod
    async def get_pending_commissions(cls, user_id: str, limit: int = 50) -> List[dict]:
        """Get pending (locked) daily commission records for a user"""
        pending = await cls._db.daily_commissions.find(
            {"user_id": user_id, "status": "locked"},
            {"_id": 0}
        ).sort("date", -1).limit(limit).to_list(limit)
        return pending

    @classmethod
    async def get_commission_history(cls, user_id: str, limit: int = 50) -> List[dict]:
        """Get commission transaction history (all types)"""
        txns = await cls._db.transactions.find(
            {"user_id": user_id, "type": {"$regex": "^commission"}},
            {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        return txns

    @classmethod
    async def set_custom_commission(cls, user_id: str, percent: float) -> bool:
        """Set custom L1 commission rate for user (admin override)"""
        result = await cls._db.users.update_one(
            {"id": user_id},
            {"$set": {"custom_commission_percent": percent}}
        )
        return result.modified_count > 0

    @classmethod
    async def reset_to_tier_default(cls, user_id: str) -> bool:
        """Reset user to tier-based commission (remove custom override)"""
        result = await cls._db.users.update_one(
            {"id": user_id},
            {"$unset": {"custom_commission_percent": ""}}
        )
        return result.modified_count > 0

    @classmethod
    async def get_locked_summary(cls) -> dict:
        """Get summary of all locked commissions (admin view)"""
        pipeline = [
            {"$match": {"locked_commission": {"$gt": 0}}},
            {"$group": {
                "_id": None,
                "total": {"$sum": "$locked_commission"},
                "count": {"$sum": 1}
            }}
        ]
        result = await cls._db.wallets.aggregate(pipeline).to_list(1)

        # Count pending daily records
        pending_l1 = await cls._db.daily_commissions.count_documents({"status": "locked", "level": 1})
        pending_l2 = await cls._db.daily_commissions.count_documents({"status": "locked", "level": 2})

        # Sum pending amounts by level
        pending_pipeline = [
            {"$match": {"status": "locked", "net_amount": {"$gt": 0}}},
            {"$group": {
                "_id": "$level",
                "total": {"$sum": "$net_amount"},
                "count": {"$sum": 1}
            }}
        ]
        pending_by_level = await cls._db.daily_commissions.aggregate(pending_pipeline).to_list(10)

        l1_total = l2_total = 0
        for item in pending_by_level:
            if item["_id"] == 1:
                l1_total = item["total"]
            elif item["_id"] == 2:
                l2_total = item["total"]

        # Total negative pending
        neg_pipeline = [
            {"$match": {"pending_negative_commission": {"$lt": 0}}},
            {"$group": {"_id": None, "total": {"$sum": "$pending_negative_commission"}}}
        ]
        neg_result = await cls._db.wallets.aggregate(neg_pipeline).to_list(1)

        return {
            "total_locked": result[0]["total"] if result else 0,
            "users_with_locked": result[0]["count"] if result else 0,
            "l1_pending_count": pending_l1,
            "l1_pending_total": l1_total,
            "l2_pending_count": pending_l2,
            "l2_pending_total": l2_total,
            "total_negative_pending": neg_result[0]["total"] if neg_result else 0
        }

    @classmethod
    async def check_and_upgrade_tier(cls, user_id: str) -> Optional[dict]:
        """Check if user should be upgraded to next tier"""
        referral_count = await cls._db.users.count_documents({"referred_by": user_id})
        tiers = await cls.get_tiers()

        user = await cls._db.users.find_one({"id": user_id}, {"_id": 0, "tier": 1})
        current_stored_tier = user.get("tier", "Starter") if user else "Starter"

        new_tier = "Starter"
        for tier in tiers:
            if referral_count >= tier["min_referrals"]:
                new_tier = tier["name"]

        if new_tier != current_stored_tier:
            await cls._db.users.update_one(
                {"id": user_id},
                {"$set": {"tier": new_tier}}
            )

            await cls._db.tier_changes.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "old_tier": current_stored_tier,
                "new_tier": new_tier,
                "referral_count": referral_count,
                "created_at": datetime.now(timezone.utc).isoformat()
            })

            return {
                "user_id": user_id,
                "old_tier": current_stored_tier,
                "new_tier": new_tier,
                "referral_count": referral_count
            }

        return None

    # ============================================
    # LEGACY METHODS (for backward compatibility)
    # ============================================

    @classmethod
    async def process_commission(cls, referrer_id: str, deposit_amount: float, source_id: str,
                                 depositor_id: str = None) -> dict:
        """
        DEPRECATED: Use process_game_commission instead.
        This method is kept for backward compatibility but should not be called.
        Commission is now calculated on game load/redeem, not deposit approval.
        """
        # Return empty result - commission is now handled via game transactions
        return {
            "l1_commission": None,
            "l2_commission": None,
            "total_commission": 0,
            "note": "DEPRECATED: Commission now calculated on game transactions"
        }

    @classmethod
    async def process_unlock(cls, force: bool = False) -> dict:
        """
        DEPRECATED: Use process_daily_unlocks instead.
        """
        return await cls.process_daily_unlocks()
