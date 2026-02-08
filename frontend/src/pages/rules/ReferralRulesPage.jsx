import { motion } from 'framer-motion';
import { ChevronLeft, Users, Gift, DollarSign, Link2, MessageCircle, AlertTriangle, CheckCircle } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

export default function ReferralRulesPage() {
  const navigate = useNavigate();

  const rules = [
    {
      title: 'How Referrals Work',
      icon: Users,
      content: [
        'Share your unique referral code with friends and contacts',
        'When they sign up using your code, they become your referral',
        'You earn commission on their deposits and gaming activity',
        'Commissions are calculated weekly and credited to your wallet',
      ],
    },
    {
      title: 'Earning Commissions',
      icon: DollarSign,
      content: [
        'Commission rates depend on your referrer tier (10% to 50%)',
        'Tiers are based on your number of ACTIVE referrals (not total signups)',
        'An active referral is someone who has made at least one deposit in the past 30 days',
        'Gold tier and above unlock 2-layer commissions (earn from your referrals\' referrals)',
      ],
    },
    {
      title: 'Account Linking Requirement',
      icon: Link2,
      content: [
        'To receive referral rewards, your Messenger and App accounts must be linked',
        'This verification prevents fraud and ensures proper tracking',
        'Link your account in Profile → Chatwoot Link',
        'Once linked, you cannot unlink yourself (contact support if needed)',
      ],
    },
    {
      title: 'Weekly Unlock System',
      icon: Gift,
      content: [
        'Commissions are held in "Pending" status for 7 days',
        'After 7 days, eligible commissions move to "Available" for withdrawal',
        'This protects against chargebacks and fraudulent activity',
        'Check the "Weekly Unlock" panel on the Referrals page for details',
      ],
    },
  ];

  const prohibited = [
    'Creating fake accounts to inflate referral numbers',
    'Using bots or automated systems to generate referrals',
    'Offering cash-back or rebates outside the official program',
    'Spamming or harassing potential referrals',
    'Misrepresenting the platform or making false promises',
  ];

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
            <h1 className="text-lg font-bold">Referral Rules</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-12"
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-green-500/20 flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-emerald-400" />
            </div>
            <h2 className="text-3xl font-bold mb-2">Referral Program Rules</h2>
            <p className="text-gray-400 max-w-md mx-auto">
              Earn lifetime commissions by referring friends to Neon Hub
            </p>
          </motion.div>

          {/* Main Rules */}
          <div className="space-y-6 mb-12">
            {rules.map((rule, index) => {
              const Icon = rule.icon;
              return (
                <motion.div
                  key={rule.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-2xl p-6"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-violet-400" />
                    </div>
                    <h3 className="text-lg font-bold">{rule.title}</h3>
                  </div>
                  <ul className="space-y-2">
                    {rule.content.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                        <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              );
            })}
          </div>

          {/* Prohibited Activities */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="glass-card rounded-2xl p-6 border border-red-500/20 bg-red-500/5 mb-8"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-400" />
              </div>
              <h3 className="text-lg font-bold text-red-400">Prohibited Activities</h3>
            </div>
            <ul className="space-y-2">
              {prohibited.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                  <span className="text-red-400">✕</span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-red-300">
              Violation of these rules will result in account suspension and forfeiture of all pending commissions.
            </p>
          </motion.div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="glass-card rounded-2xl p-6 text-center"
          >
            <h3 className="text-lg font-bold mb-2">Ready to Start Earning?</h3>
            <p className="text-gray-400 text-sm mb-4">
              Join our referral program and earn up to 50% lifetime commissions
            </p>
            <a
              href="https://wa.me/16627052767?text=I%20want%20to%20be%20a%20referrer"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-white font-bold"
            >
              <MessageCircle className="w-5 h-5" />
              I want to be a referrer
            </a>
          </motion.div>

          {/* Related Links */}
          <div className="mt-12 pt-8 border-t border-white/10">
            <h4 className="text-sm font-semibold text-gray-400 mb-4">Related Pages</h4>
            <div className="flex flex-wrap gap-2">
              <Link to="/rules/tiers" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Tier System</Link>
              <Link to="/rules/how-it-works" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">How It Works</Link>
              <Link to="/referrals" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">My Referrals</Link>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
}
