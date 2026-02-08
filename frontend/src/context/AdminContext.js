/**
 * Admin Context - Phase 3 Compliant
 * 
 * Uses Bearer token authentication exclusively.
 * X-Admin-ID header has been REMOVED.
 */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  const [adminUser, setAdminUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Initialize from localStorage
  useEffect(() => {
    const sessionId = localStorage.getItem('adminSessionId');
    const storedUser = localStorage.getItem('adminUser');
    
    if (sessionId && storedUser) {
      try {
        const user = JSON.parse(storedUser);
        setAdminUser(user);
        setIsAuthenticated(true);
      } catch (e) {
        // Invalid stored data, clear it
        localStorage.removeItem('adminSessionId');
        localStorage.removeItem('adminUser');
        localStorage.removeItem('adminId');
      }
    }
    setIsLoading(false);
  }, []);

  // Login function - stores Bearer token
  const login = useCallback(async (username, password) => {
    try {
      const response = await api.post('/auth/login', { username, password });
      
      if (response.session_id && response.user) {
        // Check if user has admin/moderator role (staff users)
        const allowedRoles = ['admin', 'moderator', 'staff'];
        if (!allowedRoles.includes(response.user.role)) {
          throw new Error('Access denied: Admin privileges required');
        }
        
        // Store session token for Bearer auth
        localStorage.setItem('adminSessionId', response.session_id);
        localStorage.setItem('adminUser', JSON.stringify(response.user));
        // Legacy: Also store adminId for backward compat with some components
        localStorage.setItem('adminId', response.user.id);
        
        setAdminUser(response.user);
        setIsAuthenticated(true);
        
        // Dispatch event to trigger permissions reload
        window.dispatchEvent(new CustomEvent('admin-login', { detail: { user: response.user } }));
        
        return { success: true, user: response.user };
      }
      
      throw new Error('Invalid response from server');
    } catch (error) {
      const message = error.serverMessage || 
                     error.response?.data?.detail || 
                     error.response?.data?.message ||
                     error.message ||
                     'Login failed';
      return { success: false, error: message };
    }
  }, []);

  // Logout function - clears all tokens
  const logout = useCallback(() => {
    // Clear all auth data
    localStorage.removeItem('adminSessionId');
    localStorage.removeItem('adminUser');
    localStorage.removeItem('adminId');
    
    // Also try to invalidate session on server (fire and forget)
    api.post('/auth/logout').catch(() => {});
    
    setAdminUser(null);
    setIsAuthenticated(false);
  }, []);

  // Verify session is still valid
  const verifySession = useCallback(async () => {
    const sessionId = localStorage.getItem('adminSessionId');
    if (!sessionId) {
      setIsAuthenticated(false);
      return false;
    }
    
    try {
      // Try to fetch current user to verify session
      const response = await api.get('/auth/me');
      if (response.user) {
        setAdminUser(response.user);
        localStorage.setItem('adminUser', JSON.stringify(response.user));
        return true;
      }
      return false;
    } catch (error) {
      if (error.response?.status === 401) {
        logout();
      }
      return false;
    }
  }, [logout]);

  // Get Bearer token for external use
  const getToken = useCallback(() => {
    return localStorage.getItem('adminSessionId');
  }, []);

  const value = {
    adminUser,
    isLoading,
    isAuthenticated,
    login,
    logout,
    verifySession,
    getToken,
    // Expose admin ID for components that need it
    adminId: adminUser?.id || localStorage.getItem('adminId'),
  };

  return (
    <AdminContext.Provider value={value}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
}

export default AdminProvider;
