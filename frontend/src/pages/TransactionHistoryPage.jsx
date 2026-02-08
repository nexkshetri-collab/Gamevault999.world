import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowDownLeft, ArrowUpRight, Clock, Filter, ChevronLeft, ChevronRight,
  Gamepad2, Gift, DollarSign, RefreshCw, Wallet, Lock, Unlock
} from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import api from '@/services/api';

const TX_TYPE_CONFIG = {
  deposit: { icon: ArrowDownLeft, color: 'text-emerald-400', bg: 'bg-emerald-500/20', label: 'Deposit' },
  withdrawal: { icon: ArrowUpRight, color: 'text-red-400', bg: 'bg-red-500/20', label: 'Withdrawal' },
  game_load: { icon: Gamepad2, color: 'text-violet-400', bg: 'bg-violet-500/20', label: 'Game Load' },
  game_redeem: { icon: Gamepad2, color: 'text-cyan-400', bg: 'bg-cyan-500/20', label: 'Game Redeem' },
  referral_commission: { icon: Gift, color: 'text-amber-400', bg: 'bg-amber-500/20', label: 'Commission' },
  commission_unlock: { icon: Unlock, color: 'text-emerald-400', bg: 'bg-emerald-500/20', label: 'Unlock' },
  bonus: { icon: Gift, color: 'text-pink-400', bg: 'bg-pink-500/20', label: 'Bonus' },
  promo: { icon: Gift, color: 'text-yellow-400', bg: 'bg-yellow-500/20', label: 'Promo' },
};

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'deposit', label: 'Deposits' },
  { value: 'withdrawal', label: 'Withdrawals' },
  { value: 'game_load', label: 'Game Loads' },
  { value: 'game_redeem', label: 'Game Redeems' },
  { value: 'referral_commission', label: 'Commissions' },
];

export default function TransactionHistoryPage() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0 });
  const [typeSummary, setTypeSummary] = useState({});

  const loadTransactions = async (page = 1, txType = filter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 20 });
      if (txType && txType !== 'all') params.append('tx_type', txType);
      
      const res = await api.get(`/wallet/transactions-history?${params}`);
      setTransactions(res.transactions || []);
      setPagination(res.pagination || { page: 1, total_pages: 1, total: 0 });
      setTypeSummary(res.type_summary || {});
    } catch (e) {
      console.error('Failed to load transactions:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions(1, filter);
  }, [filter]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.total_pages) {
      loadTransactions(newPage, filter);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const formatAmount = (amount, type) => {
    // Safe handling for undefined/null amount
    const safeAmount = amount ?? 0;
    const isPositive = safeAmount > 0 || ['deposit', 'game_redeem', 'referral_commission', 'commission_unlock', 'bonus'].includes(type);
    const prefix = isPositive ? '+' : '';
    return `${prefix}$${Math.abs(safeAmount).toFixed(2)}`;
  };

  const getTypeConfig = (type) => {
    return TX_TYPE_CONFIG[type] || { 
      icon: DollarSign, 
      color: 'text-gray-400', 
      bg: 'bg-gray-500/20', 
      label: type?.replace(/_/g, ' ') || 'Transaction' 
    };
  };

  return (
    <PageTransition>
      <TopHeader title="Transaction History" showBack />
      <main className="max-w-4xl mx-auto px-4 py-4 safe-bottom" data-testid="transaction-history-page">
        
        {/* Filter Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-4 scrollbar-hide">
          {FILTER_OPTIONS.map((opt) => {
            const count = opt.value === 'all' 
              ? Object.values(typeSummary).reduce((a, b) => a + b, 0)
              : typeSummary[opt.value] || 0;
            return (
              <button
                key={opt.value}
                onClick={() => setFilter(opt.value)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all flex items-center gap-2 ${
                  filter === opt.value
                    ? 'bg-violet-500 text-white'
                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                }`}
                data-testid={`filter-${opt.value}`}
              >
                {opt.label}
                {count > 0 && (
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                    filter === opt.value ? 'bg-white/20' : 'bg-white/10'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Transaction Count */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-400">
            Showing {transactions.length} of {pagination.total} transactions
          </p>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => loadTransactions(pagination.page, filter)}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {/* Transaction List */}
        <div className="space-y-3">
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-10 glass-card rounded-2xl">
              <Wallet className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400">No transactions found</p>
              <p className="text-xs text-gray-500 mt-1">
                {filter !== 'all' ? 'Try a different filter' : 'Start playing to see your history'}
              </p>
            </div>
          ) : (
            transactions.map((tx, index) => {
              const config = getTypeConfig(tx.type);
              const Icon = config.icon;
              const isPositive = tx.amount > 0 || ['deposit', 'game_redeem', 'referral_commission', 'commission_unlock', 'bonus'].includes(tx.type);
              
              return (
                <motion.div
                  key={tx.id || index}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className="glass-card rounded-xl p-4"
                  data-testid={`transaction-${tx.id}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 ${config.bg} rounded-xl flex items-center justify-center`}>
                        <Icon className={`w-5 h-5 ${config.color}`} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">{config.label}</p>
                        <p className="text-xs text-gray-500">{formatDate(tx.created_at)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-lg font-bold ${isPositive ? 'text-emerald-400' : 'text-red-400'}`}>
                        {formatAmount(tx.amount, tx.type)}
                      </p>
                      {tx.status === 'locked' && (
                        <Badge variant="outline" className="text-xs border-amber-500/50 text-amber-400">
                          <Lock className="w-3 h-3 mr-1" />
                          Locked
                        </Badge>
                      )}
                    </div>
                  </div>
                  
                  {/* Extra Details */}
                  {(tx.bonus_amount || tx.game_account_id || tx.from_username || tx.unlock_date) && (
                    <div className="mt-3 pt-3 border-t border-white/5 text-xs text-gray-500 space-y-1">
                      {tx.bonus_amount > 0 && (
                        <p>Bonus: +${tx.bonus_amount.toFixed(2)} ({tx.bonus_type})</p>
                      )}
                      {tx.game_account_id && typeof tx.game_account_id === 'string' && (
                        <p>Game Account: {tx.game_account_id.slice(0, 8)}...</p>
                      )}
                      {tx.from_username && (
                        <p>From: {tx.from_username}</p>
                      )}
                      {tx.unlock_date && tx.status === 'locked' && (
                        <p className="text-amber-400">Unlocks: {formatDate(tx.unlock_date)}</p>
                      )}
                      {tx.voided_amount > 0 && (
                        <p className="text-red-400">Voided: ${tx.voided_amount.toFixed(2)} (10x cap)</p>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {pagination.total_pages > 1 && (
          <div className="flex items-center justify-center gap-4 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm text-gray-400">
              Page {pagination.page} of {pagination.total_pages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.total_pages || loading}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </main>
    </PageTransition>
  );
}
