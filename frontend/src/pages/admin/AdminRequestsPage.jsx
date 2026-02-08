import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, Filter, Check, X, Clock, ChevronDown,
  Download, Eye, AlertCircle, Calendar, DollarSign,
  ArrowUpRight, ArrowDownRight, RefreshCw
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import adminService from '@/services/adminService';
import { showToast, ListSkeleton } from '@/components/shared/UXComponents';

// Rejection reasons from backend
const REJECTION_REASONS = [
  "Duplicate payment",
  "Failed verification",
  "Payment method changed",
  "Suspicious activity",
  "Invalid proof of payment",
  "Amount mismatch",
  "Account verification required",
  "Insufficient playthrough",
  "Exceeds payout limit",
  "Wrong payment method used",
  "Payment not received",
  "Timeout - resubmit required",
  "Other"
];

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showProofModal, setShowProofModal] = useState(null);
  const [processing, setProcessing] = useState(null);
  
  // Filters
  const [filters, setFilters] = useState({
    status: 'pending',
    type: '',
    source_page: '',
    minAmount: '',
    maxAmount: '',
    dateFrom: '',
    dateTo: ''
  });
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    loadRequests();
  }, [filters.status]);

  const loadRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      let data;
      if (filters.status === 'pending') {
        data = await adminService.getPendingRequests(filters.type || null);
      } else {
        data = await adminService.getAllRequests({ 
          status: filters.status,
          type: filters.type || undefined 
        });
      }
      
      // Extract items from response envelope
      // Handle both { items: [...] } format and direct array format
      let filtered = [];
      if (Array.isArray(data)) {
        filtered = data;
      } else if (data && Array.isArray(data.items)) {
        filtered = data.items;
      } else if (data && data.data && Array.isArray(data.data)) {
        filtered = data.data;
      }
      
      if (filters.source_page) {
        filtered = filtered.filter(r => r.source_page === filters.source_page);
      }
      if (filters.minAmount) {
        filtered = filtered.filter(r => r.amount >= parseFloat(filters.minAmount));
      }
      if (filters.maxAmount) {
        filtered = filtered.filter(r => r.amount <= parseFloat(filters.maxAmount));
      }
      if (filters.dateFrom) {
        filtered = filtered.filter(r => new Date(r.created_at) >= new Date(filters.dateFrom));
      }
      if (filters.dateTo) {
        filtered = filtered.filter(r => new Date(r.created_at) <= new Date(filters.dateTo + 'T23:59:59'));
      }
      
      setRequests(filtered);
    } catch (e) {
      setError(e.message || 'Failed to load requests');
      showToast.error('Error', 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (request) => {
    setProcessing(request.id);
    try {
      await adminService.approveRequest(request.id);
      showToast.success('Approved', `${request.type} request approved`);
      loadRequests();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to approve');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (reasonCode, reasonText) => {
    if (!selectedRequest) return;
    
    setProcessing(selectedRequest.id);
    try {
      await adminService.rejectRequest(selectedRequest.id, reasonCode, reasonText);
      showToast.success('Rejected', `Request rejected: ${reasonCode}`);
      setShowRejectModal(false);
      setSelectedRequest(null);
      loadRequests();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to reject');
    } finally {
      setProcessing(null);
    }
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-amber-500/20 text-amber-400',
      approved: 'bg-emerald-500/20 text-emerald-400',
      rejected: 'bg-red-500/20 text-red-400'
    };
    return (
      <span className={`px-2 py-1 rounded-lg text-xs font-medium ${styles[status] || styles.pending}`}>
        {status}
      </span>
    );
  };

  return (
    <AdminLayout title="Payment Requests">
      {/* Filters Bar */}
      <div className="glass-card rounded-2xl p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Tabs */}
          <div className="flex rounded-xl bg-white/5 p-1">
            {['pending', 'approved', 'rejected'].map((status) => (
              <button
                key={status}
                onClick={() => setFilters(f => ({ ...f, status }))}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filters.status === status
                    ? 'bg-violet-500 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
                data-testid={`filter-status-${status}`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
          
          {/* Type Filter */}
          <select
            value={filters.type}
            onChange={(e) => setFilters(f => ({ ...f, type: e.target.value }))}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-violet-500"
            data-testid="filter-type"
          >
            <option value="">All Types</option>
            <option value="deposit">Deposits</option>
            <option value="withdrawal">Withdrawals</option>
          </select>
          
          {/* Toggle More Filters */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-colors ${
              showFilters ? 'bg-violet-500/20 border-violet-500' : 'bg-white/5 border-white/10'
            } text-white text-sm`}
          >
            <Filter className="w-4 h-4" />
            Filters
            <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
          
          {/* Refresh */}
          <button
            onClick={loadRequests}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors ml-auto"
            data-testid="refresh-requests"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        
        {/* Extended Filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 pt-4 border-t border-white/10">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Source Page</label>
                  <select
                    value={filters.source_page}
                    onChange={(e) => setFilters(f => ({ ...f, source_page: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
                    data-testid="filter-source-page"
                  >
                    <option value="">All</option>
                    <option value="Wallet">Wallet</option>
                    <option value="Games">Games</option>
                    <option value="Home">Home</option>
                  </select>
                </div>
                
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Min Amount</label>
                  <input
                    type="number"
                    value={filters.minAmount}
                    onChange={(e) => setFilters(f => ({ ...f, minAmount: e.target.value }))}
                    placeholder="$0"
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
                    data-testid="filter-min-amount"
                  />
                </div>
                
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Max Amount</label>
                  <input
                    type="number"
                    value={filters.maxAmount}
                    onChange={(e) => setFilters(f => ({ ...f, maxAmount: e.target.value }))}
                    placeholder="$10,000"
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
                    data-testid="filter-max-amount"
                  />
                </div>
                
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">From Date</label>
                  <input
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) => setFilters(f => ({ ...f, dateFrom: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
                    data-testid="filter-date-from"
                  />
                </div>
                
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">To Date</label>
                  <input
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) => setFilters(f => ({ ...f, dateTo: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
                    data-testid="filter-date-to"
                  />
                </div>
              </div>
              
              <div className="flex justify-end mt-3">
                <button
                  onClick={() => {
                    setFilters({
                      status: 'pending',
                      type: '',
                      source_page: '',
                      minAmount: '',
                      maxAmount: '',
                      dateFrom: '',
                      dateTo: ''
                    });
                  }}
                  className="text-sm text-gray-400 hover:text-white"
                >
                  Clear Filters
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Requests List */}
      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-400" />
          <p className="text-white">{error}</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="text-center py-12">
          <Clock className="w-12 h-12 text-gray-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-2">No Requests Found</h3>
          <p className="text-gray-400">No {filters.status} requests match your filters</p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="requests-list">
          {requests.map((request, idx) => (
            <motion.div
              key={request.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="glass-card rounded-2xl p-4"
              data-testid={`request-item-${request.id}`}
            >
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                {/* Type & Amount */}
                <div className="flex items-center gap-3 flex-1">
                  <div className={`p-2 rounded-xl ${
                    request.type === 'deposit' 
                      ? 'bg-emerald-500/20' 
                      : 'bg-cyan-500/20'
                  }`}>
                    {request.type === 'deposit' 
                      ? <ArrowDownRight className="w-5 h-5 text-emerald-400" />
                      : <ArrowUpRight className="w-5 h-5 text-cyan-400" />
                    }
                  </div>
                  <div>
                    <p className="font-bold text-white text-lg">
                      ${(request.amount ?? 0).toFixed(2)}
                      {request.voided_amount > 0 && (
                        <span className="text-sm text-amber-400 ml-2">
                          (${(request.voided_amount ?? 0).toFixed(2)} voided)
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-gray-400">
                      {request.type} • {request.payment_method_name || request.method_name || 'Unknown method'}
                    </p>
                  </div>
                </div>

                {/* User Info - Handle both flat and nested user data */}
                <div className="flex-1">
                  <p className="text-sm text-white font-medium">
                    {request.username || request.user?.username || request.user_email || 'Unknown User'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDate(request.created_at)}
                    {request.source_page && (
                      <span className="ml-2 px-2 py-0.5 rounded bg-violet-500/20 text-violet-400">
                        {request.source_page}
                      </span>
                    )}
                  </p>
                </div>

                {/* Status & Actions */}
                <div className="flex items-center gap-3">
                  {getStatusBadge(request.status)}
                  
                  {/* Proof Image - Handle both field names */}
                  {(request.proof_image_url || request.proof_url) && (
                    <button
                      onClick={() => setShowProofModal(request.proof_image_url || request.proof_url)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                      title="View Proof"
                    >
                      <Eye className="w-5 h-5" />
                    </button>
                  )}
                  
                  {/* Action Buttons (only for pending) */}
                  {request.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleApprove(request)}
                        disabled={processing === request.id}
                        className="p-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 transition-colors disabled:opacity-50"
                        title="Approve"
                        data-testid={`approve-${request.id}`}
                      >
                        {processing === request.id ? (
                          <div className="w-5 h-5 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
                        ) : (
                          <Check className="w-5 h-5" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setSelectedRequest(request);
                          setShowRejectModal(true);
                        }}
                        disabled={processing === request.id}
                        className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors disabled:opacity-50"
                        title="Reject"
                        data-testid={`reject-${request.id}`}
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  )}
                  
                  {/* Show rejection reason for rejected */}
                  {request.status === 'rejected' && request.rejection_reason && (
                    <span className="text-xs text-red-400 max-w-[150px] truncate" title={request.rejection_reason}>
                      {request.rejection_reason}
                    </span>
                  )}
                </div>
              </div>
              
              {/* Payout Details for withdrawals */}
              {request.type === 'withdrawal' && request.payout_details && (
                <div className="mt-3 pt-3 border-t border-white/5">
                  <p className="text-xs text-gray-400">
                    Payout to: <span className="text-white">
                      {request.payout_details.accountName} - {request.payout_details.accountNumber}
                    </span>
                  </p>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      <AnimatePresence>
        {showRejectModal && selectedRequest && (
          <RejectModal
            request={selectedRequest}
            onClose={() => {
              setShowRejectModal(false);
              setSelectedRequest(null);
            }}
            onReject={handleReject}
            processing={processing === selectedRequest.id}
          />
        )}
      </AnimatePresence>

      {/* Proof Image Modal */}
      <AnimatePresence>
        {showProofModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/80 z-50"
              onClick={() => setShowProofModal(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-4 md:inset-20 z-50 flex items-center justify-center"
              onClick={() => setShowProofModal(null)}
            >
              <img
                src={showProofModal}
                alt="Payment Proof"
                className="max-w-full max-h-full rounded-xl object-contain"
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}

// Reject Modal Component
function RejectModal({ request, onClose, onReject, processing }) {
  const [selectedReason, setSelectedReason] = useState('');
  const [customReason, setCustomReason] = useState('');

  const handleSubmit = () => {
    if (!selectedReason) {
      showToast.error('Error', 'Please select a rejection reason');
      return;
    }
    
    const reasonText = selectedReason === 'Other' ? customReason : null;
    onReject(selectedReason, reasonText);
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
        data-testid="reject-modal"
      >
        <h3 className="text-lg font-bold text-white mb-2">Reject Request</h3>
        <p className="text-sm text-gray-400 mb-4">
          Reject {request.type} of ${request.amount?.toFixed(2)} from {request.user?.username || 'Unknown'}
        </p>
        
        <div className="space-y-3 mb-4">
          <label className="text-xs text-gray-400">Select Reason</label>
          <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
            {REJECTION_REASONS.map((reason) => (
              <button
                key={reason}
                onClick={() => setSelectedReason(reason)}
                className={`p-2 rounded-xl text-xs text-left transition-colors ${
                  selectedReason === reason
                    ? 'bg-red-500/20 border border-red-500 text-red-400'
                    : 'bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10'
                }`}
                data-testid={`reason-${reason.toLowerCase().replace(/\s+/g, '-')}`}
              >
                {reason}
              </button>
            ))}
          </div>
          
          {selectedReason === 'Other' && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
            >
              <textarea
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Enter custom rejection reason..."
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm resize-none h-20"
                data-testid="custom-reason-input"
              />
            </motion.div>
          )}
        </div>
        
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={processing || !selectedReason}
            className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold transition-colors disabled:opacity-50"
            data-testid="confirm-reject-button"
          >
            {processing ? 'Rejecting...' : 'Reject Request'}
          </button>
        </div>
      </motion.div>
    </>
  );
}
