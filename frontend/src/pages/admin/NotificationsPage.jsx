import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { RefreshCcw, Bell, Bot, Send, Mail, Clock, Settings } from 'lucide-react';
import notificationsService from '@/services/notificationsService';

export function NotificationsPage() {
  const [loading, setLoading] = useState(true);
  const [inbox, setInbox] = useState({ data: [], notAvailable: false });
  const [bots, setBots] = useState({ data: [], notAvailable: false });
  const [routingRules, setRoutingRules] = useState({ data: [], notAvailable: false });
  const [categories, setCategories] = useState([]);
  const [selectedBot, setSelectedBot] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const [testLoading, setTestLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    
    const [inboxRes, botsRes, rulesRes, categoriesRes] = await Promise.all([
      notificationsService.getInbox({ limit: 20 }),
      notificationsService.getBots(),
      notificationsService.getRoutingRules(),
      notificationsService.getCategories(),
    ]);

    setInbox({ data: inboxRes.data?.items || inboxRes.data || [], notAvailable: inboxRes.notAvailable });
    setBots({ data: botsRes.data || [], notAvailable: botsRes.notAvailable });
    setRoutingRules({ data: rulesRes.data || [], notAvailable: rulesRes.notAvailable });
    if (categoriesRes.success) setCategories(categoriesRes.data || []);

    setLoading(false);
  };

  const handleAssignBot = async () => {
    if (!selectedBot || !selectedCategory) {
      toast.error('Please select both bot and category');
      return;
    }

    const res = await notificationsService.assignBotToCategory(selectedBot, selectedCategory);
    if (res.success) {
      toast.success('Bot assigned to category');
      loadData();
    } else {
      toast.error(res.error || 'Failed to assign bot');
    }
  };

  const handleTestSend = async () => {
    if (!testMessage.trim()) {
      toast.error('Please enter a test message');
      return;
    }

    setTestLoading(true);
    const res = await notificationsService.testSend({ message: testMessage, category: selectedCategory || 'general' });
    if (res.success) {
      toast.success('Test notification sent');
      setTestMessage('');
    } else if (res.notAvailable) {
      toast.error('Test send endpoint not available');
    } else {
      toast.error(res.error || 'Failed to send test');
    }
    setTestLoading(false);
  };

  const handleToggleRule = async (rule, field, value) => {
    const res = await notificationsService.updateRoutingRule(rule.id, { [field]: value });
    if (res.success) {
      toast.success('Rule updated');
      loadData();
    } else {
      toast.error(res.error || 'Failed to update rule');
    }
  };

  const inboxColumns = [
    { key: 'created_at', label: 'Time', render: (item) => (
      <span className="text-sm">{item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A'}</span>
    )},
    { key: 'type', label: 'Type', render: (item) => <Badge variant="outline">{item.type || 'General'}</Badge> },
    { key: 'title', label: 'Title', render: (item) => <span className="font-medium">{item.title || 'No title'}</span> },
    { key: 'read', label: 'Status', render: (item) => (
      <StatusBadge status={item.read ? 'completed' : 'pending'} label={item.read ? 'Read' : 'Unread'} />
    )},
  ];

  return (
    <div className="flex-1 flex flex-col" data-testid="notifications-page">
      <AdminHeader title="Notifications & Bots" subtitle="Manage notification routing and bots (A21)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadData} data-testid="refresh-notifications-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bot Assignment */}
          <Card className="admin-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-primary" />
                Bot Assignment
              </CardTitle>
              <CardDescription>Assign Telegram bots to notification categories</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {bots.notAvailable ? (
                <NotAvailableState feature="Bots configuration" />
              ) : loading ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <>
                  <div className="space-y-3">
                    {bots.data.length > 0 ? (
                      bots.data.map((bot, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                          <div>
                            <p className="font-medium">{bot.name || bot.username}</p>
                            <p className="text-xs text-muted-foreground">Category: {bot.assigned_category || 'None'}</p>
                          </div>
                          <StatusBadge status={bot.active ? 'active' : 'inactive'} />
                        </div>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-sm">No bots configured</p>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <Label>Assign Bot to Category</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <Select value={selectedBot} onValueChange={setSelectedBot}>
                        <SelectTrigger data-testid="select-bot">
                          <SelectValue placeholder="Select Bot" />
                        </SelectTrigger>
                        <SelectContent>
                          {bots.data.map((bot, idx) => (
                            <SelectItem key={idx} value={bot.id || bot.username}>{bot.name || bot.username}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                        <SelectTrigger data-testid="select-category">
                          <SelectValue placeholder="Select Category" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.length > 0 ? (
                            categories.map((cat, idx) => (
                              <SelectItem key={idx} value={cat.value || cat}>{cat.label || cat}</SelectItem>
                            ))
                          ) : (
                            <>
                              <SelectItem value="payments">Payment Approvals</SelectItem>
                              <SelectItem value="risk">Risk Alerts</SelectItem>
                              <SelectItem value="general">General Notifications</SelectItem>
                            </>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button onClick={handleAssignBot} disabled={!selectedBot || !selectedCategory} data-testid="assign-bot-btn">
                      Assign Bot
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Test Send */}
          <Card className="admin-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                Test Notification
              </CardTitle>
              <CardDescription>Send a test notification to verify routing</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Test Message</Label>
                <Textarea
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  placeholder="Enter test notification message..."
                  rows={3}
                  data-testid="test-message-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Category (optional)</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger data-testid="test-category-select">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="payments">Payment Approvals</SelectItem>
                    <SelectItem value="risk">Risk Alerts</SelectItem>
                    <SelectItem value="general">General</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleTestSend} disabled={testLoading || !testMessage.trim()} data-testid="send-test-btn">
                {testLoading ? 'Sending...' : 'Send Test'}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Routing Rules */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              Routing Rules
            </CardTitle>
            <CardDescription>Configure cooldowns, quiet hours, and enable/disable per event</CardDescription>
          </CardHeader>
          <CardContent>
            {routingRules.notAvailable ? (
              <NotAvailableState feature="Routing rules" />
            ) : loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : routingRules.data.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-4">No routing rules configured</p>
            ) : (
              <div className="space-y-3">
                {routingRules.data.map((rule, idx) => (
                  <div key={idx} className="flex items-center justify-between p-4 rounded-lg bg-muted/30 border border-border">
                    <div className="flex-1">
                      <p className="font-medium">{rule.event_type || rule.name}</p>
                      <div className="flex items-center gap-4 mt-1">
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Cooldown: {rule.cooldown_minutes || 0} min
                        </span>
                        {rule.quiet_hours && (
                          <span className="text-xs text-muted-foreground">
                            Quiet: {rule.quiet_hours.start || '22:00'} - {rule.quiet_hours.end || '08:00'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Label className="text-xs">Enabled</Label>
                        <Switch
                          checked={rule.enabled !== false}
                          onCheckedChange={(c) => handleToggleRule(rule, 'enabled', c)}
                          data-testid={`rule-toggle-${idx}`}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Admin Inbox */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-primary" />
              Admin Notification Inbox
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inbox.notAvailable ? (
              <NotAvailableState feature="Admin inbox" />
            ) : (
              <DataTableOrCards
                columns={inboxColumns}
                data={inbox.data}
                loading={loading}
                emptyMessage="No notifications in inbox"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default NotificationsPage;
