import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Wallet, Gamepad2, Users, User, Bell, ChevronLeft } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const navItems = [
  { path: '/', icon: Home, label: 'Home' },
  { path: '/wallet', icon: Wallet, label: 'Wallet' },
  { path: '/games', icon: Gamepad2, label: 'Games' },
  { path: '/referrals', icon: Users, label: 'Referrals' },
  { path: '/profile', icon: User, label: 'Profile' },
];

export function BottomNav() {
  const location = useLocation();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 glass border-t border-white/5" data-testid="bottom-nav">
      <div className="max-w-4xl mx-auto px-2 py-2 pb-safe">
        <div className="flex items-center justify-around">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className="relative flex flex-col items-center py-2 px-4 tap-scale no-select"
                data-testid={`nav-${item.label.toLowerCase()}`}
              >
                <div className="relative">
                  {isActive && (
                    <motion.div
                      layoutId="navIndicator"
                      className="absolute -inset-2 bg-gradient-to-br from-violet-500/30 to-cyan-500/30 rounded-xl"
                      transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                    />
                  )}
                  <Icon
                    className={`relative w-5 h-5 transition-colors duration-200 ${
                      isActive ? 'text-white' : 'text-gray-500'
                    }`}
                  />
                </div>
                <span
                  className={`text-[10px] mt-1 font-medium transition-colors duration-200 ${
                    isActive ? 'text-white' : 'text-gray-500'
                  }`}
                >
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

export function TopHeader({ title, showInbox = true, showBack = false, rightAction }) {
  const { unreadCount } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 glass border-b border-white/5">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {showBack && (
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 tap-scale transition-colors"
              data-testid="back-button"
            >
              <ChevronLeft className="w-5 h-5 text-gray-300" />
            </button>
          )}
          <h1 className="text-lg font-bold gradient-primary-text">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {rightAction}
          {showInbox && (
            <NavLink
              to="/inbox"
              className="relative p-2 rounded-xl bg-white/5 hover:bg-white/10 tap-scale transition-colors"
              data-testid="inbox-button"
            >
              <Bell className="w-5 h-5 text-gray-300" />
              {unreadCount > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 w-5 h-5 bg-violet-500 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                >
                  {unreadCount}
                </motion.span>
              )}
            </NavLink>
          )}
        </div>
      </div>
    </header>
  );
}

export function PageTransition({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
