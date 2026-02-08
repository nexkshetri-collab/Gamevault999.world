import { motion } from 'framer-motion';
import { ChevronLeft, Gamepad2, DollarSign, Users, Trophy, Wallet, Shield, HelpCircle } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

const sections = [
  {
    icon: Gamepad2,
    title: 'Getting Started',
    items: [
      'Create an account with email or sign in via Messenger',
      'Complete your profile and link your Messenger account',
      'Browse available games and choose your favorite',
      'Load credits to start playing',
    ],
  },
  {
    icon: Wallet,
    title: 'Deposits & Withdrawals',
    items: [
      'Select your preferred payment method (CashApp, PayPal, Crypto, etc.)',
      'Follow the instructions to complete your deposit',
      'Upload proof of payment for verification',
      'Withdrawals are processed within 5-30 minutes',
    ],
  },
  {
    icon: Users,
    title: 'Referral Program',
    items: [
      'Share your unique referral code with friends',
      'Earn lifetime commissions on your referrals\' activity',
      'Unlock higher commission rates by reaching new tiers',
      'Track your earnings in real-time on the Referrals page',
    ],
  },
  {
    icon: Trophy,
    title: 'Tiers & Rewards',
    items: [
      'Progress through 6 tiers: Starter → Diamond',
      'Tiers are based on your number of active referrals',
      'Higher tiers unlock better commission rates (up to 50%)',
      'Gold tier and above unlock 2-layer referral rewards',
    ],
  },
];

export default function HowItWorksPage() {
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
            <h1 className="text-lg font-bold">How It Works</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-12"
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-500/20 flex items-center justify-center mx-auto mb-4">
              <HelpCircle className="w-8 h-8 text-violet-400" />
            </div>
            <h2 className="text-3xl font-bold mb-2">Welcome to Neon Hub</h2>
            <p className="text-gray-400 max-w-md mx-auto">
              Your premium destination for online gaming and referral rewards
            </p>
          </motion.div>

          {/* Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {sections.map((section, index) => {
              const Icon = section.icon;
              return (
                <motion.div
                  key={section.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-2xl p-6"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-violet-400" />
                    </div>
                    <h3 className="text-lg font-bold">{section.title}</h3>
                  </div>
                  <ul className="space-y-3">
                    {section.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                        <span className="w-5 h-5 rounded-full bg-violet-500/20 text-violet-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              );
            })}
          </div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-12 text-center"
          >
            <p className="text-gray-400 mb-4">Ready to get started?</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/auth/signup"
                className="px-6 py-3 rounded-xl gradient-primary text-white font-bold"
              >
                Create Account
              </Link>
              <Link
                to="/rules/referrals"
                className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
              >
                Learn About Referrals
              </Link>
            </div>
          </motion.div>

          {/* Related Links */}
          <div className="mt-12 pt-8 border-t border-white/10">
            <h4 className="text-sm font-semibold text-gray-400 mb-4">Related Pages</h4>
            <div className="flex flex-wrap gap-2">
              <Link to="/rules/referrals" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Referral Rules</Link>
              <Link to="/rules/tiers" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Tier System</Link>
              <Link to="/rules/bonuses" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Bonuses</Link>
              <Link to="/rules/payments" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Payments</Link>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
}
