import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { 
  Shield, RefreshCcw, AlertTriangle, Ban, Search, 
  Activity, Lock, Unlock, User, Clock 
} from 'lucide-react';
import securityService from '@/services/securityService';
import { PermissionGatedButton, PermissionGate } from '@/components/admin/PermissionGatedButton';
import { usePermissions } from '@/context/PermissionsContext';

export function SecurityPage() {
  const [loading, setLoading] = useState(true);
  const [rateLimits, setRateLimits] = useState({ data: null, notAvailable: false });
  const [anomalyFlags, setAnomalyFlags] = useState({ data: [], notAvailable: false });
  const [riskAlerts, setRiskAlerts] = useState({ data: [], notAvailable: false });
  const [ipBlocklist, setIPBlocklist] = useState({ data: [], notAvailable: false });
  const [scanUserId, setScanUserId] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [blockIP, setBlockIP] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    
    const [rateLimitRes, anomalyRes, riskRes, ipRes] = await Promise.all([
      securityService.getRateLimitStatus(),
      securityService.getAnomalyFlags(),
      securityService.getRiskAlerts(),
      securityService.getIPBlocklist(),
    ]);

    setRateLimits({ data: rateLimitRes.data?.limits || rateLimitRes.data || {}, notAvailable: rateLimitRes.notAvailable });
    setAnomalyFlags({ data: Array.isArray(anomalyRes.data?.flags) ? anomalyRes.data.flags : Array.isArray(anomalyRes.data) ? anomalyRes.data : [], notAvailable: anomalyRes.notAvailable });
    setRiskAlerts({ data: Array.isArray(riskRes.data?.alerts) ? riskRes.data.alerts : Array.isArray(riskRes.data) ? riskRes.data : [], notAvailable: riskRes.notAvailable });
    setIPBlocklist({ data: Array.isArray(ipRes.data?.blocked_ips) ? ipRes.data.blocked_ips : Array.isArray(ipRes.data) ? ipRes.data : [], notAvailable: ipRes.notAvailable });

    setLoading(false);
  };

  const handleScanUser = async () => {
    if (!scanUserId.trim()) return;
    setScanLoading(true);
    const res = await securityService.scanUser(scanUserId);
    if (res.success) {
      toast.success('User scan completed');
      loadData();
    } else if (res.notAvailable) {
      toast.error('User scan endpoint not available');
    } else {
      toast.error(res.error || 'Scan failed');
    }
    setScanLoading(false);
  };

  const handleBlockIP = async () => {
    if (!blockIP.trim()) return;
    const res = await securityService.blockIP(blockIP, blockReason || 'Manually blocked');
    if (res.success) {
      toast.success('IP blocked');
      setBlockIP('');
      setBlockReason('');
      loadData();
    } else {
      toast.error(res.error || 'Failed to block IP');
    }
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { type, data } = confirmDialog;
    let res;

    switch (type) {
      case 'unblock-ip':
        res = await securityService.unblockIP(data.ip);
        break;
      case 'acknowledge-alert':
        res = await securityService.acknowledgeAlert(data.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(type === 'unblock-ip' ? 'IP unblocked' : 'Alert acknowledged');
      loadData();
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, type: '', data: null });
  };

  const anomalyColumns = [
    { key: 'user_id', label: 'User', render: (item) => <span className="font-mono-data text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'type', label: 'Flag Type', render: (item) => <Badge variant="outline">{item.type || item.flag_type}</Badge> },
    { key: 'severity', label: 'Severity', render: (item) => <StatusBadge status={item.severity || 'medium'} /> },
    { key: 'message', label: 'Message', render: (item) => <span className="text-sm">{item.message || item.description}</span> },
    { key: 'created_at', label: 'Time', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
    {
      key: 'actions',
      label: '',
      render: (item) => (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={(e) => { e.stopPropagation(); handleScanUser(); setScanUserId(item.user_id); }}
          data-testid={`scan-user-${item.user_id}`}
        >
          <Search className="w-4 h-4" />
        </Button>
      ),
    },
  ];

  const riskColumns = [
    { key: 'type', label: 'Alert Type', render: (item) => <Badge variant="outline">{item.type}</Badge> },
    { key: 'severity', label: 'Severity', render: (item) => <StatusBadge status={item.severity || 'medium'} /> },
    { key: 'message', label: 'Message', render: (item) => <span className="text-sm max-w-[200px] truncate">{item.message}</span> },
    { key: 'created_at', label: 'Time', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
    {
      key: 'actions',
      label: '',
      render: (item) => (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={(e) => { e.stopPropagation(); setConfirmDialog({ open: true, type: 'acknowledge-alert', data: item }); }}
          data-testid={`ack-alert-${item.id}`}
        >
          Acknowledge
        </Button>
      ),
    },
  ];

  return (
    <div className="flex-1 flex flex-col" data-testid="security-page">
      <AdminHeader title="Security" subtitle="Rate limits, anomaly detection, and security alerts (A15)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadData} data-testid="refresh-security-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Rate Limit Status */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Rate Limit Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rateLimits.notAvailable ? (
              <NotAvailableState feature="Rate limit status" />
            ) : loading ? (
              <Skeleton className="h-24 w-full" />
            ) : rateLimits.data ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">Total Requests</p>
                  <p className="font-mono-data text-2xl font-bold">{rateLimits.data.total_requests?.toLocaleString() || '—'}</p>
                </div>
                <div className="p-4 rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">Rate Limited</p>
                  <p className="font-mono-data text-2xl font-bold text-yellow-500">{rateLimits.data.rate_limited || 0}</p>
                </div>
                <div className="p-4 rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">Blocked</p>
                  <p className="font-mono-data text-2xl font-bold text-destructive">{rateLimits.data.blocked || 0}</p>
                </div>
                <div className="p-4 rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">Status</p>
                  <StatusBadge status={rateLimits.data.status || 'healthy'} />
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">No rate limit data available</p>
            )}
          </CardContent>
        </Card>

        {/* User Scan */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Scan User for Anomalies
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-3 max-w-md">
              <Input
                value={scanUserId}
                onChange={(e) => setScanUserId(e.target.value)}
                placeholder="Enter User ID to scan..."
                data-testid="scan-user-input"
              />
              <Button onClick={handleScanUser} disabled={scanLoading || !scanUserId.trim()} data-testid="scan-user-btn">
                {scanLoading ? 'Scanning...' : 'Scan'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Anomaly Flags */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              Anomaly Flags
            </CardTitle>
          </CardHeader>
          <CardContent>
            {anomalyFlags.notAvailable ? (
              <NotAvailableState feature="Anomaly flags" />
            ) : (
              <DataTableOrCards
                columns={anomalyColumns}
                data={anomalyFlags.data}
                loading={loading}
                emptyMessage="No anomaly flags detected"
              />
            )}
          </CardContent>
        </Card>

        {/* Risk Alerts */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-destructive" />
              Risk Alerts
            </CardTitle>
          </CardHeader>
          <CardContent>
            {riskAlerts.notAvailable ? (
              <NotAvailableState feature="Risk alerts" />
            ) : (
              <DataTableOrCards
                columns={riskColumns}
                data={riskAlerts.data}
                loading={loading}
                emptyMessage="No active risk alerts"
              />
            )}
          </CardContent>
        </Card>

        {/* IP Blocklist */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ban className="w-5 h-5 text-destructive" />
              IP Blocklist
            </CardTitle>
            <CardDescription>Manage blocked IP addresses</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ipBlocklist.notAvailable ? (
              <NotAvailableState feature="IP blocklist" />
            ) : (
              <>
                {/* Add IP */}
                <div className="flex gap-3">
                  <Input
                    value={blockIP}
                    onChange={(e) => setBlockIP(e.target.value)}
                    placeholder="IP Address to block"
                    className="max-w-[200px]"
                    data-testid="block-ip-input"
                  />
                  <Input
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Reason (optional)"
                    className="flex-1 max-w-[300px]"
                    data-testid="block-reason-input"
                  />
                  <PermissionGatedButton permission="security:manage" onClick={handleBlockIP} disabled={!blockIP.trim()} data-testid="block-ip-btn">
                    <Ban className="w-4 h-4 mr-2" />
                    Block
                  </PermissionGatedButton>
                </div>

                <Separator />

                {/* Blocklist */}
                {loading ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
                  </div>
                ) : !Array.isArray(ipBlocklist.data) || ipBlocklist.data.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-4">No blocked IPs</p>
                ) : (
                  <div className="space-y-2">
                    {ipBlocklist.data.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                        <div>
                          <code className="font-mono-data">{item.ip}</code>
                          <p className="text-xs text-muted-foreground">{item.reason || 'No reason'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {item.blocked_at ? new Date(item.blocked_at).toLocaleDateString() : 'N/A'}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDialog({ open: true, type: 'unblock-ip', data: item })}
                            data-testid={`unblock-ip-${idx}`}
                          >
                            <Unlock className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title={confirmDialog.type === 'unblock-ip' ? 'Unblock IP' : 'Acknowledge Alert'}
        description={
          confirmDialog.type === 'unblock-ip' 
            ? `Are you sure you want to unblock IP ${confirmDialog.data?.ip}?`
            : 'This will mark the alert as acknowledged and remove it from active alerts.'
        }
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged."
      />
    </div>
  );
}

export default SecurityPage;
