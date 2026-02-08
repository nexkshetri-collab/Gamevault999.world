/**
 * Games Service - Phase 3 Compliant
 *
 * Canonical paths per admin_contract.md:
 * - /api/admin/providers (for game providers list)
 */
import api, { extractItems } from './api';

// Client-facing game operations
export const getAvailableGames = async () => {
  const response = await api.get('/games/list');
  return extractItems(response, 'games');
};

export const createGameAccount = async (gameId = 'firekirin') => {
  try {
    const response = await api.post('/games/create-account', { game_id: gameId });
    // Backend returns account data directly on success, or {ok: false} on error
    if (response.ok === false) {
      return { success: false, error: response.message || 'Failed to create account' };
    }
    // Success - response contains account data
    return {
      success: true,
      username: response.username,
      password: response.password,
      ...response
    };
  } catch (e) {
    return { success: false, error: e.serverMessage || e.message || 'Failed to create account' };
  }
};

export const getGameBalance = async (gameId = null) => {
  try {
    const params = gameId ? `/${gameId}` : '';
    const response = await api.get(`/games/balance${params}`);
    // Backend returns {balance: X} on success
    if (response.ok === false) {
      return { success: false, has_account: false, error: response.message };
    }
    return {
      success: true,
      has_account: true,
      balance: response.balance || 0
    };
  } catch (e) {
    // 404 means no account
    if (e.response?.status === 404) {
      return { success: true, has_account: false, balance: 0 };
    }
    return { success: false, has_account: false, error: e.serverMessage || e.message };
  }
};

export const getAllGameAccounts = async () => {
  const response = await api.get('/games/accounts');
  return extractItems(response, 'accounts');
};

export const loadCredits = async (amount, gameId = null) => {
  const idempotencyKey = crypto.randomUUID(); // Quick hack to solve error. Not good solution.
  try {
      const response = await api.post('/games/load', { amount: parseFloat(amount), game_id: gameId },
        {
           headers: {
             'X-Idempotency-Key': idempotencyKey,
           },
         }
      );
    // Backend returns {ok: false} on error, or success data
    if (response.ok === false) {
      return { success: false, error: response.message || 'Load failed' };
    }
    return {
      success: true,
      loaded_amount: response.loaded_amount || amount,
      bonus_amount: response.bonus_amount || 0,
      new_balance: response.new_balance || 0,
      ...response
    };
  } catch (e) {
    return { success: false, error: e.serverMessage || e.message || 'Load failed' };
  }
};

export const redeemCredits = async (amount, gameId = null) => {
  try {
    const response = await api.post('/games/redeem', { amount: parseFloat(amount), game_id: gameId });
    // Backend returns {ok: false} on error, or success data
    if (response.ok === false) {
      return { success: false, error: response.message || 'Redeem failed' };
    }
    return {
      success: true,
      redeemed_amount: response.redeemed_amount || 0,
      voided_amount: response.voided_amount || 0,
      new_balance: response.new_balance || 0,
      ...response
    };
  } catch (e) {
    return { success: false, error: e.serverMessage || e.message || 'Redeem failed' };
  }
};

export const getGameHistory = async () => {
  return api.get('/games/history');
};

// Admin Game Functions
const listGames = async () => {
  try {
    // Use admin games endpoint to get proper game IDs for admin operations
    const response = await api.get('/admin/games');
    return { success: true, data: extractItems(response, 'games') };
  } catch (e) {
    return { success: false, error: e.message };
  }
};

const getProviders = async () => {
  try {
    const response = await api.get('/admin/integrations/game-providers');
    return { success: true, data: extractItems(response, 'providers') };
  } catch (e) {
    return { success: false, data: [] };
  }
};

const getMultiplierRules = async () => {
  try {
    const response = await api.get('/rules');
    return {
      success: true,
      data: {
        min_withdraw_multiplier: response.min_withdraw_multiplier || 3,
        max_payable_multiplier: response.max_payable_multiplier || 10,
        min_game_load: response.min_game_load || 10,
        max_game_load: response.max_game_load || 1000
      }
    };
  } catch (e) {
    return { success: false, data: {} };
  }
};

const updateMultiplierRules = async (rules) => {
  try {
    const response = await api.put('/rules', rules);
    return { success: true, data: response };
  } catch (e) {
    return { success: false, error: e.message };
  }
};

const getGameBonusConfig = async (gameId) => {
  try {
    const response = await api.get(`/admin/games/${gameId}/bonus`);
    return { success: true, data: response };
  } catch (e) {
    return { success: false, data: { load_bonus_percent: 0, redeem_fee_percent: 0 } };
  }
};

const updateGameBonusConfig = async (gameId, config) => {
  try {
    const response = await api.put(`/admin/games/${gameId}/bonus`, config);
    return { success: true, data: response };
  } catch (e) {
    return { success: false, error: e.message };
  }
};

const linkProviderGame = async (gameId, providerId, providerGameId) => {
  try {
    const response = await api.post(`/admin/games/${gameId}/link`, {
      provider_id: providerId,
      provider_game_id: providerGameId
    });
    return { success: true, data: response };
  } catch (e) {
    return { success: false, error: e.message };
  }
};

const linkToProvider = async (gameId, providerCode, providerGameId) => {
  try {
    const response = await api.post(`/admin/games/${gameId}/link-provider`, {
      provider_code: providerCode,
      provider_game_id: providerGameId
    });
    return { success: true, data: response };
  } catch (e) {
    if (e.response?.status === 404) {
      return { success: false, notAvailable: true, error: 'Endpoint not available' };
    }
    return { success: false, error: e.message };
  }
};

const getProviderGames = async (providerId) => {
  try {
    const response = await api.get(`/admin/integrations/providers/${providerId}/games`);
    return { success: true, data: extractItems(response, 'games') };
  } catch (e) {
    return { success: false, data: [] };
  }
};

// CANONICAL: /api/admin/providers (not /providers/games)
const getGameProviders = async () => {
  try {
    const response = await api.get('/admin/providers');
    return { success: true, data: extractItems(response, 'providers') };
  } catch (e) {
    return { success: false, data: [] };
  }
};

const getGameRules = async (gameId) => {
  try {
    const response = await api.get(`/admin/games/${gameId}/rules`);
    return { success: true, data: response };
  } catch (e) {
    return { success: false, data: { min_load: 10, max_load: 1000, min_redeem: 10, max_redeem: 1000 } };
  }
};

const updateGameRules = async (gameId, rules) => {
  try {
    const response = await api.put(`/admin/games/${gameId}/rules`, rules);
    return { success: true, data: response };
  } catch (e) {
    return { success: false, error: e.message };
  }
};

export default {
  getAvailableGames,
  createGameAccount,
  getGameBalance,
  getAllGameAccounts,
  loadCredits,
  redeemCredits,
  getGameHistory,
  // Admin functions
  listGames,
  getProviders,
  getMultiplierRules,
  updateMultiplierRules,
  getGameBonusConfig,
  updateGameBonusConfig,
  linkProviderGame,
  linkToProvider,
  getProviderGames,
  getGameProviders,
  getGameRules,
  updateGameRules
};
