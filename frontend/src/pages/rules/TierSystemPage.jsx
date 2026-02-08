import { motion } from 'framer-motion';
import { ChevronLeft, Trophy, Lock, Check, Star, Crown, Gem } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

// Tier data - ACTIVE REFERRALS based (NOT points)
const tiers = [
  { 
    id: 'starter', 
    name: 'Starter', 
    minReferrals: 0, 
    commission: 10, 
    secondLayer: 0,
    color: '#9CA3AF', 
    icon: Star,
    benefits: ['10% commission on direct referrals', 'Basic dashboard access', 'Standard support'] 
  },
  { 
    id: 'bronze', 
    name: 'Bronze', 
    minReferrals: 3, 
    commission: 15, 
    secondLayer: 0,
    color: '#CD7F32', 
    icon: Trophy,
    benefits: ['15% commission on direct referrals', 'Priority support', 'Weekly activity reports'] 
  },
  { 
    id: 'silver', 
    name: 'Silver', 
    minReferrals: 10, 
    commission: 25, 
    secondLayer: 0,
    color: '#C0C0C0', 
    icon: Trophy,
    benefits: ['25% commission on direct referrals', 'Weekly bonus rewards', 'Exclusive promotions'] 
  },
  { 
    id: 'gold', 
    name: 'Gold', 
    minReferrals: 25, 
    commission: 35, 
    secondLayer: 5,
    color: '#FFD700', 
    icon: Crown,
    benefits: ['35% commission on direct referrals', '5% on 2nd layer referrals', 'VIP support', 'Early access to features'] 
  },
  { 
    id: 'platinum', 
    name: 'Platinum', 
    minReferrals: 50, 
    commission: 45, 
    secondLayer: 10,
    color: '#E5E4E2', 
    icon: Crown,
    benefits: ['45% commission on direct referrals', '10% on 2nd layer referrals', 'Dedicated account manager', 'Custom payout schedule'] 
  },
  { 
    id: 'diamond', 
    name: 'Diamond', 
    minReferrals: 100, 
    commission: 50, 
    secondLayer: 15,
    color: '#B9F2FF', 
    icon: Gem,
    benefits: ['50% commission on direct referrals', '15% on 2nd layer referrals', 'Personal concierge', 'VIP events access', 'Custom limits'] 
  },
];

export default function TierSystemPage() {
  const navigate = useNavigate();

  return (
    <PageTransition>
      <div className="min-h-screen bg-[#0a0a0f] text-white">
        {/* Header */}
        <header className="sticky top-0 z-30 glass border-b border-white/5">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold">Tier System</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-8"
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-yellow-500/20 flex items-center justify-center mx-auto mb-4">
              <Trophy className="w-8 h-8 text-amber-400" />
            </div>
            <h2 className="text-3xl font-bold mb-2">Referrer Tier System</h2>
            <p className="text-gray-400 max-w-md mx-auto">
              Progress through tiers based on your <strong className="text-white">active referrals</strong> to unlock higher commission rates
            </p>
          </motion.div>

          {/* Important Notice */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20 mb-8"
          >
            <p className="text-sm text-violet-300">
              <strong>Active Referral Definition:</strong> A referral who has made at least one deposit in the past 30 days. 
              Only active referrals count towards your tier progression.
            </p>
          </motion.div>

          {/* Tiers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {tiers.map((tier, index) => {
              const Icon = tier.icon;
              return (
                <motion.div
                  key={tier.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-2xl p-5 relative overflow-hidden"
                >
                  {/* Glow effect for higher tiers */}
                  {index >= 3 && (
                    <div 
                      className="absolute inset-0 opacity-10"
                      style={{ background: `radial-gradient(circle at top right, ${tier.color}, transparent 70%)` }}
                    />
                  )}

                  <div className="relative">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-12 h-12 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: `${tier.color}20` }}
                        >
                          <Icon className="w-6 h-6" style={{ color: tier.color }} />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold" style={{ color: tier.color }}>{tier.name}</h3>
                          <p className="text-xs text-gray-400">
                            {tier.minReferrals === 0 ? 'Starting tier' : `${tier.minReferrals.toLocaleString()}+ active referrals`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-bold text-emerald-400">{tier.commission}%</p>
                        <p className="text-xs text-gray-500">commission</p>
                      </div>
                    </div>

                    {/* 2nd Layer Badge */}
                    {tier.secondLayer > 0 && (
                      <div className="mb-4 px-3 py-1.5 bg-cyan-500/20 rounded-lg inline-flex items-center gap-2">
                        <span className="text-xs font-semibold text-cyan-400">
                          +{tier.secondLayer}% on 2nd layer referrals
                        </span>
                      </div>
                    )}

                    {/* Benefits */}
                    <ul className="space-y-2">
                      {tier.benefits.map((benefit, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                          <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* 2-Layer Explanation */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="glass-card rounded-2xl p-6 mb-8"
          >
            <h3 className="text-lg font-bold mb-3">What is 2-Layer Referral?</h3>
            <p className="text-sm text-gray-400 mb-4">
              Starting at Gold tier, you earn commissions not just from your direct referrals, but also from the people 
              <strong className="text-white"> they</strong> refer. This creates a powerful passive income stream.
            </p>
            <div className="p-4 bg-white/5 rounded-xl">
              <p className="text-xs text-gray-400 mb-2">Example (Gold tier):</p>
              <ul className="space-y-1 text-sm">
                <li className="text-white">You → Refer Friend A → <span className="text-emerald-400">35% commission</span></li>
                <li className="text-white">Friend A → Refers Friend B → <span className="text-cyan-400">You get 5% too!</span></li>
              </ul>
            </div>
          </motion.div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="text-center"
          >
            <Link
              to="/referrals"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl gradient-primary text-white font-bold"
            >
              View My Tier Progress
            </Link>
          </motion.div>

          {/* Related Links */}
          <div className="mt-12 pt-8 border-t border-white/10">
            <h4 className="text-sm font-semibold text-gray-400 mb-4">Related Pages</h4>
            <div className="flex flex-wrap gap-2">
              <Link to="/rules/referrals" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Referral Rules</Link>
              <Link to="/rules/bonuses" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Bonuses</Link>
              <Link to="/rules/how-it-works" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">How It Works</Link>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
}
