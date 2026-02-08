import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Wallet, Users, Gamepad2, Flame, Star, Lock, Check, Gift, Sparkles, Coins, Calendar, Target, Award } from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { showToast } from '@/components/shared/UXComponents';
import api from '@/services/api';

// Default achievements if backend doesn't return any
const defaultAchievements = [
  { id: 'first_deposit', title: 'First Deposit', description: 'Make your first deposit', icon: 'wallet', progress: 0, maxProgress: 1, reward: 5, reward_type: 'cash', status: 'in_progress' },
  { id: 'referral_bonus', title: 'Referral Reward', description: 'Refer a friend', icon: 'users', progress: 0, maxProgress: 1, reward: 1, reward_type: 'play_credits', status: 'locked' },
  { id: 'game_master', title: 'Game Master', description: 'Play 10 games', icon: 'gamepad', progress: 0, maxProgress: 10, reward: 15, reward_type: 'cash', status: 'locked' },
];

// Icon mapping
const iconMap = {
  wallet: Wallet,
  crown: Trophy,
  users: Users,
  gamepad: Gamepad2,
  flame: Flame,
  star: Star,
  trophy: Trophy,
  gift: Gift,
  calendar: Calendar,
  target: Target,
  award: Award,
};

// Achievement Card
function AchievementCard({ achievement, onClaim }) {
  const Icon = iconMap[achievement.icon] || Trophy;
  const progress = (achievement.progress / achievement.maxProgress) * 100;

  const statusStyles = {
    locked: {
      card: 'opacity-50 grayscale',
      icon: 'bg-white/5',
      iconColor: 'text-gray-500',
      progress: 'bg-white/10',
      progressFill: 'bg-gray-500',
    },
    in_progress: {
      card: '',
      icon: 'bg-gradient-to-br from-violet-500/20 to-cyan-500/20',
      iconColor: 'text-violet-400',
      progress: 'bg-white/10',
      progressFill: 'bg-gradient-to-r from-violet-500 to-cyan-500',
    },
    ready: {
      card: 'animate-pulse-glow',
      icon: 'bg-gradient-to-br from-emerald-500/20 to-green-500/20',
      iconColor: 'text-emerald-400',
      progress: 'bg-emerald-500/20',
      progressFill: 'bg-emerald-500',
    },
    claimed: {
      card: '',
      icon: 'bg-white/5',
      iconColor: 'text-gray-400',
      progress: 'bg-emerald-500/10',
      progressFill: 'bg-emerald-500/50',
    },
  };

  const style = statusStyles[achievement.status];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`glass-card rounded-xl p-4 ${style.card}`}
      data-testid={`achievement-${achievement.id}`}
    >
      {/* Icon */}
      <div className={`w-10 h-10 rounded-xl ${style.icon} flex items-center justify-center mb-3`}>
        {achievement.status === 'locked' ? (
          <Lock className="w-5 h-5 text-gray-500" />
        ) : achievement.status === 'claimed' ? (
          <Check className="w-5 h-5 text-emerald-400" />
        ) : (
          <Icon className={`w-5 h-5 ${style.iconColor}`} />
        )}
      </div>

      {/* Title & Description */}
      <h3 className="text-sm font-semibold text-white mb-1 line-clamp-1">{achievement.title}</h3>
      <p className="text-xs text-gray-400 mb-3 line-clamp-2">{achievement.description}</p>

      {/* Progress Bar */}
      <div className={`h-2 rounded-full ${style.progress} overflow-hidden mb-2`}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
          className={`h-full rounded-full ${style.progressFill}`}
        />
      </div>

      {/* Progress Text */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-gray-500">
          {achievement.progress}/{achievement.maxProgress}
        </span>
        <span className={`text-xs font-medium flex items-center gap-1 ${achievement.reward_type === 'play_credits' ? 'text-cyan-400' : 'text-amber-400'}`}>
          {achievement.reward_type === 'play_credits' ? (
            <>
              <Coins className="w-3 h-3" />
              +{achievement.reward} Credits
            </>
          ) : (
            <>+${achievement.reward}</>
          )}
        </span>
      </div>

      {/* Claim Button */}
      {achievement.status === 'ready' && (
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={() => onClaim(achievement)}
          className="w-full py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-green-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          data-testid={`claim-btn-${achievement.id}`}
        >
          <Gift className="w-4 h-4" />
          Claim Reward
        </motion.button>
      )}

      {achievement.status === 'claimed' && (
        <div className="w-full py-2 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-medium text-center flex items-center justify-center gap-1.5">
          <Check className="w-4 h-4" />
          Claimed
        </div>
      )}
    </motion.div>
  );
}

// Confetti Animation
function Confetti({ show }) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {Array.from({ length: 50 }).map((_, i) => (
        <motion.div
          key={i}
          initial={{
            x: '50vw',
            y: '50vh',
            scale: 0,
            rotate: 0,
          }}
          animate={{
            x: `${Math.random() * 100}vw`,
            y: `${Math.random() * 100}vh`,
            scale: [0, 1, 0.5],
            rotate: Math.random() * 720 - 360,
          }}
          transition={{
            duration: 1.5,
            ease: 'easeOut',
            delay: Math.random() * 0.2,
          }}
          className="absolute w-2 h-2 rounded-full"
          style={{
            backgroundColor: ['#8b5cf6', '#06b6d4', '#22c55e', '#f59e0b', '#ef4444'][Math.floor(Math.random() * 5)],
          }}
        />
      ))}
    </div>
  );
}

// Achievements Page Component
export default function AchievementsPage() {
  const [achievements, setAchievements] = useState([]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAchievements = async () => {
      try {
        const response = await api.get('/achievements');
        if (response.achievements && response.achievements.length > 0) {
          setAchievements(response.achievements);
        } else {
          setAchievements(defaultAchievements);
        }
      } catch (e) {
        // Backend endpoint not available, use defaults
        console.warn('Achievements endpoint not available, using defaults');
        setAchievements(defaultAchievements);
      } finally {
        setLoading(false);
      }
    };
    loadAchievements();
  }, []);

  const handleClaim = async (achievement) => {
    try {
      // Try to claim via backend
      await api.post(`/achievements/${achievement.id}/claim`);
    } catch (e) {
      // If backend fails, still update UI
      console.warn('Claim endpoint not available');
    }
    
    setShowConfetti(true);
    setTimeout(() => setShowConfetti(false), 1500);

    setAchievements(prev =>
      prev.map(a =>
        a.id === achievement.id ? { ...a, status: 'claimed' } : a
      )
    );

    const rewardMsg = achievement.reward_type === 'play_credits' 
      ? `You earned ${achievement.reward} Play Credits!` 
      : `You earned $${achievement.reward}!`;
    showToast.success('Achievement Claimed!', rewardMsg);
  };

  const readyCount = achievements.filter(a => a.status === 'ready').length;

  if (loading) {
    return (
      <PageTransition>
        <TopHeader title="Achievements" />
        <main className="max-w-6xl mx-auto px-4 py-4 safe-bottom" data-testid="achievements-page">
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <TopHeader title="Achievements" />
      <Confetti show={showConfetti} />
      
      <main className="max-w-6xl mx-auto px-4 py-4 safe-bottom" data-testid="achievements-page">
        {/* Summary */}
        {readyCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 p-3 glass-card rounded-xl flex items-center gap-3 max-w-md"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-green-500/20 flex items-center justify-center animate-pulse-glow">
              <Sparkles className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">{readyCount} rewards ready!</p>
              <p className="text-xs text-gray-400">Tap to claim your rewards</p>
            </div>
          </motion.div>
        )}

        {/* Achievements Grid - 2 cols mobile, 3 cols tablet, 4 cols desktop */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
          {achievements.map((achievement, index) => (
            <motion.div
              key={achievement.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <AchievementCard
                achievement={achievement}
                onClaim={handleClaim}
              />
            </motion.div>
          ))}
        </div>
      </main>
    </PageTransition>
  );
}
