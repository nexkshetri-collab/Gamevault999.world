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
import { RefreshCcw, Send, CheckCircle, XCircle, Image } from 'lucide-react';
import depositsService from '@/services/depositsService';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Failed/Rejected' },
];

export function DepositsPage() {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [selectedDeposit, setSelectedDeposit] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, action: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [proofImage, setProofImage] = useState(null);

  useEffect(() => {
    loadDeposits();
  }, [statusFilter]);

  const loadDeposits = async () => {
    setLoading(true);
    const params = {};
    if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
    
    const res = await depositsService.list(params);
    if (res.success) {
      setDeposits(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const loadProofImage = async (id) => {
    const res = await depositsService.getProof(id);
    if (res.success) {
      setProofImage(res.data?.proof_url || res.data?.url || res.data);
    } else {
      setProofImage(null);
    }
  };

  const handleDepositClick = (deposit) => {
    setSelectedDeposit(deposit);
    setDrawerOpen(true);
    loadProofImage(deposit.id);
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { action, data } = confirmDialog;
    let res;

    switch (action) {
      case 'confirm':
        res = await depositsService.confirm(data.id, {});
        break;
      case 'fail':
        res = await depositsService.fail(data.id, { reason: 'Failed by admin' });
        break;
      case 'resend-telegram':
        res = await depositsService.resendTelegram(data.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Deposit ${action === 'confirm' ? 'confirmed' : action === 'fail' ? 'rejected' : 'resent'} successfully`);
      loadDeposits();
    } else if (res?.notAvailable) {
      toast.error('This action is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, action: '', data: null });
  };

  const columns = [
    { key: 'id', label: 'ID', render: (item) => <span className="font-mono-data text-xs">{item.id?.slice(0, 8)}...</span> },
    { key: 'amount', label: 'Amount', render: (item) => <span className="font-mono-data font-medium text-green-400">${item.amount?.toFixed(2) || '0.00'}</span> },
    { key: 'method', label: 'Method', render: (item) => <Badge variant="outline">{item.payment_method_name !== 'Unknown' ? item.payment_method_name : (item.payment_method_id || 'N/A')}</Badge> },
    { key: 'user', label: 'User', render: (item) => <span className="text-xs font-medium">{item.user?.username || item.user_id?.slice(0, 8) + '...'}</span> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'pending'} /> },
    { key: 'telegram', label: 'Telegram', render: (item) => <StatusBadge status={item.telegram_message_id ? 'sent' : 'pending'} /> },
    { key: 'created_at', label: 'Created', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="deposits-page">
        <AdminHeader title="Deposits" subtitle="Manage deposit requests" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Deposits management" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="deposits-page">
      <AdminHeader title="Deposits" subtitle="Review and manage deposit requests" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Filters */}
        <FiltersBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search by deposit ID or user..."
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
          <Button variant="outline" onClick={loadDeposits} data-testid="refresh-deposits-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        <DataTableOrCards
          columns={columns}
          data={deposits.filter(d => 
            !searchQuery || 
            d.id?.includes(searchQuery) || 
            d.user_id?.includes(searchQuery)
          )}
          loading={loading}
          emptyMessage="No deposits found"
          onRowClick={handleDepositClick}
        />
      </div>

      {/* Deposit Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Deposit Details"
        description={`ID: ${selectedDeposit?.id || 'N/A'}`}
        size="lg"
        footer={
          <>
            {selectedDeposit?.status === 'pending' && (
              <>
                <Button
                  variant="destructive"
                  onClick={() => setConfirmDialog({ open: true, action: 'fail', data: selectedDeposit })}
                  data-testid="fail-deposit-btn"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Fail
                </Button>
                <Button
                  onClick={() => setConfirmDialog({ open: true, action: 'confirm', data: selectedDeposit })}
                  data-testid="confirm-deposit-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Confirm
                </Button>
              </>
            )}
            <Button
              variant="outline"
              onClick={() => setConfirmDialog({ open: true, action: 'resend-telegram', data: selectedDeposit })}
              data-testid="resend-deposit-telegram-btn"
            >
              <Send className="w-4 h-4 mr-2" />
              Resend to Telegram
            </Button>
          </>
        }
      >
        {selectedDeposit && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono-data text-2xl font-bold text-green-400">${selectedDeposit.amount?.toFixed(2)}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Payment Method</Label>
                <Badge variant="outline" className="text-base">{selectedDeposit.payment_method_name || selectedDeposit.payment_method || 'N/A'}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedDeposit.status} />
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">User ID</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedDeposit.user_id}</code>
              </div>
            </div>

            <Separator />

            {/* Bonus Info */}
            {selectedDeposit.bonus_amount && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Bonus Applied</Label>
                <Card className="bg-secondary/10 border-secondary/30">
                  <CardContent className="p-4">
                    <p className="font-mono-data text-lg text-secondary">+${selectedDeposit.bonus_amount?.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">Bonus percentage: {selectedDeposit.bonus_percent || 0}%</p>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Proof Image */}
            <div className="space-y-2">
              <Label className="text-muted-foreground flex items-center gap-2">
                <Image className="w-4 h-4" />
                Proof Image
              </Label>
              {proofImage ? (
                <div className="border border-border rounded-lg overflow-hidden">
                  <img src={proofImage} alt="Deposit Proof" className="max-h-64 w-full object-contain bg-muted/30" />
                </div>
              ) : (
                <Card className="bg-muted/30">
                  <CardContent className="p-8 text-center text-muted-foreground">
                    No proof image available
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, action: '', data: null })}
        title={
          confirmDialog.action === 'confirm' ? 'Confirm Deposit' :
          confirmDialog.action === 'fail' ? 'Fail Deposit' : 'Resend to Telegram'
        }
        description={
          confirmDialog.action === 'confirm' ? 'This will confirm the deposit and credit the user\'s balance.' :
          confirmDialog.action === 'fail' ? 'This will mark the deposit as failed. No funds will be credited.' :
          'This will resend the notification to the Telegram approval channel.'
        }
        variant={confirmDialog.action === 'fail' ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged in the audit trail."
      />
    </div>
  );
}

export default DepositsPage;
