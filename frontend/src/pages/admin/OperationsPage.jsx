/**
 * Operations Page - Unified workflow management
 *
 * Canonical home for ALL approval/status transition actions:
 * - Payment Requests (approve/reject/complete)
 * - Deposits (confirm/fail)
 * - Withdrawals (approve/reject/complete)
 * - Manual Ops Tools
 *
 * NO other page should have these actions.
 */
import React, { useState, useEffect } from "react";
import {
  AdminPageShell,
  useQueryState,
} from "@/components/admin/AdminPageShell";
import { EntityList, OpsStatusIndicator } from "@/components/admin/EntityList";
import { ActionBar } from "@/components/admin/ActionBar";
import { FiltersBar } from "@/components/admin/FiltersBar";
import { DetailDrawer } from "@/components/admin/DetailDrawer";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  MessageSquare,
  ArrowDownToLine,
  ArrowUpFromLine,
  Cog,
  RefreshCcw,
  MoreHorizontal,
  Eye,
  XCircle,
  Send,
} from "lucide-react";

// ✅ Dropdown menu for 3-dot actions (shadcn)
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

// Services
import paymentRequestsService from "@/services/paymentRequestsService";
import depositsService from "@/services/depositsService";
import withdrawalsService from "@/services/withdrawalsService";
import adminOpsService from "@/services/adminOpsService";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
  { value: "completed", label: "Completed" },
];

// ✅ helper: normalize backend image urls (supports /api proxy)
const resolveUploadUrl = (value) => {
  if (!value) return null;
  const v = String(value).trim();
  if (!v) return null;

  if (/^https?:\/\//i.test(v) || v.startsWith("data:")) return v;

  // already proxied
  if (v.startsWith("/api/")) return v;

  // absolute-ish upload paths
  if (
    v.startsWith("/uploads/") ||
    v.startsWith("/upload/") ||
    v.startsWith("/files/") ||
    v.startsWith("/static/")
  ) {
    return `/api${v}`;
  }

  // relative upload paths
  if (/^(uploads|upload|files|static)\//i.test(v)) {
    return `/api/${v}`;
  }

  // contains uploads somewhere
  if (v.includes("uploads/")) {
    const idx = v.indexOf("uploads/");
    return `/api/${v.slice(idx)}`;
  }

  // default: assume backend route
  if (v.startsWith("/")) return `/api${v}`;
  return `/api/${v}`;
};

// ============ PAYMENT REQUESTS TAB ============
function PaymentRequestsTab() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [statusFilter, setStatusFilter] = useQueryState("status", "pending");
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [proofImage, setProofImage] = useState(null);

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const loadRequests = async () => {
    setLoading(true);
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await paymentRequestsService.list(params);
    if (res.success) {
      setRequests(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleAction = async (action, entity, reason) => {
    let res;
    switch (action) {
      case "approve":
        res = await paymentRequestsService.approve(entity.id, {});
        break;
      case "reject":
        res = await paymentRequestsService.reject(entity.id, { reason });
        break;
      case "complete":
        res = await paymentRequestsService.complete(entity.id, {});
        break;
      case "resendTelegram":
        res = await paymentRequestsService.resendTelegram(entity.id);
        break;
      case "viewProof": {
        const proofRes = await paymentRequestsService.getProof(entity.id);
        if (proofRes.success) {
          const raw =
            proofRes.data?.proof_url ||
            proofRes.data?.proof_image_url ||
            proofRes.data;
          setProofImage(resolveUploadUrl(raw));
        }
        return;
      }
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Request ${action}ed successfully`);
      loadRequests();
    } else {
      toast.error(res?.error || "Action failed");
    }
  };

  const columns = [
    {
      key: "id",
      label: "ID",
      render: (item) => (
        <span className="font-mono text-xs">{item.id?.slice(0, 8)}...</span>
      ),
    },
    {
      key: "type",
      label: "Type",
      render: (item) => (
        <Badge variant="outline" className="capitalize">
          {item.type}
        </Badge>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      render: (item) => (
        <span className="font-mono">${(item.amount || 0).toFixed(2)}</span>
      ),
    },
    {
      key: "method",
      label: "Method",
      render: (item) =>
        item.payment_method_name ||
        item.method_name ||
        item.method ||
        item.payment_method ||
        "—",
    },
    {
      key: "source",
      label: "Source",
      render: (item) => {
        const source = item.source || "app";
        const isWebhook = source !== "app" && source !== "";
        const isWalletless = item.is_walletless;
        return (
          <div className="flex gap-1">
            <Badge
              variant={isWebhook ? "secondary" : "outline"}
              className="text-xs"
            >
              {source.toUpperCase()}
            </Badge>
            {isWalletless && (
              <Badge variant="destructive" className="text-xs">
                Walletless
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      render: (item) => (
        <OpsStatusIndicator status={item.status} hasProof={item.proof_url} />
      ),
    },
    {
      key: "created_at",
      label: "Created",
      render: (item) => new Date(item.created_at).toLocaleDateString(),
    },
  ];

  const getActions = (item) => {
    const actions = [];
    if (item.status === "pending") actions.push("approve", "reject");
    if (item.status === "approved") actions.push("complete");
    if (item.proof_url) actions.push("viewProof");
    actions.push("resendTelegram");
    return actions;
  };

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search requests..."
        statusOptions={STATUS_OPTIONS}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        onRefresh={loadRequests}
      />

      <EntityList
        columns={columns}
        data={requests}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No payment requests"
        emptyDescription="There are no payment requests matching your filters."
        onRowClick={(item) => {
          setSelectedRequest(item);
          setDrawerOpen(true);
        }}
        data-testid="requests-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setProofImage(null);
        }}
        title="Payment Request Details"
      >
        {selectedRequest && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">ID</Label>
                <p className="font-mono text-sm">{selectedRequest.id}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Type</Label>
                <p className="capitalize">{selectedRequest.type}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono">
                  ${(selectedRequest.amount || 0).toFixed(2)}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedRequest.status} />
              </div>
              <div>
                <Label className="text-muted-foreground">Method</Label>
                <p>
                  {selectedRequest.payment_method_name ||
                    selectedRequest.method_name ||
                    selectedRequest.method ||
                    selectedRequest.payment_method ||
                    "—"}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">User</Label>
                <p className="font-mono text-sm">
                  {selectedRequest.user_id?.slice(0, 12)}...
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">Source</Label>
                <div className="flex gap-1 mt-1">
                  <Badge
                    variant={
                      selectedRequest.source && selectedRequest.source !== "app"
                        ? "secondary"
                        : "outline"
                    }
                    className="text-xs"
                  >
                    {(selectedRequest.source || "app").toUpperCase()}
                  </Badge>
                  {selectedRequest.is_walletless && (
                    <Badge variant="destructive" className="text-xs">
                      Walletless
                    </Badge>
                  )}
                </div>
              </div>
              {selectedRequest.webhook_order_id && (
                <div>
                  <Label className="text-muted-foreground">Webhook Order</Label>
                  <p className="font-mono text-xs">
                    {selectedRequest.webhook_order_id?.slice(0, 12)}...
                  </p>
                </div>
              )}
            </div>

            {proofImage && (
              <div className="mt-4">
                <Label className="text-muted-foreground">Proof Image</Label>
                <img
                  src={proofImage}
                  alt="Payment proof"
                  className="mt-2 rounded-lg max-h-64 object-contain"
                />
              </div>
            )}

            <Separator />

            <ActionBar
              actions={getActions(selectedRequest)}
              entity={selectedRequest}
              onAction={handleAction}
              layout="inline"
            />
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ DEPOSITS TAB ============
function DepositsTab() {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [statusFilter, setStatusFilter] = useQueryState("status", "pending");
  const [selectedDeposit, setSelectedDeposit] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [proofImage, setProofImage] = useState(null);

  useEffect(() => {
    loadDeposits();
  }, [statusFilter]);

  const loadDeposits = async () => {
    setLoading(true);
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await depositsService.list(params);
    if (res.success) {
      setDeposits(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleAction = async (action, entity, reason) => {
    let res;
    switch (action) {
      case "confirm":
        res = await depositsService.confirm(entity.id, {});
        break;
      case "fail":
        res = await depositsService.fail(entity.id, { reason });
        break;
      case "resendTelegram":
        res = await depositsService.resendTelegram(entity.id);
        break;
      case "viewProof": {
        const proofRes = await depositsService.getProof(entity.id);
        if (proofRes.success) {
          const raw =
            proofRes.data?.proof_url ||
            proofRes.data?.proof_image_url ||
            proofRes.data;
          setProofImage(resolveUploadUrl(raw));
        }
        return;
      }
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Deposit ${action}ed successfully`);
      loadDeposits();
    } else {
      toast.error(res?.error || "Action failed");
    }
  };

  const columns = [
    {
      key: "id",
      label: "ID",
      render: (item) => (
        <span className="font-mono text-xs">{item.id?.slice(0, 8)}...</span>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      render: (item) => (
        <span className="font-mono">${item.amount?.toFixed(2)}</span>
      ),
    },
    {
      key: "method",
      label: "Method",
      render: (item) =>
        item.payment_method_name ||
        item.method_name ||
        item.method ||
        item.payment_method ||
        "—",
    },
    {
      key: "status",
      label: "Status",
      render: (item) => (
        <OpsStatusIndicator status={item.status} hasProof={item.proof_url} />
      ),
    },
    {
      key: "created_at",
      label: "Created",
      render: (item) => new Date(item.created_at).toLocaleDateString(),
    },
  ];

  const getActions = (item) => {
    const actions = [];
    if (item.status === "pending") actions.push("confirm", "fail");
    if (item.proof_url) actions.push("viewProof");
    actions.push("resendTelegram");
    return actions;
  };

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search deposits..."
        statusOptions={[
          { value: "all", label: "All" },
          { value: "pending", label: "Pending" },
          { value: "confirmed", label: "Confirmed" },
          { value: "rejected", label: "Failed/Rejected" },
        ]}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        onRefresh={loadDeposits}
      />

      <EntityList
        columns={columns}
        data={deposits}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No deposits"
        emptyDescription="There are no deposits matching your filters."
        onRowClick={(item) => {
          setSelectedDeposit(item);
          setDrawerOpen(true);
          setProofImage(null);
        }}
        data-testid="deposits-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setProofImage(null);
        }}
        title="Deposit Details"
      >
        {selectedDeposit && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">ID</Label>
                <p className="font-mono text-sm">{selectedDeposit.id}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono">
                  ${selectedDeposit.amount?.toFixed(2)}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedDeposit.status} />
              </div>
              <div>
                <Label className="text-muted-foreground">Method</Label>
                <p>
                  {selectedDeposit.payment_method_name ||
                    selectedDeposit.method_name ||
                    selectedDeposit.method ||
                    selectedDeposit.payment_method ||
                    "—"}
                </p>
              </div>
            </div>

            {proofImage && (
              <div className="mt-4">
                <Label className="text-muted-foreground">Proof Image</Label>
                <img
                  src={proofImage}
                  alt="Deposit proof"
                  className="mt-2 rounded-lg max-h-64 object-contain"
                />
              </div>
            )}

            <Separator />

            <ActionBar
              actions={getActions(selectedDeposit)}
              entity={selectedDeposit}
              onAction={handleAction}
              layout="inline"
            />
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ WITHDRAWALS TAB ============
function WithdrawalsTab() {
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [statusFilter, setStatusFilter] = useQueryState("status", "pending");
  const [selectedWithdrawal, setSelectedWithdrawal] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // ✅ View QR image state (withdraw proof)
  const [proofImage, setProofImage] = useState(null);

  useEffect(() => {
    loadWithdrawals();
  }, [statusFilter]);

  const loadWithdrawals = async () => {
    setLoading(true);
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await withdrawalsService.list(params);
    if (res.success) {
      const data = Array.isArray(res.data)
        ? res.data
        : res.data?.requests || res.data?.items || res.data || [];
      setWithdrawals(data);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleAction = async (action, entity, reason) => {
    let res;
    switch (action) {
      case "approve":
        res = await withdrawalsService.approve(entity.id, {});
        break;
      case "reject":
        res = await withdrawalsService.reject(entity.id, { reason });
        break;
      case "complete":
        res = await withdrawalsService.complete(entity.id, {});
        break;
      case "resendTelegram":
        res = await withdrawalsService.resendTelegram(entity.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(`Withdrawal ${action}ed successfully`);
      loadWithdrawals();
    } else {
      toast.error(res?.error || "Action failed");
    }
  };

  /**
   * ✅ FIXED: "View QR" should behave like Deposit "View Proof"
   * Withdraw QR is stored in uploads/proofs (same folder).
   *
   * IMPORTANT: withdrawalsService.getProof doesn't exist in your project,
   * but paymentRequestsService.getProof DOES (and it returns proof_url pointing to uploads/proofs).
   *
   * So: try from entity fields first, otherwise fetch via paymentRequestsService.getProof(id)
   */
  const handleViewQr = async (entity) => {
    // 1) try local fields (fast path)
    const rawLocal =
      entity?.proof_image_url ||
      entity?.proof_url ||
      entity?.qr_url ||
      entity?.proofImageUrl ||
      null;

    const localUrl = resolveUploadUrl(rawLocal);
    if (localUrl) {
      setProofImage(localUrl);
      return;
    }

    // 2) fallback: fetch proof just like deposits do (but via paymentRequestsService)
    try {
      const proofRes = await paymentRequestsService.getProof(entity.id);
      if (!proofRes?.success) {
        toast.error(proofRes?.error || "No QR found");
        return;
      }
      const raw =
        proofRes.data?.proof_url ||
        proofRes.data?.proof_image_url ||
        proofRes.data;
      const url = resolveUploadUrl(raw);

      if (!url) {
        toast.error("No QR found");
        return;
      }
      setProofImage(url);
    } catch (e) {
      toast.error("No QR found");
    }
  };

  const columns = [
    {
      key: "id",
      label: "ID",
      render: (item) => (
        <span className="font-mono text-xs">{item.id?.slice(0, 8)}...</span>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      render: (item) => (
        <span className="font-mono">${item.amount?.toFixed(2)}</span>
      ),
    },
    {
      key: "method",
      label: "Method",
      render: (item) =>
        item.payment_method_name ||
        item.method_name ||
        item.method ||
        item.payment_method ||
        "—",
    },
    {
      key: "status",
      label: "Status",
      render: (item) => <StatusBadge status={item.status} />,
    },
    {
      key: "created_at",
      label: "Created",
      render: (item) => new Date(item.created_at).toLocaleDateString(),
    },
  ];

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search withdrawals..."
        statusOptions={[
          { value: "all", label: "All" },
          { value: "pending", label: "Pending" },
          { value: "approved", label: "Approved" },
          { value: "rejected", label: "Rejected" },
          { value: "completed", label: "Completed" },
        ]}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        onRefresh={loadWithdrawals}
      />

      <EntityList
        columns={columns}
        data={withdrawals}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No withdrawals"
        emptyDescription="There are no withdrawals matching your filters."
        onRowClick={(item) => {
          setSelectedWithdrawal(item);
          setDrawerOpen(true);
          setProofImage(null);
        }}
        data-testid="withdrawals-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setProofImage(null);
        }}
        title="Withdrawal Details"
      >
        {selectedWithdrawal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-muted-foreground">ID</Label>
                <p className="font-mono text-sm">{selectedWithdrawal.id}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono">
                  ${selectedWithdrawal.amount?.toFixed(2)}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedWithdrawal.status} />
              </div>
              <div>
                <Label className="text-muted-foreground">Method</Label>
                <p>
                  {selectedWithdrawal.payment_method_name ||
                    selectedWithdrawal.method_name ||
                    selectedWithdrawal.method ||
                    selectedWithdrawal.payment_method ||
                    "—"}
                </p>
              </div>
            </div>

            {proofImage && (
              <div className="mt-4">
                <Label className="text-muted-foreground">
                  Withdrawal QR / Proof
                </Label>
                <img
                  src={proofImage}
                  alt="Withdrawal QR"
                  className="mt-2 rounded-lg max-h-64 object-contain"
                />
              </div>
            )}

            <Separator />

            {/* ✅ NEW BUTTON ROW: Approve + 3-dot menu */}
            <div className="flex items-center gap-2">
              {/* primary action */}
              {selectedWithdrawal.status === "approved" ? (
                <Button
                  onClick={() => handleAction("complete", selectedWithdrawal)}
                  className="gap-2"
                >
                  Complete
                </Button>
              ) : (
                <Button
                  onClick={() => handleAction("approve", selectedWithdrawal)}
                  className="gap-2"
                >
                  Approve
                </Button>
              )}

              {/* 3-dot menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" title="More actions">
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-56">
                  {/* View QR */}
                  <DropdownMenuItem
                    onClick={() => handleViewQr(selectedWithdrawal)}
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    View QR
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={() =>
                      handleAction("resendTelegram", selectedWithdrawal)
                    }
                  >
                    <Send className="w-4 h-4 mr-2" />
                    Resend Telegram
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  {/* Reject moved here */}
                  {selectedWithdrawal.status === "pending" && (
                    <DropdownMenuItem
                      className="text-red-500 focus:text-red-500"
                      onClick={() =>
                        handleAction(
                          "reject",
                          selectedWithdrawal,
                          "Rejected by admin"
                        )
                      }
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Reject
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ OPS TOOLS TAB ============
function OpsToolsTab() {
  const [depositId, setDepositId] = useState("");
  const [withdrawalId, setWithdrawalId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [jobs, setJobs] = useState([]);

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async () => {
    const res = await adminOpsService.getAvailableJobs();
    if (res.success) setJobs(res.data || []);
  };

  const handleManualAction = async (type, id, action) => {
    if (!id.trim()) {
      toast.error("Please enter an ID");
      return;
    }
    setLoading(true);
    let res;

    switch (`${type}-${action}`) {
      case "deposit-confirm":
        res = await adminOpsService.confirmDeposit(id, { notes });
        break;
      case "deposit-fail":
        res = await adminOpsService.failDeposit(id, {
          reason: notes || "Failed by admin",
        });
        break;
      case "withdrawal-approve":
        res = await adminOpsService.approveWithdrawal(id, { notes });
        break;
      case "withdrawal-reject":
        res = await adminOpsService.rejectWithdrawal(id, {
          reason: notes || "Rejected by admin",
        });
        break;
      case "withdrawal-complete":
        res = await adminOpsService.completeWithdrawal(id, { notes });
        break;
      case "request-approve":
        res = await adminOpsService.approvePaymentRequest(id, { notes });
        break;
      case "request-reject":
        res = await adminOpsService.rejectPaymentRequest(id, {
          reason: notes || "Rejected by admin",
        });
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success("Action completed successfully");
      setDepositId("");
      setWithdrawalId("");
      setRequestId("");
      setNotes("");
    } else {
      toast.error(res?.error || "Action failed");
    }
    setLoading(false);
  };

  const triggerJob = async (jobName) => {
    setLoading(true);
    let res;
    switch (jobName) {
      case "settlement":
        res = await adminOpsService.triggerSettlementJob();
        break;
      case "recompute":
        res = await adminOpsService.triggerRecomputeJob();
        break;
      default:
        break;
    }
    if (res?.success) {
      toast.success(`${jobName} job triggered`);
    } else {
      toast.error(res?.error || "Failed to trigger job");
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      {/* Manual Deposit Operations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowDownToLine className="w-5 h-5" />
            Manual Deposit Operations
          </CardTitle>
          <CardDescription>Confirm or fail deposits by ID</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Deposit ID</Label>
              <Input
                value={depositId}
                onChange={(e) => setDepositId(e.target.value)}
                placeholder="Enter deposit ID"
              />
            </div>
            <div className="md:col-span-2">
              <Label>Notes/Reason</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() =>
                handleManualAction("deposit", depositId, "confirm")
              }
              disabled={loading}
            >
              Confirm Deposit
            </Button>
            <Button
              variant="destructive"
              onClick={() => handleManualAction("deposit", depositId, "fail")}
              disabled={loading}
            >
              Fail Deposit
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Manual Withdrawal Operations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowUpFromLine className="w-5 h-5" />
            Manual Withdrawal Operations
          </CardTitle>
          <CardDescription>
            Approve, reject, or complete withdrawals by ID
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Withdrawal ID</Label>
              <Input
                value={withdrawalId}
                onChange={(e) => setWithdrawalId(e.target.value)}
                placeholder="Enter withdrawal ID"
              />
            </div>
            <div className="md:col-span-2">
              <Label>Notes/Reason</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() =>
                handleManualAction("withdrawal", withdrawalId, "approve")
              }
              disabled={loading}
            >
              Approve
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                handleManualAction("withdrawal", withdrawalId, "complete")
              }
              disabled={loading}
            >
              Complete
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                handleManualAction("withdrawal", withdrawalId, "reject")
              }
              disabled={loading}
            >
              Reject
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Manual Request Operations */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            Manual Request Operations
          </CardTitle>
          <CardDescription>
            Approve or reject payment requests by ID
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Request ID</Label>
              <Input
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                placeholder="Enter request ID"
              />
            </div>
            <div className="md:col-span-2">
              <Label>Notes/Reason</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() =>
                handleManualAction("request", requestId, "approve")
              }
              disabled={loading}
            >
              Approve Request
            </Button>
            <Button
              variant="destructive"
              onClick={() => handleManualAction("request", requestId, "reject")}
              disabled={loading}
            >
              Reject Request
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Background Jobs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cog className="w-5 h-5" />
            Background Jobs
          </CardTitle>
          <CardDescription>Trigger system maintenance jobs</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => triggerJob("settlement")}
              disabled={loading}
            >
              <RefreshCcw className="w-4 h-4 mr-2" />
              Trigger Settlement
            </Button>
            <Button
              variant="outline"
              onClick={() => triggerJob("recompute")}
              disabled={loading}
            >
              <RefreshCcw className="w-4 h-4 mr-2" />
              Trigger Recompute
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============ MAIN PAGE ============
export function OperationsPage() {
  const tabs = [
    {
      value: "requests",
      label: "Payment Requests",
      icon: MessageSquare,
      content: <PaymentRequestsTab />,
    },
    {
      value: "deposits",
      label: "Deposits",
      icon: ArrowDownToLine,
      content: <DepositsTab />,
    },
    {
      value: "withdrawals",
      label: "Withdrawals",
      icon: ArrowUpFromLine,
      content: <WithdrawalsTab />,
    },
    { value: "tools", label: "Ops Tools", icon: Cog, content: <OpsToolsTab /> },
  ];

  return (
    <AdminPageShell
      title="Operations"
      subtitle="Workflow management - Approvals, confirmations, and manual tools"
      tabs={tabs}
      defaultTab="requests"
      data-testid="operations-page"
    />
  );
}

export default OperationsPage;
