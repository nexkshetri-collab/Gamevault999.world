"""
Admin Module - All admin functionality
Admin API Contract v1.0 Compliant
Phase 7: Aliases removed, canonical routes only
Phase 9: Contract completion - all tiers implemented
Phase 10: RBAC foundation, rate limiting, real integrations
"""
import logging
from .users import users_router, AdminUsersService
from .analytics import analytics_router, admin_health_router, AnalyticsService, referral_admin_router
from .security import security_router, SecurityService
from .settings import settings_router, wallet_rules_router, games_rules_router, system_settings_router, webhooks_router, SettingsService, rules_compatibility_router
from .transactions import transactions_router, TransactionsService, game_loads_router, game_redeems_router, referral_ledger_router, rewards_ledger_router, rules_router, notifications_router
from .providers import providers_router, ProvidersService
from .promotions import promotions_router, PromotionsService
from .permissions import permissions_router, audit_router, PermissionsService
from .integrations import integrations_router, webhook_events_router, IntegrationsService
from .achievements import achievements_router, client_achievements_router, AchievementsService
from .payment_methods import payment_methods_router, client_payment_methods_router, portal_payment_methods_router, PaymentMethodsService
from .games_admin import games_admin_router, GamesAdminService
from .ops import ops_router, OpsService
from .activity_stream import activity_router, publish_activity
from .admin_me import admin_me_router  # Phase 10: Admin me endpoint
from .jobs import jobs_router, JobsService  # Phase 12: Jobs status
from .webhooks import router as admin_webhooks_router  # External webhook management

logger = logging.getLogger(__name__)


def init(db):
    """Initialize all admin modules"""
    # Phase 7: Log that aliases have been removed (one-time startup info)
    logger.info("Admin module initialized - Phase 10: RBAC, rate limiting, real integrations")
    
    AdminUsersService.set_db(db)
    AnalyticsService.set_db(db)
    SecurityService.set_db(db)
    SettingsService.set_db(db)
    TransactionsService.set_db(db)
    ProvidersService.set_db(db)
    PromotionsService.set_db(db)
    PermissionsService.set_db(db)
    IntegrationsService.set_db(db)
    AchievementsService.set_db(db)
    PaymentMethodsService.set_db(db)
    GamesAdminService.set_db(db)
    OpsService.set_db(db)
    JobsService.set_db(db)  # Phase 12
    
    return [
        admin_me_router,  # Phase 10: Admin me endpoint (must be before users_router)
        users_router,
        analytics_router,
        admin_health_router,  # Phase 8: Admin health snapshot
        security_router,
        settings_router,
        wallet_rules_router,
        games_rules_router,
        system_settings_router,  # Phase 9: System settings
        webhooks_router,  # Phase 9: Webhooks management
        rules_compatibility_router,  # Rules compatibility for RulesPage.jsx
        transactions_router,
        game_loads_router,  # Phase 9: Game loads ledger
        game_redeems_router,  # Phase 9: Game redeems ledger
        referral_ledger_router,  # Phase 9: Referral ledger
        rewards_ledger_router,  # Phase 9: Rewards ledger
        rules_router,  # Phase 9: Rules configuration
        notifications_router,  # Phase 9: Notifications
        providers_router,
        promotions_router,
        permissions_router,
        audit_router,
        integrations_router,
        webhook_events_router,
        achievements_router,
        client_achievements_router,
        payment_methods_router,
        client_payment_methods_router,
        portal_payment_methods_router,  # /api/v1/portal/payment-methods
        games_admin_router,
        ops_router,
        jobs_router,  # Phase 12: Jobs status
        referral_admin_router,  # Referral tiers and analytics
        activity_router,
        admin_webhooks_router,  # External webhook client management
        # Phase 7: aliases_router REMOVED - canonical routes only
    ]


__all__ = ['init', 'publish_activity']
