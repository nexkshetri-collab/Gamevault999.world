import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Flame, ChevronDown, ArrowDownLeft, ArrowUpRight, Info, Sparkles, User, Eye, EyeOff, Wallet, UserPlus, ExternalLink, Copy, CheckCircle } from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { showToast } from '@/components/shared/UXComponents';
import { Input } from '@/components/ui/input';
import { getAvailableGames, createGameAccount, getGameBalance, loadCredits, redeemCredits, getAllGameAccounts } from '@/services/gamesService';
import { useApp } from '@/context/AppContext';

// Game cover images based on game id
const gameCovers = {
  juwa: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=800&h=450&fit=crop',
  gamer_room: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=800&h=450&fit=crop',
  lasvegassweeps: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=800&h=450&fit=crop',
  game_vault: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=800&h=450&fit=crop',
  orionstars: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=800&h=450&fit=crop',
  cash_machine: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=800&h=450&fit=crop',
  yolo: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=800&h=450&fit=crop',
  juwa2: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=800&h=450&fit=crop',
  vegas_roll: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=800&h=450&fit=crop',
  milkyway: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=800&h=450&fit=crop',
  firekirin: 'https://images.unsplash.com/photo-1534423861386-85a16f5d13fd?w=800&h=450&fit=crop',
};

// Game Card with Expandable Drawer
function GameCard({ game, isExpanded, onToggle, userAccounts, onRefresh, userHasUsedFirstBonus }) {
  const { wallet, refreshWallet } = useApp();
  const [loadAmount, setLoadAmount] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bonusPreview, setBonusPreview] = useState(null);

  // Get account for this specific game
  const gameAccount = userAccounts?.find(acc => acc.game_id === game.id);
  const hasAccount = !!gameAccount;

  // Check if user has used first-time bonus (USER-LEVEL, not game-level)
  const isFirstTime = !userHasUsedFirstBonus;
  // FIXED: Default regular_bonus should be 20% to match backend (games/service.py:266)
  const currentBonus = isFirstTime ? (game.first_time_bonus || 100) : (game.regular_bonus || 20);

  // Calculate bonus preview when amount changes
  useEffect(() => {
    const amount = parseFloat(loadAmount);
    if (amount > 0) {
      const bonusAmount = amount * (currentBonus / 100);
      setBonusPreview({
        bonus_percent: currentBonus,
        bonus_amount: bonusAmount,
        total: amount + bonusAmount,
        bonus_type: isFirstTime ? 'first_time' : 'regular'
      });
    } else {
      setBonusPreview(null);
    }
  }, [loadAmount, currentBonus, isFirstTime]);

  const handleLoad = async () => {
    const amount = parseFloat(loadAmount);
    if (!amount || amount <= 0) {
      showToast.error('Invalid Amount', 'Amount must be greater than 0');
      return;
    }
    if (amount > (wallet?.balance || 0)) {
      showToast.error('Insufficient Balance', `Available: $${(wallet?.balance || 0).toFixed(2)}, Requested: $${amount.toFixed(2)}`);
      return;
    }

    setLoading(true);
    try {
      const result = await loadCredits(amount, game.id);
      if (result.success) {
        const bonusMsg = (result.bonus_amount ?? 0) > 0 ? ` (+$${(result.bonus_amount ?? 0).toFixed(2)} bonus!)` : '';
        showToast.success('Load Successful!', `$${amount} loaded${bonusMsg}`);
        setLoadAmount('');
        setBonusPreview(null);
        await refreshWallet();
        onRefresh?.();
      } else {
        showToast.error('Load Failed', result.error || 'Please try again');
      }
    } catch (e) {
      const userMsg = e.userMessage || e.message;
      const detail = e.status ? `[${e.status}] ${e.message}` : e.message;
      showToast.error('Load Failed', `${userMsg}${detail !== userMsg ? ` (${detail})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRedeem = async () => {
    // Backend only supports FULL redemption - verify user intent
    const balance = gameAccount?.balance || 0;
    if (balance <= 0) {
      showToast.error('No Balance', 'Game balance is zero');
      return;
    }

    // Check minimum 3x multiplier requirement
    const lastLoad = gameAccount?.last_load_amount || 0;
    if (lastLoad > 0 && balance < (lastLoad * 3)) {
      showToast.warning(
        'Minimum Not Met',
        `You need at least $${((lastLoad || 0) * 3).toFixed(2)} (3x your last load) to redeem. Current: $${(balance || 0).toFixed(2)}`
      );
      return;
    }

    setLoading(true);
    try {
      // Backend redeems entire balance (no amount param)
      const result = await redeemCredits(null, game.id);
      if (result.success) {
        const msg = (result.voided_amount ?? 0) > 0
          ? `$${(result.redeemed_amount ?? 0).toFixed(2)} redeemed! $${(result.voided_amount ?? 0).toFixed(2)} voided (over 10x cap)`
          : `$${(result.redeemed_amount ?? 0).toFixed(2)} redeemed to wallet!`;
        showToast.success('Full Redeem Successful!', msg);
        await refreshWallet();
        onRefresh?.();
      } else {
        showToast.error('Redeem Failed', result.error || 'Please try again');
      }
    } catch (e) {
      const userMsg = e.userMessage || e.message;
      const detail = e.status ? `[${e.status}] ${e.message}` : e.message;
      showToast.error('Redeem Failed', `${userMsg}${detail !== userMsg ? ` (${detail})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    setLoading(true);
    try {
      const result = await createGameAccount(game.id);
      if (result.success) {
        showToast.success('Account Created!', `Username: ${result.username}, Password: ${result.password}`);
        onRefresh?.();
      } else {
        showToast.error('Failed', result.error || 'Could not create account');
      }
    } catch (e) {
      showToast.error('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckBalance = async () => {
    setLoading(true);
    try {
      const result = await getGameBalance(game.id);
      if (result.has_account) {
        showToast.success('Balance Updated', `Current balance: $${(result.balance || 0).toLocaleString()}`);
        onRefresh?.();
      } else {
        showToast.warning('No Account', 'Please create an account first');
      }
    } catch (e) {
      showToast.error('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    showToast.success('Copied!', `${label} copied to clipboard`);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass-card rounded-2xl overflow-hidden transition-all ${
        isExpanded ? 'ring-2 ring-violet-500 glow-purple' : ''
      }`}
      data-testid={`game-card-${game.id}`}
    >
      {/* Card Header - Always visible */}
      <button onClick={onToggle} className="w-full text-left tap-scale">
        {/* 16:9 Cover Image */}
        <div className="relative aspect-video">
          <img src={gameCovers[game.id] || game.cover || 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=800&h=450&fit=crop'} alt={game.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

          {/* Bonus Badge - Top Left */}
          <div className="absolute top-3 left-3 flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 text-white text-xs font-bold">
            <Sparkles className="w-3 h-3" />
            {isFirstTime ? `${game.first_time_bonus || 100}% 1st Bonus` : `${game.regular_bonus || 20}% Bonus`}
          </div>

          {/* Account Status Badge */}
          {hasAccount && (
            <div className="absolute top-3 right-12 px-2 py-1 rounded-lg text-xs font-bold bg-emerald-500/90 text-white">
              Active
            </div>
          )}

          {/* Category Badge */}
          <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-violet-500/90 text-white text-xs font-bold">
            {game.category}
          </div>

          {/* Game Name Overlay */}
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">{game.name}</h3>
              <span className="text-xs text-gray-300">{game.category}</span>
            </div>
            <motion.div
              animate={{ rotate: isExpanded ? 180 : 0 }}
              className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center"
            >
              <ChevronDown className="w-5 h-5 text-white" />
            </motion.div>
          </div>
        </div>
      </button>

      {/* Expandable Drawer */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="p-4 space-y-4 border-t border-white/10">
              {/* Account Actions - Only show Create Account if no account exists */}
              <div className="grid grid-cols-2 gap-2">
                {!hasAccount && (
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={handleCreateAccount}
                    disabled={loading}
                    className="py-2.5 rounded-xl bg-gradient-to-r from-violet-500/20 to-purple-500/20 text-violet-400 font-medium flex items-center justify-center gap-2 text-sm hover:from-violet-500/30 hover:to-purple-500/30 transition-colors disabled:opacity-50"
                    data-testid={`create-account-${game.id}`}
                  >
                    <UserPlus className="w-4 h-4" />
                    Create Account
                  </motion.button>
                )}
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={handleCheckBalance}
                  disabled={loading}
                  className={`py-2.5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-400 font-medium flex items-center justify-center gap-2 text-sm hover:from-cyan-500/30 hover:to-blue-500/30 transition-colors disabled:opacity-50 ${!hasAccount ? '' : 'col-span-2'}`}
                  data-testid={`check-balance-${game.id}`}
                >
                  <Wallet className="w-4 h-4" />
                  Check Balance
                </motion.button>
              </div>

              {/* Game Account Section */}
              {hasAccount && (
                <div className="p-3 bg-white/5 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-400 font-medium">Your Game Credentials</span>
                    <button
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-xs text-violet-400 flex items-center gap-1 hover:text-violet-300"
                    >
                      {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                      <div>
                        <p className="text-[10px] text-gray-500">Username</p>
                        <p className="text-xs text-white font-medium">{gameAccount.username || gameAccount.account_id}</p>
                      </div>
                      <button onClick={() => copyToClipboard(gameAccount.username || gameAccount.account_id, 'Username')} className="p-1.5 rounded bg-white/5 hover:bg-white/10">
                        <Copy className="w-3 h-3 text-gray-400" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                      <div>
                        <p className="text-[10px] text-gray-500">Password</p>
                        <p className="text-xs text-white font-medium">
                          {showPassword
                            ? (gameAccount.password || <span className="text-gray-500 italic">Not available</span>)
                            : '••••••••'}
                        </p>
                      </div>
                      <button
                        onClick={() => copyToClipboard(gameAccount.password || '', 'Password')}
                        className="p-1.5 rounded bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!gameAccount.password}
                      >
                        <Copy className="w-3 h-3 text-gray-400" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <span className="text-xs text-gray-400">Game Balance</span>
                    <span className="text-sm font-bold text-emerald-400">${(gameAccount.balance || 0).toLocaleString()}</span>
                  </div>
                </div>
              )}

              {/* Amount Input */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-400">Amount</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                  <Input
                    type="number"
                    value={loadAmount}
                    onChange={(e) => setLoadAmount(e.target.value)}
                    placeholder="0.00"
                    className="pl-7 bg-white/5 border-white/10 text-white"
                    data-testid={`load-amount-${game.id}`}
                  />
                </div>
              </div>

              {/* Bonus Preview - Shows calculation */}
              {bonusPreview && bonusPreview.bonus_amount > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 rounded-xl border border-emerald-500/30"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      <span className="text-sm text-gray-300">
                        {bonusPreview.bonus_type === 'first_time' ? '🎁 First Deposit Bonus!' : 'Regular Bonus'}
                      </span>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                      {bonusPreview.bonus_percent}%
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-gray-400">
                      ${parseFloat(loadAmount || 0).toFixed(2)} + <span className="text-emerald-400">${(bonusPreview?.bonus_amount ?? 0).toFixed(2)}</span>
                    </span>
                    <span className="font-bold text-white">
                      = ${(bonusPreview?.total ?? 0).toFixed(2)} credits
                    </span>
                  </div>
                </motion.div>
              )}

              {/* Min/Max Info */}
              <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Info className="w-4 h-4" />
                  <span>Min: ${game.min_load } | Max: ${(game.max_load).toLocaleString()}</span>
                </div>
                  <span className="text-xs text-cyan-400">
                  {game.min_multiplier}x - {game.max_multiplier}x
                </span>
              </div>

              {/* Redemption Info */}
              {hasAccount && gameAccount?.balance > 0 && (
                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-400">Ready to Redeem</span>
                    <span className="text-lg font-bold text-amber-400">${(gameAccount.balance || 0).toFixed(2)}</span>
                  </div>
                  <p className="text-xs text-gray-400">
                    <Info className="w-3 h-3 inline mr-1" />
                    Full balance redemption only. Min 3x, max 10x (excess voided).
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3">
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={handleLoad}
                  disabled={loading}
                  className="py-3 rounded-xl bg-gradient-to-r from-emerald-500/20 to-green-500/20 text-emerald-400 font-semibold flex items-center justify-center gap-2 hover:from-emerald-500/30 hover:to-green-500/30 transition-colors disabled:opacity-50"
                  data-testid={`load-btn-${game.id}`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  Load
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={handleRedeem}
                  disabled={loading || !gameAccount?.balance || gameAccount.balance <= 0}
                  className="py-3 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-400 font-semibold flex items-center justify-center gap-2 hover:from-amber-500/30 hover:to-orange-500/30 transition-colors disabled:opacity-50"
                  data-testid={`redeem-btn-${game.id}`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Redeem All
                </motion.button>
              </div>

              {/* Play Now Button -> Download Now with Landing Page */}
              <motion.a
                href="/landing"
                whileTap={{ scale: 0.96 }}
                className="w-full py-3 rounded-xl gradient-primary text-white font-bold flex items-center justify-center gap-2 glow-purple"
                data-testid={`download-now-${game.id}`}
              >
                <ExternalLink className="w-4 h-4" />
                Download Now
              </motion.a>

              {/* Rules */}
              {game.rules && (
                <div className="p-3 bg-white/5 rounded-xl">
                  <p className="text-xs text-gray-400 leading-relaxed">{game.rules}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Games Page Component
export default function GamesPage() {
  const { wallet, refreshWallet, user } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGame, setExpandedGame] = useState(null);
  const [games, setGames] = useState([]);
  const [userAccounts, setUserAccounts] = useState([]);
  const [userHasUsedFirstBonus, setUserHasUsedFirstBonus] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load games and user accounts on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load games first (public endpoint)
        const gamesResult = await getAvailableGames();
        setGames(gamesResult || []);

        // Try to load accounts (requires auth, may fail)
        try {
          const accountsResult = await getAllGameAccounts();
          setUserAccounts(accountsResult || []);
        } catch (accountsError) {
          console.warn('Failed to load game accounts:', accountsError.message);
          setUserAccounts([]);
        }

        // Check if user has used first-time bonus
        setUserHasUsedFirstBonus(user?.has_used_first_bonus || false);
      } catch (e) {
        console.warn('Failed to load games data:', e.message);
        setGames([]);
        setUserAccounts([]);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [user]);

  const refreshAccounts = async () => {
    try {
      const accounts = await getAllGameAccounts();
      setUserAccounts(accounts || []);
      await refreshWallet();
      // Re-check bonus status after refresh
      setUserHasUsedFirstBonus(user?.has_used_first_bonus || false);
    } catch (e) {
      console.warn('Failed to refresh accounts:', e.message);
    }
  };

  // Calculate total play credits (sum of all game balances)
  const totalPlayCredits = userAccounts.reduce((sum, acc) => sum + (acc.balance || 0), 0);

  const filteredGames = games.filter(game =>
    game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    game.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const toggleExpand = (gameId) => {
    setExpandedGame(expandedGame === gameId ? null : gameId);
  };

  return (
    <PageTransition>
      <TopHeader
        title="Games"
        rightAction={
          <div className="flex items-center gap-3">
            {/* Wallet Balance */}
            <div className="hidden md:flex items-center gap-2 bg-emerald-500/20 px-3 py-1.5 rounded-full">
              <Wallet className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-400">${(wallet?.balance || 0).toFixed(2)}</span>
            </div>
            {/* Search */}
            <div className="relative w-32 md:w-48">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="pl-8 h-9 text-xs bg-white/5 border-white/10 text-white"
                data-testid="games-search-input"
              />
            </div>
          </div>
        }
      />

      {/* Wallet & Play Credits Summary */}
      <div className="px-4 py-3 bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 border-b border-white/5">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="text-xs text-gray-400">Wallet Balance</p>
                <p className="text-lg font-bold text-white">${(wallet?.balance || 0).toFixed(2)}</p>
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <div>
                <p className="text-xs text-gray-400">Play Credits</p>
                <p className="text-lg font-bold text-cyan-400">${totalPlayCredits.toFixed(2)}</p>
              </div>
            </div>
          </div>
          <div className="text-right hidden sm:block">
            <p className="text-xs text-gray-400">Total Available</p>
            <p className="text-lg font-bold text-white">${((wallet?.balance || 0) + totalPlayCredits).toFixed(2)}</p>
          </div>
        </div>
      </div>
      <main className="max-w-6xl mx-auto px-4 py-4 safe-bottom" data-testid="games-page">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* Games Grid - 1 col mobile, 2 col tablet, 3 col desktop */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredGames.map((game, index) => (
                <motion.div
                  key={game.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <GameCard
                    game={game}
                    isExpanded={expandedGame === game.id}
                    onToggle={() => toggleExpand(game.id)}
                    userAccounts={userAccounts}
                    onRefresh={refreshAccounts}
                    userHasUsedFirstBonus={userHasUsedFirstBonus}
                  />
                </motion.div>
              ))}
            </div>

            {filteredGames.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <Search className="w-12 h-12 text-gray-500 mb-4" />
                <p className="text-gray-400">No games found for &ldquo;{searchQuery}&rdquo;</p>
              </div>
            )}
          </>
        )}
      </main>
    </PageTransition>
  );
}
