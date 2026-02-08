import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AdminHeader } from '@/components/admin/AdminHeader';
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
  TestTube, Send, Trash2, Eye, EyeOff, ExternalLink
} from 'lucide-react';
import integrationsSettingsService from '@/services/integrationsSettingsService';

export function IntegrationCredentialsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [testing, setTesting] = useState({});
  const [showSecrets, setShowSecrets] = useState({});
  
  // Telegram settings
  const [telegram, setTelegram] = useState({
    bot_token: '',
    chat_id: '',
    enabled: true
  });
  const [telegramSource, setTelegramSource] = useState('environment');
  
  // Chatwoot settings
  const [chatwoot, setChatwoot] = useState({
    api_base: '',
    account_id: '',
    api_key: '',
    enabled: true
  });
  const [chatwootSource, setChatwootSource] = useState('environment');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    const res = await integrationsSettingsService.getAllIntegrationSettings();
    
    if (res.success && res.data) {
      const data = res.data;
      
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
    }
    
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

  const handleDeleteSettings = async (key) => {
    const res = await integrationsSettingsService.deleteIntegrationSettings(key);
    if (res.success) {
      toast.success(`${key} settings deleted, using environment variables`);
      loadSettings();
    } else {
      toast.error(res.error || 'Failed to delete');
    }
  };

  const toggleShowSecret = (key) => {
    setShowSecrets({ ...showSecrets, [key]: !showSecrets[key] });
  };

  const SourceBadge = ({ source }) => (
    <Badge variant={source === 'database' ? 'default' : 'secondary'} className="text-xs">
      {source === 'database' ? 'Database' : 'Environment'}
    </Badge>
  );

  if (loading) {
    return (
      <div className="flex-1 flex flex-col" data-testid="integration-credentials-page">
        <AdminHeader title="Integration Credentials" subtitle="Configure API keys and secrets" />
        <div className="flex-1 p-6 space-y-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="integration-credentials-page">
      <AdminHeader title="Integration Credentials" subtitle="Configure API keys and secrets from the admin panel" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh Button */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadSettings} data-testid="refresh-settings-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Telegram Settings */}
        <Card className="admin-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-blue-500" />
                </div>
                <div>
                  <CardTitle className="text-lg">Telegram Bot</CardTitle>
                  <CardDescription>Configure Telegram bot for payment notifications</CardDescription>
                </div>
              </div>
              <SourceBadge source={telegramSource} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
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
              <div className="flex items-center gap-2">
                <Label>Enabled</Label>
              </div>
              <Switch
                checked={telegram.enabled}
                onCheckedChange={(c) => setTelegram({ ...telegram, enabled: c })}
                data-testid="telegram-enabled-switch"
              />
            </div>
            
            <Separator />
            
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={handleSaveTelegram}
                disabled={saving.telegram}
                data-testid="save-telegram-btn"
              >
                <Save className="w-4 h-4 mr-2" />
                {saving.telegram ? 'Saving...' : 'Save Settings'}
              </Button>
              <Button
                variant="outline"
                onClick={handleTestTelegram}
                disabled={testing.telegram}
                data-testid="test-telegram-btn"
              >
                <TestTube className="w-4 h-4 mr-2" />
                {testing.telegram ? 'Testing...' : 'Test Connection'}
              </Button>
              <Button
                variant="outline"
                onClick={handleSendTestMessage}
                disabled={testing.telegramMessage}
                data-testid="send-test-telegram-btn"
              >
                <Send className="w-4 h-4 mr-2" />
                {testing.telegramMessage ? 'Sending...' : 'Send Test Message'}
              </Button>
              {telegramSource === 'database' && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDeleteSettings('telegram')}
                  data-testid="delete-telegram-btn"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Revert to Env
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Game Automation - Link to Game Providers */}
        <Card className="admin-card border-dashed">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                  <Gamepad2 className="w-5 h-5 text-green-500" />
                </div>
                <div>
                  <CardTitle className="text-lg">Game Automation API</CardTitle>
                  <CardDescription>Game provider automation is now managed in Game Providers</CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
              <p className="text-sm text-muted-foreground">
                Configure game automation settings, test connections, and manage providers all in one place.
              </p>
              <Button asChild>
                <Link to="/admin/game-providers">
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Go to Game Providers
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Chatwoot Settings */}
        <Card className="admin-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5 text-purple-500" />
                </div>
                <div>
                  <CardTitle className="text-lg">Chatwoot</CardTitle>
                  <CardDescription>Configure Chatwoot customer support integration</CardDescription>
                </div>
              </div>
              <SourceBadge source={chatwootSource} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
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
              <div className="flex items-center gap-2">
                <Label>Enabled</Label>
              </div>
              <Switch
                checked={chatwoot.enabled}
                onCheckedChange={(c) => setChatwoot({ ...chatwoot, enabled: c })}
                data-testid="chatwoot-enabled-switch"
              />
            </div>
            
            <Separator />
            
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={handleSaveChatwoot}
                disabled={saving.chatwoot}
                data-testid="save-chatwoot-btn"
              >
                <Save className="w-4 h-4 mr-2" />
                {saving.chatwoot ? 'Saving...' : 'Save Settings'}
              </Button>
              {chatwootSource === 'database' && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDeleteSettings('chatwoot')}
                  data-testid="delete-chatwoot-btn"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Revert to Env
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default IntegrationCredentialsPage;
