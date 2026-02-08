import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { 
  RefreshCcw, Bot, Gamepad2, MessageSquare, Save, 
  TestTube, Send, Trash2, Eye, EyeOff, ExternalLink,
  Mail, Activity, Clock, AlertTriangle, CheckCircle, Settings
} from 'lucide-react';
import integrationsSettingsService from '@/services/integrationsSettingsService';
import providerService from '@/services/providerService';

export function IntegrationsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [testing, setTesting] = useState({});
  const [showSecrets, setShowSecrets] = useState({});
  const [expandedSections, setExpandedSections] = useState({ telegram: false, chatwoot: false });
  
  // Telegram settings
  const [telegram, setTelegram] = useState({
    bot_token: '',
    chat_id: '',
    enabled: true
  });
  const [telegramSource, setTelegramSource] = useState('environment');
  const [telegramStatus, setTelegramStatus] = useState(null);
  
  // Chatwoot settings
  const [chatwoot, setChatwoot] = useState({
    api_base: '',
    account_id: '',
    api_key: '',
    enabled: true
  });
  const [chatwootSource, setChatwootSource] = useState('environment');
  const [chatwootStatus, setChatwootStatus] = useState(null);
  
  // Email settings
  const [emailStatus, setEmailStatus] = useState(null);
  const [testEmail, setTestEmail] = useState('');
  
  // Game Automation status (managed in Game Providers page)
  const [gameAutomationStatus, setGameAutomationStatus] = useState(null);

  useEffect(() => {
    loadAllSettings();
  }, []);

  const loadAllSettings = async () => {
    setLoading(true);
    
    // Load integration settings
    const settingsRes = await integrationsSettingsService.getAllIntegrationSettings();
    
    if (settingsRes.success && settingsRes.data) {
      const data = settingsRes.data;
      
      // Load Telegram settings
      if (data.telegram) {
        setTelegram(prev => ({
          ...prev,
          bot_token: data.telegram.bot_token || '',
          chat_id: data.telegram.chat_id || '',
          enabled: data.telegram.enabled !== false
        }));
        setTelegramSource(data.telegram.source || 'environment');
      }
      
      // Load Chatwoot settings
      if (data.chatwoot) {
        setChatwoot(prev => ({
          ...prev,
          api_base: data.chatwoot.api_base || '',
          account_id: data.chatwoot.account_id || '',
          api_key: data.chatwoot.api_key || '',
          enabled: data.chatwoot.enabled !== false
        }));
        setChatwootSource(data.chatwoot.source || 'environment');
      }
      
      // Load Game Automation status
      if (data.game_automation) {
        setGameAutomationStatus({
          configured: !!data.game_automation.base_url,
          base_url: data.game_automation.base_url,
          enabled: data.game_automation.enabled
        });
      }
    }
    
    // Load statuses
    const [telegramRes, chatwootRes, emailRes] = await Promise.all([
      providerService.getTelegramWebhookStatus(),
      providerService.getChatwootWebhookStatus(),
      integrationsSettingsService.getEmailStatus(),
    ]);
    
    setTelegramStatus(telegramRes.data);
    setChatwootStatus(chatwootRes.data);
    setEmailStatus(emailRes.data);
    
    setLoading(false);
  };

  const handleSaveTelegram = async () => {
    setSaving({ ...saving, telegram: true });
    const res = await integrationsSettingsService.updateTelegramSettings({
      bot_token: telegram.bot_token,
      chat_id: telegram.chat_id,
      enabled: telegram.enabled
    });
    
    if (res.success) {
      toast.success('Telegram settings saved');
      setTelegramSource('database');
    } else {
      toast.error(res.error || 'Failed to save');
    }
    setSaving({ ...saving, telegram: false });
  };

  const handleSaveChatwoot = async () => {
    setSaving({ ...saving, chatwoot: true });
    const res = await integrationsSettingsService.updateChatwootSettings({
      api_base: chatwoot.api_base,
      account_id: chatwoot.account_id,
      api_key: chatwoot.api_key,
      enabled: chatwoot.enabled
    });
    
    if (res.success) {
      toast.success('Chatwoot settings saved');
      setChatwootSource('database');
    } else {
      toast.error(res.error || 'Failed to save');
    }
    setSaving({ ...saving, chatwoot: false });
  };

  const handleTestTelegram = async () => {
    setTesting({ ...testing, telegram: true });
    const res = await integrationsSettingsService.testTelegramConnection();
    
    if (res.success && res.data?.success) {
      toast.success(res.data.message || 'Telegram connection successful');
    } else {
      toast.error(res.data?.message || res.error || 'Test failed');
    }
    setTesting({ ...testing, telegram: false });
  };

  const handleSendTestMessage = async () => {
    setTesting({ ...testing, telegramMessage: true });
    const res = await integrationsSettingsService.sendTelegramTestMessage();
    
    if (res.success && res.data?.success) {
      toast.success('Test message sent to Telegram');
    } else {
      toast.error(res.data?.message || res.error || 'Failed to send test message');
    }
    setTesting({ ...testing, telegramMessage: false });
  };

  const handleTestEmail = async () => {
    if (!testEmail) {
      toast.error('Please enter an email address');
      return;
    }
    setTesting({ ...testing, email: true });
    try {
      const res = await integrationsSettingsService.testEmail(testEmail);
      if (res.data?.success) {
        toast.success(`Test email sent to ${testEmail}`);
      } else {
        toast.error(res.data?.message || 'Failed to send test email');
      }
    } catch (err) {
      toast.error('Failed to send test email');
    }
    setTesting({ ...testing, email: false });
  };

  const handleDeleteSettings = async (key) => {
    const res = await integrationsSettingsService.deleteIntegrationSettings(key);
    if (res.success) {
      toast.success(`${key} settings deleted, using environment variables`);
      loadAllSettings();
    } else {
      toast.error(res.error || 'Failed to delete');
    }
  };

  const toggleShowSecret = (key) => {
    setShowSecrets({ ...showSecrets, [key]: !showSecrets[key] });
  };

  const toggleSection = (section) => {
    setExpandedSections({ ...expandedSections, [section]: !expandedSections[section] });
  };

  const SourceBadge = ({ source }) => (
    <Badge variant={source === 'database' ? 'default' : 'secondary'} className="text-xs">
      {source === 'database' ? 'Database' : 'Environment'}
    </Badge>
  );

  if (loading) {
    return (
      <div className="flex-1 flex flex-col" data-testid="integrations-page">
        <AdminHeader title="Integrations" subtitle="Configure and monitor all integrations" />
        <div className="flex-1 p-6 space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="integrations-page">
      <AdminHeader title="Integrations" subtitle="Configure and monitor all external integrations" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh Button */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadAllSettings} data-testid="refresh-integrations-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh All
          </Button>
        </div>

        {/* Integration Summary */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="text-lg">Integration Status Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center p-4 rounded-lg bg-muted/30">
                <Bot className="w-6 h-6 mx-auto mb-2 text-blue-500" />
                <StatusBadge status={telegram.bot_token ? 'active' : 'not_configured'} />
                <p className="text-sm text-muted-foreground mt-1">Telegram</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-muted/30">
                <Gamepad2 className="w-6 h-6 mx-auto mb-2 text-green-500" />
                <StatusBadge status={gameAutomationStatus?.configured ? 'active' : 'not_configured'} />
                <p className="text-sm text-muted-foreground mt-1">Game Automation</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-muted/30">
                <MessageSquare className="w-6 h-6 mx-auto mb-2 text-purple-500" />
                <StatusBadge status={chatwoot.api_key ? 'active' : 'not_configured'} />
                <p className="text-sm text-muted-foreground mt-1">Chatwoot</p>
              </div>
              <div className="text-center p-4 rounded-lg bg-muted/30">
                <Mail className="w-6 h-6 mx-auto mb-2 text-orange-500" />
                <StatusBadge status={emailStatus?.configured ? 'active' : 'not_configured'} />
                <p className="text-sm text-muted-foreground mt-1">Email</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Telegram Settings */}
        <Card className="admin-card">
          <CardHeader className="cursor-pointer" onClick={() => toggleSection('telegram')}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-blue-500" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Telegram Bot
                    {telegram.bot_token ? (
                      <Badge variant="default" className="bg-green-500">Connected</Badge>
                    ) : (
                      <Badge variant="secondary">Not Configured</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Payment approval notifications via Telegram</CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SourceBadge source={telegramSource} />
                <Button variant="ghost" size="sm">
                  <Settings className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          
          {expandedSections.telegram && (
            <CardContent className="space-y-4 border-t pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="telegram-token">Bot Token</Label>
                  <div className="relative">
                    <Input
                      id="telegram-token"
                      type={showSecrets.telegramToken ? 'text' : 'password'}
                      placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                      value={telegram.bot_token}
                      onChange={(e) => setTelegram({ ...telegram, bot_token: e.target.value })}
                      data-testid="telegram-token-input"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3"
                      onClick={() => toggleShowSecret('telegramToken')}
                    >
                      {showSecrets.telegramToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="telegram-chat">Chat ID</Label>
                  <Input
                    id="telegram-chat"
                    type="text"
                    placeholder="1376401474"
                    value={telegram.chat_id}
                    onChange={(e) => setTelegram({ ...telegram, chat_id: e.target.value })}
                    data-testid="telegram-chat-input"
                  />
                </div>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                <Label>Enabled</Label>
                <Switch
                  checked={telegram.enabled}
                  onCheckedChange={(c) => setTelegram({ ...telegram, enabled: c })}
                  data-testid="telegram-enabled-switch"
                />
              </div>
              
              <Separator />
              
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleSaveTelegram} disabled={saving.telegram} data-testid="save-telegram-btn">
                  <Save className="w-4 h-4 mr-2" />
                  {saving.telegram ? 'Saving...' : 'Save'}
                </Button>
                <Button variant="outline" onClick={handleTestTelegram} disabled={testing.telegram} data-testid="test-telegram-btn">
                  <TestTube className="w-4 h-4 mr-2" />
                  {testing.telegram ? 'Testing...' : 'Test'}
                </Button>
                <Button variant="outline" onClick={handleSendTestMessage} disabled={testing.telegramMessage} data-testid="send-test-telegram-btn">
                  <Send className="w-4 h-4 mr-2" />
                  {testing.telegramMessage ? 'Sending...' : 'Send Test'}
                </Button>
                {telegramSource === 'database' && (
                  <Button variant="destructive" size="sm" onClick={() => handleDeleteSettings('telegram')} data-testid="delete-telegram-btn">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Revert to Env
                  </Button>
                )}
              </div>
            </CardContent>
          )}
        </Card>

        {/* Game Automation - Link to Game Providers */}
        <Card className="admin-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                  <Gamepad2 className="w-5 h-5 text-green-500" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Game Automation API
                    {gameAutomationStatus?.configured ? (
                      <Badge variant="default" className="bg-green-500">Connected</Badge>
                    ) : (
                      <Badge variant="secondary">Not Configured</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Game provider automation service</CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
              <div>
                {gameAutomationStatus?.configured ? (
                  <p className="text-sm">
                    Base URL: <code className="bg-muted px-2 py-1 rounded">{gameAutomationStatus.base_url}</code>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Configure game automation and manage providers in one place.
                  </p>
                )}
              </div>
              <Button asChild>
                <Link to="/admin/game-providers">
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Manage Game Providers
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Chatwoot Settings */}
        <Card className="admin-card">
          <CardHeader className="cursor-pointer" onClick={() => toggleSection('chatwoot')}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5 text-purple-500" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Chatwoot
                    {chatwoot.api_key ? (
                      <Badge variant="default" className="bg-green-500">Connected</Badge>
                    ) : (
                      <Badge variant="secondary">Not Configured</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Customer support webhook integration</CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SourceBadge source={chatwootSource} />
                <Button variant="ghost" size="sm">
                  <Settings className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          
          {expandedSections.chatwoot && (
            <CardContent className="space-y-4 border-t pt-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="chatwoot-base">API Base URL</Label>
                  <Input
                    id="chatwoot-base"
                    type="text"
                    placeholder="https://app.chatwoot.com"
                    value={chatwoot.api_base}
                    onChange={(e) => setChatwoot({ ...chatwoot, api_base: e.target.value })}
                    data-testid="chatwoot-base-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="chatwoot-account">Account ID</Label>
                  <Input
                    id="chatwoot-account"
                    type="text"
                    placeholder="12345"
                    value={chatwoot.account_id}
                    onChange={(e) => setChatwoot({ ...chatwoot, account_id: e.target.value })}
                    data-testid="chatwoot-account-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="chatwoot-key">API Key</Label>
                  <div className="relative">
                    <Input
                      id="chatwoot-key"
                      type={showSecrets.chatwootKey ? 'text' : 'password'}
                      placeholder="your-api-key"
                      value={chatwoot.api_key}
                      onChange={(e) => setChatwoot({ ...chatwoot, api_key: e.target.value })}
                      data-testid="chatwoot-key-input"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3"
                      onClick={() => toggleShowSecret('chatwootKey')}
                    >
                      {showSecrets.chatwootKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                <Label>Enabled</Label>
                <Switch
                  checked={chatwoot.enabled}
                  onCheckedChange={(c) => setChatwoot({ ...chatwoot, enabled: c })}
                  data-testid="chatwoot-enabled-switch"
                />
              </div>
              
              <Separator />
              
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleSaveChatwoot} disabled={saving.chatwoot} data-testid="save-chatwoot-btn">
                  <Save className="w-4 h-4 mr-2" />
                  {saving.chatwoot ? 'Saving...' : 'Save'}
                </Button>
                {chatwootSource === 'database' && (
                  <Button variant="destructive" size="sm" onClick={() => handleDeleteSettings('chatwoot')} data-testid="delete-chatwoot-btn">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Revert to Env
                  </Button>
                )}
              </div>
            </CardContent>
          )}
        </Card>

        {/* Email Notifications */}
        <Card className="admin-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-orange-500" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Email Notifications
                    {emailStatus?.configured ? (
                      <Badge variant="default" className="bg-green-500">Connected</Badge>
                    ) : (
                      <Badge variant="secondary">Not Configured</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Resend integration for transactional emails</CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {emailStatus?.configured ? (
              <div className="text-sm text-muted-foreground space-y-1 p-3 bg-muted/30 rounded-lg">
                <p>Sender: <code className="bg-muted px-2 py-0.5 rounded">{emailStatus.sender_email}</code></p>
                <p>Platform: {emailStatus.platform_name}</p>
              </div>
            ) : (
              <div className="text-sm text-amber-500 flex items-center gap-2 p-3 bg-amber-500/10 rounded-lg">
                <AlertTriangle className="w-4 h-4" />
                Add RESEND_API_KEY to backend/.env to enable email notifications
              </div>
            )}
            
            <div className="flex gap-2 items-center">
              <Input
                type="email"
                placeholder="test@example.com"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="max-w-xs"
                data-testid="email-test-input"
              />
              <Button
                variant="outline"
                onClick={handleTestEmail}
                disabled={testing.email || !emailStatus?.configured}
                data-testid="test-email-btn"
              >
                {testing.email ? (
                  <Activity className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Send Test
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default IntegrationsPage;
