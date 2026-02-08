/**
 * Payment Requests Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/requests
 * - /api/admin/requests/{id}/approve
 * - /api/admin/requests/{id}/reject
 * - /api/admin/requests/{id}/proof
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const paymentRequestsService = {
  // List all payment requests
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/requests', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Alias for list
  getAll: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/requests', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get single request
  get: (id) => safeApiCall(() => api.get(`/admin/requests/${id}`)),
  
  // Get pending requests
  getPending: async (type = null) => {
    const params = type ? { status: 'pending', type } : { status: 'pending' };
    const res = await safeApiCall(() => api.get('/admin/requests', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data);
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // CANONICAL: /api/admin/requests/{id}/proof
  getProof: (id) => safeApiCall(() => api.get(`/admin/requests/${id}/proof`)),
  
  // Get proof image URL (returns url field from proof endpoint)
  getProofImage: async (id) => {
    const res = await safeApiCall(() => api.get(`/admin/requests/${id}/proof`));
    if (res.success && res.data) {
      res.data = { url: res.data.proof_url };
    }
    return res;
  },
  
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
  
  // Complete a request (mark as fully completed)
  complete: (id, data) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/complete`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Resend telegram notification
  resendTelegram: (id) => safeApiCall(() => 
    api.post(`/admin/requests/${id}/resend-telegram`, {})
  ),
  
  // Get rejection reasons
  getRejectionReasons: async () => {
    const res = await safeApiCall(() => api.get('/admin/requests/rejection-reasons'));
    if (res.success && res.data) {
      res.data = extractItems(res.data);
    }
    return res;
  },
  
  // Get stats
  getStats: () => safeApiCall(() => api.get('/admin/requests/stats')),
};

export default paymentRequestsService;
