// Achievements Service - Wired to real backend
import api from './api';

export const getAchievements = async () => {
  return api.get('/achievements');
};

export const claimAchievement = async (achievementId) => {
  return api.post(`/achievements/${achievementId}/claim`);
};

export const getAchievementHistory = async () => {
  return api.get('/achievements/history');
};

export default {
  getAchievements,
  claimAchievement,
  getAchievementHistory
};
