/**
 * Transactions Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/transactions/deposits (not /admin/deposits)
 * - /api/admin/transactions/withdrawals (not /admin/withdrawals)
 * - /api/admin/transactions/export
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const transactionsService = {
  // Unified transaction history - also aliased as 'list' for compatibility
  getAll: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/transactions', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'transactions');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Alias for getAll - used by LedgerPage
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/transactions', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'transactions');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get transaction by ID
  get: (id) => safeApiCall(() => api.get(`/admin/transactions/${id}`)),
  
  // CANONICAL: /api/admin/transactions/deposits
  getDeposits: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/transactions/deposits', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  getDeposit: (id) => safeApiCall(() => api.get(`/admin/requests/${id}`)),
  
  // CANONICAL: /api/admin/transactions/withdrawals
  getWithdrawals: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/transactions/withdrawals', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  getWithdrawal: (id) => safeApiCall(() => api.get(`/admin/requests/${id}`)),
  
  // Game loads (Tier-8 endpoints - may not be available)
  getGameLoads: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/game-loads', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  getGameLoad: (id) => safeApiCall(() => api.get(`/admin/game-loads/${id}`)),
  
  // Game redeems
  getGameRedeems: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/game-redeems', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  getGameRedeem: (id) => safeApiCall(() => api.get(`/admin/game-redeems/${id}`)),
  
  // Referral ledger
  getReferralLedger: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/referral-ledger', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  // Rewards ledger
  getRewardsLedger: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/rewards-ledger', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  // User-specific transactions
  getUserTransactions: async (userId, params) => {
    const res = await safeApiCall(() => api.get(`/admin/users/${userId}/transactions`, { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  getUserGameHistory: async (userId, params) => {
    const res = await safeApiCall(() => api.get(`/admin/users/${userId}/game-history`, { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  // CANONICAL: /api/admin/transactions/export
  exportTransactions: async (params) => {
    try {
      const format = params?.format || 'csv';
      const response = await api.get('/admin/transactions/export', { 
        params,
        responseType: format === 'csv' ? 'blob' : 'json'
      });
      return { success: true, data: response };
    } catch (error) {
      if (error.response?.status === 404) {
        return { success: false, notAvailable: true };
      }
      return { success: false, error: error.message };
    }
  },
};

export default transactionsService;
