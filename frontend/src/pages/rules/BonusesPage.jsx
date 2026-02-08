import { motion } from 'framer-motion';
import { ChevronLeft, Gift, Tag, Percent, Clock, CheckCircle, Info } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

const bonusTypes = [
  {
    title: 'Welcome Bonus',
    icon: Gift,
    color: 'from-emerald-500/20 to-green-500/20',
    iconColor: 'text-emerald-400',
    description: 'Get bonus credits on your first deposit',
    details: [
      'Up to 200% match on first deposit',
      'Minimum deposit: $25',
      'Maximum bonus: $500',
      'Wagering requirement: 3x bonus amount',
    ],
  },
  {
    title: 'Referral Bonus',
    icon: Tag,
    color: 'from-violet-500/20 to-purple-500/20',
    iconColor: 'text-violet-400',
    description: 'Earn when your referrals deposit',
    details: [
      'Lifetime commissions on all referral activity',
      'Commission rates from 10% to 50% based on tier',
      '2-layer earnings available at Gold tier+',
      'No cap on referral earnings',
    ],
  },
  {
    title: 'Weekly Reload',
    icon: Percent,
    color: 'from-amber-500/20 to-orange-500/20',
    iconColor: 'text-amber-400',
    description: 'Bonus on deposits every week',
    details: [
      'Up to 50% reload bonus weekly',
      'Available every Monday',
      'Minimum deposit: $50',
      'Maximum bonus: $200',
    ],
  },
  {
    title: 'Loyalty Rewards',
    icon: Clock,
    color: 'from-cyan-500/20 to-blue-500/20',
    iconColor: 'text-cyan-400',
    description: 'Rewards for consistent play',
    details: [
      'Monthly cashback up to 10%',
      'Birthday bonus (free credits)',
      'Anniversary rewards',
      'VIP-exclusive promotions',
    ],
  },
];

const promoRules = [
  'Only one bonus can be active at a time',
  'Bonuses cannot be combined unless specified',
  'Promo codes must be entered before depositing',
  'All bonuses expire after 30 days if not used',
  'Fraudulent activity will result in bonus forfeiture',
];

export default function BonusesPage() {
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
            <h1 className="text-lg font-bold">Bonuses & Promotions</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-12"
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-500/20 to-rose-500/20 flex items-center justify-center mx-auto mb-4">
              <Gift className="w-8 h-8 text-pink-400" />
            </div>
            <h2 className="text-3xl font-bold mb-2">Bonuses & Promotions</h2>
            <p className="text-gray-400 max-w-md mx-auto">
              Maximize your winnings with our generous bonus programs
            </p>
          </motion.div>

          {/* Bonus Types */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {bonusTypes.map((bonus, index) => {
              const Icon = bonus.icon;
              return (
                <motion.div
                  key={bonus.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-2xl p-6"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${bonus.color} flex items-center justify-center`}>
                      <Icon className={`w-6 h-6 ${bonus.iconColor}`} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold">{bonus.title}</h3>
                      <p className="text-xs text-gray-400">{bonus.description}</p>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {bonus.details.map((detail, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                        <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                        {detail}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              );
            })}
          </div>

          {/* How to Use Promo Codes */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="glass-card rounded-2xl p-6 mb-8"
          >
            <h3 className="text-lg font-bold mb-4">How to Use Promo Codes</h3>
            <ol className="space-y-3">
              <li className="flex items-start gap-3 text-sm text-gray-400">
                <span className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                Go to the Home page and find the "Promo Code" section
              </li>
              <li className="flex items-start gap-3 text-sm text-gray-400">
                <span className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                Enter your promo code and click "Apply"
              </li>
              <li className="flex items-start gap-3 text-sm text-gray-400">
                <span className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                Make a qualifying deposit to activate the bonus
              </li>
              <li className="flex items-start gap-3 text-sm text-gray-400">
                <span className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                Bonus credits will be added automatically
              </li>
            </ol>
          </motion.div>

          {/* Rules */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-8"
          >
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="font-semibold text-amber-400 mb-2">Important Rules</h4>
                <ul className="space-y-1">
                  {promoRules.map((rule, i) => (
                    <li key={i} className="text-xs text-gray-400">• {rule}</li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="text-center"
          >
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl gradient-primary text-white font-bold"
            >
              View Current Promotions
            </Link>
          </motion.div>

          {/* Related Links */}
          <div className="mt-12 pt-8 border-t border-white/10">
            <h4 className="text-sm font-semibold text-gray-400 mb-4">Related Pages</h4>
            <div className="flex flex-wrap gap-2">
              <Link to="/rules/referrals" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Referral Rules</Link>
              <Link to="/rules/tiers" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Tier System</Link>
              <Link to="/wallet" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Make Deposit</Link>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
}
