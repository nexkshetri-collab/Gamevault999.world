"""
Webhook Module - External Client Integration

This module provides webhook endpoints for external clients (Chatwoot, frontend-only sites)
to use platform features WITHOUT direct wallet mutations.

Features:
- User upsert (auto-register or find existing)
- Magic link generation (10-minute, single-use, requires password on first use)
- Account linking via link codes
- Walletless order processing (follows all rules except wallet mutations)
- Payment method listing with QR codes
- Source tagging on all records

Supported Sources:
- chatwoot: Chatwoot chat orders
- external:<site>: External website orders
- app: Normal app orders (for comparison)
"""
from .router import router
from .service import WebhookService


def init(db):
    """Initialize webhook module"""
    WebhookService.set_db(db)
    return [router]
