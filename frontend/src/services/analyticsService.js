/**
 * Analytics Service - Phase 3 Compliant
 */
import api, { safeApiCall, extractItems } from './api';

export const analyticsService = {
  // Dashboard KPIs
  getDashboardStats: async () => {
    try {
      const dashRes = await api.get('/admin/analytics/dashboard');
      return {
        success: true,
        data: {
          total_users: dashRes?.total_users || 0,
          total_deposits: dashRes?.total_deposits || 0,
          total_withdrawals: dashRes?.total_withdrawals || 0,
          active_games: dashRes?.active_games || 0,
          pending_deposits: dashRes?.pending_deposits || 0,
          pending_withdrawals: dashRes?.pending_withdrawals || 0,
        }
      };
    } catch (error) {
      return { success: false, notAvailable: true, message: 'Analytics not available' };
    }
  },
  
  // Overview for different periods
  getOverview: async (period = '7d') => {
    const res = await safeApiCall(() => api.get('/admin/analytics/dashboard', { params: { period } }));
    return res;
  },
  
  // Finance metrics using requests stats
  getFinanceMetrics: async (params) => {
    try {
      const stats = await api.get('/admin/requests/stats');
      return {
        success: true,
        data: {
          deposits: { count: stats?.approved_today || 0, volume: 0 },
          withdrawals: { count: 0, volume: 0 },
          pending: { 
            deposits: stats?.pending_deposits || 0, 
            withdrawals: stats?.pending_withdrawals || 0 
          },
        }
      };
    } catch (error) {
      return { success: false, notAvailable: true };
    }
  },
  
  // Chart data endpoints (Tier-7)
  getDepositsChart: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/analytics/charts/deposits', { params }));
    if (res.success) res.data = extractItems(res.data, 'chart_data');
    return res;
  },
  
  getWithdrawalsChart: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/analytics/charts/withdrawals', { params }));
    if (res.success) res.data = extractItems(res.data, 'chart_data');
    return res;
  },
  
  getGameLoadsChart: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/analytics/charts/game-loads', { params }));
    if (res.success) res.data = extractItems(res.data, 'chart_data');
    return res;
  },
  
  getRedeemsChart: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/analytics/charts/redeems', { params }));
    if (res.success) res.data = extractItems(res.data, 'chart_data');
    return res;
  },
  
  getReferralChart: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/analytics/charts/referrals', { params }));
    if (res.success) res.data = extractItems(res.data, 'chart_data');
    return res;
  },
  
  // Wallet summary
  getWalletsSummary: (params) => safeApiCall(() => 
    api.get('/admin/analytics/wallets/summary', { params })
  ),
  
  // Revenue metrics (Tier-7)
  getRevenueMetrics: (params) => safeApiCall(() => 
    api.get('/admin/analytics/revenue', { params })
  ),
  
  // User activity metrics (Tier-7)
  getUserActivityMetrics: (params) => safeApiCall(() => 
    api.get('/admin/analytics/users', { params })
  ),
  
  // Transaction metrics (Tier-7)
  getTransactionMetrics: (params) => safeApiCall(() => 
    api.get('/admin/analytics/transactions', { params })
  ),
  
  // Game metrics (Tier-7)
  getGameMetrics: (params) => safeApiCall(() => 
    api.get('/admin/analytics/games', { params })
  ),
};

export default analyticsService;
