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
import { 
  RefreshCcw, Send, CheckCircle, XCircle, Image, 
  Clock, AlertTriangle, ExternalLink 
} from 'lucide-react';
import paymentRequestsService from '@/services/paymentRequestsService';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'completed', label: 'Completed' },
];

export function PaymentRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, action: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [proofImage, setProofImage] = useState(null);

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const loadRequests = async () => {
    setLoading(true);
    const params = {};
    if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
    
    const res = await paymentRequestsService.list(params);
    if (res.success) {
      setRequests(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const loadProofImage = async (id) => {
    const res = await paymentRequestsService.getProofImage(id);
    if (res.success) {
      setProofImage(res.data?.url || res.data);
    } else {
      setProofImage(null);
    }
  };

  const handleRequestClick = (request) => {
    setSelectedRequest(request);
    setDrawerOpen(true);
    if (request.has_proof) {
      loadProofImage(request.id);
    } else {
      setProofImage(null);
    }
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { action, data } = confirmDialog;
    let res;

    switch (action) {
      case 'approve':
        res = await paymentRequestsService.approve(data.id, {});
        break;
      case 'reject':
        res = await paymentRequestsService.reject(data.id, { reason: 'Rejected by admin' });
        break;
      case 'complete':
        res = await paymentRequestsService.complete(data.id, {});
        break;
      case 'resend-telegram':
        res = await paymentRequestsService.resendTelegram(data.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Request ${action}d successfully`);
      loadRequests();
      if (selectedRequest?.id === data.id) {
        setSelectedRequest({ ...selectedRequest, status: action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'completed' });
      }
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
    { key: 'type', label: 'Type', render: (item) => <Badge variant="outline">{item.type || 'N/A'}</Badge> },
    { key: 'amount', label: 'Amount', render: (item) => <span className="font-mono-data font-medium">${item.amount?.toFixed(2) || '0.00'}</span> },
    { key: 'user_id', label: 'User', render: (item) => <span className="text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'pending'} /> },
    { key: 'telegram_status', label: 'Telegram', render: (item) => <StatusBadge status={item.telegram_status || 'unknown'} /> },
    { key: 'created_at', label: 'Created', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="payment-requests-page">
        <AdminHeader title="Payment Requests" subtitle="Telegram approval management" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Payment requests (A20 Telegram approvals)" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="payment-requests-page">
      <AdminHeader title="Payment Requests" subtitle="Telegram approval management (A20)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Info Banner */}
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="w-5 h-5 text-primary" />
            <span className="text-sm">Typical processing time: <strong>5–30 minutes</strong> for withdrawals</span>
          </CardContent>
        </Card>

        {/* Filters */}
        <FiltersBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search by request ID or user..."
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

        {/* Actions */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadRequests} data-testid="refresh-requests-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Requests Table */}
        <DataTableOrCards
          columns={columns}
          data={requests.filter(r => 
            !searchQuery || 
            r.id?.includes(searchQuery) || 
            r.user_id?.includes(searchQuery)
          )}
          loading={loading}
          emptyMessage="No payment requests found"
          onRowClick={handleRequestClick}
        />
      </div>

      {/* Request Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Payment Request Details"
        description={`ID: ${selectedRequest?.id || 'N/A'}`}
        size="lg"
        footer={
          <>
            {selectedRequest?.status === 'pending' && (
              <>
                <Button
                  variant="destructive"
                  onClick={() => setConfirmDialog({ open: true, action: 'reject', data: selectedRequest })}
                  data-testid="reject-request-btn"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Reject
                </Button>
                <Button
                  onClick={() => setConfirmDialog({ open: true, action: 'approve', data: selectedRequest })}
                  data-testid="approve-request-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Approve
                </Button>
              </>
            )}
            {selectedRequest?.status === 'approved' && (
              <Button
                onClick={() => setConfirmDialog({ open: true, action: 'complete', data: selectedRequest })}
                data-testid="complete-request-btn"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Mark Complete
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setConfirmDialog({ open: true, action: 'resend-telegram', data: selectedRequest })}
              data-testid="resend-telegram-btn"
            >
              <Send className="w-4 h-4 mr-2" />
              Resend to Telegram
            </Button>
          </>
        }
      >
        {selectedRequest && (
          <div className="space-y-6">
            {/* Request Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Type</Label>
                <Badge variant="outline" className="text-base">{selectedRequest.type}</Badge>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono-data text-2xl font-bold">${selectedRequest.amount?.toFixed(2)}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedRequest.status} />
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Telegram Status</Label>
                <StatusBadge status={selectedRequest.telegram_status || 'unknown'} />
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">User ID</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedRequest.user_id}</code>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Created</Label>
                <p className="text-sm">{selectedRequest.created_at ? new Date(selectedRequest.created_at).toLocaleString() : 'N/A'}</p>
              </div>
            </div>

            <Separator />

            {/* Payment Details */}
            {selectedRequest.payout_details && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Payout Details (User Entered)</Label>
                <Card className="bg-muted/30">
                  <CardContent className="p-4">
                    <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(selectedRequest.payout_details, null, 2)}</pre>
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
                  <img src={proofImage} alt="Payment Proof" className="max-h-64 w-full object-contain bg-muted/30" />
                </div>
              ) : (
                <Card className="bg-muted/30">
                  <CardContent className="p-8 text-center text-muted-foreground">
                    No proof image available
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Fee/Voided Info for Withdrawals */}
            {selectedRequest.type === 'withdrawal' && (
              <>
                <Separator />
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Fee & Voided Amount</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <Card className="p-4">
                      <p className="text-sm text-muted-foreground">Fee</p>
                      <p className="font-mono-data text-lg">${selectedRequest.fee?.toFixed(2) || '0.00'}</p>
                    </Card>
                    <Card className="p-4">
                      <p className="text-sm text-muted-foreground">Voided Amount</p>
                      <p className="font-mono-data text-lg text-destructive">${selectedRequest.voided_amount?.toFixed(2) || '0.00'}</p>
                    </Card>
                  </div>
                  {selectedRequest.voided_amount > 0 && (
                    <p className="text-xs text-yellow-500 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Amount exceeds max allowed based on multiplier rules
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, action: '', data: null })}
        title={
          confirmDialog.action === 'approve' ? 'Approve Request' :
          confirmDialog.action === 'reject' ? 'Reject Request' :
          confirmDialog.action === 'complete' ? 'Complete Request' :
          'Resend to Telegram'
        }
        description={
          confirmDialog.action === 'approve' ? 'This will approve the payment request and notify the user.' :
          confirmDialog.action === 'reject' ? 'This will reject the payment request. The user will be notified.' :
          confirmDialog.action === 'complete' ? 'This will mark the request as fully completed.' :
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

export default PaymentRequestsPage;
