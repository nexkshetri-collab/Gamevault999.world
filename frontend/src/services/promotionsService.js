/**
 * Promotions Service - Phase 3 Compliant
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const promotionsService = {
  // List all promotions
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/promotions', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'promotions');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get single promotion
  get: (id) => safeApiCall(() => api.get(`/admin/promotions/${id}`)),
  
  // Create promotion
  create: (data) => safeApiCall(() => 
    api.post('/admin/promotions', data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Update promotion
  update: (id, data) => safeApiCall(() => 
    api.patch(`/admin/promotions/${id}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Delete promotion
  delete: (id) => safeApiCall(() => 
    api.delete(`/admin/promotions/${id}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Toggle promotion status
  toggleStatus: (id, active) => safeApiCall(() => 
    api.post(`/admin/promotions/${id}/toggle`, { active }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get promotion statistics (Tier-7)
  getStats: (id) => safeApiCall(() => api.get(`/admin/promotions/${id}/stats`)),
};

export default promotionsService;
