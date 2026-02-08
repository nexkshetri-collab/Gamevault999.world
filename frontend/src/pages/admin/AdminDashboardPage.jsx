import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  LayoutDashboard, Users, Receipt, CreditCard, Settings, 
  TrendingUp, TrendingDown, Clock, DollarSign, LogOut,
  ChevronRight, AlertCircle
} from 'lucide-react';
import { useAdmin } from '@/context/AdminContext';
import adminService from '@/services/adminService';
import { showToast, CardSkeleton } from '@/components/shared/UXComponents';
import LiveActivityFeed from '@/components/admin/LiveActivityFeed';

// Admin Layout Component
function AdminLayout({ children, title }) {
  const { admin, logout } = useAdmin();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    showToast.info('Logged Out', 'Admin session ended');
    navigate('/admin/login');
  };

  const navItems = [
    { path: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { path: '/admin/requests', icon: Receipt, label: 'Requests' },
    { path: '/admin/users', icon: Users, label: 'Users' },
    { path: '/admin/payment-methods', icon: CreditCard, label: 'Payment Methods' },
    { path: '/admin/rules', icon: Settings, label: 'Rules Engine' },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 glass border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/admin/dashboard" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center">
                <LayoutDashboard className="w-4 h-4 text-white" />
              </div>
              <span className="text-lg font-bold text-white">Admin</span>
            </Link>
          </div>
          
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-400">
              {admin?.username || 'Admin'}
            </span>
            <button
              onClick={handleLogout}
              className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition-colors"
              data-testid="admin-logout-button"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Side Navigation */}
        <nav className="hidden md:block w-64 min-h-[calc(100vh-57px)] glass border-r border-white/5 p-4">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = window.location.pathname === item.path;
              
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                    isActive 
                      ? 'bg-gradient-to-r from-violet-500/20 to-cyan-500/20 text-white' 
                      : 'text-gray-400 hover:bg-white/5 hover:text-white'
                  }`}
                  data-testid={`admin-nav-${item.label.toLowerCase().replace(' ', '-')}`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="font-medium">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Mobile Navigation */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 glass border-t border-white/5 p-2">
          <div className="flex items-center justify-around">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = window.location.pathname === item.path;
              
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center py-2 px-3 rounded-xl ${
                    isActive ? 'text-white' : 'text-gray-500'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] mt-1">{item.label.split(' ')[0]}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-6">
          <div className="max-w-6xl mx-auto">
            {title && (
              <h1 className="text-2xl font-bold text-white mb-6">{title}</h1>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export { AdminLayout };

// Dashboard Page
export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const data = await adminService.getDashboard();
      setStats(data);
    } catch (e) {
      setError(e.message || 'Failed to load dashboard');
      showToast.error('Error', 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const statCards = stats ? [
    {
      label: 'Total Users',
      value: stats.total_users,
      icon: Users,
      color: 'from-violet-500 to-purple-500',
      link: null
    },
    {
      label: 'Pending Requests',
      value: stats.pending_requests,
      icon: Clock,
      color: 'from-amber-500 to-orange-500',
      link: '/admin/requests'
    },
    {
      label: 'Deposit Volume',
      value: `$${(stats.deposit_volume || 0).toLocaleString()}`,
      icon: TrendingUp,
      color: 'from-emerald-500 to-green-500',
      link: null
    },
    {
      label: 'Withdrawal Volume',
      value: `$${(stats.withdrawal_volume || 0).toLocaleString()}`,
      icon: TrendingDown,
      color: 'from-cyan-500 to-blue-500',
      link: null
    },
  ] : [];

  return (
    <AdminLayout title="Dashboard">
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-400" />
          <div>
            <h3 className="font-medium text-white">Error Loading Dashboard</h3>
            <p className="text-sm text-gray-400">{error}</p>
          </div>
        </div>
      ) : (
        <>
          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8" data-testid="admin-stats-grid">
            {statCards.map((card, idx) => {
              const Icon = card.icon;
              const content = (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="glass-card rounded-2xl p-4 hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className={`p-2 rounded-xl bg-gradient-to-br ${card.color}`}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    {card.link && <ChevronRight className="w-5 h-5 text-gray-500" />}
                  </div>
                  <p className="text-2xl font-bold text-white">{card.value}</p>
                  <p className="text-sm text-gray-400">{card.label}</p>
                </motion.div>
              );
              
              return card.link ? (
                <Link key={card.label} to={card.link} data-testid={`stat-${card.label.toLowerCase().replace(' ', '-')}`}>
                  {content}
                </Link>
              ) : (
                <div key={card.label} data-testid={`stat-${card.label.toLowerCase().replace(' ', '-')}`}>
                  {content}
                </div>
              );
            })}
          </div>

          {/* Quick Actions */}
          <div className="glass-card rounded-2xl p-6 mb-8">
            <h2 className="text-lg font-bold text-white mb-4">Quick Actions</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link
                to="/admin/requests"
                className="flex items-center gap-3 p-4 rounded-xl bg-white/5 hover:bg-violet-500/20 transition-colors group"
                data-testid="quick-action-requests"
              >
                <Receipt className="w-6 h-6 text-violet-400" />
                <div>
                  <p className="font-medium text-white">Review Requests</p>
                  <p className="text-xs text-gray-400">{stats.pending_requests} pending</p>
                </div>
              </Link>
              
              <Link
                to="/admin/payment-methods"
                className="flex items-center gap-3 p-4 rounded-xl bg-white/5 hover:bg-cyan-500/20 transition-colors group"
                data-testid="quick-action-payment-methods"
              >
                <CreditCard className="w-6 h-6 text-cyan-400" />
                <div>
                  <p className="font-medium text-white">Payment Methods</p>
                  <p className="text-xs text-gray-400">Manage QR & notes</p>
                </div>
              </Link>
              
              <Link
                to="/admin/rules"
                className="flex items-center gap-3 p-4 rounded-xl bg-white/5 hover:bg-emerald-500/20 transition-colors group"
                data-testid="quick-action-rules"
              >
                <Settings className="w-6 h-6 text-emerald-400" />
                <div>
                  <p className="font-medium text-white">Rules Engine</p>
                  <p className="text-xs text-gray-400">3x/10x multipliers</p>
                </div>
              </Link>
            </div>
          </div>

          {/* Live Activity Feed */}
          <LiveActivityFeed />
        </>
      )}
    </AdminLayout>
  );
}
