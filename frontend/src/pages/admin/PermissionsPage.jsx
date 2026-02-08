import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from 'sonner';
import { RefreshCcw, Lock, User, Shield, Key, LogOut, Ban, CheckCircle } from 'lucide-react';
import permissionsService from '@/services/permissionsService';
import usersService from '@/services/usersService';

export function PermissionsPage() {
  const [loading, setLoading] = useState(true);
  const [permissions, setPermissions] = useState({ data: [], notAvailable: false });
  const [staffUsers, setStaffUsers] = useState({ data: [], notAvailable: false });
  const [roles, setRoles] = useState({ data: [], notAvailable: false });
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [staffPermissions, setStaffPermissions] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    
    const [permsRes, staffRes, rolesRes] = await Promise.all([
      permissionsService.listPermissions(),
      permissionsService.getStaffUsers(),
      permissionsService.getRoles(),
    ]);

    // Extract arrays from response objects - backend returns {permissions: [...]}, {users: [...]}, {roles: [...]}
    const permsData = permsRes.data?.permissions || permsRes.data || [];
    const staffData = staffRes.data?.users || staffRes.data?.items || staffRes.data || [];
    const rolesData = rolesRes.data?.roles || rolesRes.data || [];
    
    setPermissions({ data: Array.isArray(permsData) ? permsData : [], notAvailable: permsRes.notAvailable });
    setStaffUsers({ data: Array.isArray(staffData) ? staffData : [], notAvailable: staffRes.notAvailable });
    setRoles({ data: Array.isArray(rolesData) ? rolesData : [], notAvailable: rolesRes.notAvailable });

    setLoading(false);
  };

  const handleStaffClick = async (staff) => {
    setSelectedStaff(staff);
    setDrawerOpen(true);
    
    const res = await permissionsService.getStaffPermissions(staff.id);
    if (res.success) {
      setStaffPermissions(res.data || []);
    } else {
      setStaffPermissions([]);
    }
  };

  const handleTogglePermission = async (permissionId, enabled) => {
    const res = await permissionsService.togglePermission(selectedStaff.id, permissionId, enabled);
    if (res.success) {
      toast.success(`Permission ${enabled ? 'granted' : 'revoked'}`);
      // Refresh staff permissions
      const permsRes = await permissionsService.getStaffPermissions(selectedStaff.id);
      if (permsRes.success) setStaffPermissions(permsRes.data || []);
    } else if (res.notAvailable) {
      toast.error('Permission toggle not available in contract');
    } else {
      toast.error(res.error || 'Failed to update permission');
    }
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { type, data } = confirmDialog;
    let res;

    switch (type) {
      case 'reset-password':
        res = await usersService.resetPassword(data.id);
        if (res.success && res.data?.temp_password) {
          toast.success(`Temporary password: ${res.data.temp_password}`, { duration: 10000 });
        }
        break;
      case 'force-logout':
        res = await usersService.forceLogout(data.id);
        break;
      case 'toggle-status':
        res = await usersService.toggleUserStatus(data.id, data.enabled);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success('Action completed successfully');
      loadData();
    } else if (res?.notAvailable) {
      toast.error('This action is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, type: '', data: null });
  };

  const staffColumns = [
    { 
      key: 'avatar', 
      label: '', 
      className: 'w-12',
      render: (item) => (
        <Avatar className="h-8 w-8">
          <AvatarImage src={item.avatar_url} />
          <AvatarFallback>{item.username?.charAt(0)?.toUpperCase() || 'S'}</AvatarFallback>
        </Avatar>
      )
    },
    { key: 'username', label: 'Username', render: (item) => <span className="font-medium">{item.username}</span> },
    { key: 'email', label: 'Email', render: (item) => <span className="text-muted-foreground">{item.email}</span> },
    { key: 'role', label: 'Role', render: (item) => (
      <Badge className={item.role === 'admin' ? 'bg-primary' : 'bg-secondary'}>{item.role}</Badge>
    )},
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.enabled ? 'active' : 'inactive'} /> },
  ];

  return (
    <div className="flex-1 flex flex-col" data-testid="permissions-page">
      <AdminHeader title="Permissions" subtitle="Staff permissions and RBAC management (A22)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadData} data-testid="refresh-permissions-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* Roles Overview */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              Roles
            </CardTitle>
            <CardDescription>Available roles in the system</CardDescription>
          </CardHeader>
          <CardContent>
            {roles.notAvailable ? (
              <NotAvailableState feature="Roles" />
            ) : loading ? (
              <Skeleton className="h-16 w-full" />
            ) : roles.data.length === 0 ? (
              <p className="text-muted-foreground text-sm">No roles configured (default: admin, staff, user)</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {roles.data.map((role, idx) => (
                  <Badge key={idx} variant="outline" className="px-3 py-1">
                    {role.name || role}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Permissions List */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-primary" />
              Available Permissions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {permissions.notAvailable ? (
              <NotAvailableState feature="Permissions list" />
            ) : loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : permissions.data.length === 0 ? (
              <p className="text-muted-foreground text-sm">No permissions defined</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {permissions.data.map((perm, idx) => (
                  <Badge key={idx} variant="outline" className="justify-center py-2">
                    {perm.name || perm.code || perm}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Staff Users */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Staff Users
            </CardTitle>
            <CardDescription>Click on a staff member to manage their permissions</CardDescription>
          </CardHeader>
          <CardContent>
            {staffUsers.notAvailable ? (
              <NotAvailableState feature="Staff users list" />
            ) : (
              <DataTableOrCards
                columns={staffColumns}
                data={staffUsers.data}
                loading={loading}
                emptyMessage="No staff users found"
                onRowClick={handleStaffClick}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Staff Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedStaff?.username || 'Staff Details'}
        description={`ID: ${selectedStaff?.id || 'N/A'}`}
        size="lg"
      >
        {selectedStaff && (
          <div className="space-y-6">
            {/* Staff Info */}
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={selectedStaff.avatar_url} />
                <AvatarFallback className="text-xl">{selectedStaff.username?.charAt(0)?.toUpperCase()}</AvatarFallback>
              </Avatar>
              <div>
                <h3 className="font-heading text-lg font-semibold">{selectedStaff.username}</h3>
                <p className="text-muted-foreground">{selectedStaff.email}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Badge className={selectedStaff.role === 'admin' ? 'bg-primary' : 'bg-secondary'}>{selectedStaff.role}</Badge>
                  <StatusBadge status={selectedStaff.enabled ? 'active' : 'inactive'} />
                </div>
              </div>
            </div>

            <Separator />

            {/* Admin Actions */}
            <div className="space-y-3">
              <Label className="text-lg font-heading">Admin Actions</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={selectedStaff.enabled ? 'destructive' : 'default'}
                  size="sm"
                  onClick={() => setConfirmDialog({
                    open: true,
                    type: 'toggle-status',
                    data: { id: selectedStaff.id, enabled: !selectedStaff.enabled }
                  })}
                  data-testid="toggle-staff-status-btn"
                >
                  {selectedStaff.enabled ? <Ban className="w-4 h-4 mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                  {selectedStaff.enabled ? 'Disable' : 'Enable'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDialog({
                    open: true,
                    type: 'reset-password',
                    data: { id: selectedStaff.id }
                  })}
                  data-testid="reset-staff-password-btn"
                >
                  <Key className="w-4 h-4 mr-2" />
                  Reset Password
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDialog({
                    open: true,
                    type: 'force-logout',
                    data: { id: selectedStaff.id }
                  })}
                  data-testid="force-logout-staff-btn"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Force Logout
                </Button>
              </div>
            </div>

            <Separator />

            {/* Permissions Editor */}
            <div className="space-y-3">
              <Label className="text-lg font-heading flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Permissions
              </Label>
              {selectedStaff.role === 'admin' ? (
                <Card className="bg-primary/10 border-primary/30">
                  <CardContent className="p-4 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-primary" />
                    <span className="text-sm">Admin role has all permissions by default (bypass)</span>
                  </CardContent>
                </Card>
              ) : permissions.data.length === 0 ? (
                <p className="text-muted-foreground text-sm">No permissions defined in contract</p>
              ) : (
                <div className="space-y-2">
                  {permissions.data.map((perm, idx) => {
                    const permCode = perm.code || perm.name || perm;
                    const hasPermission = staffPermissions.some(sp => 
                      (sp.code || sp.name || sp) === permCode
                    );
                    
                    return (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                        <div>
                          <p className="font-medium">{perm.name || permCode}</p>
                          {perm.description && (
                            <p className="text-xs text-muted-foreground">{perm.description}</p>
                          )}
                        </div>
                        <Switch
                          checked={hasPermission}
                          onCheckedChange={(c) => handleTogglePermission(permCode, c)}
                          data-testid={`perm-toggle-${permCode}`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chatwoot Fields (if available) */}
            {selectedStaff.chatwoot && (
              <>
                <Separator />
                <div className="space-y-3">
                  <Label className="text-lg font-heading">Chatwoot Configuration</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Page</Label>
                      <p className="text-sm">{selectedStaff.chatwoot.page || 'N/A'}</p>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Name</Label>
                      <p className="text-sm">{selectedStaff.chatwoot.name || 'N/A'}</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Client cannot unlink; admin/staff can unlink Chatwoot from Users page.</p>
                </div>
              </>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title={
          confirmDialog.type === 'toggle-status' ? (confirmDialog.data?.enabled ? 'Enable Staff' : 'Disable Staff') :
          confirmDialog.type === 'reset-password' ? 'Reset Password' : 'Force Logout'
        }
        description={
          confirmDialog.type === 'toggle-status' ? `Are you sure you want to ${confirmDialog.data?.enabled ? 'enable' : 'disable'} this staff user?` :
          confirmDialog.type === 'reset-password' ? 'This will generate a temporary password shown once.' :
          'This will invalidate all active sessions.'
        }
        variant={confirmDialog.type === 'toggle-status' && !confirmDialog.data?.enabled ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged."
      />
    </div>
  );
}

export default PermissionsPage;
