"""
Referrals Module - Commission System & Tiers
"""
from .router import router, admin_referral_router
from .admin_router import admin_router
from .service import ReferralService

def init(db):
    """Initialize referrals module"""
    ReferralService.set_db(db)
    return [router, admin_router, admin_referral_router]

__all__ = ['router', 'admin_router', 'admin_referral_router', 'init', 'ReferralService']
