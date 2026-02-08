import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { RefreshCcw, Send, CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';
import withdrawalsService from '@/services/withdrawalsService';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
];

export function WithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [selectedWithdrawal, setSelectedWithdrawal] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, action: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadWithdrawals();
  }, [statusFilter]);

  const loadWithdrawals = async () => {
    setLoading(true);
    const params = {};
    if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
    
    const res = await withdrawalsService.list(params);
    if (res.success) {
      // Handle both array and object response formats
      const data = Array.isArray(res.data) ? res.data : (res.data?.requests || res.data?.items || res.data || []);
      setWithdrawals(data);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleWithdrawalClick = (withdrawal) => {
    setSelectedWithdrawal(withdrawal);
    setDrawerOpen(true);
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { action, data } = confirmDialog;
    let res;

    switch (action) {
      case 'approve':
        res = await withdrawalsService.approve(data.id, {});
        break;
      case 'reject':
        res = await withdrawalsService.reject(data.id, { reason: 'Rejected by admin' });
        break;
      case 'complete':
        res = await withdrawalsService.complete(data.id, {});
        break;
      case 'resend-telegram':
        res = await withdrawalsService.resendTelegram(data.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Withdrawal ${action}d successfully`);
      loadWithdrawals();
    } else if (res?.notAvailable) {
      toast.error('This action is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, action: '', data: null });
  };

  // Calculate min/max for game withdrawals
  const computeMinMax = (withdrawal) => {
    if (!withdrawal?.last_load_amount) return null;
    const minAllowed = withdrawal.last_load_amount * 3;
    const maxAllowed = withdrawal.last_load_amount * 10;
    return { minAllowed, maxAllowed };
  };

  const columns = [
    { key: 'id', label: 'ID', render: (item) => <span className="font-mono-data text-xs">{item.id?.slice(0, 8)}...</span> },
    { key: 'amount', label: 'Amount', render: (item) => <span className="font-mono-data font-medium text-red-400">${item.amount?.toFixed(2) || '0.00'}</span> },
    { key: 'method', label: 'Method', render: (item) => <Badge variant="outline">{item.payment_method_name !== 'Unknown' ? item.payment_method_name : (item.payment_method_id || 'N/A')}</Badge> },
    { key: 'user', label: 'User', render: (item) => <span className="text-xs font-medium">{item.user?.username || item.user_id?.slice(0, 8) + '...'}</span> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'pending'} /> },
    { key: 'fee', label: 'Fee', render: (item) => <span className="font-mono-data text-sm text-foreground">${item.fee?.toFixed(2) || '0.00'}</span> },
    { key: 'created_at', label: 'Created', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="withdrawals-page">
        <AdminHeader title="Withdrawals" subtitle="Manage withdrawal requests" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Withdrawals management" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="withdrawals-page">
      <AdminHeader title="Withdrawals" subtitle="Review and process withdrawal requests" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Processing Time Banner */}
        <Card className="bg-yellow-500/10 border-yellow-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="w-5 h-5 text-yellow-500" />
            <span className="text-sm">Typical processing time: <strong>5–30 minutes</strong></span>
          </CardContent>
        </Card>

        {/* Filters */}
        <FiltersBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search by withdrawal ID or user..."
          filters={[
            {
              key: 'status',
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: STATUS_OPTIONS,
            },
          ]}
          onClearFilters={() => { setSearchQuery(''); setStatusFilter('all'); }}
        />

        <div className="flex justify-end">
          <Button variant="outline" onClick={loadWithdrawals} data-testid="refresh-withdrawals-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        <DataTableOrCards
          columns={columns}
          data={withdrawals.filter(w => 
            !searchQuery || 
            w.id?.includes(searchQuery) || 
            w.user_id?.includes(searchQuery)
          )}
          loading={loading}
          emptyMessage="No withdrawals found"
          onRowClick={handleWithdrawalClick}
        />
      </div>

      {/* Withdrawal Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Withdrawal Details"
        description={`ID: ${selectedWithdrawal?.id || 'N/A'}`}
        size="lg"
        footer={
          <>
            {selectedWithdrawal?.status === 'pending' && (
              <>
                <Button
                  variant="destructive"
                  onClick={() => setConfirmDialog({ open: true, action: 'reject', data: selectedWithdrawal })}
                  data-testid="reject-withdrawal-btn"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Reject
                </Button>
                <Button
                  onClick={() => setConfirmDialog({ open: true, action: 'approve', data: selectedWithdrawal })}
                  data-testid="approve-withdrawal-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Approve
                </Button>
              </>
            )}
            {selectedWithdrawal?.status === 'approved' && (
              <Button
                onClick={() => setConfirmDialog({ open: true, action: 'complete', data: selectedWithdrawal })}
                data-testid="complete-withdrawal-btn"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Mark Complete
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setConfirmDialog({ open: true, action: 'resend-telegram', data: selectedWithdrawal })}
              data-testid="resend-withdrawal-telegram-btn"
            >
              <Send className="w-4 h-4 mr-2" />
              Resend to Telegram
            </Button>
          </>
        }
      >
        {selectedWithdrawal && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Amount Requested</Label>
                <p className="font-mono-data text-2xl font-bold">${selectedWithdrawal.amount?.toFixed(2)}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Payment Method</Label>
                <Badge variant="outline" className="text-base">{selectedWithdrawal.payment_method}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedWithdrawal.status} />
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">User ID</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedWithdrawal.user_id}</code>
              </div>
            </div>

            <Separator />

            {/* Payout Details */}
            {selectedWithdrawal.payout_details && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Payout Details (User Entered)</Label>
                <Card className="bg-muted/30">
                  <CardContent className="p-4">
                    <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(selectedWithdrawal.payout_details, null, 2)}</pre>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Fee & Voided Amount */}
            <div className="space-y-2">
              <Label className="text-muted-foreground">Fee & Deductions</Label>
              <div className="grid grid-cols-3 gap-4">
                <Card className="p-4">
                  <p className="text-sm text-muted-foreground">Fee</p>
                  <p className="font-mono-data text-lg">${selectedWithdrawal.fee?.toFixed(2) || '0.00'}</p>
                </Card>
                <Card className="p-4">
                  <p className="text-sm text-muted-foreground">Voided Amount</p>
                  <p className="font-mono-data text-lg text-destructive">${selectedWithdrawal.voided_amount?.toFixed(2) || '0.00'}</p>
                </Card>
                <Card className="p-4">
                  <p className="text-sm text-muted-foreground">Net Payout</p>
                  <p className="font-mono-data text-lg text-secondary">
                    ${((selectedWithdrawal.amount || 0) - (selectedWithdrawal.fee || 0) - (selectedWithdrawal.voided_amount || 0)).toFixed(2)}
                  </p>
                </Card>
              </div>
            </div>

            {/* Game Withdrawal Min/Max Rules */}
            {selectedWithdrawal.source === 'game' && (
              <>
                <Separator />
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Game Withdrawal Rules (Multiplier)</Label>
                  {selectedWithdrawal.last_load_amount ? (
                    <Card className="bg-muted/30">
                      <CardContent className="p-4 space-y-2">
                        <div className="grid grid-cols-3 gap-4 text-sm">
                          <div>
                            <p className="text-muted-foreground">Last Load</p>
                            <p className="font-mono-data">${selectedWithdrawal.last_load_amount?.toFixed(2)}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Min Allowed (3x)</p>
                            <p className="font-mono-data">${(selectedWithdrawal.last_load_amount * 3).toFixed(2)}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Max Allowed (10x)</p>
                            <p className="font-mono-data">${(selectedWithdrawal.last_load_amount * 10).toFixed(2)}</p>
                          </div>
                        </div>
                        {selectedWithdrawal.voided_amount > 0 && (
                          <p className="text-xs text-yellow-500 flex items-center gap-1 mt-2">
                            <AlertTriangle className="w-3 h-3" />
                            Amount exceeds max allowed. Excess of ${selectedWithdrawal.voided_amount?.toFixed(2)} will be voided.
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ) : (
                    <Card className="bg-yellow-500/10 border-yellow-500/30">
                      <CardContent className="p-4 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-yellow-500" />
                        <span className="text-sm text-yellow-500">Cannot compute: missing last_load / voided fields</span>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, action: '', data: null })}
        title={
          confirmDialog.action === 'approve' ? 'Approve Withdrawal' :
          confirmDialog.action === 'reject' ? 'Reject Withdrawal' :
          confirmDialog.action === 'complete' ? 'Complete Withdrawal' : 'Resend to Telegram'
        }
        description={
          confirmDialog.action === 'approve' ? 'This will approve the withdrawal request for processing.' :
          confirmDialog.action === 'reject' ? 'This will reject the withdrawal. Funds will remain in the user\'s balance.' :
          confirmDialog.action === 'complete' ? 'This will mark the withdrawal as fully completed and paid.' :
          'This will resend the notification to the Telegram approval channel.'
        }
        variant={confirmDialog.action === 'reject' ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged in the audit trail."
      />
    </div>
  );
}

export default WithdrawalsPage;
