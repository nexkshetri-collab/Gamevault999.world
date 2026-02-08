/**
 * Withdrawals Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - Uses /api/admin/requests with type=withdrawal filter
 * - /api/admin/requests/{id}/approve
 * - /api/admin/requests/{id}/reject
 * - /api/admin/ops/withdrawals/{id}/complete
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const withdrawalsService = {
  // List withdrawals using requests with type filter
  list: async (params) => {
    const res = await safeApiCall(() => 
      api.get('/admin/requests', { params: { ...params, type: 'withdrawal' } })
    );
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get single withdrawal request
  get: (id) => safeApiCall(() => api.get(`/admin/requests/${id}`)),
  
  // CANONICAL: /api/admin/requests/{id}/approve
  approve: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/approve`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/requests/{id}/reject
  // Backend expects reason as query param, not body
  reject: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/reject`, null, {
      params: { reason: data?.reason || 'admin_reject' },
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/ops/withdrawals/{id}/complete
  complete: (id, data) => safeApiCall(() => 
    api.post(`/admin/ops/withdrawals/${id}/complete`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Resend telegram notification
  resendTelegram: (id) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/resend-telegram`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get withdrawal statistics
  getStats: () => safeApiCall(() => api.get('/admin/requests/stats')),
};

export default withdrawalsService;
