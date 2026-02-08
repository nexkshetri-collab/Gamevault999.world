// Static configuration data for UI elements
// Contact info is hardcoded per requirements
// These are NOT mocks - they are static configuration

export const contactInfo = {
  phone: '+18323900660',
  whatsapp: '+16627052767',
  whatsappLink: 'https://wa.me/16627052767',
  facebook: 'https://www.facebook.com/profile.php?id=61585726593782',
  referrerWhatsappLink: 'https://wa.me/16627052767?text=Hi%2C%20I%20want%20to%20be%20a%20referrer.',
  supportEmail: 'support@neonhub.com'
};

// Tier definitions - used for UI display (actual tier data comes from /api/referrals/tiers)
export const tierDefinitions = [
  { id: 'starter', name: 'Starter', minReferrals: 0, color: '#94A3B8', commission: 10, benefits: ['Basic referral tracking', '10% commission'] },
  { id: 'bronze', name: 'Bronze', minReferrals: 3, color: '#CD7F32', commission: 15, benefits: ['15% commission', 'Priority support'] },
  { id: 'silver', name: 'Silver', minReferrals: 10, color: '#C0C0C0', commission: 25, benefits: ['25% commission', 'Weekly bonuses'] },
  { id: 'gold', name: 'Gold', minReferrals: 25, color: '#FFD700', commission: 35, benefits: ['35% commission', '2-layer earnings', 'VIP support'] },
  { id: 'platinum', name: 'Platinum', minReferrals: 50, color: '#E5E4E2', commission: 45, benefits: ['45% commission', 'Enhanced 2-layer', 'Custom payouts'] },
  { id: 'diamond', name: 'Diamond', minReferrals: 100, color: '#B9F2FF', commission: 50, benefits: ['50% commission', 'Max 2-layer', 'VIP events', 'Personal manager'] },
];

// Referral page slogans
export const referralSlogans = [
  "Reach Gold tier to unlock 2-layer earnings!",
  "More referrals = higher tier = bigger rewards",
  "Share your code, earn commissions on every deposit"
];

// Legacy exports for backward compatibility
export const mockTiers = tierDefinitions;

export default {
  contactInfo,
  tierDefinitions,
  mockTiers,
  referralSlogans
};
