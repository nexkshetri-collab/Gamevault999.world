/**
 * Deposits Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - Uses /api/admin/requests with type=deposit filter
 * - /api/admin/requests/{id}/approve (not confirm)
 * - /api/admin/requests/{id}/reject (not fail)
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const depositsService = {
  // List deposits using requests with type filter
  list: async (params) => {
    const res = await safeApiCall(() => 
      api.get('/admin/requests', { params: { ...params, type: 'deposit' } })
    );
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get single deposit request
  get: (id) => safeApiCall(() => api.get(`/admin/requests/${id}`)),
  
  // Get proof metadata
  getProof: (id) => safeApiCall(() => api.get(`/admin/requests/${id}/proof`)),
  
  // CANONICAL: /api/admin/requests/{id}/approve (not confirm)
  approve: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Alias for approve (backward compat)
  confirm: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/reject (not fail)
  // Backend expects reason as query param, not body
  reject: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Alias for reject (backward compat)
  fail: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Resend telegram notification
  resendTelegram: (id) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/resend-telegram`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get rejection reasons
  getRejectionReasons: async () => {
    const res = await safeApiCall(() => api.get('/admin/requests/rejection-reasons'));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  // Get deposit statistics
  getStats: () => safeApiCall(() => api.get('/admin/requests/stats')),
};

export default depositsService;
