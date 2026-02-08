"""
Admin Security - Rate limits, anomaly detection, IP blocklist
Phase 8: Added rate-limits, anomaly-flags, alert acknowledgment
"""
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from shared.auth_deps import require_admin_bearer

security_router = APIRouter(prefix="/api/admin/security", tags=["Admin Security"])


class SecurityService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_status(cls) -> dict:
        blocked_ips = await cls._db.blocked_ips.count_documents({})
        rate_limit_hits = await cls._db.rate_limit_logs.count_documents({})
        return {
            "blocked_ips": blocked_ips,
            "rate_limit_hits": rate_limit_hits,
            "status": "active"
        }
    
    @classmethod
    async def get_blocked_ips(cls) -> List[dict]:
        return await cls._db.blocked_ips.find({}, {"_id": 0}).to_list(100)
    
    @classmethod
    async def block_ip(cls, ip: str, reason: str) -> dict:
        entry = {
            "id": str(uuid.uuid4()),
            "ip": ip,
            "reason": reason,
            "blocked_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.blocked_ips.insert_one(entry)
        entry.pop("_id", None)
        return entry
    
    @classmethod
    async def unblock_ip(cls, ip: str) -> bool:
        result = await cls._db.blocked_ips.delete_one({"ip": ip})
        return result.deleted_count > 0
    
    @classmethod
    async def scan_anomalies(cls) -> List[dict]:
        # Check for suspicious patterns
        anomalies = []
        
        # Multiple failed logins
        # Large transactions
        # Unusual activity patterns
        
        return anomalies
    
    @classmethod
    async def get_risk_alerts(cls) -> List[dict]:
        return await cls._db.risk_alerts.find({}, {"_id": 0}).sort("created_at", -1).limit(20).to_list(20)
    
    @classmethod
    async def get_rate_limits(cls) -> List[dict]:
        """Get current rate limit configurations"""
        limits = await cls._db.rate_limit_configs.find({}, {"_id": 0}).to_list(50)
        if not limits:
            # Return default configs
            return [
                {"endpoint": "/api/auth/login", "limit": 5, "window_sec": 60, "status": "active"},
                {"endpoint": "/api/auth/register", "limit": 3, "window_sec": 60, "status": "active"},
                {"endpoint": "/api/payments/*", "limit": 10, "window_sec": 60, "status": "active"},
            ]
        return limits
    
    @classmethod
    async def get_anomaly_flags(cls) -> List[dict]:
        """Get users flagged for anomalous behavior"""
        flags = await cls._db.anomaly_flags.find(
            {"resolved": {"$ne": True}},
            {"_id": 0}
        ).sort("created_at", -1).limit(50).to_list(50)
        return flags
    
    @classmethod
    async def acknowledge_alert(cls, alert_id: str, admin_id: str, notes: str = None) -> bool:
        """Acknowledge a risk alert"""
        result = await cls._db.risk_alerts.update_one(
            {"id": alert_id},
            {"$set": {
                "acknowledged": True,
                "acknowledged_by": admin_id,
                "acknowledged_at": datetime.now(timezone.utc).isoformat(),
                "notes": notes
            }}
        )
        return result.modified_count > 0


class BlockIPRequest(BaseModel):
    ip: str
    reason: str = "Manual block"


@security_router.get("/status")
async def get_security_status(_: str = Depends(require_admin_bearer)):
    return await SecurityService.get_status()


@security_router.get("/blocked-ips")
async def get_blocked_ips(_: str = Depends(require_admin_bearer)):
    ips = await SecurityService.get_blocked_ips()
    return {"blocked_ips": ips}


@security_router.post("/block-ip")
async def block_ip(request: BlockIPRequest, admin_id: str = Depends(require_admin_bearer)):
    entry = await SecurityService.block_ip(request.ip, request.reason)
    
    # Publish activity event
    try:
        from .activity_stream import publish_activity
        await publish_activity(
            "security.ip_blocked", admin_id, "ip", request.ip,
            {"reason": request.reason}
        )
    except Exception:
        pass
    
    return {"success": True, "entry": entry}


@security_router.delete("/unblock-ip/{ip}")
async def unblock_ip(ip: str, admin_id: str = Depends(require_admin_bearer)):
    success = await SecurityService.unblock_ip(ip)
    
    # Publish activity event
    if success:
        try:
            from .activity_stream import publish_activity
            await publish_activity("security.ip_unblocked", admin_id, "ip", ip, {})
        except Exception:
            pass
    
    return {"success": success}


@security_router.post("/scan-anomalies")
async def scan_anomalies(_: str = Depends(require_admin_bearer)):
    anomalies = await SecurityService.scan_anomalies()
    return {"anomalies": anomalies}


@security_router.get("/risk-alerts")
async def get_risk_alerts(_: str = Depends(require_admin_bearer)):
    alerts = await SecurityService.get_risk_alerts()
    return {"items": alerts, "total": len(alerts), "has_more": False}


@security_router.get("/rate-limits")
async def get_rate_limits(_: str = Depends(require_admin_bearer)):
    """Get current rate limit configurations"""
    limits = await SecurityService.get_rate_limits()
    return {"items": limits, "total": len(limits), "has_more": False}


@security_router.get("/anomaly-flags")
async def get_anomaly_flags(_: str = Depends(require_admin_bearer)):
    """Get users flagged for anomalous behavior"""
    flags = await SecurityService.get_anomaly_flags()
    return {"items": flags, "total": len(flags), "has_more": False}


class AcknowledgeAlertRequest(BaseModel):
    notes: Optional[str] = None


@security_router.post("/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(
    alert_id: str,
    request: AcknowledgeAlertRequest,
    admin_id: str = Depends(require_admin_bearer)
):
    """Acknowledge a risk alert"""
    success = await SecurityService.acknowledge_alert(alert_id, admin_id, request.notes)
    
    if not success:
        from shared.exceptions import NotFoundException
        raise NotFoundException("Alert not found")
    
    # Audit log
    from .permissions import PermissionsService
    audit_id = (await PermissionsService.log_action(
        admin_id, "acknowledge_alert", "risk_alert", alert_id, {"notes": request.notes}
    ))["id"]
    
    # Activity event
    try:
        from .activity_stream import publish_activity
        await publish_activity("security.risk_alert_acknowledged", admin_id, "risk_alert", alert_id, {})
    except Exception:
        pass
    
    return {"ok": True, "data": {"alert_id": alert_id, "acknowledged": True}, "audit_id": audit_id}


@security_router.get("/login-attempts")
async def get_login_attempts(_: str = Depends(require_admin_bearer)):
    """Get recent failed login attempts"""
    attempts = await SecurityService._db.login_attempts.find(
        {}, {"_id": 0}
    ).sort("timestamp", -1).limit(100).to_list(100)
    return {"attempts": attempts}


@security_router.post("/scan/{user_id}")
async def scan_user_for_anomalies(
    user_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Scan a specific user for anomalous behavior patterns.
    Checks for:
    - Multiple failed logins
    - Unusual transaction patterns
    - Rapid game load/redeem cycles
    - Suspicious referral activity
    """
    db = SecurityService._db
    
    anomalies = []
    risk_score = 0
    
    # Get user info
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        from shared.exceptions import NotFoundException
        raise NotFoundException("User not found")
    
    # Check 1: Failed login attempts in last 24 hours
    from datetime import datetime, timezone, timedelta
    one_day_ago = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    
    failed_logins = await db.login_attempts.count_documents({
        "user_id": user_id,
        "success": False,
        "timestamp": {"$gte": one_day_ago}
    })
    
    if failed_logins >= 5:
        anomalies.append({
            "type": "failed_logins",
            "severity": "medium",
            "description": f"{failed_logins} failed login attempts in last 24 hours"
        })
        risk_score += 20
    
    # Check 2: Large transactions in last 7 days
    seven_days_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    
    large_deposits = await db.payment_requests.count_documents({
        "user_id": user_id,
        "type": "deposit",
        "amount": {"$gte": 1000},
        "created_at": {"$gte": seven_days_ago}
    })
    
    if large_deposits >= 3:
        anomalies.append({
            "type": "large_deposits",
            "severity": "low",
            "description": f"{large_deposits} large deposits (>$1000) in last 7 days"
        })
        risk_score += 10
    
    # Check 3: Rapid game cycles (load then redeem within 1 hour)
    game_loads = await db.transactions.find({
        "user_id": user_id,
        "type": "game_load",
        "created_at": {"$gte": seven_days_ago}
    }, {"_id": 0, "created_at": 1, "game_id": 1}).to_list(100)
    
    game_redeems = await db.transactions.find({
        "user_id": user_id,
        "type": "game_redeem",
        "created_at": {"$gte": seven_days_ago}
    }, {"_id": 0, "created_at": 1, "game_id": 1}).to_list(100)
    
    rapid_cycles = 0
    for load in game_loads:
        load_time = load.get("created_at", "")
        for redeem in game_redeems:
            redeem_time = redeem.get("created_at", "")
            if load.get("game_id") == redeem.get("game_id"):
                # Simple time comparison (within same day)
                if load_time[:10] == redeem_time[:10]:
                    rapid_cycles += 1
    
    if rapid_cycles >= 5:
        anomalies.append({
            "type": "rapid_game_cycles",
            "severity": "high",
            "description": f"{rapid_cycles} rapid load/redeem cycles detected"
        })
        risk_score += 30
    
    # Check 4: Referral abuse patterns
    referral_count = await db.users.count_documents({"referred_by": user_id})
    if referral_count >= 20:
        # Check if most referrals are inactive
        active_referrals = await db.users.count_documents({
            "referred_by": user_id,
            "last_login": {"$gte": seven_days_ago}
        })
        
        if active_referrals < referral_count * 0.1:  # Less than 10% active
            anomalies.append({
                "type": "referral_abuse",
                "severity": "high",
                "description": f"{referral_count} referrals but only {active_referrals} active"
            })
            risk_score += 40
    
    # Determine overall risk level
    if risk_score >= 50:
        risk_level = "high"
    elif risk_score >= 25:
        risk_level = "medium"
    else:
        risk_level = "low"
    
    # Store scan result
    scan_id = str(uuid.uuid4())
    await db.security_scans.insert_one({
        "id": scan_id,
        "user_id": user_id,
        "scanned_by": admin_id,
        "risk_score": risk_score,
        "risk_level": risk_level,
        "anomalies": anomalies,
        "scanned_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Create risk alert if high risk
    if risk_level == "high":
        alert_id = str(uuid.uuid4())
        await db.risk_alerts.insert_one({
            "id": alert_id,
            "user_id": user_id,
            "type": "scan_result",
            "severity": "high",
            "risk_score": risk_score,
            "anomalies": anomalies,
            "acknowledged": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    
    return {
        "ok": True,
        "data": {
            "scan_id": scan_id,
            "user_id": user_id,
            "username": user.get("username"),
            "risk_score": risk_score,
            "risk_level": risk_level,
            "anomalies": anomalies,
            "anomaly_count": len(anomalies)
        }
    }

