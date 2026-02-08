/**
 * Users Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/users/{id}/adjust-wallet (not wallet/adjust)
 * - /api/admin/users/{id}/game-accounts (not /games)
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const usersService = {
  // List users
  listUsers: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/users', { params }));
    if (res.success && res.data) {
      // Extract pagination BEFORE overwriting res.data
      res.pagination = extractPagination(res.data);
      res.data = extractItems(res.data, 'users');
    }
    return res;
  },
  
  // Search users
  searchUsers: async (query) => {
    const res = await safeApiCall(() => api.get('/admin/users/search', { params: { q: query } }));
    if (res.success) {
      res.data = extractItems(res.data, 'users');
    }
    return res;
  },
  
  // Get user by ID
  getUser: (userId) => safeApiCall(() => api.get(`/admin/users/${userId}`)),
  
  // Update user profile
  updateUser: (userId, data) => safeApiCall(() => 
    api.patch(`/admin/users/${userId}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Enable/Disable user
  toggleUserStatus: (userId, enabled) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/status`, { status: enabled ? 'active' : 'disabled' }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Reset password
  resetPassword: (userId) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/reset-password`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Force logout
  forceLogout: (userId) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/force-logout`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Chatwoot operations
  getChatwootLink: (userId) => safeApiCall(() => api.get(`/admin/users/${userId}/chatwoot`)),
  
  updateChatwoot: (userId, data) => safeApiCall(() => 
    api.patch(`/admin/users/${userId}/chatwoot`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  unlinkChatwoot: (userId) => safeApiCall(() => 
    api.delete(`/admin/users/${userId}/chatwoot`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Wallet operations
  getUserWallet: async (userId) => {
    try {
      const res = await api.get(`/admin/users/${userId}/wallet`);
      if (res.notAvailable) {
        return { success: false, notAvailable: true, data: null };
      }
      return { success: true, data: res.data || res };
    } catch (error) {
      if (error.response?.status === 404) {
        return { success: false, notAvailable: true };
      }
      return { success: false, error: error.response?.data?.message || error.message };
    }
  },
  
  getUserLedger: (userId, params) => safeApiCall(() => api.get(`/admin/users/${userId}/ledger`, { params })),
  
  // CANONICAL: /api/admin/users/{id}/adjust-wallet (NOT wallet/adjust)
  adjustBalance: (userId, data) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/adjust-wallet`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/users/{id}/game-accounts (NOT /games)
  getUserGameAccounts: (userId) => safeApiCall(() => api.get(`/admin/users/${userId}/game-accounts`)),
  
  createGameAccount: (userId, providerCode) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/game-accounts`, { provider_code: providerCode }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  checkGameBalance: (userId, providerCode) => safeApiCall(() => 
    api.get(`/admin/users/${userId}/games/${providerCode}/balance`)
  ),
  
  loadGameCredits: (userId, providerCode, amount) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/games/${providerCode}/load`, { amount }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  redeemGameCredits: (userId, providerCode, amount) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/games/${providerCode}/redeem`, { amount }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Referrals
  getUserReferrals: (userId) => safeApiCall(() => api.get(`/admin/users/${userId}/referrals`)),
  
  // Commission management
  setUserCommission: (userId, commissionRate) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/commission`, { commission_rate: commissionRate }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  resetUserCommission: (userId) => safeApiCall(() => 
    api.delete(`/admin/users/${userId}/commission`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Achievements
  getUserAchievements: (userId) => safeApiCall(() => api.get(`/admin/users/${userId}/achievements`)),
  
  grantAchievement: (userId, achievementId) => safeApiCall(() => 
    api.post(`/admin/users/${userId}/achievements`, { achievement_id: achievementId }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
};

export default usersService;
