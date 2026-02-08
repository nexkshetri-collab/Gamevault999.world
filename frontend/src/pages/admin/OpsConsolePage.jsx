import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { 
  RefreshCcw, Play, CheckCircle, XCircle, Send, Clock,
  ArrowDownToLine, ArrowUpFromLine, MessageSquare, Cog, AlertTriangle
} from 'lucide-react';
import adminOpsService from '@/services/adminOpsService';

export function OpsConsolePage() {
  const [depositId, setDepositId] = useState('');
  const [withdrawalId, setWithdrawalId] = useState('');
  const [paymentRequestId, setPaymentRequestId] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmDialog, setConfirmDialog] = useState({ open: false, action: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [jobs, setJobs] = useState({ data: [], notAvailable: false });
  const [jobsLoading, setJobsLoading] = useState(true);

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async () => {
    setJobsLoading(true);
    const res = await adminOpsService.getAvailableJobs();
    if (res.success) {
      setJobs({ data: res.data || [], notAvailable: false });
    } else if (res.notAvailable) {
      setJobs({ data: [], notAvailable: true });
    }
    setJobsLoading(false);
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { action, data } = confirmDialog;
    let res;

    switch (action) {
      case 'confirm-deposit':
        res = await adminOpsService.confirmDeposit(data.id, { notes });
        break;
      case 'fail-deposit':
        res = await adminOpsService.failDeposit(data.id, { reason: notes || 'Failed by admin' });
        break;
      case 'approve-withdrawal':
        res = await adminOpsService.approveWithdrawal(data.id, { notes });
        break;
      case 'reject-withdrawal':
        res = await adminOpsService.rejectWithdrawal(data.id, { reason: notes || 'Rejected by admin' });
        break;
      case 'complete-withdrawal':
        res = await adminOpsService.completeWithdrawal(data.id, { notes });
        break;
      case 'approve-payment-request':
        res = await adminOpsService.approvePaymentRequest(data.id, { notes });
        break;
      case 'reject-payment-request':
        res = await adminOpsService.rejectPaymentRequest(data.id, { reason: notes || 'Rejected by admin' });
        break;
      case 'resend-payment-request':
        res = await adminOpsService.resendPaymentRequest(data.id);
        break;
      case 'trigger-settlement':
        res = await adminOpsService.triggerSettlementJob();
        break;
      case 'trigger-recompute':
        res = await adminOpsService.triggerRecomputeJob();
        break;
      case 'trigger-job':
        res = await adminOpsService.triggerJob(data.jobName);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Action completed: ${action}`);
      setNotes('');
      setDepositId('');
      setWithdrawalId('');
      setPaymentRequestId('');
    } else if (res?.notAvailable) {
      toast.error('This action is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, action: '', data: null });
  };

  const ActionCard = ({ title, description, icon: Icon, children }) => (
    <Card className="admin-card">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <Icon className="w-5 h-5 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );

  return (
    <div className="flex-1 flex flex-col" data-testid="ops-console-page">
      <AdminHeader title="Ops Console" subtitle="Manual operations and job triggers" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* RBAC Warning */}
        <Card className="bg-yellow-500/10 border-yellow-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-500" />
            <p className="text-sm text-yellow-500">
              All operations are guarded by RBAC and logged in audit trail. Admin-only access required.
            </p>
          </CardContent>
        </Card>

        {/* Processing Time Note */}
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="w-5 h-5 text-primary" />
            <p className="text-sm">Typical processing time: <strong>5–30 minutes</strong> for withdrawal completions</p>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Manual Deposit Operations */}
          <ActionCard
            title="Manual Deposit Operations"
            description="Confirm or fail deposits (A12)"
            icon={ArrowDownToLine}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Deposit ID</Label>
                <Input
                  value={depositId}
                  onChange={(e) => setDepositId(e.target.value)}
                  placeholder="Enter deposit ID..."
                  data-testid="deposit-id-input"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  onClick={() => setConfirmDialog({ open: true, action: 'confirm-deposit', data: { id: depositId } })}
                  disabled={!depositId}
                  data-testid="confirm-deposit-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Confirm
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={() => setConfirmDialog({ open: true, action: 'fail-deposit', data: { id: depositId } })}
                  disabled={!depositId}
                  data-testid="fail-deposit-btn"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Fail
                </Button>
              </div>
            </div>
          </ActionCard>

          {/* Manual Withdrawal Operations */}
          <ActionCard
            title="Manual Withdrawal Operations"
            description="Approve, reject, or complete withdrawals (A12/A17)"
            icon={ArrowUpFromLine}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Withdrawal ID</Label>
                <Input
                  value={withdrawalId}
                  onChange={(e) => setWithdrawalId(e.target.value)}
                  placeholder="Enter withdrawal ID..."
                  data-testid="withdrawal-id-input"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'approve-withdrawal', data: { id: withdrawalId } })}
                  disabled={!withdrawalId}
                  data-testid="approve-withdrawal-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-1" />
                  Approve
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'reject-withdrawal', data: { id: withdrawalId } })}
                  disabled={!withdrawalId}
                  data-testid="reject-withdrawal-btn"
                >
                  <XCircle className="w-4 h-4 mr-1" />
                  Reject
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'complete-withdrawal', data: { id: withdrawalId } })}
                  disabled={!withdrawalId}
                  data-testid="complete-withdrawal-btn"
                >
                  Complete
                </Button>
              </div>
            </div>
          </ActionCard>

          {/* Manual Payment Request Operations */}
          <ActionCard
            title="Payment Request Operations"
            description="Approve, reject, or resend Telegram (A20)"
            icon={MessageSquare}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Payment Request ID</Label>
                <Input
                  value={paymentRequestId}
                  onChange={(e) => setPaymentRequestId(e.target.value)}
                  placeholder="Enter payment request ID..."
                  data-testid="payment-request-id-input"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'approve-payment-request', data: { id: paymentRequestId } })}
                  disabled={!paymentRequestId}
                  data-testid="approve-payment-request-btn"
                >
                  <CheckCircle className="w-4 h-4 mr-1" />
                  Approve
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'reject-payment-request', data: { id: paymentRequestId } })}
                  disabled={!paymentRequestId}
                  data-testid="reject-payment-request-btn"
                >
                  <XCircle className="w-4 h-4 mr-1" />
                  Reject
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDialog({ open: true, action: 'resend-payment-request', data: { id: paymentRequestId } })}
                  disabled={!paymentRequestId}
                  data-testid="resend-payment-request-btn"
                >
                  <Send className="w-4 h-4 mr-1" />
                  Resend
                </Button>
              </div>
            </div>
          </ActionCard>

          {/* Notes Input */}
          <ActionCard
            title="Operation Notes"
            description="Add notes to manual operations"
            icon={Cog}
          >
            <div className="space-y-2">
              <Label>Notes / Reason</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter operation notes or rejection reason..."
                rows={4}
                data-testid="ops-notes-input"
              />
            </div>
          </ActionCard>
        </div>

        {/* Job Triggers */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Play className="w-5 h-5 text-primary" />
              Manual Job Triggers
            </CardTitle>
            <CardDescription>Trigger background jobs manually (A8/A10/A11)</CardDescription>
          </CardHeader>
          <CardContent>
            {jobs.notAvailable ? (
              <NotAvailableState feature="Job triggers" />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Settlement Job (A8) */}
                  <div className="p-4 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="outline">A8</Badge>
                      <StatusBadge status="active" label="Available" />
                    </div>
                    <h4 className="font-medium mb-1">Settlement Job</h4>
                    <p className="text-xs text-muted-foreground mb-3">Process pending settlements</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setConfirmDialog({ open: true, action: 'trigger-settlement', data: {} })}
                      data-testid="trigger-settlement-btn"
                    >
                      <Play className="w-4 h-4 mr-2" />
                      Trigger
                    </Button>
                  </div>

                  {/* Recompute Job (A10) */}
                  <div className="p-4 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="outline">A10</Badge>
                      <StatusBadge status="active" label="Available" />
                    </div>
                    <h4 className="font-medium mb-1">Recompute Job</h4>
                    <p className="text-xs text-muted-foreground mb-3">Recompute achievements/rewards</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setConfirmDialog({ open: true, action: 'trigger-recompute', data: {} })}
                      data-testid="trigger-recompute-btn"
                    >
                      <Play className="w-4 h-4 mr-2" />
                      Trigger
                    </Button>
                  </div>

                  {/* Generic Job Runner (A11) */}
                  <div className="p-4 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="outline">A11</Badge>
                      <StatusBadge status="active" label="Available" />
                    </div>
                    <h4 className="font-medium mb-1">Run Job</h4>
                    <p className="text-xs text-muted-foreground mb-3">Generic job runner endpoint</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setConfirmDialog({ open: true, action: 'trigger-job', data: { jobName: 'default' } })}
                      data-testid="trigger-generic-job-btn"
                    >
                      <Play className="w-4 h-4 mr-2" />
                      Trigger
                    </Button>
                  </div>
                </div>

                {/* Manual Game Completion Note */}
                <Card className="bg-yellow-500/10 border-yellow-500/30">
                  <CardContent className="p-4">
                    <h4 className="font-medium text-yellow-500 mb-1">Manual Game Order Completion</h4>
                    <p className="text-sm text-muted-foreground">
                      Not supported by contract. Game orders are completed automatically via provider webhooks.
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, action: '', data: null })}
        title={`Confirm: ${confirmDialog.action?.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`}
        description={`Are you sure you want to perform this action? ${notes ? `Notes: "${notes}"` : ''}`}
        variant={confirmDialog.action?.includes('fail') || confirmDialog.action?.includes('reject') ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged in the audit trail with your admin ID."
      />
    </div>
  );
}

export default OpsConsolePage;
