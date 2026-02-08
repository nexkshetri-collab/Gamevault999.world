"""
Admin Analytics - Finance charts and stats
"""
from datetime import datetime, timezone, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

analytics_router = APIRouter(prefix="/api/admin/analytics", tags=["Admin Analytics"])


class AnalyticsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_dashboard_stats(cls) -> dict:
        total_users = await cls._db.users.count_documents({})
        total_deposits = await cls._db.payment_requests.count_documents({"type": "deposit", "status": "approved"})
        total_withdrawals = await cls._db.payment_requests.count_documents({"type": "withdrawal", "status": "approved"})
        pending_deposits = await cls._db.payment_requests.count_documents({"type": "deposit", "status": "pending"})
        pending_withdrawals = await cls._db.payment_requests.count_documents({"type": "withdrawal", "status": "pending"})
        
        # Active games count
        active_games = await cls._db.games.count_documents({"status": {"$in": ["active", "enabled", None]}})
        if active_games == 0:
            # Fallback: count all games if no status field
            active_games = await cls._db.games.count_documents({})
        
        # Sum amounts
        dep_pipeline = [{"$match": {"type": "deposit", "status": "approved"}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
        dep_result = await cls._db.payment_requests.aggregate(dep_pipeline).to_list(1)
        
        with_pipeline = [{"$match": {"type": "withdrawal", "status": "approved"}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]
        with_result = await cls._db.payment_requests.aggregate(with_pipeline).to_list(1)
        
        # Fees collected
        fees_pipeline = [{"$match": {"type": {"$in": ["withdrawal_fee", "redeem_fee"]}}}, {"$group": {"_id": None, "total": {"$sum": {"$abs": "$amount"}}}}]
        fees_result = await cls._db.transactions.aggregate(fees_pipeline).to_list(1)
        
        deposits_total = dep_result[0]["total"] if dep_result else 0
        withdrawals_total = with_result[0]["total"] if with_result else 0
        fees_total = fees_result[0]["total"] if fees_result else 0
        
        return {
            "total_users": total_users,
            "total_deposits": deposits_total,
            "total_withdrawals": withdrawals_total,
            "active_games": active_games,
            "pending_deposits": pending_deposits,
            "pending_withdrawals": pending_withdrawals,
            "pending_requests": pending_deposits + pending_withdrawals,  # Combined for dashboard
            "deposit_count": total_deposits,
            "withdrawal_count": total_withdrawals,
            # Frontend AdminDashboardPage expects these exact field names
            "deposit_volume": deposits_total,
            "withdrawal_volume": withdrawals_total,
            # Also include nested format for Finance page
            "deposits": {"volume": deposits_total, "count": total_deposits},
            "withdrawals": {"volume": withdrawals_total, "count": total_withdrawals},
            "deposits_total": deposits_total,
            "withdrawals_total": withdrawals_total,
            "fees_total": fees_total
        }
    
    @classmethod
    async def get_wallets_summary(cls) -> dict:
        pipeline = [
            {"$group": {
                "_id": None,
                "total_cash": {"$sum": "$balance"},
                "total_play_credits": {"$sum": "$play_credits"},
                "total_pending": {"$sum": "$pending"},
                "total_locked": {"$sum": "$locked_commission"},
                "user_count": {"$sum": 1}
            }}
        ]
        result = await cls._db.wallets.aggregate(pipeline).to_list(1)
        if result:
            return {
                "total_cash": result[0]["total_cash"],
                "total_play_credits": result[0]["total_play_credits"],
                "total_pending": result[0]["total_pending"],
                "total_locked": result[0]["total_locked"],
                "combined_total": result[0]["total_cash"] + result[0]["total_play_credits"],
                "user_count": result[0]["user_count"]
            }
        return {"total_cash": 0, "total_play_credits": 0, "total_pending": 0, "total_locked": 0, "combined_total": 0, "user_count": 0}
    
    @classmethod
    async def get_chart_data(cls, chart_type: str, days: int = 7) -> List[dict]:
        start_date = datetime.now(timezone.utc) - timedelta(days=days)
        
        if chart_type == "deposits-withdrawals":
            pipeline = [
                {"$match": {"status": "approved", "created_at": {"$gte": start_date.isoformat()}}},
                {"$group": {
                    "_id": {"type": "$type", "date": {"$substr": ["$created_at", 0, 10]}},
                    "total": {"$sum": "$amount"},
                    "count": {"$sum": 1}
                }},
                {"$sort": {"_id.date": 1}}
            ]
            return await cls._db.payment_requests.aggregate(pipeline).to_list(100)
        
        elif chart_type == "game-loads":
            pipeline = [
                {"$match": {"type": "game_load", "created_at": {"$gte": start_date.isoformat()}}},
                {"$group": {
                    "_id": {"$substr": ["$created_at", 0, 10]},
                    "wallet_total": {"$sum": "$wallet_amount"},
                    "bonus_total": {"$sum": "$bonus_amount"},
                    "count": {"$sum": 1}
                }},
                {"$sort": {"_id": 1}}
            ]
            return await cls._db.transactions.aggregate(pipeline).to_list(100)
        
        elif chart_type == "redeems-fees":
            pipeline = [
                {"$match": {"type": "game_redeem", "created_at": {"$gte": start_date.isoformat()}}},
                {"$group": {
                    "_id": {"$substr": ["$created_at", 0, 10]},
                    "redeem_total": {"$sum": {"$abs": "$amount"}},
                    "fee_total": {"$sum": "$fee_amount"},
                    "count": {"$sum": 1}
                }},
                {"$sort": {"_id": 1}}
            ]
            return await cls._db.transactions.aggregate(pipeline).to_list(100)
        
        elif chart_type == "referrals":
            pipeline = [
                {"$match": {"type": "referral_commission", "created_at": {"$gte": start_date.isoformat()}}},
                {"$group": {
                    "_id": {"$substr": ["$created_at", 0, 10]},
                    "total": {"$sum": "$amount"},
                    "count": {"$sum": 1}
                }},
                {"$sort": {"_id": 1}}
            ]
            return await cls._db.transactions.aggregate(pipeline).to_list(100)
        
        return []


# Routes
@analytics_router.get("/dashboard")
async def get_dashboard_stats(_: str = Depends(require_admin_bearer)):
    return await AnalyticsService.get_dashboard_stats()


@analytics_router.get("/wallets/summary")
async def get_wallets_summary(_: str = Depends(require_admin_bearer)):
    return await AnalyticsService.get_wallets_summary()


# Specific chart endpoints MUST come BEFORE the generic {chart_type} route
@analytics_router.get("/charts/deposits")
async def get_deposits_chart(
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Get deposits chart data"""
    days = int(period.replace("d", "")) if period.endswith("d") else 7
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    pipeline = [
        {"$match": {"type": "deposit", "status": "approved", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "total": {"$sum": "$amount"},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    results = await AnalyticsService._db.payment_requests.aggregate(pipeline).to_list(100)
    
    chart_data = [{"date": r["_id"], "total": r["total"], "count": r["count"]} for r in results]
    return {"chart_data": chart_data, "data": chart_data}


@analytics_router.get("/charts/withdrawals")
async def get_withdrawals_chart(
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Get withdrawals chart data"""
    days = int(period.replace("d", "")) if period.endswith("d") else 7
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    pipeline = [
        {"$match": {"type": "withdrawal", "status": "approved", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "total": {"$sum": "$amount"},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    results = await AnalyticsService._db.payment_requests.aggregate(pipeline).to_list(100)
    
    chart_data = [{"date": r["_id"], "total": r["total"], "count": r["count"]} for r in results]
    return {"chart_data": chart_data, "data": chart_data}


@analytics_router.get("/charts/game-loads")
async def get_game_loads_chart(
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Get game loads chart data"""
    days = int(period.replace("d", "")) if period.endswith("d") else 7
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    pipeline = [
        {"$match": {"type": "game_load", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "wallet_sum": {"$sum": {"$abs": {"$ifNull": ["$wallet_amount", "$amount"]}}},
            "bonus_sum": {"$sum": {"$ifNull": ["$bonus_amount", 0]}},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    results = await AnalyticsService._db.transactions.aggregate(pipeline).to_list(100)
    
    chart_data = [{"date": r["_id"], "wallet_sum": r["wallet_sum"], "bonus_sum": r["bonus_sum"], "count": r["count"]} for r in results]
    return {"chart_data": chart_data, "data": chart_data}


@analytics_router.get("/charts/redeems")
async def get_redeems_chart(
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Get redeems/fees/voided chart data"""
    days = int(period.replace("d", "")) if period.endswith("d") else 7
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Get redeems
    redeems_pipeline = [
        {"$match": {"type": "game_redeem", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "redeems_total": {"$sum": {"$abs": "$amount"}},
            "fees_total": {"$sum": {"$ifNull": ["$fee_amount", 0]}},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    redeems = await AnalyticsService._db.transactions.aggregate(redeems_pipeline).to_list(100)
    
    # Get voided amounts from payment_requests
    voided_pipeline = [
        {"$match": {"status": {"$in": ["voided", "rejected", "failed"]}, "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "voided_total": {"$sum": {"$ifNull": ["$voided_amount", "$amount"]}},
        }},
        {"$sort": {"_id": 1}}
    ]
    voided = await AnalyticsService._db.payment_requests.aggregate(voided_pipeline).to_list(100)
    voided_map = {v["_id"]: v["voided_total"] for v in voided}
    
    # Combine data
    chart_data = []
    dates_added = set()
    for r in redeems:
        chart_data.append({
            "date": r["_id"],
            "redeems_total": r["redeems_total"],
            "fees_total": r["fees_total"],
            "voided_total": voided_map.get(r["_id"], 0)
        })
        dates_added.add(r["_id"])
    
    # Add voided-only dates
    for v in voided:
        if v["_id"] not in dates_added:
            chart_data.append({
                "date": v["_id"],
                "redeems_total": 0,
                "fees_total": 0,
                "voided_total": v["voided_total"]
            })
    
    chart_data.sort(key=lambda x: x["date"])
    return {"chart_data": chart_data, "data": chart_data}


@analytics_router.get("/charts/referrals")
async def get_referrals_chart(
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Get referral commission chart data"""
    days = int(period.replace("d", "")) if period.endswith("d") else 7
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Get referral commissions
    pipeline = [
        {"$match": {"type": "referral_commission", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "total": {"$sum": "$amount"},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    results = await AnalyticsService._db.transactions.aggregate(pipeline).to_list(100)
    
    chart_data = [{
        "date": r["_id"],
        "pending": 0,
        "unlocked": r["total"],
        "net_settlement": r["total"]
    } for r in results]
    
    return {"chart_data": chart_data, "data": chart_data}


# Generic chart route - MUST be LAST
@analytics_router.get("/charts/{chart_type}")
async def get_chart_data(
    chart_type: str,
    range: str = Query(None),
    period: str = Query("7d"),
    _: str = Depends(require_admin_bearer)
):
    """Generic chart endpoint - fallback for legacy chart types"""
    param = range or period
    days = int(param.replace("d", "")) if param and param.endswith("d") else 7
    data = await AnalyticsService.get_chart_data(chart_type, days)
    return {"data": data}


# Admin Health Snapshot (Phase 8)
admin_health_router = APIRouter(prefix="/api/admin", tags=["Admin Health"])


@admin_health_router.get("/health")
async def get_admin_health(_: str = Depends(require_admin_bearer)):
    """
    Admin health snapshot endpoint.
    Returns system health, metrics, and integration status.
    
    Response:
    {
        "ok": true,
        "version": "2.0.0",
        "commit_sha": "...",
        "uptime_sec": 12345,
        "db_ok": true,
        "integrations_ok": true,
        "metrics": {...}
    }
    """
    import os
    from shared.observability import get_health_metrics
    
    # Get metrics
    metrics = get_health_metrics()
    
    # Check DB connection
    db_ok = True
    try:
        await AnalyticsService._db.command("ping")
    except Exception:
        db_ok = False
    
    # Check integrations
    telegram_ok = bool(os.environ.get("TELEGRAM_BOT_TOKEN"))
    email_ok = bool(os.environ.get("RESEND_API_KEY"))
    
    return {
        "ok": True,
        "version": os.environ.get("APP_VERSION", "2.0.0"),
        "commit_sha": os.environ.get("COMMIT_SHA", "unknown"),
        "uptime_sec": metrics["uptime_sec"],
        "db_ok": db_ok,
        "integrations_ok": telegram_ok or email_ok,  # At least one configured
        "integrations": {
            "telegram": telegram_ok,
            "email": email_ok
        },
        "metrics": {
            "auth_failures_401": metrics["auth_failures_401"],
            "auth_failures_403": metrics["auth_failures_403"],
            "alias_404_count": metrics["alias_404_count"],
            "idempotency_replays": metrics["idempotency_replays"],
            "sse_connections": metrics["sse_connections"]
        }
    }


# ========================================
# Phase 9: Tier-7 Analytics Endpoints
# ========================================

@analytics_router.get("/revenue")
async def get_revenue_analytics(
    days: int = Query(30, le=365),
    _: str = Depends(require_admin_bearer)
):
    """Get revenue analytics"""
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Aggregate deposits
    dep_pipeline = [
        {"$match": {"type": "deposit", "status": "approved", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}, "count": {"$sum": 1}}}
    ]
    dep_result = await AnalyticsService._db.payment_requests.aggregate(dep_pipeline).to_list(1)
    
    # Aggregate withdrawals
    with_pipeline = [
        {"$match": {"type": "withdrawal", "status": "approved", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}, "count": {"$sum": 1}}}
    ]
    with_result = await AnalyticsService._db.payment_requests.aggregate(with_pipeline).to_list(1)
    
    # Fees collected
    fees_pipeline = [
        {"$match": {"type": {"$in": ["withdrawal_fee", "redeem_fee"]}, "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": None, "total": {"$sum": {"$abs": "$amount"}}}}
    ]
    fees_result = await AnalyticsService._db.transactions.aggregate(fees_pipeline).to_list(1)
    
    return {
        "period_days": days,
        "total_deposits": dep_result[0]["total"] if dep_result else 0,
        "deposit_count": dep_result[0]["count"] if dep_result else 0,
        "total_withdrawals": with_result[0]["total"] if with_result else 0,
        "withdrawal_count": with_result[0]["count"] if with_result else 0,
        "total_fees": fees_result[0]["total"] if fees_result else 0,
        "net_revenue": (dep_result[0]["total"] if dep_result else 0) - (with_result[0]["total"] if with_result else 0)
    }


@analytics_router.get("/users")
async def get_users_analytics(
    days: int = Query(30, le=365),
    _: str = Depends(require_admin_bearer)
):
    """Get user analytics"""
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Total users
    total_users = await AnalyticsService._db.users.count_documents({})
    
    # New users in period
    new_users = await AnalyticsService._db.users.count_documents({
        "created_at": {"$gte": start_date.isoformat()}
    })
    
    # Active users (logged in during period)
    active_users = await AnalyticsService._db.sessions.count_documents({
        "created_at": {"$gte": start_date.isoformat()}
    })
    
    # Disabled users
    disabled_users = await AnalyticsService._db.users.count_documents({"disabled": True})
    
    return {
        "period_days": days,
        "total_users": total_users,
        "new_users": new_users,
        "active_users": active_users,
        "disabled_users": disabled_users,
        "growth_rate": round(new_users / max(total_users - new_users, 1) * 100, 2)
    }


@analytics_router.get("/transactions")
async def get_transactions_analytics(
    days: int = Query(30, le=365),
    _: str = Depends(require_admin_bearer)
):
    """Get transaction analytics"""
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Group by type
    pipeline = [
        {"$match": {"created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": "$type",
            "count": {"$sum": 1},
            "total_amount": {"$sum": {"$abs": "$amount"}}
        }},
        {"$sort": {"count": -1}}
    ]
    
    by_type = await AnalyticsService._db.transactions.aggregate(pipeline).to_list(20)
    
    total_count = sum(t["count"] for t in by_type)
    total_volume = sum(t["total_amount"] for t in by_type)
    
    return {
        "period_days": days,
        "total_transactions": total_count,
        "total_volume": total_volume,
        "by_type": [{"type": t["_id"], "count": t["count"], "volume": t["total_amount"]} for t in by_type]
    }


@analytics_router.get("/games")
async def get_games_analytics(
    days: int = Query(30, le=365),
    _: str = Depends(require_admin_bearer)
):
    """Get games analytics"""
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Game loads
    loads_pipeline = [
        {"$match": {"type": "game_load", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": None, "count": {"$sum": 1}, "total": {"$sum": "$amount"}}}
    ]
    loads = await AnalyticsService._db.transactions.aggregate(loads_pipeline).to_list(1)
    
    # Game redeems
    redeems_pipeline = [
        {"$match": {"type": "game_redeem", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": None, "count": {"$sum": 1}, "total": {"$sum": {"$abs": "$amount"}}}}
    ]
    redeems = await AnalyticsService._db.transactions.aggregate(redeems_pipeline).to_list(1)
    
    # By provider
    by_provider_pipeline = [
        {"$match": {"type": {"$in": ["game_load", "game_redeem"]}, "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {"_id": "$game_provider", "count": {"$sum": 1}, "volume": {"$sum": {"$abs": "$amount"}}}}
    ]
    by_provider = await AnalyticsService._db.transactions.aggregate(by_provider_pipeline).to_list(10)
    
    return {
        "period_days": days,
        "total_loads": loads[0]["count"] if loads else 0,
        "load_volume": loads[0]["total"] if loads else 0,
        "total_redeems": redeems[0]["count"] if redeems else 0,
        "redeem_volume": redeems[0]["total"] if redeems else 0,
        "by_provider": [{"provider": p["_id"] or "unknown", "count": p["count"], "volume": p["volume"]} for p in by_provider]
    }


# ========================================
# Phase 12: Voided Amounts Analytics
# ========================================

def _period_days(period: str) -> int:
    if not period:
        return 30
    p = period.strip().lower()
    if p.endswith("d"):
        try:
            return int(p[:-1] or 30)
        except ValueError:
            return 30
    return 30


@analytics_router.get("/voided-amounts")
async def voided_amounts(
    limit: int = Query(100, le=500),
    _: str = Depends(require_admin_bearer)
):
    """Get voided/rejected/failed payment requests"""
    q = {"status": {"$in": ["voided", "rejected", "failed"]}}
    voided = await AnalyticsService._db.payment_requests.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)

    user_ids = list({v.get("user_id") for v in voided if v.get("user_id")})
    users = await AnalyticsService._db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "username": 1}).to_list(2000)
    umap = {u["id"]: u.get("username") for u in users}

    out = []
    for v in voided:
        out.append({
            "id": v.get("id"),
            "user_id": v.get("user_id"),
            "username": umap.get(v.get("user_id")),
            "amount": float(v.get("amount") or 0),
            "voided_amount": float(v.get("voided_amount") or v.get("amount") or 0),
            "original_amount": float(v.get("original_amount") or v.get("amount") or 0),
            "type": v.get("type"),
            "status": v.get("status"),
            "reason": v.get("reason") or v.get("admin_notes"),
            "void_reason": v.get("reason") or v.get("admin_notes") or "10x multiplier cap",
            "created_at": v.get("created_at"),
        })

    return {"voided_transactions": out, "total": len(out), "has_more": False}


@analytics_router.get("/voided-amounts/summary")
async def voided_amounts_summary(
    period: str = "30d",
    _: str = Depends(require_admin_bearer)
):
    """Get summary of voided amounts over a period"""
    days = _period_days(period)
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    start_iso = start_date.isoformat()

    match = {"status": {"$in": ["voided", "rejected", "failed"]}, "created_at": {"$gte": start_iso}}
    pipeline = [
        {"$match": match},
        {"$group": {"_id": {"$substr": ["$created_at", 0, 10]}, "amount": {"$sum": "$amount"}, "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
    ]
    daily = await AnalyticsService._db.payment_requests.aggregate(pipeline).to_list(1000)

    total_amount = sum([float(d.get("amount") or 0) for d in daily])
    total_count = sum([int(d.get("count") or 0) for d in daily])

    return {
        "period": period,
        "days": days,
        "total_voided_amount": float(total_amount),
        "voided_count": int(total_count),
        "daily": [{"date": d["_id"], "amount": float(d["amount"]), "count": int(d["count"])} for d in daily],
    }


@analytics_router.get("/summary")
async def analytics_summary(
    _: str = Depends(require_admin_bearer)
):
    """Get overall analytics summary"""
    dashboard = await AnalyticsService.get_dashboard_stats()
    wallets = await AnalyticsService.get_wallets_summary()
    
    return {
        "dashboard": dashboard,
        "wallets": wallets,
        "generated_at": datetime.now(timezone.utc).isoformat()
    }



# ========================================
# REFERRAL TIERS & ANALYTICS
# ========================================

referral_admin_router = APIRouter(prefix="/api/admin", tags=["Admin Referrals"])


@referral_admin_router.get("/referral-tiers")
async def get_referral_tiers(_: str = Depends(require_admin_bearer)):
    """
    Get referral tier configuration.
    
    Pool Model Fields:
    - commission_percent: Direct referrer's rate (L1)
    - pool_percent: Pool owner's total rate (L2 gets pool_percent - commission_percent)
    - unlocks_2layer: Whether this tier enables pool owner commissions
    """
    db = AnalyticsService._db
    
    # Default tiers with pool model support
    default_tiers = [
        {"tier": "Starter", "min_referrals": 0, "commission_percent": 3, "pool_percent": 10, "unlocks_2layer": False},
        {"tier": "Bronze", "min_referrals": 3, "commission_percent": 5, "pool_percent": 15, "unlocks_2layer": False},
        {"tier": "Silver", "min_referrals": 10, "commission_percent": 7, "pool_percent": 25, "unlocks_2layer": True},
        {"tier": "Gold", "min_referrals": 25, "commission_percent": 10, "pool_percent": 35, "unlocks_2layer": True},
        {"tier": "Platinum", "min_referrals": 50, "commission_percent": 12, "pool_percent": 45, "unlocks_2layer": True},
        {"tier": "Diamond", "min_referrals": 100, "commission_percent": 15, "pool_percent": 50, "unlocks_2layer": True},
    ]
    
    # Try to load from DB
    config = await db.settings.find_one({"key": "referral_tiers"})
    tiers = config.get("tiers", default_tiers) if config else default_tiers
    
    # Ensure pool_percent exists for backward compatibility
    for tier in tiers:
        if "pool_percent" not in tier:
            # Default pool_percent = commission_percent * 3 for Gold+, *2 otherwise
            base = tier.get("commission_percent", 5)
            tier["pool_percent"] = base * 3 if tier.get("min_referrals", 0) >= 25 else base * 2
    
    return {"tiers": tiers, "total": len(tiers)}


class TierUpdateRequest(BaseModel):
    min_referrals: Optional[int] = None
    commission_percent: Optional[float] = None  # Direct referrer rate (L1)
    pool_percent: Optional[float] = None  # Pool owner rate (L2 = pool - direct)
    unlocks_2layer: Optional[bool] = None

@referral_admin_router.put("/referral-tiers/{tier_name}")
async def update_referral_tier(
    tier_name: str,
    request: TierUpdateRequest,
    _: str = Depends(require_admin_bearer)
):
    """
    Update a referral tier.
    
    Pool Model:
    - commission_percent = Direct referrer's commission rate
    - pool_percent = Pool owner's total rate
    - Pool owner actually receives: pool_percent - commission_percent
    
    Example: pool=50%, direct=15% → Direct gets 15%, Pool owner gets 35%
    """
    db = AnalyticsService._db
    
    # Load current config
    config = await db.settings.find_one({"key": "referral_tiers"})
    tiers = config.get("tiers", []) if config else []
    
    # Find and update tier
    tier_found = False
    for tier in tiers:
        if tier["tier"].lower() == tier_name.lower():
            tier_found = True
            if request.min_referrals is not None:
                tier["min_referrals"] = request.min_referrals
            if request.commission_percent is not None:
                tier["commission_percent"] = request.commission_percent
            if request.pool_percent is not None:
                tier["pool_percent"] = request.pool_percent
            if request.unlocks_2layer is not None:
                tier["unlocks_2layer"] = request.unlocks_2layer
            break
    
    if not tier_found:
        raise HTTPException(status_code=404, detail=f"Tier '{tier_name}' not found")
    
    # Save
    await db.settings.update_one(
        {"key": "referral_tiers"},
        {"$set": {"tiers": tiers, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    return {"success": True, "tier": tier_name}


@referral_admin_router.get("/locked-commissions")
async def get_locked_commissions(_: str = Depends(require_admin_bearer)):
    """Get locked commission summary"""
    db = AnalyticsService._db
    
    pipeline = [
        {"$group": {
            "_id": None,
            "total_locked": {"$sum": "$locked_commission"},
            "count": {"$sum": {"$cond": [{"$gt": ["$locked_commission", 0]}, 1, 0]}}
        }}
    ]
    result = await db.wallets.aggregate(pipeline).to_list(1)
    
    return {
        "total_locked": result[0]["total_locked"] if result else 0,
        "users_with_locked": result[0]["count"] if result else 0
    }


@referral_admin_router.get("/analytics/referrals/overview")
async def get_referral_overview(
    period: str = Query("30d"),
    _: str = Depends(require_admin_bearer)
):
    """Get referral program overview"""
    db = AnalyticsService._db
    days = _period_days(period)
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    # Total referrals
    total_referrers = await db.users.count_documents({"referral_count": {"$gt": 0}})
    total_referred = await db.users.count_documents({"referred_by": {"$ne": None}})
    
    # New referrals in period
    new_referrals = await db.users.count_documents({
        "referred_by": {"$ne": None},
        "created_at": {"$gte": start_date.isoformat()}
    })
    
    # Commission totals
    comm_pipeline = [
        {"$match": {"type": "referral_commission"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
    ]
    comm_result = await db.transactions.aggregate(comm_pipeline).to_list(1)
    
    return {
        "total_referrers": total_referrers,
        "total_referred": total_referred,
        "new_referrals": new_referrals,
        "total_commissions_paid": comm_result[0]["total"] if comm_result else 0,
        "period": period
    }


@referral_admin_router.get("/analytics/referrals/top-referrers")
async def get_top_referrers(
    limit: int = Query(10),
    _: str = Depends(require_admin_bearer)
):
    """Get top referrers by count"""
    db = AnalyticsService._db
    
    pipeline = [
        {"$match": {"referral_count": {"$gt": 0}}},
        {"$sort": {"referral_count": -1}},
        {"$limit": limit},
        {"$project": {"_id": 0, "id": 1, "username": 1, "referral_count": 1, "tier": 1}}
    ]
    
    users = await db.users.aggregate(pipeline).to_list(limit)
    return {"referrers": users, "total": len(users)}


@referral_admin_router.get("/analytics/referrals/commission-trends")
async def get_commission_trends(
    period: str = Query("30d"),
    _: str = Depends(require_admin_bearer)
):
    """Get commission payment trends"""
    db = AnalyticsService._db
    days = _period_days(period)
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    pipeline = [
        {"$match": {"type": "referral_commission", "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "amount": {"$sum": "$amount"},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    
    results = await db.transactions.aggregate(pipeline).to_list(100)
    return {"trends": [{"date": r["_id"], "amount": r["amount"], "count": r["count"]} for r in results]}


@referral_admin_router.get("/analytics/referrals/tier-distribution")
async def get_tier_distribution(_: str = Depends(require_admin_bearer)):
    """Get user distribution by tier"""
    db = AnalyticsService._db
    
    pipeline = [
        {"$group": {"_id": "$tier", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}}
    ]
    
    results = await db.users.aggregate(pipeline).to_list(20)
    return {"distribution": [{"tier": r["_id"] or "Starter", "count": r["count"]} for r in results]}


@referral_admin_router.get("/analytics/charts/referrals")
async def get_referral_chart_data(
    period: str = Query("30d"),
    _: str = Depends(require_admin_bearer)
):
    """Get referral signup trends for charts"""
    db = AnalyticsService._db
    days = _period_days(period)
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    pipeline = [
        {"$match": {"referred_by": {"$ne": None}, "created_at": {"$gte": start_date.isoformat()}}},
        {"$group": {
            "_id": {"$substr": ["$created_at", 0, 10]},
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    
    results = await db.users.aggregate(pipeline).to_list(100)
    return {"data": [{"date": r["_id"], "referrals": r["count"]} for r in results]}


# ========================================
# Referral Tiers Management (ReferralTiersPage.jsx)
# ========================================

@referral_admin_router.post("/referral-tiers/seed-defaults")
async def seed_default_tiers(admin_id: str = Depends(require_admin_bearer)):
    """Seed default referral tiers if not configured"""
    db = AnalyticsService._db
    
    default_tiers = [
        {"tier": "Starter", "min_referrals": 0, "commission_percent": 5, "unlocks_2layer": False},
        {"tier": "Bronze", "min_referrals": 3, "commission_percent": 7, "unlocks_2layer": False},
        {"tier": "Silver", "min_referrals": 10, "commission_percent": 10, "unlocks_2layer": True},
        {"tier": "Gold", "min_referrals": 25, "commission_percent": 12, "unlocks_2layer": True},
        {"tier": "Platinum", "min_referrals": 50, "commission_percent": 15, "unlocks_2layer": True},
        {"tier": "Diamond", "min_referrals": 100, "commission_percent": 20, "unlocks_2layer": True},
    ]
    
    await db.settings.update_one(
        {"key": "referral_tiers"},
        {"$set": {"tiers": default_tiers, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "referral_tiers_seed", "settings", "referral_tiers", {}
    ))["id"]
    
    return {"ok": True, "data": {"tiers": default_tiers}, "audit_id": audit_id}


@referral_admin_router.post("/unlock-commissions")
async def process_unlock_commissions(admin_id: str = Depends(require_admin_bearer)):
    """Process and unlock matured referral commissions"""
    db = AnalyticsService._db
    
    # Find wallets with locked commissions
    wallets = await db.wallets.find({"locked_commission": {"$gt": 0}}).to_list(500)
    
    processed_count = 0
    total_unlocked = 0
    
    for wallet in wallets:
        user_id = wallet.get("user_id")
        locked_amount = wallet.get("locked_commission", 0)
        
        if locked_amount <= 0:
            continue
        
        # Transfer locked to balance
        await AtomicWalletService.adjust_admin(
            user_id,
            delta_balance=float(locked_amount),
            delta_locked_commission=-float(locked_amount),
            admin_id=admin_id,
            reason="unlock_locked_commission",
            idempotency_key=f"unlock_commission:{user_id}:{locked_amount}",
            reference_id="unlock-commissions",
        )

        # Create transaction record
        import uuid
        await db.transactions.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "type": "commission_unlock",
            "amount": locked_amount,
            "description": "Commission unlocked by admin",
            "admin_id": admin_id,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        processed_count += 1
        total_unlocked += locked_amount
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "commissions_unlocked", "system", "wallets",
        {"processed_count": processed_count, "total_unlocked": total_unlocked}
    ))["id"]
    
    return {
        "ok": True,
        "data": {
            "processed_count": processed_count,
            "total_unlocked": total_unlocked
        },
        "audit_id": audit_id
    }

