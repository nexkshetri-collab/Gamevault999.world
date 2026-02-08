// Wallet Service - Wired to real backend
import api from './api';

export const getWalletBalance = async () => {
  return api.get('/wallet/balance');
};

export const getPaymentMethods = async (flow) => {
  // Use correct versioned API endpoint with required flow parameter
  const response = await api.get(`/v1/portal/payment-methods?flow=${flow}`);
  
  // Backend returns "payment_methods" array
  const methods = response.payment_methods || [];
  
  // Map backend response fields to frontend expectations
  const iconMap = {
    'cashapp': 'dollar',
    'chime': 'building',
    'paypal': 'at',
    'visa': 'card',
    'mastercard': 'card',
    'bitcoin': 'bitcoin',
    'crypto': 'bitcoin',
    'zelle': 'send',
    'venmo': 'dollar',
    'bank': 'building',
    'others': 'dollar'
  };
  
  return methods.map((m) => ({
    id: m.id,
    name: m.title || m.display_name || m.name,
    accountNumber: m.account_info || m.method_details || '',
    accountName: m.account_name || '',
    icon: iconMap[m.method] || iconMap[m.type] || m.icon || 'dollar',
    depositBonus: m.bonus_percent > 0 ? `+${m.bonus_percent}%` : 'None',
    withdrawFee: m.fee_percent > 0 ? `${m.fee_percent}%` : 'Free',
    qrCode: m.qr_image_url,
    note: m.instructions || '',
    processingTime: '5-30 minutes',
    minAmount: m.min_amount || 10,
    maxAmount: m.max_amount || 10000,
    // Payout fields for withdrawal
    payoutFields: flow === 'withdraw' ? [
      { name: 'accountName', label: 'Account Name/Username', placeholder: `Enter your ${m.title || m.name || 'account'} username`, required: true },
      { name: 'accountNumber', label: 'Account Number/ID', placeholder: 'Enter account number or ID (optional)', required: false },
    ] : undefined
  }));
};

export const createDeposit = async ({ amount, methodId, proofImage, notes, sourcePage = 'Wallet' }) => {
  // Upload proof image first if provided
  let proofUrl = null;
  if (proofImage) {
    const formData = new FormData();
    formData.append('file', proofImage);
    formData.append('upload_type', 'proof');
    const upload = await api.upload('/uploads', formData);
    proofUrl = upload.url;
  }
  
  return api.post('/requests/deposit', {
    payment_method_id: methodId,
    amount: parseFloat(amount),
    proof_image_url: proofUrl,
    notes,
    source_page: sourcePage
  });
};

export const createWithdrawal = async ({ amount, methodId, payoutDetails, proofImage, sourcePage = 'Wallet' }) => {
  let proofUrl = null;
  if (proofImage) {
    const formData = new FormData();
    formData.append('file', proofImage);
    formData.append('upload_type', 'proof');
    const upload = await api.upload('/uploads', formData);
    proofUrl = upload.url;
  }
  
  return api.post('/requests/withdraw', {
    payment_method_id: methodId,
    amount: parseFloat(amount),
    payout_details: payoutDetails,
    proof_image_url: proofUrl,
    source_page: sourcePage
  });
};

export const getTransactionHistory = async () => {
  return api.get('/wallet/transactions');
};

export const getRequestHistory = async (status) => {
  const params = status ? `?status=${status}` : '';
  return api.get(`/requests/history${params}`);
};

export default {
  getWalletBalance,
  getPaymentMethods,
  createDeposit,
  createWithdrawal,
  getTransactionHistory,
  getRequestHistory
};
