// Referrals Service - Wired to real backend
import api from './api';

export const getReferralStats = async () => {
  return api.get('/referrals/stats');
};

export const getReferralList = async () => {
  return api.get('/referrals/list');
};

export const getIndirectReferralList = async () => {
  return api.get('/referrals/indirect-list');
};

export const getCommissionHistory = async () => {
  return api.get('/referrals/commission-history');
};

export const getTierLadder = async () => {
  return api.get('/referrals/tiers');
};

export const getReferralCode = async () => {
  const user = await api.get('/auth/me');
  return user.referral_code;
};

export default {
  getReferralStats,
  getReferralList,
  getIndirectReferralList,
  getCommissionHistory,
  getTierLadder,
  getReferralCode
};
