import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Copy, Share2, Users, Trophy, ChevronRight, Lock, Check, TrendingUp, Clock, DollarSign, User, MessageCircle, Star, Gift, Unlock, Calendar, Info, ChevronDown, X, ArrowDownLeft, ArrowUpRight, Sparkles, Percent } from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { referralSlogans, contactInfo } from '@/data/mockData';
import { showToast } from '@/components/shared/UXComponents';
import { useApp } from '@/context/AppContext';
import { getReferralStats, getReferralList, getIndirectReferralList, getTierLadder } from '@/services/referralsService';

// Helper function to get tier colors (fallback for when color not in backend)
const getTierColor = (tierName) => {
  const colorMap = {
    'starter': '#9CA3AF',
    'bronze': '#CD7F32',
    'silver': '#C0C0C0',
    'gold': '#FFD700',
    'platinum': '#E5E4E2',
    'diamond': '#B9F2FF'
  };
  return colorMap[tierName?.toLowerCase()] || '#9CA3AF';
};

// REMOVED HARDCODED TIERS - Now fetched from backend
// const referralTiers = [...] - DELETED

// Referral Code Card with rotating slogans
function ReferralCodeCard({ referralCode }) {
  const [copied, setCopied] = useState(false);
  const [slogan] = useState(() => referralSlogans[Math.floor(Math.random() * referralSlogans.length)]);

  const copyCode = () => {
    navigator.clipboard.writeText(referralCode || '');
    setCopied(true);
    showToast.success('Copied!', 'Referral code copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const shareCode = () => {
    if (navigator.share) {
      navigator.share({
        title: 'Join Neon Hub',
        text: `Use my referral code ${referralCode} to get bonus rewards! ${slogan}`,
        url: window.location.origin,
      });
    } else {
      copyCode();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl p-5 glow-purple"
      data-testid="referral-code-card"
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-gray-400">Your Referral Code</p>
        <span className="text-xs text-violet-400 italic">&ldquo;{slogan}&rdquo;</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 py-3 px-4 bg-white/5 rounded-xl border border-violet-500/30">
          <span className="text-xl font-bold gradient-primary-text tracking-wider">{referralCode || 'Loading...'}</span>
        </div>
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={copyCode}
          className={`p-3 rounded-xl transition-colors ${
            copied ? 'bg-emerald-500/20' : 'bg-white/5 hover:bg-white/10'
          }`}
          data-testid="copy-code-btn"
        >
          {copied ? (
            <Check className="w-5 h-5 text-emerald-400" />
          ) : (
            <Copy className="w-5 h-5 text-gray-400" />
          )}
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={shareCode}
          className="p-3 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 transition-colors"
          data-testid="share-code-btn"
        >
          <Share2 className="w-5 h-5 text-violet-400" />
        </motion.button>
      </div>
    </motion.div>
  );
}

// High-visibility "Be a Referrer" WhatsApp CTA
function ReferrerCtaCard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 }}
      className="glass-card rounded-2xl p-5 bg-gradient-to-br from-green-500/10 to-emerald-500/10 border border-green-500/30"
      data-testid="referrer-cta-card"
    >
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-green-500/30 to-emerald-500/30 flex items-center justify-center flex-shrink-0 animate-pulse-glow">
          <Star className="w-7 h-7 text-green-400" />
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-bold text-white mb-1">Be a Referrer</h3>
          <p className="text-sm text-green-300 font-medium mb-3">Higher rewards await you!</p>
          <div className="space-y-2 mb-4">
            <p className="text-xs text-gray-300 flex items-center gap-2">
              <Gift className="w-4 h-4 text-green-400" />
              Refer once, earn forever — up to 50%
            </p>
            <p className="text-xs text-gray-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-400" />
              2-layer commissions at Gold tier+
            </p>
            <p className="text-xs text-gray-300 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-green-400" />
              Weekly payouts to your wallet
            </p>
          </div>
          <motion.a
            href={contactInfo.referrerWhatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            whileTap={{ scale: 0.95 }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-white font-bold text-sm hover:shadow-lg hover:shadow-green-500/40 transition-all"
            data-testid="become-referrer-btn"
          >
            <MessageCircle className="w-5 h-5" />
            I want to be a referrer
          </motion.a>
        </div>
      </div>
    </motion.div>
  );
}

// Tier Ladder (Based on Active Referrals)
function TierLadder({ stats, tiers = [] }) {
  const activeReferrals = stats?.active_referrals || 0;
  
  // Show loading state if tiers are not loaded yet
  if (tiers.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="glass-card rounded-2xl p-5"
        data-testid="tier-ladder"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-300">Referrer Tiers</h3>
          <span className="text-xs text-gray-500">Loading...</span>
        </div>
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
        </div>
      </motion.div>
    );
  }
  
  // Normalize tiers to handle both camelCase (old) and snake_case (new backend format)
  const normalizedTiers = tiers.map(tier => ({
    ...tier,
    minReferrals: tier.minReferrals ?? tier.min_referrals ?? 0,
    commission: tier.commission ?? tier.l1_commission_percent ?? tier.pool_percent ?? 0,
    poolPercent: tier.poolPercent ?? tier.pool_percent ?? tier.commission ?? 0,
    color: tier.color || getTierColor(tier.name),
    id: tier.id || tier.name?.toLowerCase()
  }));
  
  const getCurrentTier = () => {
    for (let i = normalizedTiers.length - 1; i >= 0; i--) {
      if (activeReferrals >= normalizedTiers[i].minReferrals) {
        return i;
      }
    }
    return 0;
  };

  const currentTierIndex = getCurrentTier();
  const currentTier = normalizedTiers[currentTierIndex];
  const nextTier = normalizedTiers[currentTierIndex + 1];
  
  const progressToNext = nextTier 
    ? Math.min(100, ((activeReferrals - currentTier.minReferrals) / (nextTier.minReferrals - currentTier.minReferrals)) * 100)
    : 100;

  const referralsNeeded = nextTier ? nextTier.minReferrals - activeReferrals : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
      className="glass-card rounded-2xl p-5"
      data-testid="tier-ladder"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Referrer Tiers</h3>
        <span className="text-xs text-gray-500">{activeReferrals} active referrals</span>
      </div>

      {/* Current Tier Progress */}
      {nextTier && (
        <div className="mb-5 p-3 bg-violet-500/10 rounded-xl border border-violet-500/20">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-400">Progress to {nextTier.name}</span>
            <span className="text-xs font-bold text-violet-400">{Math.round(progressToNext)}%</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden mb-2">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressToNext}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="h-full rounded-full gradient-primary"
            />
          </div>
          <p className="text-xs text-gray-400">
            <span className="text-white font-semibold">{referralsNeeded}</span> more active referrals to{' '}
            <span style={{ color: nextTier.color }}>{nextTier.name}</span>
          </p>
        </div>
      )}

      {/* 2-Layer Notice - ONLY show for non-referrers below Gold tier */}
      {currentTierIndex < 3 && !stats?.is_referrer && (
        <div className="mb-4 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-amber-300">
            Reach <span className="font-bold">Gold tier</span> (25+ active referrals) to unlock 2nd-layer rewards!
          </p>
        </div>
      )}
      
      <div className="space-y-3">
        {normalizedTiers.map((tier, index) => {
          const isLocked = index > currentTierIndex;
          const isCurrent = index === currentTierIndex;
          const isNext = index === currentTierIndex + 1;
          const isCompleted = index < currentTierIndex;

          return (
            <motion.div
              key={tier.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * index }}
              className={`relative flex items-center gap-3 p-3 rounded-xl transition-all ${
                isCurrent
                  ? 'bg-gradient-to-r from-violet-500/20 to-purple-500/20 ring-2 ring-violet-500/50 animate-pulse-glow'
                  : isNext
                  ? 'bg-white/5 ring-1 ring-white/20 ring-dashed'
                  : isLocked
                  ? 'bg-white/[0.02] opacity-50'
                  : 'bg-white/5'
              }`}
              data-testid={`tier-${tier.id}`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  isLocked ? 'bg-white/5' : ''
                }`}
                style={{ backgroundColor: isLocked ? undefined : `${tier.color}20` }}
              >
                {isLocked ? (
                  <Lock className="w-5 h-5 text-gray-500" />
                ) : (
                  <Trophy className="w-5 h-5" style={{ color: tier.color }} />
                )}
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold ${isLocked ? 'text-gray-500' : 'text-white'}`}
                    style={{ color: isLocked ? undefined : tier.color }}
                  >
                    {tier.name}
                  </span>
                  {isCurrent && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-500/30 text-violet-300 text-[10px] font-semibold">
                      CURRENT
                    </span>
                  )}
                  {isNext && (
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-gray-300 text-[10px] font-semibold">
                      NEXT
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  {tier.minReferrals}+ active referrals • <span className="text-emerald-400">{tier.commission}% L1</span>
                  {tier.poolPercent > tier.commission && (
                    <span className="text-violet-400"> • {tier.poolPercent}% pool</span>
                  )}
                </p>
              </div>

              {isCompleted && (
                <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center">
                  <Check className="w-4 h-4 text-white" />
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

// Weekly Net Summary Panel
function WeeklyNetPanel({ stats }) {
  const pending = stats?.pending_rewards || 0;
  const monthlyEarned = stats?.monthly_commission || stats?.total_commission_earned || 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
      className="glass-card rounded-2xl p-5"
      data-testid="weekly-net-panel"
    >
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="w-5 h-5 text-emerald-400" />
        <h3 className="text-sm font-semibold text-gray-300">Commission Summary</h3>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
          <p className="text-xs text-gray-400 mb-1">Monthly Earned</p>
          <p className="text-xl font-bold text-emerald-400">${monthlyEarned.toFixed(2)}</p>
        </div>
        <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">
          <p className="text-xs text-gray-400 mb-1">Locked</p>
          <p className="text-xl font-bold text-amber-400">${pending.toFixed(2)}</p>
        </div>
      </div>

      <div className="p-3 bg-violet-500/10 rounded-xl border border-violet-500/20">
        <p className="text-xs text-gray-400">
          Earn commissions on referral game activity. Commissions are locked for 7 days before unlocking to play credits.
        </p>
      </div>
    </motion.div>
  );
}

// Unlock Timeline / Accordion
function UnlockTimeline({ stats }) {
  const [expanded, setExpanded] = useState(true);
  const tierInfo = stats?.tier_info;
  const activeReferrals = stats?.active_referrals || 0;
  
  // Get current tier commission rate
  const getCurrentCommission = () => {
    if (stats?.custom_commission_rate) return stats.custom_commission_rate;
    if (activeReferrals >= 100) return 50;
    if (activeReferrals >= 50) return 45;
    if (activeReferrals >= 25) return 35;
    if (activeReferrals >= 10) return 25;
    if (activeReferrals >= 3) return 15;
    return 10;
  };
  
  const currentCommission = getCurrentCommission();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="glass-card rounded-2xl overflow-hidden"
      data-testid="unlock-timeline"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full p-5 flex items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <Unlock className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-gray-300">How It Works</h3>
        </div>
        <motion.div
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-5 h-5 text-gray-400" />
        </motion.div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 space-y-3">
              {/* Enhanced Current Tier Card */}
              <div className="p-4 rounded-xl border bg-gradient-to-br from-violet-500/20 via-purple-500/15 to-cyan-500/10 border-violet-500/30 relative overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(139,92,246,0.15),transparent_50%)]" />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-violet-400" />
                      <span className="text-sm font-semibold text-white">Current Tier</span>
                    </div>
                    <span className="text-xl font-bold text-violet-400">{tierInfo?.name || 'Starter'}</span>
                  </div>
                  
                  {/* Commission Rate Display */}
                  <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg mb-3">
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-emerald-400" />
                      <span className="text-sm text-gray-300">Your Commission Rate</span>
                    </div>
                    <span className="text-lg font-bold text-emerald-400">{currentCommission}%</span>
                  </div>
                  
                  {tierInfo?.next_tier && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <TrendingUp className="w-3 h-3 text-cyan-400" />
                      <p>
                        <span className="text-white font-semibold">{tierInfo.next_tier.needed}</span> more referrals to reach{' '}
                        <span className="text-cyan-400 font-semibold">{tierInfo.next_tier.name}</span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3 bg-violet-500/10 rounded-xl text-xs text-gray-400">
                <Info className="w-4 h-4 text-violet-400 inline mr-2" />
                Commissions are earned when your referrals make deposits. Higher tiers unlock better commission rates and 2-layer earnings.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Progress Stats
function ProgressStats({ stats }) {
  const displayStats = [
    { label: 'Active Referees', value: stats?.active_referrals || 0, icon: Users, color: 'text-violet-400', bg: 'from-violet-500/20 to-purple-500/20' },
    { label: 'Total Referrals', value: stats?.total_referrals || 0, icon: TrendingUp, color: 'text-emerald-400', bg: 'from-emerald-500/20 to-green-500/20' },
    { label: 'Locked', value: `$${(stats?.pending_rewards || 0).toFixed(2)}`, icon: Lock, color: 'text-amber-400', bg: 'from-amber-500/20 to-orange-500/20' },
    { label: 'Monthly Earned', value: `$${(stats?.monthly_commission || stats?.total_commission_earned || 0).toFixed(2)}`, icon: DollarSign, color: 'text-cyan-400', bg: 'from-cyan-500/20 to-blue-500/20' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 }}
      className="grid grid-cols-2 gap-3"
      data-testid="progress-stats"
    >
      {displayStats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25 + index * 0.05 }}
            className="glass-card rounded-xl p-4"
          >
            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${stat.bg} flex items-center justify-center mb-2`}>
              <Icon className={`w-4 h-4 ${stat.color}`} />
            </div>
            <p className="text-xs text-gray-400">{stat.label}</p>
            <p className={`text-lg font-bold ${stat.color}`}>{stat.value}</p>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

// Referee List with clickable details - ONLY for referrer role
function RefereeList({ stats, referralList, indirectList }) {
  const totalReferrals = stats?.total_referrals || 0;
  const activeReferrals = stats?.active_referrals || 0;
  const isReferrer = stats?.is_referrer || false;
  const canViewList = referralList?.can_view || false;
  const referrals = referralList?.referrals || [];
  const indirectReferrals = indirectList?.indirect_referrals || [];
  const canViewIndirect = indirectList?.can_view || false;
  
  const hasReferrals = totalReferrals > 0;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="glass-card rounded-2xl p-5"
        data-testid="referee-list"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-300">Your Referrals</h3>
          <span className="text-xs text-violet-400">{totalReferrals} total</span>
        </div>

        {/* Show message if not a referrer */}
        {!isReferrer && (
          <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-4">
            <p className="text-sm text-amber-300">
              <Info className="w-4 h-4 inline mr-2" />
              Detailed referral list is available for users with &quot;Referrer&quot; role.
            </p>
          </div>
        )}

        {hasReferrals ? (
          <div className="space-y-3">
            <div className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">Active Referrals</span>
                <span className="text-xl font-bold text-emerald-400">{activeReferrals}</span>
              </div>
            </div>
            <div className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">Total Referrals</span>
                <span className="text-xl font-bold text-violet-400">{totalReferrals}</span>
              </div>
            </div>
            
            {/* Show detailed list for referrers */}
            {canViewList && referrals.length > 0 && (
              <div className="mt-4 space-y-2">
                <h4 className="text-xs font-medium text-gray-400 mb-2">Direct Referrals</h4>
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {referrals.map((ref, idx) => (
                    <div key={ref.id || idx} className="p-3 bg-white/5 rounded-lg flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-white">{ref.username}</p>
                        <p className="text-xs text-gray-500">
                          Net: ${(ref.net_game_balance || 0).toFixed(2)} | Commission: ${(ref.commission_earned_from || 0).toFixed(2)}
                        </p>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${ref.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-500/20 text-gray-400'}`}>
                        {ref.status || 'active'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Show indirect referrals for Gold+ */}
            {canViewIndirect && indirectReferrals.length > 0 && (
              <div className="mt-4 space-y-2">
                <h4 className="text-xs font-medium text-amber-400 mb-2">
                  <TrendingUp className="w-3 h-3 inline mr-1" />
                  Indirect Referrals (2nd Layer)
                </h4>
                <div className="max-h-32 overflow-y-auto space-y-2">
                  {indirectReferrals.map((ref, idx) => (
                    <div key={ref.id || idx} className="p-2 bg-amber-500/5 rounded-lg flex items-center justify-between">
                      <div>
                        <p className="text-sm text-white">{ref.username}</p>
                        <p className="text-xs text-gray-500">via {ref.referred_by_username}</p>
                      </div>
                      <span className="text-xs text-amber-400">${(ref.commission_earned_from || 0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8">
            <Users className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <p className="text-sm text-gray-400">No referrals yet</p>
            <p className="text-xs text-gray-500 mt-1">Share your referral code to start earning!</p>
          </div>
        )}

        {/* 2-Layer Info - ONLY show for non-referrers */}
        {!isReferrer && (
          <div className="mt-4 pt-4 border-t border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Lock className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs font-medium text-gray-400">2-Layer Earnings</h4>
            </div>
            <p className="text-xs text-gray-500">
              Reach <span className="text-amber-400 font-semibold">Gold tier</span> (25+ active referrals) to unlock earnings from your referrals&apos; referrals!
            </p>
          </div>
        )}
      </motion.div>
    </>
  );
}

// Referrals Page Component
export default function ReferralsPage() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [referralStats, setReferralStats] = useState(null);
  const [referralList, setReferralList] = useState(null);
  const [indirectList, setIndirectList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tiers, setTiers] = useState([]);  // NEW: Dynamic tiers from backend
  const [canViewIndirect, setCanViewIndirect] = useState(false);  // NEW: Role-based gating

  useEffect(() => {
    const loadReferralData = async () => {
      try {
        const [stats, list, indirect, tiersData] = await Promise.all([
          getReferralStats(),
          getReferralList(),
          getIndirectReferralList(),
          getTierLadder()
        ]);
        setReferralStats(stats);
        setReferralList(list);
        setIndirectList(indirect);
        setTiers(tiersData?.tiers || []);
        setCanViewIndirect(stats?.can_view_indirect || false);
      } catch (e) {
        console.warn('Failed to load referral data:', e);
      } finally {
        setLoading(false);
      }
    };
    loadReferralData();
  }, []);

  const referralCode = referralStats?.referral_code || user?.referral_code || '';

  if (loading) {
    return (
      <PageTransition>
        <TopHeader title="Referrals" />
        <main className="max-w-6xl mx-auto px-4 py-4 safe-bottom" data-testid="referrals-page">
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <TopHeader title="Referrals" />
      <main className="max-w-6xl mx-auto px-4 py-4 safe-bottom" data-testid="referrals-page">
        
        {/* Commission Rate Hero - Top of Page */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 relative overflow-hidden rounded-2xl p-6"
          style={{
            background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.2) 0%, rgba(16, 185, 129, 0.15) 50%, rgba(6, 182, 212, 0.2) 100%)',
            border: '1px solid rgba(139, 92, 246, 0.3)'
          }}
          data-testid="commission-hero"
        >
          <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-violet-500/10 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 w-60 h-60 rounded-full bg-emerald-500/10 blur-3xl" />
          
          <div className="relative flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Left: Commission Rate */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/30 to-cyan-500/30 border border-emerald-500/40 flex items-center justify-center">
                <Percent className="w-8 h-8 text-emerald-400" />
              </div>
              <div>
                <p className="text-sm text-gray-400 mb-1">Your Commission Rate</p>
                <div className="flex items-center gap-2">
                  <span className="text-4xl font-bold text-emerald-400">
                    {referralStats?.commission_percent || referralStats?.tier_info?.commission_percent || 10}%
                  </span>
                  {referralStats?.custom_commission_rate && (
                    <span className="text-xs px-2 py-1 bg-violet-500/30 text-violet-300 rounded-full border border-violet-500/40">
                      Custom
                    </span>
                  )}
                </div>
              </div>
            </div>
            
            {/* Center: Tier Info */}
            <div className="flex items-center gap-4 px-6 py-3 bg-white/5 rounded-xl border border-white/10">
              <Trophy className="w-6 h-6 text-amber-400" />
              <div>
                <p className="text-xs text-gray-400">Current Tier</p>
                <p className="text-xl font-bold text-amber-400">{referralStats?.current_tier || 'Starter'}</p>
              </div>
              {referralStats?.tier_info?.next_tier && (
                <div className="pl-4 border-l border-white/10">
                  <p className="text-xs text-gray-400">Next: {referralStats.tier_info.next_tier.name}</p>
                  <p className="text-sm text-cyan-400">
                    {referralStats.tier_info.next_tier.needed} more referrals
                  </p>
                </div>
              )}
            </div>
            
            {/* Right: Quick Stats */}
            <div className="flex gap-3">
              <div className="text-center px-4 py-2 bg-white/5 rounded-xl">
                <p className="text-2xl font-bold text-white">{referralStats?.active_referrals || 0}</p>
                <p className="text-xs text-gray-400">Referrals</p>
              </div>
              <div className="text-center px-4 py-2 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                <p className="text-2xl font-bold text-emerald-400">${(referralStats?.monthly_commission || 0).toFixed(2)}</p>
                <p className="text-xs text-gray-400">This Month</p>
              </div>
            </div>
          </div>
        </motion.div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column */}
          <div className="space-y-5">
            {/* Referral Bonus Highlight - Clickable to navigate to achievements */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={() => navigate('/achievements')}
              className="bg-gradient-to-r from-emerald-600/30 via-cyan-600/30 to-emerald-600/30 border border-emerald-500/50 rounded-2xl p-4 relative overflow-hidden cursor-pointer hover:border-emerald-400 transition-colors"
              data-testid="referral-bonus-card"
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(16,185,129,0.1),transparent_70%)]" />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
                    <Gift className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-lg font-bold text-white">1 Referral = 1 Play Credit</p>
                    <p className="text-sm text-gray-400">Earn credits for every successful referral - unlimited!</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-yellow-400 animate-pulse" />
                    <span className="text-xs text-emerald-400 font-semibold px-2 py-1 bg-emerald-500/20 rounded-full">REPEATABLE</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-emerald-400" />
                </div>
              </div>
            </motion.div>
            
            {/* 1. Commission Summary at Top */}
            <WeeklyNetPanel stats={referralStats} />
            {/* 2. Your Referrers Card second */}
            <ReferralCodeCard referralCode={referralCode} />
            <TierLadder stats={referralStats} tiers={tiers} />
          </div>
          
          {/* Right Column */}
          <div className="space-y-5">
            <ProgressStats stats={referralStats} />
            <RefereeList stats={referralStats} referralList={referralList} indirectList={indirectList} />
            <UnlockTimeline stats={referralStats} />
            {/* 3. Be a Referrer at Bottom */}
            <ReferrerCtaCard />
          </div>
        </div>
      </main>
    </PageTransition>
  );
}
