// Promo Service - Wired to real backend
import api from './api';

export const redeemPromoCode = async (code) => {
  try {
    return await api.post('/promo/redeem', { code });
  } catch (e) {
    return { success: false, message: e.message };
  }
};

export const getActivePromotions = async () => {
  try {
    return await api.get('/promo/active');
  } catch {
    return [];
  }
};

export default {
  redeemPromoCode,
  getActivePromotions
};
