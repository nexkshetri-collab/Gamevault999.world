"""
Admin Observability - Phase 8 Monitoring & Metrics
Structured logging for 401/403 rates, 404 on old aliases, idempotency replays, SSE connections
"""
import os
import json
import logging
from datetime import datetime, timezone
from typing import Optional
from functools import wraps

# Structured logger for admin observability
obs_logger = logging.getLogger("admin.observability")
obs_logger.setLevel(logging.INFO)

if not obs_logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter('%(message)s'))
    obs_logger.addHandler(handler)
    obs_logger.propagate = False


# In-memory metrics counters (for health snapshot)
class MetricsStore:
    """Simple in-memory metrics for health reporting"""
    _instance = None
    
    def __init__(self):
        self.counters = {
            "auth_401": 0,
            "auth_403": 0,
            "alias_404": 0,
            "idempotency_replay": 0,
            "sse_connect": 0,
            "sse_disconnect": 0,
        }
        self.start_time = datetime.now(timezone.utc)
    
    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance
    
    def increment(self, metric: str, count: int = 1):
        if metric in self.counters:
            self.counters[metric] += count
    
    def get_counters(self) -> dict:
        return self.counters.copy()
    
    def get_uptime_seconds(self) -> int:
        return int((datetime.now(timezone.utc) - self.start_time).total_seconds())


metrics = MetricsStore.get_instance()


def log_auth_failure(status_code: int, path: str, method: str, reason: str, ip: str = None):
    """Log 401/403 authentication failures"""
    metric = "auth_401" if status_code == 401 else "auth_403"
    metrics.increment(metric)
    
    log_entry = {
        "event": "admin_auth_failure",
        "status_code": status_code,
        "path": path,
        "method": method,
        "reason": reason,
        "ip": ip,
        "ts": datetime.now(timezone.utc).isoformat()
    }
    obs_logger.warning(json.dumps(log_entry))


def log_alias_404(path: str, method: str, ip: str = None, user_agent: str = None):
    """Log 404 on previously-aliased routes (detect stale clients)"""
    metrics.increment("alias_404")
    
    # List of old alias patterns
    OLD_ALIAS_PATTERNS = [
        "/api/admin/deposits",
        "/api/admin/withdrawals",
        "/api/admin/jobs",
        "/api/admin/security/ip-blocklist",
        "/api/admin/security/alerts",
        "/api/admin/permissions/users",
        "/api/admin/providers/games",
    ]
    
    is_old_alias = any(path.startswith(p) for p in OLD_ALIAS_PATTERNS)
    
    log_entry = {
        "event": "admin_404",
        "is_old_alias": is_old_alias,
        "path": path,
        "method": method,
        "ip": ip,
        "user_agent": user_agent,
        "ts": datetime.now(timezone.utc).isoformat()
    }
    
    if is_old_alias:
        log_entry["warning"] = "stale_client_detected"
    
    obs_logger.info(json.dumps(log_entry))


def log_idempotency_replay(endpoint: str, idempotency_key: str, admin_id: str):
    """Log idempotency cache hit (replay)"""
    metrics.increment("idempotency_replay")
    
    log_entry = {
        "event": "admin_idempotency_replay",
        "endpoint": endpoint,
        "idempotency_key": idempotency_key[:8] + "...",  # Truncate for privacy
        "admin_id": admin_id,
        "ts": datetime.now(timezone.utc).isoformat()
    }
    obs_logger.info(json.dumps(log_entry))


def log_sse_connection(admin_id: str, action: str):
    """Log SSE stream connect/disconnect"""
    metric = "sse_connect" if action == "connect" else "sse_disconnect"
    metrics.increment(metric)
    
    log_entry = {
        "event": f"admin_sse_{action}",
        "admin_id": admin_id,
        "ts": datetime.now(timezone.utc).isoformat()
    }
    obs_logger.info(json.dumps(log_entry))


def get_health_metrics() -> dict:
    """Get current health metrics for admin health endpoint"""
    counters = metrics.get_counters()
    uptime = metrics.get_uptime_seconds()
    
    return {
        "uptime_sec": uptime,
        "auth_failures_401": counters["auth_401"],
        "auth_failures_403": counters["auth_403"],
        "alias_404_count": counters["alias_404"],
        "idempotency_replays": counters["idempotency_replay"],
        "sse_connections": counters["sse_connect"],
        "sse_disconnections": counters["sse_disconnect"],
    }
