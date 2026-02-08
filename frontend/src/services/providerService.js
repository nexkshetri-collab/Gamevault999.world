/**
 * Provider Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/providers
 * - /api/admin/integrations/health
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const providerService = {
  // CANONICAL: /api/admin/providers
  getGameProviders: async () => {
    const res = await safeApiCall(() => api.get('/admin/providers'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'providers');
    }
    return res;
  },
  
  getGameProviderStatus: (providerCode) => safeApiCall(() => 
    api.get(`/admin/providers/games/${providerCode}/status`)
  ),
  
  healthCheckGameProvider: (providerCode) => safeApiCall(() => 
    api.post(`/admin/providers/games/${providerCode}/health-check`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Payment Providers (Tier-5)
  getPaymentProviders: () => safeApiCall(() => api.get('/admin/providers/payments')),
  
  getPaymentProviderStatus: (providerCode) => safeApiCall(() => 
    api.get(`/admin/providers/payments/${providerCode}/status`)
  ),
  
  verifyPaymentWebhook: (providerCode) => safeApiCall(() => 
    api.post(`/admin/providers/payments/${providerCode}/verify-webhook`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Provider Adapters (Tier-5)
  getAdapters: () => safeApiCall(() => api.get('/admin/providers/adapters')),
  
  getAdapterStatus: (adapterCode) => safeApiCall(() => 
    api.get(`/admin/providers/adapters/${adapterCode}/status`)
  ),
  
  // Telegram Webhook
  getTelegramWebhookStatus: () => safeApiCall(() => api.get('/admin/webhooks/telegram/status')),
  
  testTelegramWebhook: () => safeApiCall(() => 
    api.post('/admin/webhooks/telegram/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Chatwoot Webhook
  getChatwootWebhookStatus: () => safeApiCall(() => api.get('/admin/webhooks/chatwoot/status')),
  
  testChatwootWebhook: () => safeApiCall(() => 
    api.post('/admin/webhooks/chatwoot/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/integrations/health
  getAllIntegrationsHealth: () => safeApiCall(() => api.get('/admin/integrations/health')),
};

export default providerService;
