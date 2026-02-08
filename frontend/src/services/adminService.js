/**
 * Admin Service - Phase 3 Compliant
 * 
 * Uses canonical API paths per admin_contract.md:
 * - Bearer token authentication (via api.js interceptor)
 * - Canonical /api/admin/* paths
 * - Response envelope handling
 */
import api, { generateIdempotencyKey, extractItems, extractPagination } from './api';

export const adminService = {
  // ========================================
  // Dashboard & Analytics
  // ========================================
  
  getDashboard: async () => {
    try {
      const res = await api.get('/admin/analytics/dashboard');
      return res;
    } catch (e) {
      // Fallback to request stats if analytics not available
      const stats = await api.get('/admin/requests/stats');
      return {
        total_users: 0,
        pending_requests: (stats?.pending_deposits || 0) + (stats?.pending_withdrawals || 0),
        total_deposits: stats?.total_pending_amount || 0,
        total_withdrawals: 0
      };
    }
  },
  
  getRequestStats: () => api.get('/admin/requests/stats'),
  
  // ========================================
  // Users (canonical: /api/admin/users/*)
  // ========================================
  
  getUsers: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.limit) query.append('limit', params.limit);
    if (params.search) query.append('search', params.search);
    if (params.status) query.append('status', params.status);
    if (params.cursor) query.append('cursor', params.cursor);
    const queryStr = query.toString();
    const res = await api.get(`/admin/users${queryStr ? '?' + queryStr : ''}`);
    // Handle both envelope and legacy formats
    return {
      items: extractItems(res, 'users'),
      ...extractPagination(res)
    };
  },
  
  getUser: (userId) => api.get(`/admin/users/${userId}`),
  
  // Canonical: /api/admin/users/{id}/adjust-wallet
  adjustUserWallet: (userId, amount, reason) => 
    api.post(`/admin/users/${userId}/adjust-wallet?amount=${amount}&reason=${encodeURIComponent(reason)}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  updateUserStatus: (userId, enabled) => 
    api.post(`/admin/users/${userId}/status`, { enabled }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  forceLogoutUser: (userId) => 
    api.post(`/admin/users/${userId}/force-logout`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // ========================================
  // Payment Requests (canonical: /api/admin/requests/*)
  // ========================================
  
  getPendingRequests: (type = null) => {
    const params = type ? `?type=${type}` : '';
    return api.get(`/admin/requests/pending${params}`);
  },
  
  getAllRequests: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.type) query.append('type', params.type);
    if (params.limit) query.append('limit', params.limit);
    if (params.cursor) query.append('cursor', params.cursor);
    const queryStr = query.toString();
    const res = await api.get(`/admin/requests${queryStr ? '?' + queryStr : ''}`);
    return {
      items: extractItems(res),
      ...extractPagination(res)
    };
  },
  
  getRequest: (requestId) => api.get(`/admin/requests/${requestId}`),
  
  getRequestProof: (requestId) => api.get(`/admin/requests/${requestId}/proof`),
  
  approveRequest: (requestId, notes = null) => {
    const params = notes ? `?notes=${encodeURIComponent(notes)}` : '';
    return api.post(`/admin/requests/${requestId}/approve${params}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    });
  },
  
  rejectRequest: (requestId, reasonCode, reasonText = null) => {
    const params = new URLSearchParams();
    params.append('reason', reasonCode);
    if (reasonText) params.append('custom_reason', reasonText);
    return api.post(`/admin/requests/${requestId}/reject?${params.toString()}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    });
  },
  
  getRejectionReasons: async () => {
    const res = await api.get('/admin/requests/rejection-reasons');
    return {
      items: extractItems(res),
      ...extractPagination(res)
    };
  },
  
  resendTelegramNotification: (requestId) => 
    api.post(`/admin/requests/${requestId}/resend-telegram`, {}),
  
  // ========================================
  // Payment Methods (canonical: /api/admin/payment-methods/*)
  // NOTE: Phase 3 migrates from /api/v1/admin/payment-methods to /api/admin/payment-methods
  // ========================================
  
  getPaymentMethods: async (flow = null) => {
    const params = flow ? `?flow=${flow}` : '';
    const res = await api.get(`/admin/payment-methods${params}`);
    return {
      items: extractItems(res, 'methods'),
      ...extractPagination(res)
    };
  },
  
  getPaymentMethod: (id) => api.get(`/admin/payment-methods/${id}`),
  
  createPaymentMethod: (data) => 
    api.post('/admin/payment-methods', data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  updatePaymentMethod: (id, data) => 
    api.patch(`/admin/payment-methods/${id}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  deletePaymentMethod: (id) => 
    api.delete(`/admin/payment-methods/${id}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // Canonical: /api/admin/payment-methods/{id}/toggle
  togglePaymentMethod: (id, enabled) => 
    api.post(`/admin/payment-methods/${id}/toggle?enabled=${enabled}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // Canonical: /api/admin/payment-methods/{id}/qr
  uploadQRImage: async (id, file) => {
    const formData = new FormData();
    formData.append('qr_image', file);
    return api.upload(`/admin/payment-methods/${id}/qr`, formData, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    });
  },
  
  // ========================================
  // Transactions (canonical: /api/admin/transactions/*)
  // ========================================
  
  getTransactions: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.type) query.append('type', params.type);
    if (params.limit) query.append('limit', params.limit);
    if (params.cursor) query.append('cursor', params.cursor);
    const queryStr = query.toString();
    const res = await api.get(`/admin/transactions${queryStr ? '?' + queryStr : ''}`);
    return {
      items: extractItems(res, 'transactions'),
      ...extractPagination(res)
    };
  },
  
  getTransaction: (id) => api.get(`/admin/transactions/${id}`),
  
  // Canonical: /api/admin/transactions/deposits
  getDeposits: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.limit) query.append('limit', params.limit);
    if (params.cursor) query.append('cursor', params.cursor);
    const queryStr = query.toString();
    const res = await api.get(`/admin/transactions/deposits${queryStr ? '?' + queryStr : ''}`);
    return {
      items: extractItems(res),
      ...extractPagination(res)
    };
  },
  
  // Canonical: /api/admin/transactions/withdrawals
  getWithdrawals: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.limit) query.append('limit', params.limit);
    if (params.cursor) query.append('cursor', params.cursor);
    const queryStr = query.toString();
    const res = await api.get(`/admin/transactions/withdrawals${queryStr ? '?' + queryStr : ''}`);
    return {
      items: extractItems(res),
      ...extractPagination(res)
    };
  },
  
  // Canonical: /api/admin/transactions/export
  exportTransactions: (params = {}) => {
    const query = new URLSearchParams();
    if (params.format) query.append('format', params.format);
    if (params.type) query.append('type', params.type);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);
    if (params.limit) query.append('limit', params.limit);
    const queryStr = query.toString();
    return api.get(`/admin/transactions/export${queryStr ? '?' + queryStr : ''}`, {
      responseType: params.format === 'csv' ? 'blob' : 'json'
    });
  },
  
  // ========================================
  // Operations (canonical: /api/admin/ops/*)
  // ========================================
  
  // Canonical: /api/admin/ops/jobs
  getJobs: () => api.get('/admin/ops/jobs'),
  
  runJob: (jobName) => 
    api.post(`/admin/ops/jobs/${jobName}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // Canonical: /api/admin/ops/withdrawals/{id}/complete
  completeWithdrawal: (requestId) => 
    api.post(`/admin/ops/withdrawals/${requestId}/complete`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // ========================================
  // Security (canonical: /api/admin/security/*)
  // ========================================
  
  // Canonical: /api/admin/security/blocked-ips
  getBlockedIPs: () => api.get('/admin/security/blocked-ips'),
  
  blockIP: (ip, reason) => 
    api.post('/admin/security/block-ip', { ip, reason }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  unblockIP: (ip) => 
    api.delete(`/admin/security/unblock-ip/${encodeURIComponent(ip)}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    }),
  
  // Canonical: /api/admin/security/risk-alerts  
  getRiskAlerts: () => api.get('/admin/security/risk-alerts'),
  
  // ========================================
  // Permissions (canonical: /api/admin/permissions/*)
  // ========================================
  
  // Canonical: /api/admin/permissions/staff
  getStaffUsers: async () => {
    const res = await api.get('/admin/permissions/staff');
    return {
      items: extractItems(res, 'staff'),
      ...extractPagination(res)
    };
  },
  
  getRoles: () => api.get('/admin/permissions/roles'),
  
  getPermissionsMatrix: () => api.get('/admin/permissions'),
  
  // ========================================
  // Integrations
  // ========================================
  
  getTelegramStatus: () => api.get('/admin/integrations/telegram/status'),
};

export default adminService;
