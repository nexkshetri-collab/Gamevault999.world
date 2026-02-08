/**
 * Rules & Limits Page - Policy and configuration
 * 
 * Canonical home for:
 * - Rules Explorer (read-only effective rules)
 * - Wallet Rules (editable limits)
 * - Referral Tiers (CRUD)
 * - Payment Methods (CRUD as "Payments Config")
 */
import React from 'react';
import { AdminPageShell } from '@/components/admin/AdminPageShell';
import { Search, Wallet, Users, CreditCard } from 'lucide-react';

// Import existing components - use default imports
import RulesPage from './RulesPage';
import WalletRulesPage from './WalletRulesPage';
import ReferralTiersPage from './ReferralTiersPage';
import PaymentMethodsPage from './PaymentMethodsPage';

function RulesExplorerTab() {
  return <RulesPage embedded />;
}

function WalletRulesTab() {
  return <WalletRulesPage embedded />;
}

function ReferralTiersTab() {
  return <ReferralTiersPage embedded />;
}

function PaymentsConfigTab() {
  return <PaymentMethodsPage embedded />;
}

export function RulesLimitsPage() {
  const tabs = [
    { value: 'explorer', label: 'Rules Explorer', icon: Search, content: <RulesExplorerTab /> },
    { value: 'wallet', label: 'Wallet Rules', icon: Wallet, content: <WalletRulesTab /> },
    { value: 'tiers', label: 'Referral Tiers', icon: Users, content: <ReferralTiersTab /> },
    { value: 'payments', label: 'Payments Config', icon: CreditCard, content: <PaymentsConfigTab /> },
  ];

  return (
    <AdminPageShell
      title="Rules & Limits"
      subtitle="Policy configuration - Rules, limits, tiers, and payment methods"
      tabs={tabs}
      defaultTab="explorer"
      data-testid="rules-limits-page"
    />
  );
}

export default RulesLimitsPage;
