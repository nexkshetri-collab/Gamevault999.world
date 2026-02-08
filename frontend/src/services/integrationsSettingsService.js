/**
 * Integrations Settings Service - Phase 3/6 Compliant
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const integrationsSettingsService = {
  // Get all integration statuses
  getAll: async () => {
    const res = await safeApiCall(() => api.get('/admin/integrations'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'integrations');
    }
    return res;
  },
  
  // Get single integration status (used by IntegrationsSettingsPage)
  getIntegrationStatus: (integrationKey) => safeApiCall(() => 
    api.get(`/admin/integrations/${integrationKey}/status`)
  ),
  
  // Telegram integration
  getTelegramStatus: () => safeApiCall(() => api.get('/admin/integrations/telegram/status')),
  
  configureTelegram: (settings) => safeApiCall(() => 
    api.post('/admin/integrations/telegram/configure', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  updateTelegramSettings: (settings) => safeApiCall(() => 
    api.put('/admin/integrations/telegram', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testTelegramWebhook: () => safeApiCall(() => 
    api.post('/admin/integrations/telegram/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testTelegramConnection: () => safeApiCall(() => 
    api.post('/admin/integrations/telegram/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  sendTelegramTestMessage: () => safeApiCall(() => 
    api.post('/admin/integrations/telegram/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Game Automation
  updateGameAutomationSettings: (settings) => safeApiCall(() => 
    api.put('/admin/integrations/game-automation', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testGameAutomationConnection: () => safeApiCall(() => 
    api.post('/admin/integrations/game-automation/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Email integration (Phase 6)
  getEmailStatus: () => safeApiCall(() => api.get('/admin/integrations/email/status')),
  
  testEmail: (testEmail) => safeApiCall(() => 
    api.post(`/admin/integrations/email/test?test_email=${encodeURIComponent(testEmail)}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Chatwoot integration
  getChatwootStatus: () => safeApiCall(() => api.get('/admin/integrations/chatwoot/status')),
  
  updateChatwootSettings: (settings) => safeApiCall(() => 
    api.put('/admin/integrations/chatwoot', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Game providers
  getGameProviders: async () => {
    const res = await safeApiCall(() => api.get('/admin/integrations/game-providers'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'providers');
    }
    return res;
  },
  
  getGameProviderConfig: (providerCode) => safeApiCall(() => 
    api.get(`/admin/integrations/game-providers/${providerCode}`)
  ),
  
  updateGameProviderConfig: (providerCode, config) => safeApiCall(() => 
    api.put(`/admin/integrations/game-providers/${providerCode}`, config, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  healthCheckProvider: (providerCode) => safeApiCall(() => 
    api.post(`/admin/integrations/game-providers/${providerCode}/health`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Health check all integrations
  healthCheckAll: () => safeApiCall(() => api.get('/admin/integrations/health')),
  
  // Get system settings (used by IntegrationsSettingsPage)
  getSystemSettings: () => safeApiCall(() => api.get('/admin/system-settings')),
  
  // Update system settings
  updateSystemSettings: (settings) => safeApiCall(() => 
    api.patch('/admin/system-settings', settings, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get all integration settings (used by IntegrationCredentialsPage)
  getAllIntegrationSettings: async () => {
    // First try to get from settings endpoint
    const settingsRes = await safeApiCall(() => api.get('/admin/integrations/settings'));
    if (settingsRes.success && settingsRes.data?.settings) {
      // Transform settings array to object keyed by setting key
      const result = {};
      for (const setting of settingsRes.data.settings) {
        result[setting.key] = {
          ...setting.value,
          source: 'database'
        };
      }
      return { success: true, data: result };
    }
    
    // Fallback to integrations endpoint
    const res = await safeApiCall(() => api.get('/admin/integrations'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'integrations');
    }
    return res;
  },
  
  // Update integration credentials
  updateIntegrationCredentials: (integrationId, credentials) => safeApiCall(() => 
    api.put(`/admin/integrations/${integrationId}/credentials`, credentials, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Test methods used by IntegrationsSettingsPage
  testTelegram: () => safeApiCall(() => 
    api.post('/admin/integrations/telegram/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testChatwoot: () => safeApiCall(() => 
    api.post('/admin/integrations/chatwoot/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testGameProvider: (providerCode) => safeApiCall(() => 
    api.post(`/admin/integrations/game-provider/${providerCode || 'default'}/test`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  testPush: () => safeApiCall(() => 
    api.post('/admin/integrations/push/test', {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Toggle integration on/off
  toggleIntegration: (integrationKey, enabled) => safeApiCall(() => 
    api.post(`/admin/integrations/${integrationKey}/toggle`, { enabled }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Delete integration settings (revert to environment variables)
  deleteIntegrationSettings: (integrationKey) => safeApiCall(() => 
    api.delete(`/admin/integrations/${integrationKey}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
};

export default integrationsSettingsService;
