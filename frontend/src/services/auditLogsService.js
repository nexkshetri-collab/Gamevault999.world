/**
 * Audit Logs Service - Phase 3 Compliant
 */
import api, { safeApiCall, extractItems, extractPagination } from './api';

export const auditLogsService = {
  // Get audit logs with filters
  list: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/audit-logs', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'logs');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Alias for list
  getLogs: async (params) => {
    const res = await safeApiCall(() => api.get('/admin/audit-logs', { params }));
    if (res.success && res.data) {
      const items = extractItems(res.data, 'logs');
      const pagination = extractPagination(res.data);
      res.data = items;
      res.pagination = pagination;
    }
    return res;
  },
  
  // Get logs by admin ID
  getByAdmin: (adminId) => safeApiCall(() => api.get('/admin/audit-logs', { params: { admin_id: adminId } })),
  
  // Get available action types
  getActionTypes: async () => {
    const res = await safeApiCall(() => api.get('/admin/audit-logs/action-types'));
    if (res.success && res.data?.items) {
      res.data = res.data.items;
    }
    return res;
  },
  
  // Get available target types (Tier-3)
  getTargetTypes: async () => {
    const res = await safeApiCall(() => api.get('/admin/audit-logs/target-types'));
    if (res.success && res.data?.items) {
      res.data = res.data.items;
    }
    return res;
  },
  
  // Get webhook events
  getWebhookEvents: async (params = {}) => {
    try {
      const res = await api.get('/admin/webhook-events', { params });
      // Handle response format: { events: [...] }
      const events = res?.events || res?.data?.events || extractItems(res, 'events');
      return { success: true, data: events };
    } catch (e) {
      if (e.response?.status === 404) {
        // Fallback: filter audit logs for webhook-related actions
        try {
          const auditRes = await api.get('/admin/audit-logs', { 
            params: { ...params, action_type: 'webhook' } 
          });
          return { success: true, data: extractItems(auditRes) };
        } catch (e2) {
          return { success: false, notAvailable: true, data: [] };
        }
      }
      return { success: false, data: [], error: e.message };
    }
  },
};

export default auditLogsService;
