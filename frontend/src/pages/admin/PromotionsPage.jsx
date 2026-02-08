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
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, RefreshCcw, Gift, Bell, Calendar } from 'lucide-react';
import promotionsService from '@/services/promotionsService';
import { PermissionGatedButton, PermissionGate } from '@/components/admin/PermissionGatedButton';
import { usePermissions } from '@/context/PermissionsContext';

export function PromotionsPage() {
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedPromo, setSelectedPromo] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    code: '',
    bonus_percent: 0,
    start_date: '',
    end_date: '',
    config: '{}',
    active: true,
  });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadPromotions();
  }, []);

  const loadPromotions = async () => {
    setLoading(true);
    const res = await promotionsService.list();
    if (res.success) {
      // Map backend response to frontend expected format
      const items = res.data?.items || res.data?.promotions || res.data || [];
      const mappedPromos = items.map(p => ({
        ...p,
        active: p.is_active !== undefined ? p.is_active : p.active,
        bonus_percent: p.bonus_percent || p.value || 0,
      }));
      setPromotions(mappedPromos);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const handleCreate = () => {
    setSelectedPromo(null);
    setFormData({
      name: '',
      description: '',
      code: '',
      bonus_percent: 0,
      start_date: '',
      end_date: '',
      config: '{}',
      active: true,
    });
    setEditDialogOpen(true);
  };

  const handleEdit = (promo) => {
    setSelectedPromo(promo);
    setFormData({
      name: promo.name || '',
      description: promo.description || '',
      code: promo.code || '',
      bonus_percent: promo.bonus_percent || promo.value || 0,
      start_date: promo.start_date ? promo.start_date.split('T')[0] : '',
      end_date: promo.end_date ? promo.end_date.split('T')[0] : '',
      config: JSON.stringify(promo.config || {}, null, 2),
      active: promo.is_active !== undefined ? promo.is_active : (promo.active !== false),
    });
    setEditDialogOpen(true);
  };

  const handleSave = async () => {
    setActionLoading(true);
    
    let config;
    try {
      config = JSON.parse(formData.config);
    } catch (e) {
      toast.error('Invalid JSON in config field');
      setActionLoading(false);
      return;
    }

    // Map frontend field names to backend expected names
    const data = {
      name: formData.name,
      description: formData.description,
      code: formData.code,
      bonus_percent: formData.bonus_percent,
      value: formData.bonus_percent,  // backend uses 'value'
      value_type: 'percent',
      start_date: formData.start_date,
      end_date: formData.end_date,
      config,
      active: formData.active,
      is_active: formData.active,  // backend uses 'is_active'
    };
    
    let res;
    if (selectedPromo) {
      res = await promotionsService.update(selectedPromo.id, data);
    } else {
      res = await promotionsService.create(data);
    }

    if (res.success) {
      toast.success(selectedPromo ? 'Promotion updated' : 'Promotion created');
      setEditDialogOpen(false);
      loadPromotions();
    } else if (res.notAvailable) {
      toast.error('This operation is not available in the current contract');
    } else {
      toast.error(res.error || 'Operation failed');
    }
    setActionLoading(false);
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { type, data } = confirmDialog;
    let res;

    switch (type) {
      case 'delete':
        res = await promotionsService.delete(data.id);
        break;
      case 'toggle':
        res = await promotionsService.toggleStatus(data.id, !data.active);
        break;
      case 'notify':
        res = await promotionsService.notifyUsers(data.id);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success(
        type === 'delete' ? 'Promotion deleted' :
        type === 'toggle' ? `Promotion ${data.active ? 'deactivated' : 'activated'}` :
        'Notification sent'
      );
      loadPromotions();
    } else if (res?.notAvailable) {
      toast.error('This operation is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, type: '', data: null });
  };

  const columns = [
    { key: 'name', label: 'Name', render: (item) => <span className="font-medium">{item.name}</span> },
    { key: 'code', label: 'Code', render: (item) => <code className="text-xs bg-muted px-2 py-1 rounded">{item.code || '—'}</code> },
    { key: 'bonus', label: 'Bonus', render: (item) => <span className="font-mono-data text-green-400 font-semibold">+{item.bonus_percent || 0}%</span> },
    { key: 'dates', label: 'Period', render: (item) => (
      <span className="text-xs">
        {item.start_date ? new Date(item.start_date).toLocaleDateString() : '—'} - {item.end_date ? new Date(item.end_date).toLocaleDateString() : '—'}
      </span>
    )},
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.active ? 'active' : 'inactive'} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (item) => (
        <div className="flex gap-1">
          <PermissionGatedButton variant="ghost" size="icon" permission="promotions:manage" onClick={(e) => { e.stopPropagation(); handleEdit(item); }} data-testid={`edit-promo-${item.id}`}>
            <Edit className="w-4 h-4" />
          </PermissionGatedButton>
          <PermissionGatedButton variant="ghost" size="icon" permission="promotions:notify" rateLimitGroup="promotions:notify" onClick={(e) => { e.stopPropagation(); setConfirmDialog({ open: true, type: 'notify', data: item }); }} data-testid={`notify-promo-${item.id}`}>
            <Bell className="w-4 h-4" />
          </PermissionGatedButton>
          <PermissionGatedButton variant="ghost" size="icon" permission="promotions:manage" onClick={(e) => { e.stopPropagation(); setConfirmDialog({ open: true, type: 'delete', data: item }); }} data-testid={`delete-promo-${item.id}`}>
            <Trash2 className="w-4 h-4 text-destructive" />
          </PermissionGatedButton>
        </div>
      ),
    },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="promotions-page">
        <AdminHeader title="Promotions" subtitle="Manage promotional campaigns" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Promotions management (A9/A12)" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="promotions-page">
      <AdminHeader title="Promotions" subtitle="Manage promotional campaigns and bonuses" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Actions */}
        <div className="flex justify-between items-center">
          <Button onClick={handleCreate} data-testid="create-promo-btn">
            <Plus className="w-4 h-4 mr-2" />
            Add Promotion
          </Button>
          <Button variant="outline" onClick={loadPromotions} data-testid="refresh-promos-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Promotions Table */}
        <DataTableOrCards
          columns={columns}
          data={promotions}
          loading={loading}
          emptyMessage="No promotions configured"
          onRowClick={handleEdit}
        />
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl bg-card" data-testid="edit-promo-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading flex items-center gap-2">
              <Gift className="w-5 h-5 text-primary" />
              {selectedPromo ? 'Edit Promotion' : 'Create Promotion'}
            </DialogTitle>
            <DialogDescription>
              Configure promotion details and bonus settings.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Summer Bonus"
                  data-testid="promo-name-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Code</Label>
                <Input
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  placeholder="e.g., SUMMER2024"
                  data-testid="promo-code-input"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Promotion description..."
                rows={2}
                data-testid="promo-desc-input"
              />
            </div>
            
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Bonus %</Label>
                <Input
                  type="number"
                  value={formData.bonus_percent}
                  onChange={(e) => setFormData({ ...formData, bonus_percent: parseFloat(e.target.value) || 0 })}
                  min={0}
                  data-testid="promo-bonus-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  data-testid="promo-start-input"
                />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  data-testid="promo-end-input"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Config (JSON)</Label>
              <Textarea
                value={formData.config}
                onChange={(e) => setFormData({ ...formData, config: e.target.value })}
                placeholder='{"min_deposit": 50, "max_bonus": 100}'
                rows={4}
                className="font-mono text-sm"
                data-testid="promo-config-input"
              />
              <p className="text-xs text-muted-foreground">Enter valid JSON for additional configuration</p>
            </div>
            
            <div className="flex items-center gap-2">
              <Switch
                checked={formData.active}
                onCheckedChange={(c) => setFormData({ ...formData, active: c })}
                data-testid="promo-active-switch"
              />
              <Label>Active</Label>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={actionLoading} data-testid="save-promo-btn">
              {actionLoading ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title={
          confirmDialog.type === 'delete' ? 'Delete Promotion' :
          confirmDialog.type === 'toggle' ? (confirmDialog.data?.active ? 'Deactivate Promotion' : 'Activate Promotion') :
          'Notify Users'
        }
        description={
          confirmDialog.type === 'delete' ? 'Are you sure you want to delete this promotion?' :
          confirmDialog.type === 'toggle' ? `Are you sure you want to ${confirmDialog.data?.active ? 'deactivate' : 'activate'} this promotion?` :
          'This will send notifications to eligible users about this promotion. (If A21 supports it)'
        }
        variant={confirmDialog.type === 'delete' ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged in the audit trail."
      />
    </div>
  );
}

export default PromotionsPage;
