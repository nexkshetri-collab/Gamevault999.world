"""
Admin Transactions - View all transactions
Contract-compliant implementation for Admin API v1.0
"""
import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, Response
from shared.auth_deps import require_admin_bearer
from shared.responses import list_envelope, paginate_response, decode_cursor
from shared.exceptions import NotFoundException

transactions_router = APIRouter(prefix="/api/admin/transactions", tags=["Admin Transactions"])


class TransactionsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_transactions(cls, txn_type: str = None, status: str = None, limit: int = 100, skip: int = 0) -> tuple:
        """Get transactions with pagination. Returns (transactions, total)"""
        query = {}
        if txn_type:
            query["type"] = txn_type
        if status and status != 'all':
            query["status"] = status
        
        # Get total for first page
        total = await cls._db.transactions.count_documents(query) if skip == 0 else None
        
        txns = await cls._db.transactions.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
        
        # Enrich with user info
        for txn in txns:
            user = await cls._db.users.find_one({"id": txn.get("user_id")}, {"_id": 0, "username": 1})
            txn["username"] = user.get("username") if user else "Unknown"
        
        return txns, total
    
    @classmethod
    async def get_transaction_by_id(cls, txn_id: str) -> Optional[dict]:
        """Get single transaction by ID"""
        txn = await cls._db.transactions.find_one({"id": txn_id}, {"_id": 0})
        if txn:
            user = await cls._db.users.find_one({"id": txn.get("user_id")}, {"_id": 0, "username": 1, "email": 1})
            if user:
                txn["username"] = user.get("username")
                txn["email"] = user.get("email")
        return txn
    
    @classmethod
    async def get_payment_requests(cls, req_type: str = None, status: str = None, limit: int = 100, skip: int = 0) -> tuple:
        """Get payment requests with pagination. Returns (requests, total)"""
        query = {}
        if req_type:
            query["type"] = req_type
        if status:
            query["status"] = status
        
        total = await cls._db.payment_requests.count_documents(query) if skip == 0 else None
        
        requests = await cls._db.payment_requests.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
        
        for req in requests:
            user = await cls._db.users.find_one({"id": req.get("user_id")}, {"_id": 0, "username": 1})
            req["username"] = user.get("username") if user else "Unknown"
        
        return requests, total
    
    @classmethod
    async def export_transactions(
        cls,
        txn_type: str = None,
        start_date: str = None,
        end_date: str = None,
        limit: int = 10000
    ) -> List[dict]:
        """Get transactions for export (limited to prevent OOM)"""
        query = {}
        
        if txn_type:
            query["type"] = txn_type
        
        if start_date or end_date:
            query["created_at"] = {}
            if start_date:
                query["created_at"]["$gte"] = start_date
            if end_date:
                query["created_at"]["$lte"] = end_date
        
        txns = await cls._db.transactions.find(
            query,
            {"_id": 0, "id": 1, "user_id": 1, "type": 1, "amount": 1, "created_at": 1, "notes": 1}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        
        # Batch fetch usernames
        user_ids = list(set(t.get("user_id") for t in txns if t.get("user_id")))
        users = await cls._db.users.find(
            {"id": {"$in": user_ids}},
            {"_id": 0, "id": 1, "username": 1}
        ).to_list(len(user_ids))
        
        user_map = {u["id"]: u.get("username", "Unknown") for u in users}
        
        for txn in txns:
            txn["username"] = user_map.get(txn.get("user_id"), "Unknown")
        
        return txns


# ========================================
# List Endpoints
# ========================================

@transactions_router.get("")
async def get_transactions(
    type: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(50, ge=1, le=500),
    cursor: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get all transactions with pagination"""
    cursor_data = decode_cursor(cursor)
    skip = cursor_data.get("skip", 0)
    
    txns, total = await TransactionsService.get_transactions(type, status, limit, skip)
    
    return paginate_response(txns, skip, limit, total)


@transactions_router.get("/deposits")
async def get_deposits(
    status: Optional[str] = "pending",
    limit: int = Query(50, ge=1, le=500),
    cursor: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get deposit requests with pagination"""
    cursor_data = decode_cursor(cursor)
    skip = cursor_data.get("skip", 0)
    
    requests, total = await TransactionsService.get_payment_requests("deposit", status, limit, skip)
    
    return paginate_response(requests, skip, limit, total)


@transactions_router.get("/withdrawals")
async def get_withdrawals(
    status: Optional[str] = "pending",
    limit: int = Query(50, ge=1, le=500),
    cursor: Optional[str] = None,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get withdrawal requests with pagination"""
    cursor_data = decode_cursor(cursor)
    skip = cursor_data.get("skip", 0)
    
    requests, total = await TransactionsService.get_payment_requests("withdrawal", status, limit, skip)
    
    return paginate_response(requests, skip, limit, total)


# ========================================
# Single Resource Endpoints
# ========================================

@transactions_router.get("/export")
async def export_transactions(
    type: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    format: str = Query("csv", pattern="^(csv|json)$"),
    limit: int = Query(10000, ge=1, le=50000),
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Export transactions as CSV or JSON.
    
    Limited to prevent memory issues. Date format: YYYY-MM-DD
    """
    txns = await TransactionsService.export_transactions(type, start_date, end_date, limit)
    
    if format == "json":
        return list_envelope(txns, total=len(txns), has_more=len(txns) >= limit)
    
    # CSV format
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=["id", "username", "type", "amount", "created_at", "notes"])
    writer.writeheader()
    
    for txn in txns:
        writer.writerow({
            "id": txn.get("id", ""),
            "username": txn.get("username", ""),
            "type": txn.get("type", ""),
            "amount": txn.get("amount", 0),
            "created_at": txn.get("created_at", ""),
            "notes": txn.get("notes", "")
        })
    
    csv_content = output.getvalue()
    
    filename = f"transactions_export_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.csv"
    
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@transactions_router.get("/{transaction_id}")
async def get_transaction(
    transaction_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get single transaction by ID"""
    txn = await TransactionsService.get_transaction_by_id(transaction_id)
    
    if not txn:
        raise NotFoundException("Transaction not found")
    
    return txn



# ========================================
# Phase 9: Tier-8 Ledger Endpoints
# ========================================

# Game Loads Ledger
game_loads_router = APIRouter(prefix="/api/admin/game-loads", tags=["Admin Game Loads"])


@game_loads_router.get("")
async def list_game_loads(
    limit: int = Query(100, le=500),
    skip: int = Query(0, ge=0),
    user_id: Optional[str] = None,
    provider: Optional[str] = None,
    _: str = Depends(require_admin_bearer)
):
    """Get game load transactions"""
    query = {"type": "game_load"}
    if user_id:
        query["user_id"] = user_id
    if provider:
        query["game_provider"] = provider
    
    total = await TransactionsService._db.transactions.count_documents(query)
    items = await TransactionsService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    return {"items": items, "total": total, "has_more": skip + len(items) < total}


@game_loads_router.get("/{load_id}")
async def get_game_load(load_id: str, _: str = Depends(require_admin_bearer)):
    """Get a specific game load transaction"""
    txn = await TransactionsService._db.transactions.find_one(
        {"id": load_id, "type": "game_load"}, {"_id": 0}
    )
    if not txn:
        raise NotFoundException("Game load not found")
    return txn


# Game Redeems Ledger
game_redeems_router = APIRouter(prefix="/api/admin/game-redeems", tags=["Admin Game Redeems"])


@game_redeems_router.get("")
async def list_game_redeems(
    limit: int = Query(100, le=500),
    skip: int = Query(0, ge=0),
    user_id: Optional[str] = None,
    provider: Optional[str] = None,
    _: str = Depends(require_admin_bearer)
):
    """Get game redeem transactions"""
    query = {"type": "game_redeem"}
    if user_id:
        query["user_id"] = user_id
    if provider:
        query["game_provider"] = provider
    
    total = await TransactionsService._db.transactions.count_documents(query)
    items = await TransactionsService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    return {"items": items, "total": total, "has_more": skip + len(items) < total}


@game_redeems_router.get("/{redeem_id}")
async def get_game_redeem(redeem_id: str, _: str = Depends(require_admin_bearer)):
    """Get a specific game redeem transaction"""
    txn = await TransactionsService._db.transactions.find_one(
        {"id": redeem_id, "type": "game_redeem"}, {"_id": 0}
    )
    if not txn:
        raise NotFoundException("Game redeem not found")
    return txn


# Referral Ledger
referral_ledger_router = APIRouter(prefix="/api/admin/referral-ledger", tags=["Admin Referral Ledger"])


@referral_ledger_router.get("")
async def get_referral_ledger(
    limit: int = Query(100, le=500),
    skip: int = Query(0, ge=0),
    user_id: Optional[str] = None,
    _: str = Depends(require_admin_bearer)
):
    """Get referral commission transactions"""
    query = {"type": "referral_commission"}
    if user_id:
        query["user_id"] = user_id
    
    total = await TransactionsService._db.transactions.count_documents(query)
    items = await TransactionsService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    return {"items": items, "total": total, "has_more": skip + len(items) < total}


# Rewards Ledger
rewards_ledger_router = APIRouter(prefix="/api/admin/rewards-ledger", tags=["Admin Rewards Ledger"])


@rewards_ledger_router.get("")
async def get_rewards_ledger(
    limit: int = Query(100, le=500),
    skip: int = Query(0, ge=0),
    user_id: Optional[str] = None,
    _: str = Depends(require_admin_bearer)
):
    """Get rewards/bonus transactions"""
    query = {"type": {"$in": ["bonus", "reward", "achievement_bonus", "first_deposit_bonus"]}}
    if user_id:
        query["user_id"] = user_id
    
    total = await TransactionsService._db.transactions.count_documents(query)
    items = await TransactionsService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    return {"items": items, "total": total, "has_more": skip + len(items) < total}


# Rules Endpoints
rules_router = APIRouter(prefix="/api/admin/rules", tags=["Admin Rules"])


@rules_router.get("/tiers")
async def get_referral_tiers(_: str = Depends(require_admin_bearer)):
    """Get referral tier configuration"""
    tiers = await TransactionsService._db.referral_tiers.find({}, {"_id": 0}).to_list(10)
    if not tiers:
        tiers = [
            {"tier": 1, "name": "Bronze", "min_referrals": 0, "commission_percent": 5},
            {"tier": 2, "name": "Silver", "min_referrals": 5, "commission_percent": 7},
            {"tier": 3, "name": "Gold", "min_referrals": 20, "commission_percent": 10},
            {"tier": 4, "name": "Platinum", "min_referrals": 50, "commission_percent": 12}
        ]
    return {"items": tiers, "total": len(tiers), "has_more": False}


@rules_router.get("/payment-fees")
async def get_payment_fees(_: str = Depends(require_admin_bearer)):
    """Get payment fee configuration"""
    fees = await TransactionsService._db.payment_fees.find({}, {"_id": 0}).to_list(20)
    if not fees:
        fees = [
            {"type": "deposit", "method": "gcash", "fee_percent": 0, "fixed_fee": 0},
            {"type": "deposit", "method": "maya", "fee_percent": 0, "fixed_fee": 0},
            {"type": "withdrawal", "method": "gcash", "fee_percent": 2, "fixed_fee": 0},
            {"type": "withdrawal", "method": "maya", "fee_percent": 2, "fixed_fee": 0}
        ]
    return {"items": fees, "total": len(fees), "has_more": False}


@rules_router.get("/fee-overrides")
async def get_fee_overrides(_: str = Depends(require_admin_bearer)):
    """Get user-specific fee overrides"""
    overrides = await TransactionsService._db.fee_overrides.find({}, {"_id": 0}).to_list(100)
    return {"items": overrides, "total": len(overrides), "has_more": False}


@rules_router.get("/promotions")
async def get_promotion_rules(_: str = Depends(require_admin_bearer)):
    """Get active promotion rules"""
    rules = await TransactionsService._db.promotion_rules.find(
        {"enabled": True}, {"_id": 0}
    ).to_list(20)
    return {"items": rules, "total": len(rules), "has_more": False}


@rules_router.get("/effective/{user_id}")
async def get_effective_rules(user_id: str, _: str = Depends(require_admin_bearer)):
    """Get effective rules for a specific user (combining defaults + overrides)"""
    user = await TransactionsService._db.users.find_one({"id": user_id}, {"_id": 0, "role": 1, "custom_commission_percent": 1})
    if not user:
        raise NotFoundException("User not found")
    
    # Get user's tier
    referral_count = await TransactionsService._db.users.count_documents({"referred_by": user_id})
    
    # Determine tier
    tiers = [
        {"tier": 1, "name": "Bronze", "min_referrals": 0, "commission_percent": 5},
        {"tier": 2, "name": "Silver", "min_referrals": 5, "commission_percent": 7},
        {"tier": 3, "name": "Gold", "min_referrals": 20, "commission_percent": 10},
        {"tier": 4, "name": "Platinum", "min_referrals": 50, "commission_percent": 12}
    ]
    
    current_tier = tiers[0]
    for tier in tiers:
        if referral_count >= tier["min_referrals"]:
            current_tier = tier
    
    # Get fee overrides
    fee_override = await TransactionsService._db.fee_overrides.find_one({"user_id": user_id}, {"_id": 0})
    
    return {
        "user_id": user_id,
        "referral_count": referral_count,
        "current_tier": current_tier,
        "effective_commission": user.get("custom_commission_percent") or current_tier["commission_percent"],
        "has_custom_commission": "custom_commission_percent" in user,
        "fee_override": fee_override
    }


# Jobs status endpoint (Tier-7)
@transactions_router.get("/jobs/{job_id}/status")
async def get_job_status(job_id: str, _: str = Depends(require_admin_bearer)):
    """Get status of a background job"""
    job = await TransactionsService._db.jobs.find_one({"id": job_id}, {"_id": 0})
    if not job:
        raise NotFoundException("Job not found")
    return job


# Notifications endpoints (Tier-7)
notifications_router = APIRouter(prefix="/api/admin/notifications", tags=["Admin Notifications"])


from pydantic import BaseModel

class BroadcastRequest(BaseModel):
    message: str
    title: Optional[str] = None
    target: str = "all"  # "all", "active", "new"
    channel: str = "push"  # "push", "email", "telegram", "all"


@notifications_router.post("/broadcast")
async def broadcast_notification(
    request: BroadcastRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Broadcast notification to users"""
    import uuid
    
    notification_id = str(uuid.uuid4())
    
    await TransactionsService._db.broadcast_notifications.insert_one({
        "id": notification_id,
        "title": request.title or "Announcement",
        "message": request.message,
        "target": request.target,
        "channel": request.channel,
        "created_by": admin_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "queued"
    })
    
    # Audit log
    from modules.admin.permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "broadcast_notification", "notification", notification_id,
        {"target": request.target, "channel": request.channel}
    ))["id"]
    
    return {"ok": True, "data": {"notification_id": notification_id, "status": "queued"}, "audit_id": audit_id}


@notifications_router.get("/templates")
async def get_notification_templates(_: str = Depends(require_admin_bearer)):
    """Get notification templates"""
    templates = await TransactionsService._db.notification_templates.find({}, {"_id": 0}).to_list(50)
    if not templates:
        templates = [
            {"id": "welcome", "name": "Welcome", "subject": "Welcome to the platform!", "body": "Thanks for joining..."},
            {"id": "deposit_approved", "name": "Deposit Approved", "subject": "Your deposit was approved", "body": "Your deposit of {{amount}} has been approved."},
            {"id": "withdrawal_approved", "name": "Withdrawal Approved", "subject": "Withdrawal processed", "body": "Your withdrawal of {{amount}} has been processed."}
        ]
    return {"items": templates, "total": len(templates), "has_more": False}


@notifications_router.get("/inbox")
async def get_notification_inbox(
    limit: int = 20,
    _: str = Depends(require_admin_bearer)
):
    """Get admin notification inbox"""
    notifications = await TransactionsService._db.admin_notifications.find(
        {}, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return {"items": notifications, "total": len(notifications), "has_more": False}


@notifications_router.get("/bots")
async def get_notification_bots(_: str = Depends(require_admin_bearer)):
    """Get configured Telegram bots for notifications"""
    bots = await TransactionsService._db.notification_bots.find({}, {"_id": 0}).to_list(50)
    return {"bots": bots}


@notifications_router.get("/routing-rules")
async def get_routing_rules(_: str = Depends(require_admin_bearer)):
    """Get notification routing rules"""
    rules = await TransactionsService._db.notification_routing_rules.find({}, {"_id": 0}).to_list(50)
    if not rules:
        # Return default rules
        import uuid
        rules = [
            {"id": str(uuid.uuid4()), "event_type": "deposit.approved", "cooldown_minutes": 0, "quiet_hours": {"start": "22:00", "end": "08:00"}, "enabled": True},
            {"id": str(uuid.uuid4()), "event_type": "withdrawal.approved", "cooldown_minutes": 5, "quiet_hours": {"start": "22:00", "end": "08:00"}, "enabled": True},
            {"id": str(uuid.uuid4()), "event_type": "risk.alert", "cooldown_minutes": 0, "quiet_hours": None, "enabled": True},
        ]
    return {"rules": rules}


@notifications_router.get("/categories")
async def get_notification_categories(_: str = Depends(require_admin_bearer)):
    """Get notification categories"""
    categories = [
        {"value": "payments", "label": "Payment Approvals"},
        {"value": "risk", "label": "Risk Alerts"},
        {"value": "general", "label": "General Notifications"},
        {"value": "support", "label": "Support Tickets"},
    ]
    return {"categories": categories}


@notifications_router.post("/assign-bot")
async def assign_bot_to_category(
    request: dict,
    admin_id: str = Depends(require_admin_bearer)
):
    """Assign a Telegram bot to a notification category"""
    bot_id = request.get("bot_id")
    category = request.get("category")
    
    if not bot_id or not category:
        raise HTTPException(status_code=400, detail="bot_id and category required")
    
    # Update or create the assignment
    await TransactionsService._db.notification_bots.update_one(
        {"id": bot_id},
        {"$set": {"assigned_category": category}},
        upsert=True
    )
    
    return {"success": True, "bot_id": bot_id, "category": category}


@notifications_router.post("/test-send")
async def test_send_notification(
    request: dict,
    admin_id: str = Depends(require_admin_bearer)
):
    """Send a test notification"""
    message = request.get("message", "Test notification")
    category = request.get("category", "general")
    
    # Try to send via Telegram if configured
    from services.telegram_handler import TelegramHandler
    try:
        result = await TelegramHandler.send_message(f"[TEST - {category}] {message}")
        return {"success": True, "sent_via": "telegram", "result": result}
    except Exception as e:
        # Fallback: just log it
        await TransactionsService._db.admin_notifications.insert_one({
            "id": str(uuid.uuid4()),
            "type": "test",
            "title": f"Test Notification ({category})",
            "message": message,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "read": False
        })
        return {"success": True, "sent_via": "inbox", "note": "Telegram not configured, added to inbox"}


class RoutingRuleUpdate(BaseModel):
    enabled: Optional[bool] = None
    cooldown_minutes: Optional[int] = None
    quiet_hours: Optional[dict] = None


@notifications_router.put("/routing-rules/{rule_id}")
async def update_routing_rule(
    rule_id: str,
    request: RoutingRuleUpdate,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update a notification routing rule"""
    updates = {k: v for k, v in request.dict().items() if v is not None}
    
    if not updates:
        raise HTTPException(status_code=400, detail="No updates provided")
    
    result = await TransactionsService._db.notification_routing_rules.update_one(
        {"id": rule_id},
        {"$set": updates},
        upsert=True
    )
    
    return {"success": True, "modified": result.modified_count > 0 or result.upserted_id is not None}
