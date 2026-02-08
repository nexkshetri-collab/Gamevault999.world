import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { isAuthenticated, getStoredUser, getCurrentUser, logout as authLogout } from '@/services/authService';
import { getWalletBalance } from '@/services/walletService';
import { getNotifications, markAsRead as apiMarkAsRead, markAllAsRead as apiMarkAllAsRead } from '@/services/notificationsService';

const AppContext = createContext(null);

// Default user for non-authenticated state
const defaultUser = {
  id: null,
  username: 'Guest',
  tier: 'starter',
  tierProgress: 0,
  nextTier: 'bronze',
  referralCode: null,
  usernameEditable: true
};

// Default wallet
const defaultWallet = {
  balance: 0,
  pending: 0,
  available: 0
};

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser() || defaultUser);
  const [wallet, setWallet] = useState(defaultWallet);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(() => isAuthenticated());

  // Load user data on mount
  useEffect(() => {
    const loadUserData = async () => {
      if (isAuthenticated()) {
        try {
          const [userData, walletData, notifData] = await Promise.all([
            getCurrentUser().catch(() => null),
            getWalletBalance().catch(() => defaultWallet),
            getNotifications().catch(() => ({ notifications: [], unread_count: 0 }))
          ]);
          
          if (userData) {
            setUser({
              ...defaultUser,
              ...userData,
              tier: userData.tier || 'starter',
              tierProgress: 0,
              nextTier: getNextTier(userData.tier || 'starter'),
              usernameEditable: userData.usernameEditable !== false
            });
          }
          
          setWallet(walletData);
          
          // Map notifications to UI format
          if (notifData.notifications) {
            setNotifications(notifData.notifications.map(n => ({
              id: n.id,
              title: n.title,
              message: n.message,
              type: n.type || 'info',
              read: n.read || false,
              createdAt: n.created_at
            })));
          }
          
          setIsLoggedIn(true);
        } catch (e) {
          console.warn('Failed to load user data:', e);
        }
      } else {
        setIsLoggedIn(false);
      }
      setLoading(false);
    };
    
    loadUserData();
  }, []);

  const refreshWallet = useCallback(async () => {
    try {
      const data = await getWalletBalance();
      setWallet(data);
    } catch (e) {
      console.warn('Failed to refresh wallet');
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await getNotifications();
      if (data.notifications) {
        setNotifications(data.notifications.map(n => ({
          id: n.id,
          title: n.title,
          message: n.message,
          type: n.type || 'info',
          read: n.read || false,
          createdAt: n.created_at
        })));
      }
    } catch (e) {
      console.warn('Failed to refresh notifications');
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authLogout();
    } catch (e) {
      console.warn('Logout API call failed:', e);
    }
    // Always clear local state regardless of API call result
    localStorage.removeItem('sessionId');
    localStorage.removeItem('user');
    setUser(defaultUser);
    setWallet(defaultWallet);
    setNotifications([]);
    setIsLoggedIn(false);
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAsRead = useCallback(async (id) => {
    // Optimistic update
    setNotifications(prev => 
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
    // Call API in background
    try {
      await apiMarkAsRead(id);
    } catch (e) {
      console.warn('Failed to mark notification as read');
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    // Optimistic update
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    // Call API in background
    try {
      await apiMarkAllAsRead();
    } catch (e) {
      console.warn('Failed to mark all notifications as read');
    }
  }, []);

  return (
    <AppContext.Provider value={{
      user,
      setUser,
      wallet,
      setWallet,
      refreshWallet,
      notifications,
      setNotifications,
      refreshNotifications,
      unreadCount,
      markAsRead,
      markAllAsRead,
      logout,
      loading,
      isLoggedIn
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
}

function getNextTier(currentTier) {
  const tiers = ['starter', 'bronze', 'silver', 'gold', 'platinum', 'diamond'];
  const idx = tiers.indexOf(currentTier);
  return idx < tiers.length - 1 ? tiers[idx + 1] : null;
}

export default AppProvider;
