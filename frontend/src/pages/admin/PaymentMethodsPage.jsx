import React, { useState, useEffect } from "react";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { DataTableOrCards } from "@/components/admin/DataTableOrCards";
import { DetailDrawer } from "@/components/admin/DetailDrawer";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { NotAvailableState } from "@/components/admin/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import api from "@/services/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Eye, RefreshCcw, CreditCard } from "lucide-react";
import paymentMethodsService from "@/services/paymentMethodsService";

const METHOD_TYPES = [
  { value: "cashapp", label: "Cashapp" },
  { value: "chime", label: "Chime" },
  { value: "paypal", label: "PayPal" },
  { value: "visa_mastercard", label: "Visa/Mastercard" },
  { value: "crypto", label: "Crypto" },
  { value: "others", label: "Others" },
];

const FLOW_TYPES = [
  { value: "deposit", label: "Deposit" },
  { value: "withdraw", label: "Withdraw" },
];

export function PaymentMethodsPage() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [formData, setFormData] = useState({
    flow: "deposit",
    method_type: "cashapp",
    title: "",
    method_details: "",
    note: "",
    bonus_percent: 0,
    fee_percent: 0,
    min_amount: 0,
    max_amount: 0,
    enabled: true,
    qr_image_url: "",
  });
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    methodId: null,
  });
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadMethods();
  }, []);

  const loadMethods = async () => {
    setLoading(true);
    const res = await paymentMethodsService.list();
    if (res.success) {
      const rawMethods =
        res.data?.payment_methods || res.data?.items || res.data || [];
      const mappedMethods = rawMethods.map((m) => ({
        ...m,
        title: m.title || m.name || "Unnamed",
        method_type: m.method_type || m.method || m.type || "other",
        flow: m.flow || "both",
        enabled: m.is_enabled ?? m.enabled ?? true,
        bonus_percent:
          m.bonus_percent ||
          (m.bonus_or_fee?.direction === "bonus" ? m.bonus_or_fee?.value : 0) ||
          0,
        fee_percent:
          m.fee_percent ||
          (m.bonus_or_fee?.direction === "fee" ? m.bonus_or_fee?.value : 0) ||
          0,
      }));
      setMethods(mappedMethods);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleCreate = () => {
    setSelectedMethod(null);
    setFormData({
      flow: "deposit",
      method_type: "cashapp",
      title: "",
      method_details: "",
      note: "",
      bonus_percent: 0,
      fee_percent: 0,
      min_amount: 0,
      max_amount: 0,
      enabled: true,
      qr_image_url: "",
    });
    setEditDialogOpen(true);
  };

  const handleEdit = (method) => {
    setSelectedMethod(method);
    setFormData({
      flow: method.flow || "both",
      method_type: method.method_type || method.type || "cashapp",
      title: method.title || method.name || "",
      method_details: method.method_details || method.instructions || "",
      note: method.note || "",
      bonus_percent: method.bonus_percent || 0,
      fee_percent: method.fee_percent || 0,
      min_amount: method.min_amount || 0,
      max_amount: method.max_amount || 0,
      enabled: method.enabled !== false && method.is_enabled !== false,
      qr_image_url: method.qr_image_url || "",
    });
    setEditDialogOpen(true);
  };

  const handleSave = async () => {
    setActionLoading(true);
    let res;

    const apiData = {
      ...formData,
      method: formData.method_type || formData.method || "other",
    };
    delete apiData.method_type;

    if (selectedMethod) {
      res = await paymentMethodsService.update(selectedMethod.id, apiData);
    } else {
      res = await paymentMethodsService.create(apiData);
    }

    if (res.success) {
      toast.success(
        selectedMethod ? "Payment method updated" : "Payment method created"
      );
      setEditDialogOpen(false);
      loadMethods();
    } else if (res.notAvailable) {
      toast.error("This operation is not available in the current contract");
    } else {
      toast.error(res.error || "Operation failed");
    }
    setActionLoading(false);
  };

  const handleDelete = async () => {
    setActionLoading(true);
    const res = await paymentMethodsService.delete(confirmDialog.methodId);
    if (res.success) {
      toast.success("Payment method deleted");
      loadMethods();
    } else {
      toast.error(res.error || "Delete failed");
    }
    setActionLoading(false);
    setConfirmDialog({ open: false, methodId: null });
  };

  const handleToggleStatus = async (method) => {
    const res = await paymentMethodsService.toggleStatus(
      method.id,
      !method.enabled
    );
    if (res.success) {
      toast.success(`Method ${method.enabled ? "disabled" : "enabled"}`);
      loadMethods();
    } else {
      toast.error(res.error || "Status update failed");
    }
  };

  const columns = [
    {
      key: "title",
      label: "Title",
      render: (item) => <span className="font-medium">{item.title}</span>,
    },
    {
      key: "flow",
      label: "Flow",
      render: (item) => <Badge variant="outline">{item.flow || "N/A"}</Badge>,
    },
    {
      key: "method_type",
      label: "Type",
      render: (item) => <Badge>{item.method_type || "N/A"}</Badge>,
    },
    {
      key: "bonus_fee",
      label: "Bonus/Fee",
      render: (item) => {
        const bonus =
          item.bonus_percent ||
          (item.bonus_or_fee?.direction === "bonus"
            ? item.bonus_or_fee?.value
            : 0) ||
          0;
        const fee =
          item.fee_percent ||
          (item.bonus_or_fee?.direction === "fee"
            ? item.bonus_or_fee?.value
            : 0) ||
          0;
        return (
          <span className="font-mono-data text-sm">
            {bonus > 0 && <span className="text-green-400">+{bonus}%</span>}
            {fee > 0 && <span className="text-red-400 ml-2">-{fee}%</span>}
            {bonus === 0 && fee === 0 && "—"}
          </span>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      render: (item) => (
        <StatusBadge status={item.enabled ? "enabled" : "disabled"} />
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (item) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedMethod(item);
              setPreviewOpen(true);
            }}
            data-testid={`preview-method-${item.id}`}
          >
            <Eye className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(item);
            }}
            data-testid={`edit-method-${item.id}`}
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setConfirmDialog({ open: true, methodId: item.id });
            }}
            data-testid={`delete-method-${item.id}`}
          >
            <Trash2 className="w-4 h-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="payment-methods-page">
        <AdminHeader
          title="Payment Methods"
          subtitle="Manage payment options"
        />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Payment methods management" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="payment-methods-page">
      <AdminHeader
        title="Payment Methods"
        subtitle="Manage deposit and withdrawal options"
      />

      <div className="flex-1 p-6 space-y-6">
        <div className="flex justify-between items-center">
          <Button onClick={handleCreate} data-testid="create-method-btn">
            <Plus className="w-4 h-4 mr-2" />
            Add Payment Method
          </Button>
          <Button
            variant="outline"
            onClick={loadMethods}
            data-testid="refresh-methods-btn"
          >
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        <DataTableOrCards
          columns={columns}
          data={methods}
          loading={loading}
          emptyMessage="No payment methods configured"
          onRowClick={handleEdit}
        />
      </div>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent
          className="max-w-2xl bg-card"
          data-testid="edit-method-dialog"
        >
          <DialogHeader>
            <DialogTitle className="font-heading">
              {selectedMethod ? "Edit Payment Method" : "Create Payment Method"}
            </DialogTitle>
            <DialogDescription>
              Configure how this payment method appears to users.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Flow</Label>
                <Select
                  value={formData.flow}
                  onValueChange={(v) => setFormData({ ...formData, flow: v })}
                >
                  <SelectTrigger data-testid="method-flow-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FLOW_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Method Type</Label>
                <Select
                  value={formData.method_type}
                  onValueChange={(v) =>
                    setFormData({ ...formData, method_type: v })
                  }
                >
                  <SelectTrigger data-testid="method-type-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {METHOD_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={formData.title}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                placeholder="e.g., Cashapp - Fast Deposit"
                data-testid="method-title-input"
              />
            </div>

            <div className="space-y-2">
              <Label>Method Details</Label>
              <Textarea
                value={formData.method_details}
                onChange={(e) =>
                  setFormData({ ...formData, method_details: e.target.value })
                }
                placeholder="Instructions for users..."
                rows={3}
                data-testid="method-details-input"
              />
            </div>

            <div className="space-y-2">
              <Label>Note</Label>
              <Input
                value={formData.note}
                onChange={(e) =>
                  setFormData({ ...formData, note: e.target.value })
                }
                placeholder="Optional note shown to users"
                data-testid="method-note-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Bonus % (Deposit)
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    value={formData.bonus_percent}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        bonus_percent: parseFloat(e.target.value) || 0,
                      })
                    }
                    min={0}
                    max={100}
                    step={0.5}
                    className="pr-8"
                    data-testid="method-bonus-input"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                    %
                  </span>
                </div>
                <div className="flex gap-1 mt-1">
                  {[0, 5, 10, 15, 20].map((v) => (
                    <Button
                      key={v}
                      type="button"
                      variant={
                        formData.bonus_percent === v ? "secondary" : "outline"
                      }
                      size="sm"
                      className="text-xs px-2 h-6"
                      onClick={() =>
                        setFormData({ ...formData, bonus_percent: v })
                      }
                    >
                      {v}%
                    </Button>
                  ))}
                </div>
                {formData.bonus_percent > 0 && (
                  <p className="text-xs text-emerald-400">
                    User deposits $100 → Gets $
                    {(100 + formData.bonus_percent).toFixed(0)} total
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  Fee % (Withdrawal)
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    value={formData.fee_percent}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        fee_percent: parseFloat(e.target.value) || 0,
                      })
                    }
                    min={0}
                    max={50}
                    step={0.5}
                    className="pr-8"
                    data-testid="method-fee-input"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                    %
                  </span>
                </div>
                <div className="flex gap-1 mt-1">
                  {[0, 2, 3, 5, 10].map((v) => (
                    <Button
                      key={v}
                      type="button"
                      variant={
                        formData.fee_percent === v ? "secondary" : "outline"
                      }
                      size="sm"
                      className="text-xs px-2 h-6"
                      onClick={() =>
                        setFormData({ ...formData, fee_percent: v })
                      }
                    >
                      {v}%
                    </Button>
                  ))}
                </div>
                {formData.fee_percent > 0 && (
                  <p className="text-xs text-amber-400">
                    User withdraws $100 → Receives $
                    {(100 - formData.fee_percent).toFixed(0)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Min Amount ($)</Label>
                <Input
                  type="number"
                  value={formData.min_amount || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      min_amount: parseFloat(e.target.value) || 0,
                    })
                  }
                  min={0}
                  placeholder="No minimum"
                  data-testid="method-min-amount"
                />
              </div>
              <div className="space-y-2">
                <Label>Max Amount ($)</Label>
                <Input
                  type="number"
                  value={formData.max_amount || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      max_amount: parseFloat(e.target.value) || 0,
                    })
                  }
                  min={0}
                  placeholder="No maximum"
                  data-testid="method-max-amount"
                />
              </div>
            </div>

            {/* ✅ FIXED UPLOADS */}
            <div className="space-y-2">
              <Label>QR Code Image</Label>
              <div className="flex gap-2 items-start">
                <div className="flex-1">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;

                      toast.info("Uploading image...");

                      const formDataUpload = new FormData();
                      formDataUpload.append("file", file);
                      formDataUpload.append("upload_type", "qr");

                      try {
                        // This uses your configured axios client (baseURL + auth)
                        const res = await api.post("/uploads", formDataUpload, {
                          headers: {
                            "Content-Type": "multipart/form-data",
                          },
                        });

                        // Your api wrapper sometimes returns res.data or direct object, so handle both
                        const payload = res?.data ?? res;

                        const url = payload?.url || payload?.data?.url;
                        if (!url) {
                          toast.error("Upload succeeded but no URL returned");
                          return;
                        }

                        // Ensure we store a full URL for preview
                        const base = (
                          process.env.REACT_APP_API_URL || ""
                        ).replace(/\/$/, "");
                        const fullUrl = url.startsWith("http")
                          ? url
                          : `${base}${url.startsWith("/") ? "" : "/"}${url}`;

                        setFormData((prev) => ({
                          ...prev,
                          qr_image_url: fullUrl,
                        }));

                        toast.success("Image uploaded successfully");
                      } catch (error) {
                        // Try to show backend error detail if available
                        const msg =
                          error?.response?.data?.detail ||
                          error?.response?.data?.message ||
                          error?.message ||
                          "Failed to upload image";
                        toast.error(msg);
                      } finally {
                        // allow re-uploading same file again
                        e.target.value = "";
                      }
                    }}
                    data-testid="method-qr-upload"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    PNG, JPG, GIF, WEBP (max 5MB)
                  </p>
                </div>
              </div>

              {formData.qr_image_url && (
                <div className="mt-2 p-2 border border-border rounded-lg relative">
                  <img
                    src={formData.qr_image_url}
                    alt="QR Preview"
                    className="max-h-32 mx-auto"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="absolute top-1 right-1"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, qr_image_url: "" }))
                    }
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Switch
                checked={formData.enabled}
                onCheckedChange={(c) =>
                  setFormData({ ...formData, enabled: c })
                }
                data-testid="method-enabled-switch"
              />
              <Label>Enabled</Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={actionLoading}
              data-testid="save-method-btn"
            >
              {actionLoading ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DetailDrawer
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Client Preview"
        description="How this method appears to users"
        size="default"
      >
        {selectedMethod && (
          <div className="space-y-4">
            <Card className="bg-muted/30">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium">{selectedMethod.title}</h4>
                    <p className="text-sm text-muted-foreground">
                      {selectedMethod.method_details || "No details"}
                    </p>
                    {selectedMethod.note && (
                      <p className="text-xs text-yellow-500 mt-1">
                        {selectedMethod.note}
                      </p>
                    )}
                    {selectedMethod.bonus_percent > 0 && (
                      <Badge className="mt-2 bg-secondary/20 text-secondary">
                        +{selectedMethod.bonus_percent}% Bonus
                      </Badge>
                    )}
                    {selectedMethod.fee_percent > 0 && (
                      <Badge variant="outline" className="mt-2 ml-2">
                        {selectedMethod.fee_percent}% Fee
                      </Badge>
                    )}
                  </div>
                </div>
                {selectedMethod.qr_image_url && (
                  <div className="mt-4 p-4 bg-white rounded-lg">
                    <img
                      src={selectedMethod.qr_image_url}
                      alt="QR Code"
                      className="max-h-48 mx-auto"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) =>
          !open && setConfirmDialog({ open: false, methodId: null })
        }
        title="Delete Payment Method"
        description="Are you sure you want to delete this payment method? This action cannot be undone."
        variant="destructive"
        confirmLabel="Delete"
        onConfirm={handleDelete}
        loading={actionLoading}
        auditInfo="This will remove the payment method from all user-facing interfaces."
      />
    </div>
  );
}

export default PaymentMethodsPage;
