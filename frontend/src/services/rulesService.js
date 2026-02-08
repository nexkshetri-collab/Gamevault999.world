/**
 * Rules Service - Phase 3 Compliant
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const rulesService = {
  // Get all wallet rules
  getWalletRules: () => safeApiCall(() => api.get('/admin/rules/wallet')),
  
  // Update wallet rules
  updateWalletRules: (rules) => safeApiCall(() => 
    api.put('/admin/rules/wallet', rules, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get game rules
  getGameRules: () => safeApiCall(() => api.get('/admin/rules/games')),
  
  // Update game rules
  updateGameRules: (rules) => safeApiCall(() => 
    api.put('/admin/rules/games', rules, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get referral rules
  getReferralRules: () => safeApiCall(() => api.get('/admin/referral-tiers')),
  
  // Update referral tier
  updateReferralTier: (tierId, data) => safeApiCall(() => 
    api.put(`/admin/referral-tiers/${tierId}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Alias for getReferralRules  
  getReferralTiers: async () => {
    const res = await safeApiCall(() => api.get('/admin/referral-tiers'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'tiers');
    }
    return res;
  },
  
  // Alias for getReferralTiers (used by RulesPage)
  getTiers: async () => {
    const res = await safeApiCall(() => api.get('/admin/referral-tiers'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'tiers');
    }
    return res;
  },
  
  // Get payment fees (used by RulesPage)
  getPaymentFees: () => safeApiCall(() => api.get('/admin/settings/rules/payment-fees')),
  
  // Alias for getPaymentFees (used by RulesPage)
  getFeeOverrides: () => safeApiCall(() => api.get('/admin/settings/rules/payment-fees')),
  
  // Update payment fees
  updatePaymentFees: (fees) => safeApiCall(() => 
    api.put('/admin/settings/rules/payment-fees', fees, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get promotion rules (used by RulesPage)
  getPromotionRules: () => safeApiCall(() => api.get('/admin/promotions/rules')),
  
  // Update promotion rules
  updatePromotionRules: (rules) => safeApiCall(() => 
    api.put('/admin/promotions/rules', rules, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get multiplier rules (used by RulesPage) - returns game rules multiplier section
  getMultiplierRules: () => safeApiCall(() => api.get('/admin/rules/games')),
  
  // Get bonus rules (used by RulesPage) - returns promotion rules bonus section
  getBonusRules: () => safeApiCall(() => api.get('/admin/promotions/rules')),
  
  // Get effective rules for a user
  getEffectiveRulesForUser: (userId) => safeApiCall(() => api.get(`/admin/rules/effective/${userId}`)),
  
  // Get all settings
  getSettings: () => safeApiCall(() => api.get('/admin/settings')),
  
  // Update settings
  updateSettings: (settings) => safeApiCall(() => 
    api.patch('/admin/settings', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
};

export default rulesService;
