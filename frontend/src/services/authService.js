// Auth Service - Wired to real backend
import api, { getErrorMessage } from './api';

export const login = async (username, password) => {
  try {
    const response = await api.post('/auth/login', { username, password });
    if (response.session_id) {
      localStorage.setItem('sessionId', response.session_id);
      localStorage.setItem('user', JSON.stringify(response.user));
    }
    return response;
  } catch (error) {
    // Extract proper error message from contract envelope
    const message = getErrorMessage(error);
    throw new Error(message);
  }
};

export const signup = async ({ username, password, email, referralCode }) => {
  try {
    const response = await api.post('/auth/signup', {
      username,
      password,
      email,
      referral_code: referralCode || localStorage.getItem('pendingReferralCode')
    });
    
    localStorage.removeItem('pendingReferralCode');
    
    if (response.session_id) {
      localStorage.setItem('sessionId', response.session_id);
      localStorage.setItem('user', JSON.stringify(response.user));
    }
    return response;
  } catch (error) {
    // Extract proper error message from contract envelope
    const message = getErrorMessage(error);
    throw new Error(message);
  }
};

export const logout = async () => {
  try {
    await api.post('/auth/logout', {});
  } catch (e) {
    // Ignore errors
  }
  localStorage.removeItem('sessionId');
  localStorage.removeItem('user');
};

export const getCurrentUser = async () => {
  return api.get('/auth/me');
};

export const changePassword = async (currentPassword, newPassword) => {
  try {
    return await api.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword
    });
  } catch (error) {
    // Extract proper error message from contract envelope
    const message = getErrorMessage(error);
    throw new Error(message);
  }
};

export const storeReferralCode = (code) => {
  if (code) {
    localStorage.setItem('pendingReferralCode', code);
  }
};

export const getStoredReferralCode = () => {
  return localStorage.getItem('pendingReferralCode');
};

export const isAuthenticated = () => {
  return !!localStorage.getItem('sessionId');
};

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

export default {
  login,
  signup,
  logout,
  getCurrentUser,
  changePassword,
  storeReferralCode,
  getStoredReferralCode,
  isAuthenticated,
  getStoredUser
};
