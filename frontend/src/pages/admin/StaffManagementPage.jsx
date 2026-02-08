/**
 * Staff Management Page - Phase 12
 * 
 * Admin-only page to manage staff roles and permissions
 */
import React, { useState, useEffect, useCallback } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { 
  RefreshCcw, Lock, User, Shield, Key, LogOut, Ban, CheckCircle, 
  Users, Plus, Minus, RotateCcw, FileText, Clock, XCircle
} from 'lucide-react';
import permissionsService from '@/services/permissionsService';
import usersService from '@/services/usersService';
import { PermissionGatedButton, PermissionGate } from '@/components/admin/PermissionGatedButton';
import { usePermissions } from '@/context/PermissionsContext';
import { PERMISSION_CATEGORIES } from '@/constants/permissions';
import { cn } from '@/lib/utils';

export function StaffManagementPage() {
  const [loading, setLoading] = useState(true);
  const [staffUsers, setStaffUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissionRequests, setPermissionRequests] = useState([]);
  
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [staffPermissions, setStaffPermissions] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);
  
  // Permission request form
  const [requestPerms, setRequestPerms] = useState([]);
  const [requestReason, setRequestReason] = useState('');
  
  const { can, canFeature, adminProfile } = usePermissions();
  const canManage = can('permissions:manage');

  const loadData = useCallback(async () => {
    setLoading(true);
    
    const [staffRes, permsRes, rolesRes, requestsRes] = await Promise.all([
      permissionsService.getStaffUsers(),
      permissionsService.listPermissions(),
      permissionsService.getRoles(),
      permissionsService.getPermissionRequests(),
    ]);
    
    if (staffRes.success) setStaffUsers(staffRes.data || []);
    if (permsRes.success) setPermissions(permsRes.data || []);
    if (rolesRes.success) {
      const rolesData = rolesRes.data?.data?.items || rolesRes.data?.items || rolesRes.data || [];
      setRoles(rolesData);
    }
    if (requestsRes.success) setPermissionRequests(requestsRes.data || []);
    
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStaffClick = async (staff) => {
    setSelectedStaff(staff);
    setDrawerOpen(true);
    
    const res = await permissionsService.getStaffPermissions(staff.id);
    if (res.success) {
      setStaffPermissions(res.data);
    } else {
      setStaffPermissions({ role_permissions: [], explicit_grants: [], explicit_denies: [], effective: [] });
    }
  };

  const handleTogglePermission = async (permission, action) => {
    if (!canManage) {
      toast.error('You do not have permission to modify permissions');
      return;
    }
    
    setActionLoading(true);
    const res = await permissionsService.togglePermission(selectedStaff.id, permission, action);
    setActionLoading(false);
    
    if (res.success) {
      toast.success(`Permission ${action === 'grant' ? 'granted' : action === 'deny' ? 'denied' : 'reset to default'}`);
      // Refresh permissions
      const permsRes = await permissionsService.getStaffPermissions(selectedStaff.id);
      if (permsRes.success) setStaffPermissions(permsRes.data);
      loadData(); // Refresh staff list
    } else {
      toast.error(res.error || 'Failed to update permission');
    }
  };

  const handleRoleChange = async (newRole) => {
    if (!canManage) {
      toast.error('You do not have permission to change roles');
      return;
    }
    
    setActionLoading(true);
    const res = await permissionsService.updateUserRole(selectedStaff.id, newRole);
    setActionLoading(false);
    
    if (res.success) {
      toast.success(`Role changed to ${newRole}`);
      setSelectedStaff({ ...selectedStaff, role: newRole });
      // Refresh permissions for new role
      const permsRes = await permissionsService.getStaffPermissions(selectedStaff.id);
      if (permsRes.success) setStaffPermissions(permsRes.data);
      loadData();
    } else {
      toast.error(res.error || 'Failed to change role');
    }
  };

  const handleSubmitRequest = async () => {
    if (requestPerms.length === 0) {
      toast.error('Select at least one permission');
      return;
    }
    if (!requestReason.trim()) {
      toast.error('Please provide a reason');
      return;
    }
    
    setActionLoading(true);
    const res = await permissionsService.createPermissionRequest(requestPerms, requestReason);
    setActionLoading(false);
    
    if (res.success) {
      toast.success('Permission request submitted');
      setRequestPerms([]);
      setRequestReason('');
      loadData();
    } else {
      toast.error(res.error || 'Failed to submit request');
    }
  };

  const handleReviewRequest = async (requestId, action, notes = '') => {
    setActionLoading(true);
    const res = await permissionsService.reviewPermissionRequest(requestId, action, notes);
    setActionLoading(false);
    
    if (res.success) {
      toast.success(`Request ${action}`);
      loadData();
    } else {
      toast.error(res.error || 'Failed to process request');
    }
    
    setConfirmDialog({ open: false, type: '', data: null });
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
      <Badge className={item.role === 'admin' ? 'bg-primary' : item.role === 'moderator' ? 'bg-blue-600' : 'bg-secondary'}>
        {item.role}
      </Badge>
    )},
    { key: 'permissions', label: 'Permissions', render: (item) => (
      <div className="flex items-center gap-2">
        <span className="font-mono-data">{item.effective_permissions_count || 0}</span>
        {item.has_overrides && <Badge variant="outline" className="text-xs">Overrides</Badge>}
      </div>
    )},
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.disabled ? 'inactive' : 'active'} /> },
  ];

  // Group permissions by category
  const permissionsByCategory = PERMISSION_CATEGORIES.map(cat => ({
    ...cat,
    items: permissions.filter(p => p.category === cat.id)
  })).filter(cat => cat.items.length > 0);

  const getPermissionState = (permKey) => {
    if (!staffPermissions) return 'loading';
    if (staffPermissions.explicit_grants?.includes(permKey)) return 'granted';
    if (staffPermissions.explicit_denies?.includes(permKey)) return 'denied';
    if (staffPermissions.role_permissions?.includes(permKey)) return 'role';
    return 'none';
  };

  return (
    <div className="flex-1 flex flex-col" data-testid="staff-management-page">
      <AdminHeader 
        title="Staff Management" 
        subtitle="Manage staff roles, permissions, and access requests (Phase 12)"
      />
      
      <div className="flex-1 p-6">
        <Tabs defaultValue="staff" className="space-y-6">
          <TabsList>
            <TabsTrigger value="staff" data-testid="tab-staff">
              <Users className="w-4 h-4 mr-2" />
              Staff Users
            </TabsTrigger>
            <TabsTrigger value="requests" data-testid="tab-requests">
              <FileText className="w-4 h-4 mr-2" />
              Permission Requests
              {permissionRequests.filter(r => r.status === 'pending').length > 0 && (
                <Badge variant="destructive" className="ml-2">
                  {permissionRequests.filter(r => r.status === 'pending').length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="request-new" data-testid="tab-request-new">
              <Plus className="w-4 h-4 mr-2" />
              Request Permission
            </TabsTrigger>
          </TabsList>

          {/* Staff Users Tab */}
          <TabsContent value="staff" className="space-y-6">
            <div className="flex justify-end">
              <Button variant="outline" onClick={loadData} data-testid="refresh-btn">
                <RefreshCcw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>

            {/* Roles Overview */}
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  Roles Overview
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {roles.map((role, idx) => (
                      <div key={idx} className="p-4 rounded-lg bg-muted/30 border border-border">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={role.id === 'admin' ? 'bg-primary' : role.id === 'moderator' ? 'bg-blue-600' : 'bg-secondary'}>
                            {role.name || role.id}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {role.permissions_count || role.permissions?.length || 0} permissions
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Staff List */}
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5 text-primary" />
                  Staff Users
                </CardTitle>
                <CardDescription>Click on a staff member to manage their permissions</CardDescription>
              </CardHeader>
              <CardContent>
                <DataTableOrCards
                  columns={staffColumns}
                  data={staffUsers}
                  loading={loading}
                  emptyMessage="No staff users found"
                  onRowClick={handleStaffClick}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Permission Requests Tab */}
          <TabsContent value="requests" className="space-y-6">
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Permission Requests
                </CardTitle>
                <CardDescription>Review and approve permission elevation requests</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-32 w-full" />
                ) : permissionRequests.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No permission requests</p>
                ) : (
                  <div className="space-y-4">
                    {permissionRequests.map((req) => (
                      <div 
                        key={req.id} 
                        className={cn(
                          "p-4 rounded-lg border",
                          req.status === 'pending' ? 'bg-yellow-500/5 border-yellow-500/30' :
                          req.status === 'approved' ? 'bg-green-500/5 border-green-500/30' :
                          'bg-red-500/5 border-red-500/30'
                        )}
                      >
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{req.requester_username}</span>
                              <Badge variant="outline">{req.requester_role}</Badge>
                              <StatusBadge status={req.status} />
                            </div>
                            <p className="text-sm text-muted-foreground">{req.reason}</p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {req.permissions?.map((perm, idx) => (
                                <Badge key={idx} variant="outline" className="text-xs">{perm}</Badge>
                              ))}
                            </div>
                            <p className="text-xs text-muted-foreground mt-2">
                              <Clock className="w-3 h-3 inline mr-1" />
                              {new Date(req.created_at).toLocaleString()}
                            </p>
                          </div>
                          
                          {req.status === 'pending' && canManage && (
                            <div className="flex gap-2">
                              <PermissionGatedButton
                                permission="permissions:manage"
                                size="sm"
                                onClick={() => setConfirmDialog({ 
                                  open: true, 
                                  type: 'approve-request', 
                                  data: req 
                                })}
                                data-testid={`approve-request-${req.id}`}
                              >
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Approve
                              </PermissionGatedButton>
                              <PermissionGatedButton
                                permission="permissions:manage"
                                variant="destructive"
                                size="sm"
                                onClick={() => setConfirmDialog({ 
                                  open: true, 
                                  type: 'reject-request', 
                                  data: req 
                                })}
                                data-testid={`reject-request-${req.id}`}
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </PermissionGatedButton>
                            </div>
                          )}
                        </div>
                        
                        {req.review_notes && (
                          <p className="text-sm mt-2 p-2 bg-muted/50 rounded">
                            <strong>Review notes:</strong> {req.review_notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Request New Permission Tab */}
          <TabsContent value="request-new" className="space-y-6">
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="w-5 h-5 text-primary" />
                  Request Elevated Permissions
                </CardTitle>
                <CardDescription>
                  Submit a request for additional permissions. An admin will review your request.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Select Permissions to Request</Label>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-2 border rounded-lg">
                    {permissions.map((perm) => {
                      const isSelected = requestPerms.includes(perm.id);
                      return (
                        <div
                          key={perm.id}
                          className={cn(
                            "p-2 rounded cursor-pointer border transition-all",
                            isSelected 
                              ? "bg-primary/10 border-primary" 
                              : "bg-muted/30 border-transparent hover:border-primary/50"
                          )}
                          onClick={() => {
                            if (isSelected) {
                              setRequestPerms(requestPerms.filter(p => p !== perm.id));
                            } else {
                              setRequestPerms([...requestPerms, perm.id]);
                            }
                          }}
                        >
                          <p className="font-medium text-sm">{perm.name}</p>
                          <p className="text-xs text-muted-foreground">{perm.id}</p>
                        </div>
                      );
                    })}
                  </div>
                  {requestPerms.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {requestPerms.map((p) => (
                        <Badge key={p} variant="secondary" className="text-xs">
                          {p}
                          <button 
                            className="ml-1 hover:text-destructive"
                            onClick={() => setRequestPerms(requestPerms.filter(rp => rp !== p))}
                          >
                            ×
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="reason">Reason for Request</Label>
                  <Textarea
                    id="reason"
                    placeholder="Explain why you need these permissions..."
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    rows={4}
                    data-testid="request-reason-input"
                  />
                </div>
                
                <Button 
                  onClick={handleSubmitRequest} 
                  disabled={actionLoading || requestPerms.length === 0 || !requestReason.trim()}
                  data-testid="submit-request-btn"
                >
                  {actionLoading ? 'Submitting...' : 'Submit Request'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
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
              <div className="flex-1">
                <h3 className="font-heading text-lg font-semibold">{selectedStaff.username}</h3>
                <p className="text-muted-foreground">{selectedStaff.email}</p>
                <div className="flex items-center gap-2 mt-2">
                  <PermissionGate permission="permissions:manage" fallback={
                    <Badge className={selectedStaff.role === 'admin' ? 'bg-primary' : 'bg-secondary'}>
                      {selectedStaff.role}
                    </Badge>
                  }>
                    <Select value={selectedStaff.role} onValueChange={handleRoleChange} disabled={actionLoading}>
                      <SelectTrigger className="w-32" data-testid="role-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="moderator">Moderator</SelectItem>
                        <SelectItem value="support">Support</SelectItem>
                        <SelectItem value="user">User</SelectItem>
                      </SelectContent>
                    </Select>
                  </PermissionGate>
                  <StatusBadge status={selectedStaff.disabled ? 'inactive' : 'active'} />
                </div>
              </div>
            </div>

            <Separator />

            {/* Admin Actions */}
            <PermissionGate permission="permissions:manage">
              <div className="space-y-3">
                <Label className="text-lg font-heading">Admin Actions</Label>
                <div className="flex flex-wrap gap-2">
                  <PermissionGatedButton
                    permission="users:disable"
                    variant={selectedStaff.disabled ? 'default' : 'destructive'}
                    size="sm"
                    onClick={() => setConfirmDialog({
                      open: true,
                      type: 'toggle-status',
                      data: { id: selectedStaff.id, enabled: selectedStaff.disabled }
                    })}
                    data-testid="toggle-staff-status-btn"
                  >
                    {selectedStaff.disabled ? <CheckCircle className="w-4 h-4 mr-2" /> : <Ban className="w-4 h-4 mr-2" />}
                    {selectedStaff.disabled ? 'Enable' : 'Disable'}
                  </PermissionGatedButton>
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
            </PermissionGate>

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
                    <span className="text-sm">Admin role has all permissions by default</span>
                  </CardContent>
                </Card>
              ) : !staffPermissions ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <div className="space-y-4 max-h-[400px] overflow-y-auto">
                  {permissionsByCategory.map(category => (
                    <div key={category.id} className="space-y-2">
                      <h4 className="font-medium text-sm text-muted-foreground capitalize">{category.name}</h4>
                      <div className="space-y-1">
                        {category.items.map((perm) => {
                          const state = getPermissionState(perm.id);
                          const isEffective = staffPermissions.effective?.includes(perm.id);
                          
                          return (
                            <div 
                              key={perm.id} 
                              className={cn(
                                "flex items-center justify-between p-3 rounded-lg border",
                                state === 'granted' ? 'bg-green-500/10 border-green-500/30' :
                                state === 'denied' ? 'bg-red-500/10 border-red-500/30' :
                                state === 'role' ? 'bg-blue-500/10 border-blue-500/30' :
                                'bg-muted/30 border-border'
                              )}
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="font-medium text-sm">{perm.name}</p>
                                  {state === 'role' && <Badge variant="outline" className="text-xs">Role Default</Badge>}
                                  {state === 'granted' && <Badge className="bg-green-600 text-xs">Override: Granted</Badge>}
                                  {state === 'denied' && <Badge variant="destructive" className="text-xs">Override: Denied</Badge>}
                                </div>
                                <code className="text-xs text-muted-foreground">{perm.id}</code>
                              </div>
                              
                              <PermissionGate permission="permissions:manage" fallback={
                                <Badge variant={isEffective ? 'default' : 'secondary'}>
                                  {isEffective ? 'Has' : 'No'}
                                </Badge>
                              }>
                                <div className="flex gap-1">
                                  <Button
                                    size="icon"
                                    variant={state === 'granted' ? 'default' : 'outline'}
                                    className="h-7 w-7"
                                    onClick={() => handleTogglePermission(perm.id, 'grant')}
                                    disabled={actionLoading || state === 'granted'}
                                    title="Grant permission"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant={state === 'denied' ? 'destructive' : 'outline'}
                                    className="h-7 w-7"
                                    onClick={() => handleTogglePermission(perm.id, 'deny')}
                                    disabled={actionLoading || state === 'denied'}
                                    title="Deny permission"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="outline"
                                    className="h-7 w-7"
                                    onClick={() => handleTogglePermission(perm.id, 'reset')}
                                    disabled={actionLoading || (state !== 'granted' && state !== 'denied')}
                                    title="Reset to role default"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </Button>
                                </div>
                              </PermissionGate>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Confirm Dialogs */}
      <ConfirmDialog
        open={confirmDialog.open && ['toggle-status', 'reset-password', 'force-logout'].includes(confirmDialog.type)}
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

      <ConfirmDialog
        open={confirmDialog.open && confirmDialog.type === 'approve-request'}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title="Approve Permission Request"
        description={`Approve ${confirmDialog.data?.requester_username}'s request for: ${confirmDialog.data?.permissions?.join(', ')}`}
        variant="default"
        onConfirm={() => handleReviewRequest(confirmDialog.data?.id, 'approved')}
        loading={actionLoading}
        auditInfo="This will grant the requested permissions."
      />

      <ConfirmDialog
        open={confirmDialog.open && confirmDialog.type === 'reject-request'}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title="Reject Permission Request"
        description={`Reject ${confirmDialog.data?.requester_username}'s request for: ${confirmDialog.data?.permissions?.join(', ')}`}
        variant="destructive"
        onConfirm={() => handleReviewRequest(confirmDialog.data?.id, 'rejected')}
        loading={actionLoading}
        auditInfo="The user will be notified."
      />
    </div>
  );
}

export default StaffManagementPage;