import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import {
  User, Mail, Phone, Calendar, Shield, Wallet, Gamepad2, 
  Users as UsersIcon, Trophy, Link2, Unlink, RefreshCcw,
  Key, LogOut, Ban, CheckCircle, Search, Plus, Minus, Edit3, RotateCcw, Percent
} from 'lucide-react';
import usersService from '@/services/usersService';
import api from '@/services/api';
import { PermissionGatedButton, PermissionGate } from '@/components/admin/PermissionGatedButton';
import { usePermissions } from '@/context/PermissionsContext';

export function UsersPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notAvailable, setNotAvailable] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userDetail, setUserDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  
  // Confirm dialogs
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: '', data: null });
  const [actionLoading, setActionLoading] = useState(false);
  
  // Balance adjustment state
  const [adjustType, setAdjustType] = useState('balance');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  
  // Game credentials editing
  const [editingGameCreds, setEditingGameCreds] = useState({});
  
  // Commission editing
  const [editingCommission, setEditingCommission] = useState(false);
  const [commissionRate, setCommissionRate] = useState('');
  
  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  // Permissions context
  const { can, canFeature } = usePermissions();

  // User detail tabs data
  const [chatwoot, setChatwoot] = useState({ data: null, notAvailable: false });
  const [wallet, setWallet] = useState({ data: null, notAvailable: false });
  const [gameAccounts, setGameAccounts] = useState({ data: [], notAvailable: false });
  const [referrals, setReferrals] = useState({ data: null, notAvailable: false });
  const [achievements, setAchievements] = useState({ data: [], notAvailable: false });

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    const res = await usersService.listUsers({ limit: 50 });
    if (res.success) {
      setUsers(res.data?.items || res.data || []);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const searchUsers = async () => {
    if (!searchQuery.trim()) return;
    setLoading(true);
    const res = await usersService.searchUsers(searchQuery);
    if (res.success) {
      setUsers(res.data?.items || res.data || []);
      setNotAvailable(false);
    }
    setLoading(false);
  };

  const loadUserDetail = async (userId) => {
    setDetailLoading(true);
    
    const [userRes, chatwootRes, walletRes, gamesRes, referralsRes, achievementsRes] = await Promise.all([
      usersService.getUser(userId),
      usersService.getChatwootLink(userId),
      usersService.getUserWallet(userId),
      usersService.getUserGameAccounts(userId),
      usersService.getUserReferrals(userId),
      usersService.getUserAchievements(userId),
    ]);

    if (userRes.success) setUserDetail(userRes.data);
    setChatwoot({ data: chatwootRes.data, notAvailable: chatwootRes.notAvailable });
    setWallet({ data: walletRes.data, notAvailable: walletRes.notAvailable });
    setGameAccounts({ data: gamesRes.data || [], notAvailable: gamesRes.notAvailable });
    setReferrals({ data: referralsRes.data, notAvailable: referralsRes.notAvailable });
    setAchievements({ data: achievementsRes.data || [], notAvailable: achievementsRes.notAvailable });
    
    setDetailLoading(false);
  };

  const handleUserClick = (user) => {
    setSelectedUser(user);
    setDrawerOpen(true);
    loadUserDetail(user.id);
  };

  const handleAction = async () => {
    setActionLoading(true);
    const { type, data } = confirmDialog;
    let res;

    switch (type) {
      case 'toggle-status':
        res = await usersService.toggleUserStatus(data.userId, data.enabled);
        break;
      case 'reset-password':
        res = await usersService.resetPassword(data.userId);
        if (res.success && res.data?.temporary_password) {
          toast.success(`Temporary password: ${res.data.temporary_password}`, { duration: 10000 });
        }
        break;
      case 'force-logout':
        res = await usersService.forceLogout(data.userId);
        break;
      case 'unlink-chatwoot':
        res = await usersService.unlinkChatwoot(data.userId);
        break;
      default:
        break;
    }

    if (res?.success) {
      toast.success('Action completed successfully');
      loadUserDetail(selectedUser.id);
    } else if (res?.notAvailable) {
      toast.error('This action is not available in the current contract');
    } else {
      toast.error(res?.error || 'Action failed');
    }

    setActionLoading(false);
    setConfirmDialog({ open: false, type: '', data: null });
  };

  // Handle balance adjustment
  const handleAdjustBalance = async () => {
    if (!adjustAmount || !selectedUser) return;
    
    setActionLoading(true);
    const res = await usersService.adjustBalance(selectedUser.id, {
      type: adjustType,
      amount: parseFloat(adjustAmount),
      reason: adjustReason || 'Admin adjustment'
    });
    
    if (res.success) {
      toast.success(`Balance adjusted: ${adjustAmount >= 0 ? '+' : ''}$${adjustAmount} to ${adjustType}`);
      setAdjustAmount('');
      setAdjustReason('');
      loadUserDetail(selectedUser.id);
    } else {
      toast.error(res.error || 'Failed to adjust balance');
    }
    setActionLoading(false);
  };
  
  // Handle check game balance
  const handleCheckGameBalance = async (gameId) => {
    if (!selectedUser) return;
    const res = await usersService.checkGameBalance(selectedUser.id, gameId);
    if (res.success) {
      toast.success(`Game balance: $${res.data?.balance || 0}`);
    } else {
      toast.error(res.error || 'Failed to check balance');
    }
  };
  
  // Handle save game credentials
  const handleSaveGameCreds = async (gameId) => {
    if (!selectedUser || !editingGameCreds[gameId]) return;
    
    setActionLoading(true);
    try {
      const creds = editingGameCreds[gameId];
      const res = await api.patch(`/admin/users/${selectedUser.id}/games/${gameId}`, {
        username: creds.username,
        password: creds.password
      });
      
      if (res.data?.success !== false) {
        toast.success('Game credentials saved');
        setEditingGameCreds(prev => {
          const newState = { ...prev };
          delete newState[gameId];
          return newState;
        });
        loadUserDetail(selectedUser.id);
      } else {
        toast.error('Failed to save credentials');
      }
    } catch (e) {
      toast.error(e.message || 'Failed to save credentials');
    }
    setActionLoading(false);
  };
  
  // Handle commission update
  const handleSaveCommission = async () => {
    if (!selectedUser || !commissionRate) return;
    
    setActionLoading(true);
    const res = await usersService.setUserCommission(selectedUser.id, parseFloat(commissionRate));
    
    if (res.success) {
      toast.success(`Commission rate set to ${commissionRate}%`);
      setEditingCommission(false);
      setCommissionRate('');
      loadUserDetail(selectedUser.id);
    } else {
      toast.error(res.error || 'Failed to update commission rate');
    }
    setActionLoading(false);
  };
  
  // Handle commission reset
  const handleResetCommission = async () => {
    if (!selectedUser) return;
    
    setActionLoading(true);
    const res = await usersService.resetUserCommission(selectedUser.id);
    
    if (res.success) {
      toast.success('Commission rate reset to tier-based default');
      setEditingCommission(false);
      setCommissionRate('');
      loadUserDetail(selectedUser.id);
    } else {
      toast.error(res.error || 'Failed to reset commission rate');
    }
    setActionLoading(false);
  };

  const columns = [
    { 
      key: 'avatar', 
      label: '', 
      className: 'w-12',
      render: (item) => (
        <Avatar className="h-8 w-8">
          <AvatarImage src={item.avatar_url} />
          <AvatarFallback>{item.username?.charAt(0)?.toUpperCase() || 'U'}</AvatarFallback>
        </Avatar>
      )
    },
    { key: 'username', label: 'Username', render: (item) => <span className="font-medium">{item.username || 'N/A'}</span> },
    { key: 'email', label: 'Email', render: (item) => <span className="text-muted-foreground">{item.email || 'N/A'}</span> },
    { key: 'role', label: 'Role', render: (item) => <Badge variant="outline">{item.role || 'user'}</Badge> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.disabled ? 'inactive' : 'active'} /> },
    { key: 'created_at', label: 'Joined', render: (item) => item.created_at ? new Date(item.created_at).toLocaleDateString() : 'N/A' },
  ];

  return (
    <div className="flex-1 flex flex-col" data-testid="users-page">
      <AdminHeader title="Users" subtitle="Manage platform users" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Search/Filter Bar */}
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="flex gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchUsers()}
                  placeholder="Search by user ID, username, or email..."
                  className="pl-9"
                  data-testid="user-search-input"
                />
              </div>
              <Button onClick={searchUsers} data-testid="search-users-btn">
                Search
              </Button>
              <Button variant="outline" onClick={loadUsers} data-testid="refresh-users-btn">
                <RefreshCcw className="w-4 h-4" />
              </Button>
            </div>
            {notAvailable && (
              <p className="text-sm text-yellow-500 mt-2">
                User list endpoint not available. Use search by ID to find specific users.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Users Table */}
        <DataTableOrCards
          columns={columns}
          data={users}
          loading={loading}
          notAvailable={notAvailable && users.length === 0}
          emptyMessage="No users found. Try searching by ID."
          onRowClick={handleUserClick}
        />
      </div>

      {/* User Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={userDetail?.username || selectedUser?.username || 'User Details'}
        description={`ID: ${selectedUser?.id || 'N/A'}`}
        size="xl"
      >
        {detailLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <div key={i} className="h-24 bg-muted/50 rounded-lg animate-pulse" />)}
          </div>
        ) : (
          <Tabs defaultValue="profile" className="w-full">
            <TabsList className="w-full grid grid-cols-6 mb-4">
              <TabsTrigger value="profile" data-testid="tab-profile">Profile</TabsTrigger>
              <TabsTrigger value="chatwoot" data-testid="tab-chatwoot">Chatwoot</TabsTrigger>
              <TabsTrigger value="wallet" data-testid="tab-wallet">Wallet</TabsTrigger>
              <TabsTrigger value="games" data-testid="tab-games">Games</TabsTrigger>
              <TabsTrigger value="referrals" data-testid="tab-referrals">Referrals</TabsTrigger>
              <TabsTrigger value="achievements" data-testid="tab-achievements">Achievements</TabsTrigger>
            </TabsList>

            {/* Profile Tab */}
            <TabsContent value="profile" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Username</Label>
                  {editingProfile ? (
                    <Input 
                      value={editUsername} 
                      onChange={(e) => setEditUsername(e.target.value)}
                      placeholder="Username"
                      data-testid="edit-username-input"
                    />
                  ) : (
                    <p className="font-medium">{userDetail?.username || 'N/A'}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Email</Label>
                  {editingProfile ? (
                    <Input 
                      value={editEmail} 
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="Email"
                      type="email"
                      data-testid="edit-email-input"
                    />
                  ) : (
                    <p className="font-medium">{userDetail?.email || 'N/A'}</p>
                  )}
                </div>
                {editingProfile && (
                  <div className="space-y-2 col-span-2">
                    <Label className="text-muted-foreground">New Password (leave empty to keep current)</Label>
                    <Input 
                      value={newPassword} 
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password"
                      type="password"
                      data-testid="edit-password-input"
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Role</Label>
                  <Select
                    value={userDetail?.role || 'user'}
                    onValueChange={async (newRole) => {
                      try {
                        await api.put(`/admin/permissions/users/${selectedUser?.id}/role`, { role: newRole });
                        toast.success('Role updated successfully');
                        // Refresh user detail
                        const detail = await api.get(`/admin/users/${selectedUser?.id}`);
                        setUserDetail(detail);
                      } catch (e) {
                        toast.error('Failed to update role');
                      }
                    }}
                  >
                    <SelectTrigger className="w-[180px]" data-testid="role-select">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">User</SelectItem>
                      <SelectItem value="referrer">Referrer</SelectItem>
                      <SelectItem value="support">Support</SelectItem>
                      <SelectItem value="moderator">Moderator</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Referrer Status Toggle for 2-Layer Commission */}
                <div className="space-y-2 col-span-2">
                  <div className="flex items-center justify-between p-3 bg-violet-500/10 border border-violet-500/20 rounded-lg">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <UsersIcon className="w-4 h-4 text-violet-400" />
                        <Label className="text-violet-400 font-medium">Referrer Status</Label>
                        {userDetail?.role === 'referrer' && (
                          <Badge variant="default" className="bg-violet-500 text-xs">Active</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {userDetail?.role === 'referrer' 
                          ? "This user earns 2-layer commission from their downline's referrals (L2 commission)."
                          : "Enable to unlock 2-layer commission. User will earn from their referrals' referrals."
                        }
                      </p>
                    </div>
                    <Button
                      variant={userDetail?.role === 'referrer' ? 'destructive' : 'default'}
                      size="sm"
                      onClick={async () => {
                        try {
                          const newRole = userDetail?.role === 'referrer' ? 'user' : 'referrer';
                          await api.patch(`/admin/users/${selectedUser?.id}`, { role: newRole });
                          toast.success(newRole === 'referrer' 
                            ? '2-layer commission unlocked!' 
                            : 'Referrer status removed'
                          );
                          // Refresh user detail
                          const detail = await api.get(`/admin/users/${selectedUser?.id}`);
                          setUserDetail(detail);
                        } catch (e) {
                          toast.error('Failed to update referrer status');
                        }
                      }}
                      data-testid="toggle-referrer-btn"
                    >
                      {userDetail?.role === 'referrer' ? (
                        <>
                          <Unlink className="w-4 h-4 mr-2" />
                          Remove Referrer
                        </>
                      ) : (
                        <>
                          <UsersIcon className="w-4 h-4 mr-2" />
                          Make Referrer
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-muted-foreground">Status</Label>
                  <StatusBadge status={userDetail?.disabled ? 'inactive' : 'active'} />
                </div>
              </div>
              <Separator />
              <div className="flex flex-wrap gap-2">
                {editingProfile ? (
                  <>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={async () => {
                        try {
                          const updates = {};
                          if (editUsername !== userDetail?.username) updates.username = editUsername;
                          if (editEmail !== userDetail?.email) updates.email = editEmail;
                          
                          if (Object.keys(updates).length > 0) {
                            await api.patch(`/admin/users/${selectedUser?.id}`, updates);
                          }
                          
                          if (newPassword) {
                            await api.post(`/admin/users/${selectedUser?.id}/reset-password`, { new_password: newPassword });
                          }
                          
                          toast.success('Profile updated successfully');
                          setEditingProfile(false);
                          setNewPassword('');
                          // Refresh user detail
                          const detail = await api.get(`/admin/users/${selectedUser?.id}`);
                          setUserDetail(detail);
                        } catch (e) {
                          toast.error('Failed to update profile');
                        }
                      }}
                      data-testid="save-profile-btn"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Save Changes
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingProfile(false);
                        setEditUsername(userDetail?.username || '');
                        setEditEmail(userDetail?.email || '');
                        setNewPassword('');
                      }}
                      data-testid="cancel-edit-btn"
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingProfile(true);
                      setEditUsername(userDetail?.username || '');
                      setEditEmail(userDetail?.email || '');
                    }}
                    data-testid="edit-profile-btn"
                  >
                    <Edit3 className="w-4 h-4 mr-2" />
                    Edit Profile
                  </Button>
                )}
                <Button
                  variant={userDetail?.disabled ? 'default' : 'destructive'}
                  size="sm"
                  onClick={() => setConfirmDialog({
                    open: true,
                    type: 'toggle-status',
                    data: { userId: selectedUser?.id, enabled: userDetail?.disabled }
                  })}
                  data-testid="toggle-user-status-btn"
                >
                  {userDetail?.disabled ? <CheckCircle className="w-4 h-4 mr-2" /> : <Ban className="w-4 h-4 mr-2" />}
                  {userDetail?.disabled ? 'Enable User' : 'Disable User'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDialog({
                    open: true,
                    type: 'force-logout',
                    data: { userId: selectedUser?.id }
                  })}
                  data-testid="force-logout-btn"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Force Logout
                </Button>
              </div>
            </TabsContent>

            {/* Chatwoot Tab */}
            <TabsContent value="chatwoot" className="space-y-4">
              {chatwoot.notAvailable ? (
                <NotAvailableState feature="Chatwoot integration" />
              ) : chatwoot.data ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">Link Status</Label>
                      <StatusBadge status={chatwoot.data.linked ? 'active' : 'inactive'} label={chatwoot.data.linked ? 'Linked' : 'Not Linked'} />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">Page</Label>
                      <p className="font-medium">{chatwoot.data.page || 'N/A'}</p>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">Name</Label>
                      <p className="font-medium">{chatwoot.data.name || 'N/A'}</p>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">Connection Code</Label>
                      <code className="text-sm bg-muted px-2 py-1 rounded">{chatwoot.data.connection_code || 'N/A'}</code>
                    </div>
                  </div>
                  {chatwoot.data.linked && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setConfirmDialog({
                        open: true,
                        type: 'unlink-chatwoot',
                        data: { userId: selectedUser?.id }
                      })}
                      data-testid="unlink-chatwoot-btn"
                    >
                      <Unlink className="w-4 h-4 mr-2" />
                      Unlink Chatwoot
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">No Chatwoot data available</p>
              )}
            </TabsContent>

            {/* Wallet Tab */}
            <TabsContent value="wallet" className="space-y-4">
              {wallet.notAvailable ? (
                <NotAvailableState feature="Wallet management" />
              ) : wallet.data ? (
                <div className="space-y-4">
                  {/* Balances Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="p-4 bg-emerald-500/10 border-emerald-500/20">
                      <p className="text-sm text-emerald-400">Cash Balance</p>
                      <p className="text-2xl font-bold font-mono-data text-emerald-400">${(wallet.data.balance || wallet.data.cash_balance || 0).toFixed(2)}</p>
                    </Card>
                    <Card className="p-4 bg-violet-500/10 border-violet-500/20">
                      <p className="text-sm text-violet-400">Play Credits</p>
                      <p className="text-2xl font-bold font-mono-data text-violet-400">${(wallet.data.play_credits || wallet.data.bonus_balance || 0).toFixed(2)}</p>
                    </Card>
                    <Card className="p-4 bg-amber-500/10 border-amber-500/20">
                      <p className="text-sm text-amber-400">Pending</p>
                      <p className="text-2xl font-bold font-mono-data text-amber-400">${(wallet.data.pending || 0).toFixed(2)}</p>
                    </Card>
                    <Card className="p-4 bg-blue-500/10 border-blue-500/20">
                      <p className="text-sm text-blue-400">Locked Commission</p>
                      <p className="text-2xl font-bold font-mono-data text-blue-400">${(wallet.data.locked_balance || 0).toFixed(2)}</p>
                    </Card>
                  </div>
                  
                  {/* Balance Adjustment */}
                  <Card className="p-4">
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Wallet className="w-4 h-4" />
                      Balance Adjustment
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <Select value={adjustType} onValueChange={setAdjustType}>
                        <SelectTrigger>
                          <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="balance">Cash Balance</SelectItem>
                          <SelectItem value="play_credits">Play Credits</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input 
                        type="number" 
                        placeholder="Amount (+/-)" 
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                        data-testid="adjust-amount-input"
                      />
                      <Input 
                        placeholder="Reason" 
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        data-testid="adjust-reason-input"
                      />
                      <PermissionGatedButton 
                        permission="users:wallet"
                        onClick={handleAdjustBalance}
                        disabled={!adjustAmount || actionLoading}
                        data-testid="adjust-balance-btn"
                      >
                        {actionLoading ? 'Adjusting...' : 'Apply Adjustment'}
                      </PermissionGatedButton>
                    </div>
                  </Card>
                  
                  {/* Recent Transactions */}
                  <Card className="p-4">
                    <h4 className="font-medium mb-3">Recent Transactions</h4>
                    {wallet.data.recent_transactions?.length > 0 ? (
                      <div className="space-y-2 max-h-[300px] overflow-y-auto">
                        {wallet.data.recent_transactions.map((tx, idx) => (
                          <div key={idx} className="flex justify-between items-center p-2 bg-muted/50 rounded text-sm">
                            <div>
                              <span className={`font-medium ${tx.type === 'admin_adjustment' ? 'text-amber-400' : tx.amount > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                {tx.type === 'admin_adjustment' ? 'Admin Adjustment' : tx.type}
                              </span>
                              {tx.reason && <span className="text-muted-foreground ml-2">({tx.reason})</span>}
                              {tx.adjust_type && <span className="text-muted-foreground ml-2">[{tx.adjust_type}]</span>}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`font-mono ${tx.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                {tx.amount >= 0 ? '+' : ''}${tx.amount?.toFixed(2)}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted-foreground text-sm">No transactions yet</p>
                    )}
                  </Card>
                </div>
              ) : (
                <p className="text-muted-foreground">No wallet data available</p>
              )}
            </TabsContent>

            {/* Games Tab */}
            <TabsContent value="games" className="space-y-4">
              {gameAccounts.notAvailable ? (
                <NotAvailableState feature="Game accounts" />
              ) : (
                <div className="space-y-4">
                  {gameAccounts.data?.accounts?.length > 0 || gameAccounts.data?.length > 0 ? (
                    <div className="space-y-3">
                      {(gameAccounts.data?.accounts || gameAccounts.data || []).map((account, idx) => (
                        <Card key={idx} className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <p className="font-medium flex items-center gap-2">
                                <Gamepad2 className="w-4 h-4" />
                                {account.game_id || account.provider_code}
                              </p>
                              <p className="text-sm text-muted-foreground">Balance: ${(account.balance || 0).toFixed(2)}</p>
                            </div>
                            <Badge variant="outline">{account.provider_code || 'firekirin'}</Badge>
                          </div>
                          
                          {/* Game Credentials */}
                          <div className="grid grid-cols-2 gap-3 mb-3 p-3 bg-muted/30 rounded">
                            <div>
                              <Label className="text-xs text-muted-foreground">Game Username</Label>
                              <div className="flex gap-2">
                                <Input 
                                  value={editingGameCreds[account.game_id]?.username ?? account.username ?? ''} 
                                  onChange={(e) => setEditingGameCreds(prev => ({
                                    ...prev,
                                    [account.game_id]: { ...prev[account.game_id], username: e.target.value }
                                  }))}
                                  className="font-mono text-sm"
                                  data-testid={`game-username-${idx}`}
                                />
                              </div>
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground">Game Password</Label>
                              <div className="flex gap-2">
                                <Input 
                                  value={editingGameCreds[account.game_id]?.password ?? account.password ?? ''} 
                                  onChange={(e) => setEditingGameCreds(prev => ({
                                    ...prev,
                                    [account.game_id]: { ...prev[account.game_id], password: e.target.value }
                                  }))}
                                  className="font-mono text-sm"
                                  data-testid={`game-password-${idx}`}
                                />
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex gap-2 flex-wrap">
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => handleCheckGameBalance(account.game_id || account.provider_code)}
                              data-testid={`check-balance-${idx}`}
                            >
                              Check Balance
                            </Button>
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => handleSaveGameCreds(account.game_id)}
                              disabled={!editingGameCreds[account.game_id]}
                              data-testid={`save-creds-${idx}`}
                            >
                              <Key className="w-3 h-3 mr-1" />
                              Save Credentials
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">No game accounts found</p>
                  )}
                </div>
              )}
            </TabsContent>

            {/* Referrals Tab */}
            <TabsContent value="referrals" className="space-y-4">
              {referrals.notAvailable ? (
                <NotAvailableState feature="Referrals data" />
              ) : referrals.data ? (
                <div className="space-y-4">
                  {/* Referrer Status Banner */}
                  {userDetail?.role === 'referrer' ? (
                    <Card className="p-4 bg-gradient-to-r from-violet-500/20 to-purple-500/20 border-violet-500/30">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-violet-500/30 rounded-full">
                          <UsersIcon className="w-5 h-5 text-violet-400" />
                        </div>
                        <div>
                          <p className="font-medium text-violet-400 flex items-center gap-2">
                            Referrer Status Active
                            <Badge variant="default" className="bg-violet-500">2-Layer</Badge>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            This user earns L2 commission when their referrals&apos; referrals play games.
                          </p>
                        </div>
                      </div>
                    </Card>
                  ) : (
                    <Card className="p-4 bg-muted/30 border-dashed">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-muted rounded-full">
                            <UsersIcon className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <div>
                            <p className="font-medium text-muted-foreground">Standard Referrer</p>
                            <p className="text-xs text-muted-foreground">
                              Only earns L1 commission. Enable &quot;Referrer&quot; role to unlock 2-layer commission.
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            try {
                              await api.patch(`/admin/users/${selectedUser?.id}`, { role: 'referrer' });
                              toast.success('2-layer commission unlocked!');
                              const detail = await api.get(`/admin/users/${selectedUser?.id}`);
                              setUserDetail(detail);
                            } catch (e) {
                              toast.error('Failed to update');
                            }
                          }}
                          data-testid="unlock-referrer-from-tab-btn"
                        >
                          <UsersIcon className="w-4 h-4 mr-2" />
                          Unlock 2-Layer
                        </Button>
                      </div>
                    </Card>
                  )}
                  
                  {/* Referral Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="p-4">
                      <p className="text-sm text-muted-foreground">Referral Code</p>
                      <p className="text-lg font-mono font-bold">{userDetail?.referral_code || 'N/A'}</p>
                    </Card>
                    <Card className="p-4">
                      <p className="text-sm text-muted-foreground">Active Referrals</p>
                      <p className="text-2xl font-bold font-mono-data">{referrals.data.total || referrals.data.items?.length || 0}</p>
                    </Card>
                    <Card className="p-4 bg-emerald-500/10 border-emerald-500/20">
                      <p className="text-sm text-emerald-400">Total Commission</p>
                      <p className="text-2xl font-bold font-mono-data text-emerald-400">${(referrals.data.total_commission || 0).toFixed(2)}</p>
                    </Card>
                    <Card className="p-4 bg-violet-500/10 border-violet-500/20">
                      <p className="text-sm text-violet-400">Commission Rate</p>
                      <p className="text-2xl font-bold font-mono-data text-violet-400">
                        {userDetail?.custom_commission_percent !== null && userDetail?.custom_commission_percent !== undefined 
                          ? `${userDetail?.custom_commission_percent}%` 
                          : ((referrals.data.total || 0) >= 100 ? '15%' :
                             (referrals.data.total || 0) >= 50 ? '12%' :
                             (referrals.data.total || 0) >= 25 ? '10%' :
                             (referrals.data.total || 0) >= 10 ? '7%' :
                             (referrals.data.total || 0) >= 3 ? '5%' : '3%')}
                      </p>
                      {userDetail?.custom_commission_percent !== null && userDetail?.custom_commission_percent !== undefined && (
                        <Badge variant="outline" className="text-xs mt-1">Custom</Badge>
                      )}
                    </Card>
                  </div>
                  
                  {/* Commission Rate Editor */}
                  <Card className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium flex items-center gap-2">
                        <Percent className="w-4 h-4" />
                        Edit Commission Rate
                      </h4>
                      {userDetail?.custom_commission_percent !== null && userDetail?.custom_commission_percent !== undefined && (
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={handleResetCommission}
                          disabled={actionLoading}
                          data-testid="reset-commission-btn"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
                          Reset to Tier Default
                        </Button>
                      )}
                    </div>
                    <div className="flex gap-3 items-end">
                      <div className="flex-1 max-w-[200px]">
                        <Label className="text-xs text-muted-foreground mb-1 block">Custom Rate (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          placeholder="e.g. 8.5"
                          value={commissionRate}
                          onChange={(e) => setCommissionRate(e.target.value)}
                          data-testid="commission-rate-input"
                        />
                      </div>
                      <Button 
                        onClick={handleSaveCommission}
                        disabled={!commissionRate || actionLoading}
                        data-testid="save-commission-btn"
                      >
                        {actionLoading ? 'Saving...' : 'Set Custom Rate'}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Setting a custom rate overrides the tier-based commission. Current tier rate: {
                        referrals.data.referral_count >= 100 ? '15%' :
                        referrals.data.referral_count >= 50 ? '12%' :
                        referrals.data.referral_count >= 25 ? '10%' :
                        referrals.data.referral_count >= 10 ? '7%' :
                        referrals.data.referral_count >= 3 ? '5%' : '3%'
                      }
                    </p>
                  </Card>
                  
                  {/* Referred Users List */}
                  {referrals.data.referrals?.length > 0 && (
                    <Card className="p-4">
                      <h4 className="font-medium mb-3">Referred Users ({referrals.data.referrals.length})</h4>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto">
                        {referrals.data.referrals.map((ref, idx) => (
                          <div key={idx} className="flex justify-between items-center p-2 bg-muted/50 rounded text-sm">
                            <div className="flex items-center gap-2">
                              <UsersIcon className="w-4 h-4 text-muted-foreground" />
                              <span>{ref.username}</span>
                            </div>
                            <StatusBadge status={ref.status || 'active'} />
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                  
                  {/* Commission History */}
                  {referrals.data.commissions?.length > 0 && (
                    <Card className="p-4">
                      <h4 className="font-medium mb-3">Commission History</h4>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto">
                        {referrals.data.commissions.slice(0, 10).map((comm, idx) => (
                          <div key={idx} className="flex justify-between items-center p-2 bg-muted/50 rounded text-sm">
                            <div>
                              <span className="text-muted-foreground">Level {comm.level || 1} commission</span>
                              {comm.status === 'locked' && <Badge variant="outline" className="ml-2 text-xs">Locked</Badge>}
                            </div>
                            <span className={`font-mono ${comm.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {comm.amount >= 0 ? '+' : ''}${comm.amount?.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">No referral data available</p>
              )}
            </TabsContent>

            {/* Achievements Tab */}
            <TabsContent value="achievements" className="space-y-4">
              {achievements.notAvailable ? (
                <NotAvailableState feature="Achievements" />
              ) : achievements.data.length > 0 ? (
                <div className="grid grid-cols-2 gap-3">
                  {achievements.data.map((ach, idx) => (
                    <Card key={idx} className="p-3 flex items-center gap-3">
                      <Trophy className="w-8 h-8 text-yellow-500" />
                      <div>
                        <p className="font-medium">{ach.name}</p>
                        <p className="text-xs text-muted-foreground">{ach.progress || 0}% complete</p>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">No achievements yet</p>
              )}
            </TabsContent>
          </Tabs>
        )}
      </DetailDrawer>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: '', data: null })}
        title={
          confirmDialog.type === 'toggle-status' ? (confirmDialog.data?.enabled ? 'Enable User' : 'Disable User') :
          confirmDialog.type === 'reset-password' ? 'Reset Password' :
          confirmDialog.type === 'force-logout' ? 'Force Logout' :
          confirmDialog.type === 'unlink-chatwoot' ? 'Unlink Chatwoot' : 'Confirm Action'
        }
        description={
          confirmDialog.type === 'toggle-status' ? `Are you sure you want to ${confirmDialog.data?.enabled ? 'enable' : 'disable'} this user?` :
          confirmDialog.type === 'reset-password' ? 'This will generate a new temporary password. The user will need to change it on next login.' :
          confirmDialog.type === 'force-logout' ? 'This will invalidate all active sessions for this user.' :
          confirmDialog.type === 'unlink-chatwoot' ? 'This will disconnect the user from their Chatwoot conversation.' : 'Are you sure?'
        }
        variant={confirmDialog.type === 'toggle-status' && !confirmDialog.data?.enabled ? 'destructive' : 'default'}
        onConfirm={handleAction}
        loading={actionLoading}
        auditInfo="This action will be logged in the audit trail."
      />
    </div>
  );
}

export default UsersPage;
