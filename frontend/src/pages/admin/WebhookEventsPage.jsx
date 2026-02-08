import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { RefreshCcw, Webhook, Clock, User, FileText } from 'lucide-react';
import auditLogsService from '@/services/auditLogsService';

export function WebhookEventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    // Get webhook events by filtering audit logs for webhook-related actions
    const res = await auditLogsService.getWebhookEvents({ limit: 100 });
    if (res.success) {
      setEvents(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleEventClick = (event) => {
    setSelectedEvent(event);
    setDrawerOpen(true);
  };

  const columns = [
    { key: 'created_at', label: 'Time', render: (item) => (
      <span className="text-sm">{item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A'}</span>
    )},
    { key: 'action', label: 'Action', render: (item) => <Badge variant="outline">{item.action || 'N/A'}</Badge> },
    { key: 'source', label: 'Source', render: (item) => (
      <Badge className="bg-primary/20 text-primary">{item.meta?.webhook_source || item.source || 'Unknown'}</Badge>
    )},
    { key: 'target', label: 'Target', render: (item) => (
      <span className="text-xs">{item.target_type}: {item.target_id?.slice(0, 8)}...</span>
    )},
    { key: 'status', label: 'Status', render: (item) => (
      <Badge variant={item.meta?.success ? 'default' : 'destructive'}>
        {item.meta?.success ? 'Success' : item.meta?.error ? 'Error' : 'Processed'}
      </Badge>
    )},
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="webhook-events-page">
        <AdminHeader title="Webhook Events" subtitle="Audit log webhook events" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Webhook events (audit logs)" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="webhook-events-page">
      <AdminHeader title="Webhook Events" subtitle="View webhook activity from audit logs" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Info */}
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-3">
            <Webhook className="w-5 h-5 text-primary" />
            <span className="text-sm">Webhook events are filtered from audit_logs.meta for webhook markers (A11/A12/A21)</span>
          </CardContent>
        </Card>

        {/* Filters */}
        <div className="flex justify-between items-center">
          <div className="flex-1 max-w-md">
            <FiltersBar
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search by source, action..."
              filters={[]}
              onClearFilters={() => setSearchQuery('')}
            />
          </div>
          <Button variant="outline" onClick={loadEvents} data-testid="refresh-webhook-events-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Events Table */}
        <DataTableOrCards
          columns={columns}
          data={events.filter(e => 
            !searchQuery ||
            e.action?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            e.meta?.webhook_source?.toLowerCase().includes(searchQuery.toLowerCase())
          )}
          loading={loading}
          emptyMessage="No webhook events found"
          onRowClick={handleEventClick}
        />
      </div>

      {/* Event Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Webhook Event Details"
        description={`ID: ${selectedEvent?.id || 'N/A'}`}
        size="lg"
      >
        {selectedEvent && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Timestamp</Label>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  {selectedEvent.created_at ? new Date(selectedEvent.created_at).toLocaleString() : 'N/A'}
                </p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Action</Label>
                <Badge variant="outline">{selectedEvent.action}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Source</Label>
                <Badge className="bg-primary/20 text-primary">{selectedEvent.meta?.webhook_source || selectedEvent.source}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Target</Label>
                <p className="text-sm">{selectedEvent.target_type}: <code className="bg-muted px-1 rounded">{selectedEvent.target_id}</code></p>
              </div>
            </div>

            <Separator />

            {/* Meta Payload */}
            <div className="space-y-2">
              <Label className="text-muted-foreground flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Meta Payload
              </Label>
              <Card className="bg-muted/30">
                <CardContent className="p-4">
                  <pre className="text-xs overflow-auto max-h-64 whitespace-pre-wrap">
                    {JSON.stringify(selectedEvent.meta, null, 2)}
                  </pre>
                </CardContent>
              </Card>
            </div>

            {/* Admin Info */}
            {selectedEvent.admin_id && (
              <>
                <Separator />
                <div className="space-y-2">
                  <Label className="text-muted-foreground flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Admin
                  </Label>
                  <p className="text-sm">
                    <code className="bg-muted px-2 py-1 rounded">{selectedEvent.admin_id}</code>
                  </p>
                </div>
              </>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export default WebhookEventsPage;
