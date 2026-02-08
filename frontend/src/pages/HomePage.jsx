import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { 
  Wallet, Gamepad2, Users, Gift, Bell, ChevronRight, Eye, EyeOff, 
  TrendingUp, Copy, ExternalLink, Sparkles, RefreshCw, Trophy, DollarSign, Percent
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApp } from '@/context/AppContext';
import { isAuthenticated } from '@/services/authService';
import { getWalletBalance } from '@/services/walletService';
import { getReferralStats } from '@/services/referralsService';
import { redeemPromoCode } from '@/services/promoService';
import { contactInfo, tierDefinitions, referralSlogans } from '@/data/mockData';

export default function HomePage() {
  const navigate = useNavigate();
  const { user, wallet, refreshWallet } = useApp();
  const [hideBalance, setHideBalance] = useState(false);
  const [referralStats, setReferralStats] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoResult, setPromoResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefreshWallet = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshWallet();
    } catch (e) {
      console.warn('Failed to refresh wallet:', e);
    }
    setRefreshing(false);
  }, [refreshWallet]);

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/auth/login');
      return;
    }
    
    const loadData = async () => {
      try {
        await refreshWallet();
        const stats = await getReferralStats();
        setReferralStats(stats);
      } catch (e) {
        console.warn('Failed to load data:', e);
      }
      setLoading(false);
    };
    loadData();
    
    // Refresh wallet when page gains focus (e.g., after switching tabs)
    const handleFocus = () => {
      refreshWallet();
    };
    window.addEventListener('focus', handleFocus);
    
    // Auto-refresh every 30 seconds while page is visible
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshWallet();
      }
    }, 30000);
    
    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(intervalId);
    };
  }, [navigate, refreshWallet]);

  const handlePromoRedeem = async () => {
    if (!promoCode.trim()) return;
    setPromoResult(null);
    const result = await redeemPromoCode(promoCode);
    setPromoResult(result);
    if (result.success) {
      await refreshWallet();
      setPromoCode('');
    }
  };

  const copyReferralCode = () => {
    if (referralStats?.referral_code) {
      navigator.clipboard.writeText(referralStats.referral_code);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black flex items-center justify-center">
        <div className="text-white">Loading...</div>
      </div>
    );
  }

  const currentTier = tierDefinitions.find(t => t.id === (referralStats?.current_tier?.toLowerCase() || 'starter'));

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black pb-24" data-testid="home-page">
      {/* Header */}
      <div className="p-4 pt-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-gray-400 text-sm">Welcome back</p>
            <h1 className="text-2xl font-bold text-white">{user?.username || 'User'}</h1>
          </div>
          <button 
            onClick={() => navigate('/inbox')}
            className="relative p-2 rounded-full bg-white/10"
            data-testid="inbox-btn"
          >
            <Bell className="w-6 h-6 text-white" />
          </button>
        </div>

        {/* Balance Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-purple-600 to-blue-600 rounded-2xl p-6 mb-6"
          data-testid="balance-card"
        >
          <div className="flex items-center justify-between mb-4">
            <p className="text-white/70 text-sm">Total Available</p>
            <div className="flex items-center gap-2">
              <button 
                onClick={handleRefreshWallet} 
                disabled={refreshing}
                className="p-1 rounded-full hover:bg-white/10 transition-colors"
                data-testid="refresh-balance-btn"
              >
                <RefreshCw className={`w-4 h-4 text-white/70 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <button onClick={() => setHideBalance(!hideBalance)}>
                {hideBalance ? <EyeOff className="w-5 h-5 text-white/70" /> : <Eye className="w-5 h-5 text-white/70" />}
              </button>
            </div>
          </div>
          <p className="text-4xl font-bold text-white mb-1" data-testid="balance-amount">
            {hideBalance ? '••••••' : `$${((wallet?.balance || 0) + (wallet?.playCredits || 0)).toFixed(2)}`}
          </p>
          
          {/* Balance Breakdown */}
          <div className="flex gap-4 text-sm mb-3">
            <div className="flex items-center gap-1">
              <span className="text-white/60">Cash:</span>
              <span className="text-white font-medium">
                {hideBalance ? '••••' : `$${(wallet?.balance || 0).toFixed(2)}`}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-emerald-300/80">Play Credits:</span>
              <span className="text-emerald-300 font-medium">
                {hideBalance ? '••••' : `$${(wallet?.playCredits || 0).toFixed(2)}`}
              </span>
            </div>
          </div>
          
          {/* Play Credits Note */}
          {(wallet?.playCredits || 0) > 0 && (
            <p className="text-white/50 text-xs mb-3 italic">
              💡 Play credits are for games only and cannot be withdrawn
            </p>
          )}
          
          {wallet?.pending > 0 && (
            <p className="text-white/60 text-sm mb-2">
              ${wallet.pending.toFixed(2)} pending
            </p>
          )}
          <div className="flex gap-2 mt-2">
            <Button 
              onClick={() => navigate('/wallet')} 
              className="flex-1 bg-white/20 hover:bg-white/30"
              data-testid="deposit-btn"
            >
              <Wallet className="w-4 h-4 mr-2" /> Deposit
            </Button>
            <Button 
              onClick={() => navigate('/wallet')} 
              variant="outline"
              className="flex-1 border-white/30 text-white hover:bg-white/10"
              data-testid="withdraw-btn"
            >
              Withdraw
            </Button>
          </div>
        </motion.div>

        {/* Enhanced Referral & Commission Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="relative overflow-hidden rounded-2xl mb-6"
          data-testid="tier-card"
        >
          {/* Hero Section with Slogan */}
          <div 
            className="p-5 relative"
            style={{
              background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.25) 0%, rgba(16, 185, 129, 0.2) 50%, rgba(6, 182, 212, 0.25) 100%)',
              borderBottom: '1px solid rgba(255,255,255,0.1)'
            }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.3),transparent_50%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,rgba(16,185,129,0.2),transparent_50%)]" />
            
            <div className="relative flex items-center justify-between">
              {/* Left: Slogan & CTA */}
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-5 h-5 text-yellow-400 animate-pulse" />
                  <span className="text-xs font-semibold text-yellow-400 uppercase tracking-wider">Referral Program</span>
                </div>
                <h3 className="text-lg md:text-xl font-bold text-white mb-1">
                  Refer Once, Earn Up to <span className="text-emerald-400">50%</span> Lifetime
                </h3>
                <p className="text-sm text-gray-400">
                  Share your code & earn commission on every game load forever
                </p>
              </div>
              
              {/* Right: Commission Badge */}
              <div className="flex flex-col items-center ml-4">
                <div 
                  className="w-20 h-20 rounded-2xl flex flex-col items-center justify-center shadow-xl"
                  style={{ 
                    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(6, 182, 212, 0.3))',
                    border: '2px solid rgba(16, 185, 129, 0.5)'
                  }}
                >
                  <span className="text-3xl font-bold text-emerald-400">
                    {referralStats?.commission_percent || referralStats?.tier_info?.commission_percent || 10}%
                  </span>
                  <span className="text-[10px] text-gray-300 uppercase">Commission</span>
                </div>
                {referralStats?.custom_commission_rate && (
                  <span className="text-[10px] text-violet-400 mt-1 px-2 py-0.5 bg-violet-500/20 rounded-full">Custom Rate</span>
                )}
              </div>
            </div>
          </div>
          
          {/* Bottom Section: Tier Info & Stats */}
          <div 
            className="p-4"
            style={{
              background: 'linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.5) 100%)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderTop: 'none',
              borderRadius: '0 0 1rem 1rem'
            }}
          >
            <div className="flex items-center justify-between mb-3">
              {/* Tier Badge */}
              <div className="flex items-center gap-2">
                <div 
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ 
                    background: `linear-gradient(135deg, ${currentTier?.color || '#FFD700'}40, ${currentTier?.color || '#FFD700'}20)`,
                    border: `1px solid ${currentTier?.color || '#FFD700'}60`
                  }}
                >
                  <Trophy className="w-5 h-5" style={{ color: currentTier?.color || '#FFD700' }} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 uppercase">Your Tier</p>
                  <p className="text-base font-bold" style={{ color: currentTier?.color || '#FFD700' }}>
                    {referralStats?.current_tier || 'Starter'}
                  </p>
                </div>
              </div>
              
              {/* Next Tier Progress */}
              {referralStats?.tier_info?.next_tier ? (
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] text-gray-500">Next: {referralStats.tier_info.next_tier.name}</p>
                    <p className="text-sm text-cyan-400 font-semibold">
                      {referralStats.tier_info.next_tier.needed} more to go
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-full border-2 border-cyan-500/50 flex items-center justify-center bg-cyan-500/10">
                    <span className="text-sm font-bold text-cyan-400">
                      {referralStats.tier_info.next_tier.commission_percent}%
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-3 py-1 bg-emerald-500/20 rounded-full border border-emerald-500/40">
                  <span className="text-xs text-emerald-400 font-semibold">Max Tier Reached!</span>
                </div>
              )}
            </div>
            
            {/* Progress Bar */}
            {referralStats?.tier_info?.next_tier && (
              <div className="mb-3">
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ 
                      width: `${Math.min(100, ((referralStats.active_referrals || 0) / ((referralStats.active_referrals || 0) + referralStats.tier_info.next_tier.needed)) * 100)}%` 
                    }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 via-emerald-500 to-cyan-500"
                  />
                </div>
              </div>
            )}
            
            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white/5 rounded-lg p-2 text-center border border-white/5">
                <p className="text-base font-bold text-white">{referralStats?.active_referrals || 0}</p>
                <p className="text-[9px] text-gray-500 uppercase">Referrals</p>
              </div>
              <div className="bg-emerald-500/10 rounded-lg p-2 text-center border border-emerald-500/20">
                <p className="text-base font-bold text-emerald-400">${(referralStats?.monthly_commission || 0).toFixed(2)}</p>
                <p className="text-[9px] text-gray-500 uppercase">This Month</p>
              </div>
              <div className="bg-amber-500/10 rounded-lg p-2 text-center border border-amber-500/20">
                <p className="text-base font-bold text-amber-400">${(referralStats?.locked_balance || 0).toFixed(2)}</p>
                <p className="text-[9px] text-gray-500 uppercase">Locked</p>
              </div>
            </div>
            
            {/* CTA Button */}
            <button 
              onClick={() => navigate('/referrals')}
              className="w-full mt-3 py-2.5 rounded-xl bg-gradient-to-r from-violet-600/80 to-emerald-600/80 hover:from-violet-600 hover:to-emerald-600 transition-all flex items-center justify-center gap-2 text-white text-sm font-semibold"
            >
              <Users className="w-4 h-4" />
              Start Earning Commissions
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </motion.div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <QuickAction icon={Gamepad2} label="Games" onClick={() => navigate('/games')} testId="games-action" />
          <QuickAction icon={Users} label="Referrals" onClick={() => navigate('/referrals')} testId="referrals-action" />
          <QuickAction icon={Gift} label="Achievements" onClick={() => navigate('/achievements')} testId="achievements-action" />
          <QuickAction icon={Wallet} label="Wallet" onClick={() => navigate('/wallet')} testId="wallet-action" />
        </div>

        {/* Promo Code Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white/5 border border-white/10 rounded-2xl p-5 mb-6"
          data-testid="promo-card"
        >
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-5 h-5 text-yellow-400" />
            <p className="text-white font-semibold">Promo Code</p>
          </div>
          <div className="flex gap-2">
            <Input 
              placeholder="Enter code"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              className="bg-white/10 border-white/20 text-white"
              data-testid="promo-input"
            />
            <Button onClick={handlePromoRedeem} data-testid="promo-submit">
              Apply
            </Button>
          </div>
          {promoResult && (
            <p className={`text-sm mt-2 ${promoResult.success ? 'text-green-400' : 'text-red-400'}`}>
              {promoResult.message}
            </p>
          )}
        </motion.div>

        {/* Referral Card */}
        {referralStats?.referral_code && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-gradient-to-br from-emerald-600/20 to-teal-600/20 border border-emerald-500/30 rounded-2xl p-5 mb-6"
            data-testid="referral-card"
          >
            <p className="text-white font-semibold mb-2">Your Referral Code</p>
            <div className="flex items-center gap-2">
              <code className="bg-black/30 px-4 py-2 rounded-lg text-emerald-400 font-mono flex-1">
                {referralStats.referral_code}
              </code>
              <Button variant="ghost" size="sm" onClick={copyReferralCode}>
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-gray-400 mt-2">
              {referralStats.active_referrals} active referrals • {referralSlogans[0]}
            </p>
          </motion.div>
        )}

        {/* Support Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white/5 border border-white/10 rounded-2xl p-5"
          data-testid="support-card"
        >
          <p className="text-white font-semibold mb-3">Need Help?</p>
          <div className="space-y-2">
            <a 
              href={contactInfo.whatsappLink} 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 bg-green-500/10 rounded-lg hover:bg-green-500/20"
            >
              <span className="text-white">WhatsApp Support</span>
              <ExternalLink className="w-4 h-4 text-green-400" />
            </a>
            <a 
              href={contactInfo.referrerWhatsapp}
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 bg-purple-500/10 rounded-lg hover:bg-purple-500/20"
              data-testid="be-referrer-btn"
            >
              <span className="text-white">Be a Referrer</span>
              <ExternalLink className="w-4 h-4 text-purple-400" />
            </a>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function QuickAction({ icon: Icon, label, onClick, testId }) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col items-center gap-2 hover:bg-white/10 transition-colors"
      data-testid={testId}
    >
      <Icon className="w-6 h-6 text-white" />
      <span className="text-sm text-white">{label}</span>
    </motion.button>
  );
}
