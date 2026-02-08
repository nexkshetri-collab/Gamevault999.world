/**
 * Permissions Service - Phase 12 Compliant
 * 
 * Canonical paths per admin_contract.md:
 * - /api/admin/permissions/users
 * - /api/admin/permissions/roles
 * - /api/admin/permissions/requests
 */
import api, { safeApiCall, generateIdempotencyKey, extractItems } from './api';

export const permissionsService = {
  // Get all roles with their default permissions
  getRoles: () => safeApiCall(() => api.get('/admin/permissions/roles')),
  
  // Get all staff users (admin/moderator/support)
  getStaffUsers: async () => {
    const res = await safeApiCall(() => api.get('/admin/permissions/users'));
    if (res.success && res.data?.data?.items) {
      res.data = res.data.data.items;
    } else if (res.success && res.data?.items) {
      res.data = res.data.items;
    }
    return res;
  },
  
  // Alias for backward compatibility
  getAdminUsers: function() { return this.getStaffUsers(); },
  
  // Get single staff user by ID
  getStaffUser: (userId) => safeApiCall(() => api.get(`/admin/permissions/users/${userId}`)),
  
  // List all available permissions
  listPermissions: async () => {
    const res = await safeApiCall(() => api.get('/admin/permissions/list'));
    if (res.success && res.data?.data?.items) {
      res.data = res.data.data.items;
    }
    return res;
  },
  
  // Get permissions matrix (permissions + roles)
  getPermissionsMatrix: () => safeApiCall(() => api.get('/admin/permissions')),
  
  // Get detailed permissions for a specific staff user
  getStaffPermissions: async (userId) => {
    const res = await safeApiCall(() => api.get(`/admin/permissions/users/${userId}/permissions`));
    if (res.success && res.data?.data) {
      res.data = res.data.data;
    }
    return res;
  },
  
  // Toggle a permission for a staff user (grant/deny/reset)
  togglePermission: (userId, permission, action) => safeApiCall(() => 
    api.post(`/admin/permissions/users/${userId}/permissions`, {
      permission,
      action  // "grant" | "deny" | "reset"
    }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Update user role
  updateUserRole: (userId, role) => safeApiCall(() => 
    api.put(`/admin/permissions/users/${userId}/role`, { role }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // ========================================
  // Permission Request Workflow (Phase 12)
  // ========================================
  
  // Create a permission request
  createPermissionRequest: (permissions, reason) => safeApiCall(() =>
    api.post('/admin/permissions/requests', { permissions, reason }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
  
  // Get all permission requests
  getPermissionRequests: async (status = null) => {
    const params = status ? { status } : {};
    const res = await safeApiCall(() => api.get('/admin/permissions/requests', { params }));
    if (res.success && res.data?.data?.items) {
      res.data = res.data.data.items;
    }
    return res;
  },
  
  // Review a permission request (approve/reject)
  reviewPermissionRequest: (requestId, action, notes = null) => safeApiCall(() =>
    api.post(`/admin/permissions/requests/${requestId}/review`, { action, notes }, {
      headers: { 'X-Idempotency-Key': generateIdempotencyKey() }
    })
  ),
};

export default permissionsService;
