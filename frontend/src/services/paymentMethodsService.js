/**
 * Payment Methods Service - Phase 3 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/payment-methods (not /api/v1/admin/payment-methods)
 * - /api/admin/payment-methods/{id}/toggle (not /enable)
 * - /api/admin/payment-methods/{id}/qr
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const paymentMethodsService = {
  // CANONICAL: /api/admin/payment-methods
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/payment-methods', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'methods');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get single payment method
  get: (id) => safeApiCall(() => api.get(`/admin/payment-methods/${id}`)),
  
  // Create payment method
  create: (data) => safeApiCall(() => 
    api.post('/admin/payment-methods', data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Update payment method
  update: (id, data) => safeApiCall(() => 
    api.patch(`/admin/payment-methods/${id}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Delete payment method
  delete: (id) => safeApiCall(() => 
    api.delete(`/admin/payment-methods/${id}`, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/payment-methods/{id}/toggle (not /enable)
  toggleStatus: (id, enabled) => safeApiCall(() => 
    api.post(`/admin/payment-methods/${id}/toggle?enabled=${enabled}`, {}, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // CANONICAL: /api/admin/payment-methods/{id}/qr
  uploadQR: async (id, formData) => {
    try {
      const response = await api.upload(`/admin/payment-methods/${id}/qr`, formData, {
        headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
      });
      return { success: true, data: response };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.message || error.message 
      };
    }
  },
  
  // Get method types - return defaults
  getMethodTypes: () => Promise.resolve({
    success: true,
    data: ['bank_transfer', 'crypto', 'cash_app', 'zelle', 'venmo', 'paypal']
  }),
};

export default paymentMethodsService;
