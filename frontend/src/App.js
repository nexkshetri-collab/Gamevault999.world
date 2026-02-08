import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation, Outlet } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Toaster } from "sonner";

// Context
import { AppProvider } from "@/context/AppContext";
import { AdminProvider } from "@/context/AdminContext";
import { PermissionsProvider } from "@/context/PermissionsContext";

// Layout
import { BottomNav } from "@/components/layout/Navigation";
import { AdminLayout } from "@/components/admin/AdminLayout";

// Client Pages
import LandingPage from "@/pages/LandingPage";
import HomePage from "@/pages/HomePage";
import WalletPage from "@/pages/WalletPage";
import GamesPage from "@/pages/GamesPage";
import ReferralsPage from "@/pages/ReferralsPage";
import AchievementsPage from "@/pages/AchievementsPage";
import InboxPage from "@/pages/InboxPage";
import ProfilePage from "@/pages/ProfilePage";
import TermsPage from "@/pages/TermsPage";
import PrivacyPage from "@/pages/PrivacyPage";
import TransactionHistoryPage from "@/pages/TransactionHistoryPage";

// Auth Pages
import LoginPage from "@/pages/auth/LoginPage";
import SignupPage from "@/pages/auth/SignupPage";
import MagicLinkPage from "@/pages/auth/MagicLinkPage";

// Rules Pages
import HowItWorksPage from "@/pages/rules/HowItWorksPage";
import ReferralRulesPage from "@/pages/rules/ReferralRulesPage";
import TierSystemPage from "@/pages/rules/TierSystemPage";
import BonusesPage from "@/pages/rules/BonusesPage";
import PaymentsPage from "@/pages/rules/PaymentsPage";

// Admin Pages - A24 Full Admin + Phase 11
import { AdminLoginPage } from "@/pages/admin";
import AdminRouteGuard from "@/components/admin/AdminRouteGuard";
import {
  Dashboard,
  UsersPage,
  PaymentMethodsPage,
  PaymentRequestsPage,
  DepositsPage,
  WithdrawalsPage,
  GamesAdminPage,
  GameProvidersPage,
  IntegrationsPage,
  IntegrationsSettingsPage,
  IntegrationCredentialsPage,
  WebhookEventsPage,
  AuditLogsPage,
  RulesPage,
  PromotionsPage,
  NotificationsPage,
  SecurityPage,
  PermissionsPage,
  FinancePage,
  TransactionsPage,
  OpsConsolePage,
  AchievementsAdminPage,
  ReferralTiersPage,
  WalletRulesPage,
  ReferralAnalyticsPage,
  VoidedAmountsPage,
  IntegrationsSetupPage,
  AliasMigrationPage,
  PermissionsMatrixPage,
  StaffManagementPage,
} from "@/pages/admin";

// NEW Canonical Admin Pages (Restructure)
import OperationsPage from "@/pages/admin/OperationsPage";
import LedgerPage from "@/pages/admin/LedgerPage";
import AnalyticsPage from "@/pages/admin/AnalyticsPage";
import GamesContentPage from "@/pages/admin/GamesContentPage";
import RulesLimitsPage from "@/pages/admin/RulesLimitsPage";
import IntegrationsPageNew from "@/pages/admin/IntegrationsPageNew";
import AccessPage from "@/pages/admin/AccessPage";
import SecurityAuditPage from "@/pages/admin/SecurityAuditPage";

// Pages that hide bottom nav
const hideNavPaths = ['/landing', '/terms', '/privacy', '/auth/login', '/auth/signup', '/auth/magic-link', '/rules/how-it-works', '/rules/referrals', '/rules/tiers', '/rules/bonuses', '/rules/payments'];

// Protected Admin Layout Wrapper
function ProtectedAdminLayout() {
  return (
    <AdminRouteGuard>
      <AdminLayout />
    </AdminRouteGuard>
  );
}

// Wrapper to conditionally show BottomNav
function AppContent() {
  const location = useLocation();
  const hideNav = hideNavPaths.includes(location.pathname) || location.pathname.startsWith('/admin');

  return (
    <>
      <AnimatePresence mode="wait">
        <Routes>
          {/* Client Routes */}
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/" element={<HomePage />} />
          <Route path="/wallet" element={<WalletPage />} />
          <Route path="/transactions" element={<TransactionHistoryPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/referrals" element={<ReferralsPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          
          {/* Auth Routes */}
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/signup" element={<SignupPage />} />
          <Route path="/auth/magic-link" element={<MagicLinkPage />} />
          
          {/* Rules/Info Routes */}
          <Route path="/rules/how-it-works" element={<HowItWorksPage />} />
          <Route path="/rules/referrals" element={<ReferralRulesPage />} />
          <Route path="/rules/tiers" element={<TierSystemPage />} />
          <Route path="/rules/bonuses" element={<BonusesPage />} />
          <Route path="/rules/payments" element={<PaymentsPage />} />
          
          {/* Admin Login (public) */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          
          {/* Protected Admin Routes with Sidebar Layout */}
          <Route path="/admin" element={<ProtectedAdminLayout />}>
            {/* Dashboard - Monitor Only */}
            <Route index element={<Dashboard />} />
            <Route path="dashboard" element={<Dashboard />} />
            
            {/* NEW CANONICAL ROUTES */}
            <Route path="operations" element={<OperationsPage />} />
            <Route path="ledger" element={<LedgerPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="games-content" element={<GamesContentPage />} />
            <Route path="rules-limits" element={<RulesLimitsPage />} />
            <Route path="integrations-hub" element={<IntegrationsPageNew />} />
            <Route path="access" element={<AccessPage />} />
            <Route path="security-audit" element={<SecurityAuditPage />} />
            
            {/* LEGACY REDIRECTS - Operations (workflow) */}
            <Route path="deposits" element={<Navigate to="/admin/operations?tab=deposits" replace />} />
            <Route path="withdrawals" element={<Navigate to="/admin/operations?tab=withdrawals" replace />} />
            <Route path="payment-requests" element={<Navigate to="/admin/operations?tab=requests" replace />} />
            <Route path="requests" element={<Navigate to="/admin/operations?tab=requests" replace />} />
            <Route path="ops-console" element={<Navigate to="/admin/operations?tab=tools" replace />} />
            
            {/* LEGACY REDIRECTS - Ledger (history) */}
            <Route path="transactions" element={<Navigate to="/admin/ledger?tab=wallet" replace />} />
            <Route path="voided-amounts" element={<Navigate to="/admin/ledger?tab=voids" replace />} />
            
            {/* LEGACY REDIRECTS - Analytics */}
            <Route path="finance" element={<Navigate to="/admin/analytics?tab=finance" replace />} />
            <Route path="referral-analytics" element={<Navigate to="/admin/analytics?tab=referrals" replace />} />
            
            {/* LEGACY REDIRECTS - Games & Content */}
            <Route path="games" element={<Navigate to="/admin/games-content?tab=games" replace />} />
            <Route path="game-providers" element={<Navigate to="/admin/games-content?tab=providers" replace />} />
            <Route path="promotions" element={<Navigate to="/admin/games-content?tab=promotions" replace />} />
            <Route path="achievements" element={<Navigate to="/admin/games-content?tab=achievements" replace />} />
            
            {/* LEGACY REDIRECTS - Rules & Limits */}
            <Route path="rules" element={<Navigate to="/admin/rules-limits?tab=explorer" replace />} />
            <Route path="wallet-rules" element={<Navigate to="/admin/rules-limits?tab=wallet" replace />} />
            <Route path="referral-tiers" element={<Navigate to="/admin/rules-limits?tab=tiers" replace />} />
            <Route path="payment-methods" element={<Navigate to="/admin/rules-limits?tab=payments" replace />} />
            
            {/* LEGACY REDIRECTS - Integrations */}
            <Route path="integrations" element={<Navigate to="/admin/integrations-hub?tab=connections" replace />} />
            <Route path="integration-settings" element={<Navigate to="/admin/integrations-hub?tab=connections" replace />} />
            <Route path="integrations-settings" element={<Navigate to="/admin/integrations-hub?tab=connections" replace />} />
            <Route path="integrations-setup" element={<Navigate to="/admin/integrations-hub?tab=connections" replace />} />
            <Route path="integration-credentials" element={<Navigate to="/admin/integrations-hub?tab=connections" replace />} />
            <Route path="webhook-events" element={<Navigate to="/admin/integrations-hub?tab=webhooks" replace />} />
            <Route path="notifications" element={<Navigate to="/admin/integrations-hub?tab=notifications" replace />} />
            
            {/* LEGACY REDIRECTS - Identity & Access */}
            <Route path="users" element={<Navigate to="/admin/access?tab=users" replace />} />
            <Route path="permissions" element={<Navigate to="/admin/access?tab=staff" replace />} />
            <Route path="staff-management" element={<Navigate to="/admin/access?tab=staff" replace />} />
            <Route path="permissions-matrix" element={<Navigate to="/admin/access?tab=matrix" replace />} />
            
            {/* LEGACY REDIRECTS - Security & Audit */}
            <Route path="security" element={<Navigate to="/admin/security-audit?tab=alerts" replace />} />
            <Route path="audit-logs" element={<Navigate to="/admin/security-audit?tab=audit" replace />} />
            
            {/* Phase 6: Migration - Keep as-is */}
            <Route path="alias-migration" element={<AliasMigrationPage />} />
          </Route>
          
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
      {!hideNav && <BottomNav />}
    </>
  );
}

function App() {
  return (
    <AppProvider>
      <AdminProvider>
        <PermissionsProvider>
          <div className="App min-h-screen bg-[#0a0a0f]">
            <BrowserRouter>
              <AppContent />
            </BrowserRouter>
            
            {/* Premium Toast Container */}
            <Toaster
              position="top-center"
              toastOptions={{
                unstyled: true,
                classNames: {
                  toast: "w-full",
                },
              }}
              gap={8}
            />
          </div>
        </PermissionsProvider>
      </AdminProvider>
    </AppProvider>
  );
}

export default App;
