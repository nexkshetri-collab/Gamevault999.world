/**
 * Security & Audit Page - Risk and forensics
 * 
 * Canonical home for:
 * - Risk Alerts (alerts, user scan)
 * - IP / Rate Limits (blocklist, limits)
 * - Audit Logs (filters, export)
 */
import React from 'react';
import { AdminPageShell } from '@/components/admin/AdminPageShell';
import { AlertTriangle, Shield, ClipboardList } from 'lucide-react';

// Import existing components - use default imports
import SecurityPage from './SecurityPage';
import AuditLogsPage from './AuditLogsPage';

function AlertsTab() {
  // SecurityPage handles alerts and IP security
  return <SecurityPage embedded tabFilter="alerts" />;
}

function IpRateLimitsTab() {
  return <SecurityPage embedded tabFilter="ip" />;
}

function AuditTab() {
  return <AuditLogsPage embedded />;
}

export function SecurityAuditPage() {
  const tabs = [
    { value: 'alerts', label: 'Risk Alerts', icon: AlertTriangle, content: <AlertsTab /> },
    { value: 'ip', label: 'IP / Rate Limits', icon: Shield, content: <IpRateLimitsTab /> },
    { value: 'audit', label: 'Audit Logs', icon: ClipboardList, content: <AuditTab /> },
  ];

  return (
    <AdminPageShell
      title="Security & Audit"
      subtitle="Risk management, IP security, and audit trail"
      tabs={tabs}
      defaultTab="alerts"
      data-testid="security-audit-page"
    />
  );
}

export default SecurityAuditPage;
