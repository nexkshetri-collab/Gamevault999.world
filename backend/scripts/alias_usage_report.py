#!/usr/bin/env python3
"""
Alias Usage Report Script
Phase 5: Alias removal readiness tooling

Reads recent logs and prints:
- Total alias hits by route
- Count of auth_type: x_admin_id vs bearer
- Recommended removal date

Usage:
    python scripts/alias_usage_report.py [--log-file /path/to/log] [--days 14]
"""
import os
import sys
import json
import argparse
from datetime import datetime, timedelta
from collections import defaultdict

# Default log path
DEFAULT_LOG_PATH = "/var/log/supervisor/backend.err.log"


def parse_log_line(line: str) -> dict:
    """Parse a log line and extract alias hit event if present"""
    try:
        # Try to parse as JSON
        data = json.loads(line.strip())
        if data.get("event") == "admin_alias_hit":
            return data
    except json.JSONDecodeError:
        # Try to find JSON in the line
        if '"event": "admin_alias_hit"' in line or '"event":"admin_alias_hit"' in line:
            start = line.find('{')
            end = line.rfind('}') + 1
            if start >= 0 and end > start:
                try:
                    return json.loads(line[start:end])
                except json.JSONDecodeError:
                    pass
    return None


def analyze_logs(log_path: str, days: int = 14) -> dict:
    """Analyze log file for alias usage"""
    cutoff = datetime.now() - timedelta(days=days)
    
    stats = {
        "total_hits": 0,
        "by_route": defaultdict(int),
        "by_auth_type": defaultdict(int),
        "by_day": defaultdict(int),
        "unique_admins": set(),
        "unique_ips": set(),
        "first_hit": None,
        "last_hit": None,
    }
    
    if not os.path.exists(log_path):
        print(f"Warning: Log file not found: {log_path}")
        return stats
    
    try:
        with open(log_path, 'r') as f:
            for line in f:
                event = parse_log_line(line)
                if not event:
                    continue
                
                # Parse timestamp
                ts_str = event.get("ts", "")
                try:
                    ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
                    if ts.tzinfo:
                        ts = ts.replace(tzinfo=None)
                except (ValueError, TypeError):
                    continue
                
                # Skip old events
                if ts < cutoff:
                    continue
                
                stats["total_hits"] += 1
                stats["by_route"][event.get("alias_route", "unknown")] += 1
                stats["by_auth_type"][event.get("auth_type", "unknown")] += 1
                stats["by_day"][ts.strftime("%Y-%m-%d")] += 1
                
                if event.get("admin_user_id"):
                    stats["unique_admins"].add(event.get("admin_user_id"))
                if event.get("ip"):
                    stats["unique_ips"].add(event.get("ip"))
                
                if stats["first_hit"] is None or ts < stats["first_hit"]:
                    stats["first_hit"] = ts
                if stats["last_hit"] is None or ts > stats["last_hit"]:
                    stats["last_hit"] = ts
                    
    except Exception as e:
        print(f"Error reading log file: {e}")
    
    return stats


def print_report(stats: dict, days: int):
    """Print formatted report"""
    print("=" * 60)
    print("ADMIN ALIAS USAGE REPORT")
    print("=" * 60)
    print(f"Analysis period: Last {days} days")
    print(f"Total alias hits: {stats['total_hits']}")
    print()
    
    if stats['total_hits'] == 0:
        print("✅ NO ALIAS USAGE DETECTED")
        print()
        print("Recommendation: Aliases are safe to remove.")
        print("Suggested removal date: IMMEDIATE")
        print()
        print("Next steps:")
        print("  1. Set ADMIN_ALIASES_ENABLED=false to disable aliases")
        print("  2. Monitor for 24-48 hours")
        print("  3. Remove aliases_router.py if no issues")
        return
    
    # Route breakdown
    print("-" * 40)
    print("HITS BY ROUTE:")
    print("-" * 40)
    for route, count in sorted(stats["by_route"].items(), key=lambda x: -x[1]):
        print(f"  {route}: {count}")
    print()
    
    # Auth type breakdown
    print("-" * 40)
    print("HITS BY AUTH TYPE:")
    print("-" * 40)
    for auth_type, count in sorted(stats["by_auth_type"].items(), key=lambda x: -x[1]):
        emoji = "⚠️ " if auth_type == "x_admin_id" else "✅ " if auth_type == "bearer" else "❌ "
        print(f"  {emoji}{auth_type}: {count}")
    print()
    
    # Daily breakdown
    if stats["by_day"]:
        print("-" * 40)
        print("HITS BY DAY (last 7 days):")
        print("-" * 40)
        sorted_days = sorted(stats["by_day"].items(), reverse=True)[:7]
        for day, count in sorted_days:
            print(f"  {day}: {count}")
        print()
    
    # Unique users
    print("-" * 40)
    print("UNIQUE USERS:")
    print("-" * 40)
    print(f"  Admin users: {len(stats['unique_admins'])}")
    print(f"  IP addresses: {len(stats['unique_ips'])}")
    print()
    
    # Recommendation
    print("-" * 40)
    print("RECOMMENDATION:")
    print("-" * 40)
    
    x_admin_hits = stats["by_auth_type"].get("x_admin_id", 0)
    bearer_hits = stats["by_auth_type"].get("bearer", 0)
    
    if x_admin_hits > 0:
        print("⚠️  WARNING: X-Admin-ID auth is still in use!")
        print(f"   {x_admin_hits} requests used legacy authentication")
        print()
        print("   Before removing aliases:")
        print("   1. Identify clients using X-Admin-ID")
        print("   2. Migrate them to Bearer token auth")
        print("   3. Wait for usage to drop to zero")
        print()
        removal_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        print(f"   Suggested removal date: {removal_date} (after migration)")
    elif stats["total_hits"] > 10:
        print("⚠️  CAUTION: Aliases are actively used with Bearer auth")
        print(f"   {stats['total_hits']} total requests in last {days} days")
        print()
        print("   Before removing aliases:")
        print("   1. Ensure frontend uses canonical paths")
        print("   2. Wait for usage to trend to zero")
        print()
        removal_date = (datetime.now() + timedelta(days=14)).strftime("%Y-%m-%d")
        print(f"   Suggested removal date: {removal_date}")
    else:
        print("✅ Low alias usage detected")
        print()
        print("   Next steps:")
        print("   1. Set ADMIN_ALIASES_ENABLED=false")
        print("   2. Monitor for errors")
        print("   3. Remove after 7 days if no issues")
        print()
        removal_date = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        print(f"   Suggested removal date: {removal_date}")


def main():
    parser = argparse.ArgumentParser(description="Analyze alias usage from logs")
    parser.add_argument("--log-file", "-l", default=DEFAULT_LOG_PATH,
                        help=f"Log file path (default: {DEFAULT_LOG_PATH})")
    parser.add_argument("--days", "-d", type=int, default=14,
                        help="Number of days to analyze (default: 14)")
    parser.add_argument("--json", "-j", action="store_true",
                        help="Output as JSON")
    
    args = parser.parse_args()
    
    stats = analyze_logs(args.log_file, args.days)
    
    if args.json:
        # Convert sets to lists for JSON serialization
        output = {
            "total_hits": stats["total_hits"],
            "by_route": dict(stats["by_route"]),
            "by_auth_type": dict(stats["by_auth_type"]),
            "by_day": dict(stats["by_day"]),
            "unique_admins_count": len(stats["unique_admins"]),
            "unique_ips_count": len(stats["unique_ips"]),
            "first_hit": stats["first_hit"].isoformat() if stats["first_hit"] else None,
            "last_hit": stats["last_hit"].isoformat() if stats["last_hit"] else None,
            "analysis_days": args.days
        }
        print(json.dumps(output, indent=2))
    else:
        print_report(stats, args.days)


if __name__ == "__main__":
    main()
