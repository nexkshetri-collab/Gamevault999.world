/**
 * Security Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/security/blocked-ips (not ip-blocklist)
 * - /api/admin/security/risk-alerts (not alerts)
 * - /api/admin/security/block-ip
 * - /api/admin/security/unblock-ip/{ip}
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const securityService = {
  // Get rate limit status (Tier-3, may not be available)
  getRateLimitStatus: () => safeApiCall(() => api.get('/admin/security/rate-limits')),
  
  // Get anomaly flags (Tier-3, may not be available)
  getAnomalyFlags: (params) => safeApiCall(() => api.get('/admin/security/anomaly-flags', { params })),
  
  // Scan user for anomalies (Tier-3)
  scanUser: (userId) => safeApiCall(() => 
    api.post(`/admin/security/scan/${userId}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/security/risk-alerts (not /alerts)
  getRiskAlerts: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/security/risk-alerts', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'alerts');
    }
    return res;
  },
  
  // Acknowledge risk alert (Tier-3)
  acknowledgeAlert: (alertId) => safeApiCall(() => 
    api.post(`/admin/security/alerts/${alertId}/acknowledge`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/security/blocked-ips (not ip-blocklist)
  getIPBlocklist: async () => {
    const res = await safeApiCall(() => api.get('/admin/security/blocked-ips'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'blocked_ips');
    }
    return res;
  },
  
  // CANONICAL: /api/admin/security/block-ip
  blockIP: (ip, reason) => safeApiCall(() => 
    api.post('/admin/security/block-ip', { ip, reason }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/security/unblock-ip/{ip}
  unblockIP: (ip) => safeApiCall(() => 
    api.delete(`/admin/security/unblock-ip/${encodeURIComponent(ip)}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get login attempts
  getLoginAttempts: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/security/login-attempts', { params }));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
};

export default securityService;
