"""
Admin Ops - Operations Console
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

ops_router = APIRouter(prefix="/api/admin/ops", tags=["Admin Ops"])


class OpsService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_available_jobs(cls) -> List[dict]:
        """Get list of available background jobs"""
        return [
            {
                "id": "settlement",
                "name": "Process Settlements",
                "description": "Process pending commission unlocks and settlements",
                "last_run": None,
                "status": "idle"
            },
            {
                "id": "recompute",
                "name": "Recompute Balances",
                "description": "Recalculate all user wallet balances from transactions",
                "last_run": None,
                "status": "idle"
            },
            {
                "id": "cleanup_sessions",
                "name": "Cleanup Sessions",
                "description": "Remove expired user sessions",
                "last_run": None,
                "status": "idle"
            },
            {
                "id": "sync_game_balances",
                "name": "Sync Game Balances",
                "description": "Synchronize game provider balances with local records",
                "last_run": None,
                "status": "idle"
            },
            {
                "id": "process_referral_commissions",
                "name": "Process Referral Commissions",
                "description": "Unlock matured referral commissions",
                "last_run": None,
                "status": "idle"
            }
        ]
    
    @classmethod
    async def run_job(cls, job_name: str) -> dict:
        """Execute a background job"""
        job_id = str(uuid.uuid4())
        
        if job_name == "settlement":
            # Process commission unlocks
            result = await cls._process_settlements()
        elif job_name == "recompute":
            result = await cls._recompute_balances()
        elif job_name == "cleanup_sessions":
            from modules.auth.service import AuthService
            AuthService.set_db(cls._db)
            deleted = await AuthService.cleanup_expired_sessions()
            result = {"sessions_deleted": deleted}
        elif job_name == "sync_game_balances":
            result = {"message": "Game balance sync not implemented"}
        elif job_name == "process_referral_commissions":
            result = await cls._process_referral_commissions()
        else:
            raise HTTPException(400, f"Unknown job: {job_name}")
        
        # Log job execution
        await cls._db.job_logs.insert_one({
            "id": job_id,
            "job_name": job_name,
            "result": result,
            "executed_at": datetime.now(timezone.utc).isoformat()
        })
        
        return {"job_id": job_id, "job_name": job_name, "result": result}
    
    @classmethod
    async def _process_settlements(cls) -> dict:
        """Process pending settlements"""
        # This would normally process locked commissions that have matured
        # For now, return a status
        pending_count = await cls._db.wallets.count_documents({"locked_commission": {"$gt": 0}})
        return {"pending_commissions": pending_count, "processed": 0}
    
    @classmethod
    async def _recompute_balances(cls) -> dict:
        """Recompute wallet balances from transactions"""
        users = await cls._db.users.find({}, {"_id": 0, "id": 1}).to_list(1000)
        updated = 0
        for user in users:
            user_id = user["id"]
            # Sum all transactions for this user
            pipeline = [
                {"$match": {"user_id": user_id}},
                {"$group": {
                    "_id": None,
                    "deposits": {"$sum": {"$cond": [{"$eq": ["$type", "deposit"]}, "$amount", 0]}},
                    "withdrawals": {"$sum": {"$cond": [{"$eq": ["$type", "withdrawal"]}, "$amount", 0]}},
                }}
            ]
            result = await cls._db.transactions.aggregate(pipeline).to_list(1)
            if result:
                # This is simplified - real implementation would be more complex
                updated += 1
        return {"users_processed": updated}
    
    @classmethod
    async def _process_referral_commissions(cls) -> dict:
        """Process and unlock matured referral commissions"""
        # Find wallets with locked commissions
        wallets = await cls._db.wallets.find({"locked_commission": {"$gt": 0}}).to_list(100)
        processed = 0
        total_unlocked = 0
        
        for wallet in wallets:
            # In a real implementation, check if commissions have matured
            # For now, just report
            processed += 1
            total_unlocked += wallet.get("locked_commission", 0)
        
        return {"wallets_processed": processed, "total_locked": total_unlocked}
    
    @classmethod
    async def complete_withdrawal(cls, request_id: str, admin_id: str = None) -> dict:
        """
        Mark a withdrawal as completed (Set Paid) - Final checkpoint.
        Applies withdrawal fee and records transaction using AtomicWalletService.
        
        This is the CANONICAL path for withdrawal completion.
        All other endpoints MUST delegate to this method.
        """
        # Get the request
        req = await cls._db.payment_requests.find_one({"id": request_id, "type": "withdrawal"})
        if not req:
            raise HTTPException(404, "Withdrawal request not found")
        
        if req["status"] == "completed":
            raise HTTPException(409, "Withdrawal already completed - cannot set paid twice")
        
        if req["status"] != "approved":
            raise HTTPException(400, f"Cannot complete withdrawal with status '{req['status']}'. Must be approved first.")
        
        # Get settings for withdrawal fee
        settings = await cls._db.platform_settings.find_one({}, {"_id": 0})
        withdrawal_fee_percent = settings.get("withdrawal_fee_percent", 0) if settings else 0
        min_withdrawal_fee = settings.get("min_withdrawal_fee", 0) if settings else 0
        max_withdrawal_fee = settings.get("max_withdrawal_fee", float('inf')) if settings else float('inf')
        
        gross_amount = req["amount"]
        
        # SPEC COMPLIANCE: Calculate fee with min/max clamp
        # Per spec: fee_amount = clamp(amount * withdrawal_fee_percent, min_fee, max_fee)
        # NOTE: Min/max clamp only applies if fee_percent > 0
        if withdrawal_fee_percent > 0:
            fee_amount = gross_amount * (withdrawal_fee_percent / 100)
            fee_amount = max(min_withdrawal_fee, min(fee_amount, max_withdrawal_fee))
        else:
            fee_amount = 0
        net_payout = gross_amount - fee_amount
        
        # USE ATOMIC WALLET SERVICE FOR WITHDRAWAL COMPLETION
        from modules.wallet.atomic_service import AtomicWalletService
        AtomicWalletService.set_db(cls._db)
        
        success, error = await AtomicWalletService.complete_withdrawal(
            user_id=req["user_id"],
            gross_amount=gross_amount,
            request_id=request_id,
            fee_amount=fee_amount,
            fee_percent=withdrawal_fee_percent,
            payment_method_name=req.get("payment_method_name")
        )
        
        if not success:
            raise HTTPException(500, error or "Failed to complete withdrawal")
        
        # Update request to completed with fee details
        await cls._db.payment_requests.update_one(
            {"id": request_id},
            {"$set": {
                "status": "completed",
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "completed_by": admin_id,
                "fee_amount": fee_amount,
                "fee_percent": withdrawal_fee_percent,
                "net_payout": net_payout
            }}
        )
        
        # Log audit
        if admin_id:
            try:
                from modules.admin.permissions import PermissionsService
                await PermissionsService.log_action(
                    admin_id, "withdrawal_completed", "payment_request", request_id,
                    {"gross": gross_amount, "fee": fee_amount, "net_payout": net_payout}
                )
            except Exception:
                pass
        
        return {
            "success": True,
            "message": "Withdrawal marked as completed",
            "data": {
                "gross_amount": gross_amount,
                "fee_amount": fee_amount,
                "fee_percent": withdrawal_fee_percent,
                "net_payout": net_payout
            }
        }
    
    @classmethod
    async def get_alias_usage_report(cls, days: int = 14) -> dict:
        """
        Get alias usage report for Phase 6 migration UI.
        Reads from alias_usage_logs collection if available, otherwise returns empty report.
        """
        import os
        from datetime import timedelta
        
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        
        # Try to get usage from stored logs (if we're logging to DB)
        try:
            pipeline = [
                {"$match": {"ts": {"$gte": cutoff.isoformat()}}},
                {"$group": {
                    "_id": "$alias_route",
                    "count": {"$sum": 1},
                    "bearer_count": {"$sum": {"$cond": [{"$eq": ["$auth_type", "bearer"]}, 1, 0]}},
                    "x_admin_id_count": {"$sum": {"$cond": [{"$eq": ["$auth_type", "x_admin_id"]}, 1, 0]}},
                }}
            ]
            by_route_cursor = cls._db.alias_usage_logs.aggregate(pipeline)
            by_route = await by_route_cursor.to_list(100)
        except Exception:
            by_route = []
        
        # Calculate totals
        total_hits = sum(r.get("count", 0) for r in by_route)
        bearer_total = sum(r.get("bearer_count", 0) for r in by_route)
        x_admin_id_total = sum(r.get("x_admin_id_count", 0) for r in by_route)
        
        # Get env config
        aliases_enabled = os.environ.get("ADMIN_ALIASES_ENABLED", "true").lower() == "true"
        sunset_date = os.environ.get("ADMIN_ALIASES_SUNSET_DATE")
        if not sunset_date:
            sunset_date = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")
        
        # Recommendation
        if total_hits == 0:
            recommendation = "safe_to_remove"
            recommended_removal_date = "immediate"
        elif x_admin_id_total > 0:
            recommendation = "migration_required"
            recommended_removal_date = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")
        elif total_hits < 10:
            recommendation = "low_usage"
            recommended_removal_date = (datetime.now(timezone.utc) + timedelta(days=7)).strftime("%Y-%m-%d")
        else:
            recommendation = "active_usage"
            recommended_removal_date = (datetime.now(timezone.utc) + timedelta(days=14)).strftime("%Y-%m-%d")
        
        return {
            "analysis_period_days": days,
            "total_hits": total_hits,
            "by_route": {r["_id"]: r["count"] for r in by_route},
            "by_auth_type": {
                "bearer": bearer_total,
                "x_admin_id": x_admin_id_total
            },
            "config": {
                "ADMIN_ALIASES_ENABLED": aliases_enabled,
                "ADMIN_ALIASES_SUNSET_DATE": sunset_date
            },
            "recommendation": recommendation,
            "recommended_removal_date": recommended_removal_date,
            "generated_at": datetime.now(timezone.utc).isoformat()
        }


# Routes
@ops_router.get("/jobs")
async def get_jobs(_: str = Depends(require_admin_bearer)):
    """Get available background jobs"""
    jobs = await OpsService.get_available_jobs()
    return {"jobs": jobs}


@ops_router.post("/jobs/{job_name}")
async def run_job(job_name: str, admin_id: str = Depends(require_admin_bearer)):
    """Run a background job"""
    result = await OpsService.run_job(job_name)
    
    # Audit log
    from .permissions import PermissionsService
    await PermissionsService.log_action(admin_id, f"run_job_{job_name}", "system", "ops", result)
    
    return result


@ops_router.post("/withdrawals/{request_id}/complete")
async def complete_withdrawal(request_id: str, admin_id: str = Depends(require_admin_bearer)):
    """Mark a withdrawal as completed (Set Paid) - applies withdrawal fee"""
    result = await OpsService.complete_withdrawal(request_id, admin_id)
    return result


@ops_router.get("/alias-usage-report")
async def get_alias_usage_report(
    days: int = 14,
    _: str = Depends(require_admin_bearer)
):
    """
    Get alias usage report for migration planning.
    Returns hits by route, auth type breakdown, and removal recommendation.
    """
    return await OpsService.get_alias_usage_report(days)
