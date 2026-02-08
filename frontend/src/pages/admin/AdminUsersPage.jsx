import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, Search, UserCheck, UserX, Ban, RefreshCw,
  Wallet, History, LogOut, AlertCircle, ChevronRight,
  DollarSign, Plus, Minus
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import adminService from '@/services/adminService';
import { showToast, ListSkeleton } from '@/components/shared/UXComponents';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [showAdjustModal, setShowAdjustModal] = useState(null);

  useEffect(() => {
    loadUsers();
  }, [statusFilter]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await adminService.getUsers({ 
        limit: 100, 
        search: search || undefined,
        status: statusFilter || undefined 
      });
      setUsers(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message || 'Failed to load users');
      showToast.error('Error', 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadUsers();
  };

  const handleStatusChange = async (userId, newStatus) => {
    try {
      await adminService.updateUserStatus(userId, newStatus);
      showToast.success('Updated', `User status changed to ${newStatus}`);
      loadUsers();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to update status');
    }
  };

  const handleForceLogout = async (userId) => {
    try {
      const result = await adminService.forceLogoutUser(userId);
      showToast.success('Logged Out', `Cleared ${result.sessions_cleared} sessions`);
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to force logout');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      active: 'bg-emerald-500/20 text-emerald-400',
      suspended: 'bg-amber-500/20 text-amber-400',
      banned: 'bg-red-500/20 text-red-400'
    };
    return (
      <span className={`px-2 py-1 rounded-lg text-xs font-medium ${styles[status] || styles.active}`}>
        {status || 'active'}
      </span>
    );
  };

  return (
    <AdminLayout title="Users">
      {/* Search & Filters */}
      <div className="glass-card rounded-2xl p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearch} className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by username or email..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                data-testid="user-search-input"
              />
            </div>
          </form>
          
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
            data-testid="status-filter"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>
          
          <button
            onClick={loadUsers}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
            data-testid="refresh-users"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Users List */}
      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-400" />
          <p className="text-white">{error}</p>
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-12">
          <Users className="w-12 h-12 text-gray-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-2">No Users Found</h3>
          <p className="text-gray-400">No users match your search criteria</p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="users-list">
          {users.map((user, idx) => (
            <motion.div
              key={user.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="glass-card rounded-2xl p-4"
              data-testid={`user-item-${user.id}`}
            >
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                {/* User Info */}
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center text-white font-bold">
                    {user.username?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div>
                    <p className="font-bold text-white">{user.username}</p>
                    <p className="text-xs text-gray-400">{user.email || 'No email'}</p>
                  </div>
                </div>

                {/* Wallet Balance */}
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span className="text-white font-medium">
                    ${user.wallet?.balance?.toFixed(2) || '0.00'}
                  </span>
                  {user.wallet?.pending > 0 && (
                    <span className="text-xs text-amber-400">
                      (${user.wallet.pending.toFixed(2)} pending)
                    </span>
                  )}
                </div>

                {/* Role & Status */}
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded-lg text-xs ${
                    user.role === 'admin' ? 'bg-violet-500/20 text-violet-400' : 'bg-gray-500/20 text-gray-400'
                  }`}>
                    {user.role || 'user'}
                  </span>
                  {getStatusBadge(user.status)}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowAdjustModal(user)}
                    className="p-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 transition-colors"
                    title="Adjust Wallet"
                    data-testid={`adjust-wallet-${user.id}`}
                  >
                    <DollarSign className="w-4 h-4" />
                  </button>
                  
                  {user.status !== 'suspended' && user.role !== 'admin' && (
                    <button
                      onClick={() => handleStatusChange(user.id, 'suspended')}
                      className="p-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 transition-colors"
                      title="Suspend"
                    >
                      <UserX className="w-4 h-4" />
                    </button>
                  )}
                  
                  {user.status === 'suspended' && (
                    <button
                      onClick={() => handleStatusChange(user.id, 'active')}
                      className="p-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 transition-colors"
                      title="Activate"
                    >
                      <UserCheck className="w-4 h-4" />
                    </button>
                  )}
                  
                  <button
                    onClick={() => handleForceLogout(user.id)}
                    className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors"
                    title="Force Logout"
                    data-testid={`force-logout-${user.id}`}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              {/* Created At */}
              <div className="mt-2 text-xs text-gray-500">
                Joined: {new Date(user.created_at).toLocaleDateString()}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Adjust Wallet Modal */}
      <AnimatePresence>
        {showAdjustModal && (
          <AdjustWalletModal
            user={showAdjustModal}
            onClose={() => setShowAdjustModal(null)}
            onAdjust={async (amount, reason) => {
              try {
                await adminService.adjustUserWallet(showAdjustModal.id, amount, reason);
                showToast.success('Adjusted', `Wallet ${amount >= 0 ? 'credited' : 'debited'} $${Math.abs(amount).toFixed(2)}`);
                setShowAdjustModal(null);
                loadUsers();
              } catch (e) {
                showToast.error('Error', e.message || 'Failed to adjust wallet');
              }
            }}
          />
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}

// Adjust Wallet Modal
function AdjustWalletModal({ user, onClose, onAdjust }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [isCredit, setIsCredit] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || !reason) {
      showToast.error('Error', 'Please enter amount and reason');
      return;
    }
    
    setSaving(true);
    const finalAmount = isCredit ? parseFloat(amount) : -parseFloat(amount);
    await onAdjust(finalAmount, reason);
    setSaving(false);
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-md mx-auto"
        data-testid="adjust-wallet-modal"
      >
        <h3 className="text-lg font-bold text-white mb-2">Adjust Wallet</h3>
        <p className="text-sm text-gray-400 mb-4">
          {user.username}'s current balance: ${user.wallet?.balance?.toFixed(2) || '0.00'}
        </p>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Credit/Debit Toggle */}
          <div className="flex rounded-xl bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setIsCredit(true)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                isCredit ? 'bg-emerald-500 text-white' : 'text-gray-400'
              }`}
            >
              <Plus className="w-4 h-4" />
              Credit
            </button>
            <button
              type="button"
              onClick={() => setIsCredit(false)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                !isCredit ? 'bg-red-500 text-white' : 'text-gray-400'
              }`}
            >
              <Minus className="w-4 h-4" />
              Debit
            </button>
          </div>
          
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Amount</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full pl-7 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
                data-testid="adjust-amount-input"
              />
            </div>
          </div>
          
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for adjustment..."
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
              data-testid="adjust-reason-input"
            />
          </div>
          
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`flex-1 py-3 rounded-xl font-bold text-white transition-colors disabled:opacity-50 ${
                isCredit ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600'
              }`}
              data-testid="confirm-adjust-button"
            >
              {saving ? 'Processing...' : `${isCredit ? 'Credit' : 'Debit'} $${amount || '0'}`}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}
