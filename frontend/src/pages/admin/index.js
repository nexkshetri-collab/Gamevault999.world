// Legacy A25.2 Admin Pages (preserved for backward compatibility)
export { default as AdminLoginPage } from './AdminLoginPage';
export { default as AdminDashboardPage, AdminLayout as LegacyAdminLayout } from './AdminDashboardPage';
export { default as AdminRequestsPage } from './AdminRequestsPage';
export { default as AdminPaymentMethodsPage } from './AdminPaymentMethodsPage';
export { default as AdminRulesPage } from './AdminRulesPage';
export { default as AdminUsersPage } from './AdminUsersPage';

// A24 Full Admin Pages
export { Dashboard } from './Dashboard';
export { UsersPage } from './UsersPage';
export { PaymentMethodsPage } from './PaymentMethodsPage';
export { PaymentRequestsPage } from './PaymentRequestsPage';
export { DepositsPage } from './DepositsPage';
export { WithdrawalsPage } from './WithdrawalsPage';
export { GamesAdminPage } from './GamesAdminPage';
export { default as GameProvidersPage } from './GameProvidersPage';
export { IntegrationsPage } from './IntegrationsPage';
export { IntegrationsSettingsPage } from './IntegrationsSettingsPage';
export { IntegrationCredentialsPage } from './IntegrationCredentialsPage';
export { WebhookEventsPage } from './WebhookEventsPage';
export { AuditLogsPage } from './AuditLogsPage';
export { RulesPage } from './RulesPage';
export { PromotionsPage } from './PromotionsPage';
export { NotificationsPage } from './NotificationsPage';
export { SecurityPage } from './SecurityPage';
export { PermissionsPage } from './PermissionsPage';
export { FinancePage } from './FinancePage';
export { TransactionsPage } from './TransactionsPage';
export { OpsConsolePage } from './OpsConsolePage';
export { default as AchievementsAdminPage } from './AchievementsAdminPage';
export { default as ReferralTiersPage } from './ReferralTiersPage';
export { default as WalletRulesPage } from './WalletRulesPage';
export { default as ReferralAnalyticsPage } from './ReferralAnalyticsPage';
export { default as VoidedAmountsPage } from './VoidedAmountsPage';

// Phase 6 Pages
export { default as IntegrationsSetupPage } from './IntegrationsSetupPage';
export { default as AliasMigrationPage } from './AliasMigrationPage';

// Phase 11 Pages
export { default as PermissionsMatrixPage } from './PermissionsMatrixPage';
export { default as NotAuthorizedPage } from './NotAuthorizedPage';

// Phase 12 Pages
export { default as StaffManagementPage } from './StaffManagementPage';

// ==============================================
// NEW CANONICAL ADMIN PAGES (Restructure v2.0)
// ==============================================
// These are the new consolidated pages that replace
// the scattered individual pages above.
// Old routes redirect to these canonical homes.

export { default as OperationsPage } from './OperationsPage';
export { default as LedgerPage } from './LedgerPage';
export { default as AnalyticsPage } from './AnalyticsPage';
export { default as GamesContentPage } from './GamesContentPage';
export { default as RulesLimitsPage } from './RulesLimitsPage';
export { default as IntegrationsPageNew } from './IntegrationsPageNew';
export { default as AccessPage } from './AccessPage';
export { default as SecurityAuditPage } from './SecurityAuditPage';
