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
import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RefreshCcw, FileText, User, Clock, Calendar as CalendarIcon, Search } from 'lucide-react';
import { format } from 'date-fns';
import auditLogsService from '@/services/auditLogsService';

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [adminFilter, setAdminFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [targetFilter, setTargetFilter] = useState('all');
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedLog, setSelectedLog] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [actionTypes, setActionTypes] = useState([]);
  const [targetTypes, setTargetTypes] = useState([]);

  useEffect(() => {
    loadLogs();
    loadFilterOptions();
  }, [actionFilter, targetFilter]);

  const loadLogs = async () => {
    setLoading(true);
    const params = {};
    if (actionFilter && actionFilter !== 'all') params.action = actionFilter;
    if (targetFilter && targetFilter !== 'all') params.target_type = targetFilter;
    if (dateRange.from) params.from_date = dateRange.from.toISOString();
    if (dateRange.to) params.to_date = dateRange.to.toISOString();
    
    const res = await auditLogsService.list(params);
    if (res.success) {
      setLogs(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const loadFilterOptions = async () => {
    const [actionsRes, targetsRes] = await Promise.all([
      auditLogsService.getActionTypes(),
      auditLogsService.getTargetTypes(),
    ]);
    if (actionsRes.success) setActionTypes(actionsRes.data || []);
    if (targetsRes.success) setTargetTypes(targetsRes.data || []);
  };

  const searchByAdmin = async () => {
    if (!adminFilter.trim()) return;
    setLoading(true);
    const res = await auditLogsService.getByAdmin(adminFilter);
    if (res.success) {
      setLogs(res.data?.items || res.data || []);
    }
    setLoading(false);
  };

  const handleLogClick = (log) => {
    setSelectedLog(log);
    setDrawerOpen(true);
  };

  const columns = [
    { key: 'created_at', label: 'Time', render: (item) => (
      <span className="text-sm font-mono-data">{item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A'}</span>
    )},
    { key: 'admin_id', label: 'Admin', render: (item) => (
      <span className="text-xs">{item.admin_id?.slice(0, 8) || 'System'}...</span>
    )},
    { key: 'action', label: 'Action', render: (item) => <Badge variant="outline">{item.action || 'N/A'}</Badge> },
    { key: 'target', label: 'Target', render: (item) => (
      <span className="text-xs">{item.target_type}: {item.target_id?.slice(0, 8)}...</span>
    )},
    { key: 'ip', label: 'IP', render: (item) => <code className="text-xs">{item.ip_address || 'N/A'}</code> },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="audit-logs-page">
        <AdminHeader title="Audit Logs" subtitle="System activity logs" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Audit logs (A11/A12/A21)" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="audit-logs-page">
      <AdminHeader title="Audit Logs" subtitle="View all system activity and admin actions" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Search by Admin */}
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="flex gap-3">
              <div className="flex-1 relative max-w-md">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={adminFilter}
                  onChange={(e) => setAdminFilter(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchByAdmin()}
                  placeholder="Search by Admin ID..."
                  className="pl-9"
                  data-testid="admin-search-input"
                />
              </div>
              <Button onClick={searchByAdmin} data-testid="search-admin-btn">
                <Search className="w-4 h-4 mr-2" />
                Search
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Filters */}
        <FiltersBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Filter logs..."
          filters={[
            {
              key: 'action',
              label: 'Action',
              value: actionFilter,
              onChange: setActionFilter,
              options: Array.isArray(actionTypes) ? actionTypes.map(a => ({ 
                value: typeof a === 'object' ? a.id : a, 
                label: typeof a === 'object' ? a.name : a 
              })) : [],
            },
            {
              key: 'target',
              label: 'Target Type',
              value: targetFilter,
              onChange: setTargetFilter,
              options: Array.isArray(targetTypes) ? targetTypes.map(t => ({ 
                value: typeof t === 'object' ? t.id : t, 
                label: typeof t === 'object' ? t.name : t 
              })) : [],
            },
          ]}
          onClearFilters={() => { 
            setSearchQuery(''); 
            setActionFilter('all'); 
            setTargetFilter('all');
            setAdminFilter('');
            setDateRange({ from: null, to: null });
            loadLogs();
          }}
        />

        {/* Date Range */}
        <div className="flex items-center gap-3">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-[200px] justify-start text-left font-normal" data-testid="date-from-btn">
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange.from ? format(dateRange.from, "PPP") : "From date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={dateRange.from}
                onSelect={(date) => setDateRange({ ...dateRange, from: date })}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          <span className="text-muted-foreground">to</span>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-[200px] justify-start text-left font-normal" data-testid="date-to-btn">
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange.to ? format(dateRange.to, "PPP") : "To date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={dateRange.to}
                onSelect={(date) => setDateRange({ ...dateRange, to: date })}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          <Button onClick={loadLogs} data-testid="apply-date-filter-btn">Apply</Button>
          <Button variant="outline" onClick={loadLogs} data-testid="refresh-logs-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Logs Table */}
        <DataTableOrCards
          columns={columns}
          data={logs.filter(l => 
            !searchQuery ||
            l.action?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            l.target_type?.toLowerCase().includes(searchQuery.toLowerCase())
          )}
          loading={loading}
          emptyMessage="No audit logs found"
          onRowClick={handleLogClick}
        />
      </div>

      {/* Log Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Audit Log Details"
        description={`ID: ${selectedLog?.id || 'N/A'}`}
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Timestamp</Label>
                <p className="flex items-center gap-2 font-mono-data">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  {selectedLog.created_at ? new Date(selectedLog.created_at).toLocaleString() : 'N/A'}
                </p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Admin ID</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedLog.admin_id || 'System'}</code>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Action</Label>
                <Badge variant="outline" className="text-base">{selectedLog.action}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Target</Label>
                <p className="text-sm">{selectedLog.target_type}: <code className="bg-muted px-1 rounded">{selectedLog.target_id}</code></p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">IP Address</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedLog.ip_address || 'N/A'}</code>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">User Agent</Label>
                <p className="text-xs text-muted-foreground truncate">{selectedLog.user_agent || 'N/A'}</p>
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
                  <pre className="text-xs overflow-auto max-h-64 whitespace-pre-wrap font-mono-data">
                    {JSON.stringify(selectedLog.meta, null, 2) || 'No meta data'}
                  </pre>
                </CardContent>
              </Card>
            </div>

            {/* Changes */}
            {selectedLog.changes && (
              <>
                <Separator />
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Changes</Label>
                  <Card className="bg-muted/30">
                    <CardContent className="p-4">
                      <pre className="text-xs overflow-auto max-h-48 whitespace-pre-wrap font-mono-data">
                        {JSON.stringify(selectedLog.changes, null, 2)}
                      </pre>
                    </CardContent>
                  </Card>
                </div>
              </>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export default AuditLogsPage;
