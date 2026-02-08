/**
 * Integrations Page - External systems and notifications
 * 
 * Canonical home for:
 * - Connections (Telegram/Chatwoot/Email settings)
 * - Webhook Events (delivery/audit)
 * - Notifications Routing
 */
import React from 'react';
import { AdminPageShell } from '@/components/admin/AdminPageShell';
import { Link2, Webhook, Bell } from 'lucide-react';

// Import existing components - use correct export types
import IntegrationsPage from './IntegrationsPage';
import WebhookEventsPage from './WebhookEventsPage';
import NotificationsPage from './NotificationsPage';

function ConnectionsTab() {
  return <IntegrationsPage embedded />;
}

function WebhooksTab() {
  return <WebhookEventsPage embedded />;
}

function NotificationsTab() {
  return <NotificationsPage embedded />;
}

export function IntegrationsPageNew() {
  const tabs = [
    { value: 'connections', label: 'Connections', icon: Link2, content: <ConnectionsTab /> },
    { value: 'webhooks', label: 'Webhook Events', icon: Webhook, content: <WebhooksTab /> },
    { value: 'notifications', label: 'Notifications', icon: Bell, content: <NotificationsTab /> },
  ];

  return (
    <AdminPageShell
      title="Integrations"
      subtitle="External systems - Telegram, Chatwoot, Email, Webhooks, and notifications"
      tabs={tabs}
      defaultTab="connections"
      data-testid="integrations-page"
    />
  );
}

export default IntegrationsPageNew;
