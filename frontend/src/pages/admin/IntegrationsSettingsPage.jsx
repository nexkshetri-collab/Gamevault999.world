import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { 
  RefreshCcw, Bot, MessageSquare, Gamepad2, Bell, 
  ToggleLeft, AlertTriangle, Lock, Settings
} from 'lucide-react';
import integrationsSettingsService from '@/services/integrationsSettingsService';

const INTEGRATIONS = [
  { key: 'telegram', name: 'Telegram Approvals/Notifications', icon: Bot, description: 'Payment approval notifications via Telegram bot' },
  { key: 'game_provider', name: 'Game Provider Automation', icon: Gamepad2, description: 'Automated game provider adapter' },
  { key: 'chatwoot', name: 'Chatwoot Webhooks', icon: MessageSquare, description: 'Customer support webhook intake' },
  { key: 'push', name: 'Push Notifications (FCM)', icon: Bell, description: 'Firebase Cloud Messaging push notifications' },
];

export function IntegrationsSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState({});
  const [statuses, setStatuses] = useState({});
  const [canWrite, setCanWrite] = useState(false);
  const [toggleLoading, setToggleLoading] = useState({});

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    
    // Try to get system settings
    const settingsRes = await integrationsSettingsService.getSystemSettings();
    
    if (settingsRes.success) {
      setSettings(settingsRes.data || {});
      setCanWrite(true);
    } else {
      setCanWrite(false);
    }

    // Load individual statuses
    const statusPromises = INTEGRATIONS.map(async (int) => {
      const res = await integrationsSettingsService.getIntegrationStatus(int.key);
      return { key: int.key, data: res.data, notAvailable: res.notAvailable };
    });
    
    const results = await Promise.all(statusPromises);
    const newStatuses = {};
    results.forEach(r => { newStatuses[r.key] = r; });
    setStatuses(newStatuses);

    setLoading(false);
  };

  const handleToggle = async (integration, enabled) => {
    if (!canWrite) {
      toast.error('Write access not available in contract');
      return;
    }

    setToggleLoading({ ...toggleLoading, [integration]: true });
    
    const res = await integrationsSettingsService.toggleIntegration(integration, enabled);
    
    if (res.success) {
      toast.success(`${integration} ${enabled ? 'enabled' : 'disabled'}`);
      setSettings({ ...settings, [`${integration}_enabled`]: enabled });
    } else if (res.notAvailable) {
      toast.error('Toggle endpoint not available in contract');
    } else {
      toast.error(res.error || 'Failed to toggle integration');
    }

    setToggleLoading({ ...toggleLoading, [integration]: false });
  };

  const handleTest = async (integration) => {
    let res;
    switch (integration) {
      case 'telegram':
        res = await integrationsSettingsService.testTelegram();
        break;
      case 'chatwoot':
        res = await integrationsSettingsService.testChatwoot();
        break;
      case 'game_provider':
        res = await integrationsSettingsService.testGameProvider('default');
        break;
      case 'push':
        res = await integrationsSettingsService.testPush();
        break;
      default:
        return;
    }

    if (res?.success) {
      toast.success(`Test notification sent for ${integration}`);
    } else if (res?.notAvailable) {
      toast.error('Test endpoint not available');
    } else {
      toast.error(res?.error || 'Test failed');
    }
  };

  return (
    <div className="flex-1 flex flex-col" data-testid="integrations-settings-page">
      <AdminHeader title="Integration Settings" subtitle="Enable/disable platform integrations" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Contract Warning */}
        {!canWrite && !loading && (
          <Card className="bg-yellow-500/10 border-yellow-500/30">
            <CardContent className="p-4 flex items-center gap-3">
              <Lock className="w-5 h-5 text-yellow-500" />
              <div>
                <p className="font-medium text-yellow-500">Read-only Mode</p>
                <p className="text-sm text-muted-foreground">
                  System settings write endpoint not available. Toggles display env-derived status only.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Refresh */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadSettings} data-testid="refresh-settings-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Integration Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {INTEGRATIONS.map((integration) => {
            const status = statuses[integration.key];
            const isEnabled = settings[`${integration.key}_enabled`] ?? status?.data?.enabled;
            const Icon = integration.icon;
            
            return (
              <Card key={integration.key} className="admin-card">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base">{integration.name}</CardTitle>
                        <CardDescription className="text-xs">{integration.description}</CardDescription>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {loading ? (
                    <Skeleton className="h-20 w-full" />
                  ) : status?.notAvailable ? (
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Status endpoint not available</p>
                    </div>
                  ) : (
                    <>
                      {/* Status */}
                      <div className="flex items-center justify-between">
                        <Label className="text-muted-foreground">Status</Label>
                        <StatusBadge status={status?.data?.status || (isEnabled ? 'active' : 'inactive')} />
                      </div>

                      {/* Toggle */}
                      <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                        <div className="flex items-center gap-2">
                          <ToggleLeft className="w-4 h-4 text-muted-foreground" />
                          <Label>Enabled</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          {!canWrite && (
                            <Badge variant="outline" className="text-xs">Read-only</Badge>
                          )}
                          <Switch
                            checked={isEnabled}
                            onCheckedChange={(c) => handleToggle(integration.key, c)}
                            disabled={!canWrite || toggleLoading[integration.key]}
                            data-testid={`toggle-${integration.key}`}
                          />
                        </div>
                      </div>

                      {/* Last Event */}
                      {status?.data?.last_event && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Last Event</span>
                          <span>{new Date(status.data.last_event).toLocaleString()}</span>
                        </div>
                      )}

                      {/* Test Button */}
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="w-full"
                        onClick={() => handleTest(integration.key)}
                        data-testid={`test-${integration.key}`}
                      >
                        Send Test Notification
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Environment Info */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              Environment Configuration
            </CardTitle>
            <CardDescription>Current environment-derived integration settings</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between p-2 rounded bg-muted/30">
                <span className="text-muted-foreground">TELEGRAM_BOT_TOKEN</span>
                <span className="font-mono-data">{settings.telegram_configured ? '✓ Configured' : '— Not set'}</span>
              </div>
              <div className="flex justify-between p-2 rounded bg-muted/30">
                <span className="text-muted-foreground">CHATWOOT_WEBHOOK_URL</span>
                <span className="font-mono-data">{settings.chatwoot_configured ? '✓ Configured' : '— Not set'}</span>
              </div>
              <div className="flex justify-between p-2 rounded bg-muted/30">
                <span className="text-muted-foreground">GAME_PROVIDER_API</span>
                <span className="font-mono-data">{settings.game_provider_configured ? '✓ Configured' : '— Not set'}</span>
              </div>
              <div className="flex justify-between p-2 rounded bg-muted/30">
                <span className="text-muted-foreground">FCM_SERVER_KEY</span>
                <span className="font-mono-data">{settings.push_configured ? '✓ Configured' : '— Not set (stub)'}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default IntegrationsSettingsPage;
