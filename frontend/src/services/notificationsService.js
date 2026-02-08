// Notifications Service - Wired to real backend
import api from './api';

export const getNotifications = async (unreadOnly = false) => {
  const params = unreadOnly ? '?unread_only=true' : '';
  return api.get(`/notifications${params}`);
};

export const markAsRead = async (notificationId) => {
  return api.post(`/notifications/${notificationId}/read`);
};

export const markAllAsRead = async () => {
  return api.post('/notifications/mark-all-read');
};

export const deleteNotification = async (notificationId) => {
  return api.delete(`/notifications/${notificationId}`);
};

// Admin notification methods
export const getInbox = async (params = {}) => {
  try {
    const queryParams = new URLSearchParams(params).toString();
    const res = await api.get(`/admin/notifications/inbox${queryParams ? '?' + queryParams : ''}`);
    return { success: true, data: res.items || res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true, data: [] };
    }
    return { success: false, data: [], error: e.message };
  }
};

export const getBots = async () => {
  try {
    const res = await api.get('/admin/notifications/bots');
    return { success: true, data: res.bots || res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true, data: [] };
    }
    return { success: false, data: [], error: e.message };
  }
};

export const getRoutingRules = async () => {
  try {
    const res = await api.get('/admin/notifications/routing-rules');
    return { success: true, data: res.rules || res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true, data: [] };
    }
    return { success: false, data: [], error: e.message };
  }
};

export const getCategories = async () => {
  try {
    const res = await api.get('/admin/notifications/categories');
    return { success: true, data: res.categories || res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true, data: [] };
    }
    return { success: false, data: [], error: e.message };
  }
};

export const assignBotToCategory = async (botId, category) => {
  try {
    const res = await api.post('/admin/notifications/assign-bot', { bot_id: botId, category });
    return { success: true, data: res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true };
    }
    return { success: false, error: e.message };
  }
};

export const testSend = async (payload) => {
  try {
    const res = await api.post('/admin/notifications/test-send', payload);
    return { success: true, data: res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true };
    }
    return { success: false, error: e.message };
  }
};

export const updateRoutingRule = async (ruleId, updates) => {
  try {
    const res = await api.put(`/admin/notifications/routing-rules/${ruleId}`, updates);
    return { success: true, data: res };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true };
    }
    return { success: false, error: e.message };
  }
};

export default {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getInbox,
  getBots,
  getRoutingRules,
  getCategories,
  assignBotToCategory,
  testSend,
  updateRoutingRule
};
