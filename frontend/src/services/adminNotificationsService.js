/**
 * Admin Notifications Service - Phase 3 Compliant
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems, extractPagination } from './api';

export const adminNotificationsService = {
  // List all notifications
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/notifications', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'notifications');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get notification templates (Tier-7)
  getTemplates: async () => {
    const res = await safeApiCall(() => api.get('/admin/notifications/templates'));
    if (res.success && res.data) {
      res.data = extractItems(res.data, 'templates');
    }
    return res;
  },
  
  // Update template
  updateTemplate: (templateId, data) => safeApiCall(() => 
    api.put(`/admin/notifications/templates/${templateId}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Send broadcast notification
  sendBroadcast: (data) => safeApiCall(() => 
    api.post('/admin/notifications/broadcast', data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Send notification to user
  sendToUser: (userId, data) => safeApiCall(() => 
    api.post(`/admin/notifications/send/${userId}`, data, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get notification statistics (Tier-7)
  getStats: () => safeApiCall(() => api.get('/admin/notifications/stats')),
};

export default adminNotificationsService;
