import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatCard } from '@/components/admin/StatCard';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { 
  RefreshCcw, TrendingUp, TrendingDown, DollarSign, 
  ArrowDownToLine, ArrowUpFromLine, Gamepad2, Users
} from 'lucide-react';
import analyticsService from '@/services/analyticsService';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
];

const chartColors = {
  primary: '#7C3AED',
  secondary: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#3B82F6',
  muted: '#6B7280',
};

export function FinancePage() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('7d');
  const [overview, setOverview] = useState({ data: null, notAvailable: false });
  const [walletSummary, setWalletSummary] = useState({ data: null, notAvailable: false });
  const [depositsChart, setDepositsChart] = useState({ data: [], notAvailable: false });
  const [withdrawalsChart, setWithdrawalsChart] = useState({ data: [], notAvailable: false });
  const [gameLoadsChart, setGameLoadsChart] = useState({ data: [], notAvailable: false });
  const [redeemsChart, setRedeemsChart] = useState({ data: [], notAvailable: false });
  const [referralChart, setReferralChart] = useState({ data: [], notAvailable: false });
  const [balanceFilter, setBalanceFilter] = useState('all');

  useEffect(() => {
    loadData();
  }, [period]);

  useEffect(() => {
    loadWalletSummary();
  }, [balanceFilter]);

  const loadWalletSummary = async () => {
    const params = balanceFilter !== 'all' ? { balance_type: balanceFilter } : {};
    const res = await analyticsService.getWalletsSummary(params);
    setWalletSummary({ data: res.data, notAvailable: res.notAvailable });
  };

  const loadData = async () => {
    setLoading(true);
    
    const [overviewRes, walletRes, depositsRes, withdrawalsRes, loadsRes, redeemsRes, referralRes] = await Promise.all([
      analyticsService.getOverview(period),
      analyticsService.getWalletsSummary(),
      analyticsService.getDepositsChart({ period }),
      analyticsService.getWithdrawalsChart({ period }),
      analyticsService.getGameLoadsChart({ period }),
      analyticsService.getRedeemsChart({ period }),
      analyticsService.getReferralChart({ period }),
    ]);

    setOverview({ data: overviewRes.data, notAvailable: overviewRes.notAvailable });
    setWalletSummary({ data: walletRes.data, notAvailable: walletRes.notAvailable });
    setDepositsChart({ data: depositsRes.data?.chart_data || depositsRes.data || [], notAvailable: depositsRes.notAvailable });
    setWithdrawalsChart({ data: withdrawalsRes.data?.chart_data || withdrawalsRes.data || [], notAvailable: withdrawalsRes.notAvailable });
    setGameLoadsChart({ data: loadsRes.data?.chart_data || loadsRes.data || [], notAvailable: loadsRes.notAvailable });
    setRedeemsChart({ data: redeemsRes.data?.chart_data || redeemsRes.data || [], notAvailable: redeemsRes.notAvailable });
    setReferralChart({ data: referralRes.data?.chart_data || referralRes.data || [], notAvailable: referralRes.notAvailable });

    setLoading(false);
  };

  const ChartCard = ({ title, children, notAvailable: na }) => (
    <Card className="admin-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-heading">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {na ? (
          <div className="h-[250px] flex items-center justify-center">
            <NotAvailableState feature={title} />
          </div>
        ) : loading ? (
          <Skeleton className="h-[250px] w-full" />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );

  const EmptyChartState = () => (
    <div className="h-[250px] flex items-center justify-center text-muted-foreground">
      No data available for this period
    </div>
  );

  return (
    <div className="flex-1 flex flex-col" data-testid="finance-page">
      <AdminHeader title="Finance" subtitle="Financial overview and analytics (A14)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Period Selector & Refresh */}
        <div className="flex justify-between items-center">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[180px]" data-testid="period-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map(p => (
                <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={loadData} data-testid="refresh-finance-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* KPI Cards */}
        {overview.notAvailable ? (
          <Card className="bg-yellow-500/10 border-yellow-500/30">
            <CardContent className="p-4">
              <p className="text-sm text-yellow-500">A14 analytics overview endpoint not available. Charts may not have data.</p>
            </CardContent>
          </Card>
        ) : null}
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Deposits"
            value={loading ? null : (overview.data?.deposits?.volume ? `$${overview.data.deposits.volume.toLocaleString()}` : (overview.data?.deposits_total ? `$${overview.data.deposits_total.toLocaleString()}` : '—'))}
            change={overview.data?.deposits_change}
            changeType={overview.data?.deposits_change > 0 ? 'positive' : 'neutral'}
            icon={ArrowDownToLine}
            loading={loading}
          />
          <StatCard
            title="Total Withdrawals"
            value={loading ? null : (overview.data?.withdrawals?.volume ? `$${overview.data.withdrawals.volume.toLocaleString()}` : (overview.data?.withdrawals_total ? `$${overview.data.withdrawals_total.toLocaleString()}` : '—'))}
            change={overview.data?.withdrawals_change}
            changeType={overview.data?.withdrawals_change > 0 ? 'negative' : 'neutral'}
            icon={ArrowUpFromLine}
            loading={loading}
          />
          <StatCard
            title="Net Revenue"
            value={loading ? null : (() => {
              const deposits = overview.data?.deposits?.volume || overview.data?.deposits_total || 0;
              const withdrawals = overview.data?.withdrawals?.volume || overview.data?.withdrawals_total || 0;
              const net = deposits - withdrawals;
              return net ? `$${net.toLocaleString()}` : '—';
            })()}
            change={overview.data?.revenue_change}
            changeType={overview.data?.revenue_change > 0 ? 'positive' : 'negative'}
            icon={DollarSign}
            loading={loading}
          />
          <StatCard
            title="Total Fees"
            value={loading ? null : (overview.data?.fees_total ? `$${overview.data.fees_total.toLocaleString()}` : '$0')}
            icon={TrendingUp}
            loading={loading}
          />
        </div>

        {/* Wallet Summary Card */}
        <Card className="admin-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-heading flex items-center gap-2">
                <Users className="w-5 h-5" />
                Combined User Wallets
              </CardTitle>
              <Select value={balanceFilter} onValueChange={setBalanceFilter}>
                <SelectTrigger className="w-[140px]" data-testid="balance-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Balances</SelectItem>
                  <SelectItem value="cash">Cash Only</SelectItem>
                  <SelectItem value="play_credits">Play Credits</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {walletSummary.notAvailable ? (
              <NotAvailableState feature="Wallet Summary" />
            ) : loading ? (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16" />)}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                  <p className="text-xs text-emerald-400 mb-1">Total Cash</p>
                  <p className="text-lg font-bold text-emerald-400">${(walletSummary.data?.total_cash || 0).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                </div>
                <div className="p-3 bg-violet-500/10 rounded-lg border border-violet-500/20">
                  <p className="text-xs text-violet-400 mb-1">Play Credits</p>
                  <p className="text-lg font-bold text-violet-400">${(walletSummary.data?.total_play_credits || 0).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                </div>
                <div className="p-3 bg-amber-500/10 rounded-lg border border-amber-500/20">
                  <p className="text-xs text-amber-400 mb-1">Pending</p>
                  <p className="text-lg font-bold text-amber-400">${(walletSummary.data?.total_pending || 0).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                </div>
                <div className="p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
                  <p className="text-xs text-blue-400 mb-1">Locked Commission</p>
                  <p className="text-lg font-bold text-blue-400">${(walletSummary.data?.total_locked || 0).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                </div>
                <div className="p-3 bg-white/10 rounded-lg border border-white/20">
                  <p className="text-xs text-gray-400 mb-1">Combined Total</p>
                  <p className="text-lg font-bold text-white">${(walletSummary.data?.combined_total || 0).toLocaleString(undefined, {maximumFractionDigits: 2})}</p>
                  <p className="text-xs text-gray-500">{walletSummary.data?.user_count || 0} users</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Deposits Chart */}
          <ChartCard title="Deposits (Total & Count)" notAvailable={depositsChart.notAvailable}>
            {depositsChart.data.length === 0 ? (
              <EmptyChartState />
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={depositsChart.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                  <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                  <YAxis stroke="#A1A1AA" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A' }}
                    labelStyle={{ color: '#FAFAFA' }}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="total" name="Total ($)" stroke={chartColors.secondary} fill={chartColors.secondary} fillOpacity={0.3} />
                  <Area type="monotone" dataKey="count" name="Count" stroke={chartColors.primary} fill={chartColors.primary} fillOpacity={0.3} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* Withdrawals Chart */}
          <ChartCard title="Withdrawals (Total & Count)" notAvailable={withdrawalsChart.notAvailable}>
            {withdrawalsChart.data.length === 0 ? (
              <EmptyChartState />
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={withdrawalsChart.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                  <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                  <YAxis stroke="#A1A1AA" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A' }}
                    labelStyle={{ color: '#FAFAFA' }}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="total" name="Total ($)" stroke={chartColors.danger} fill={chartColors.danger} fillOpacity={0.3} />
                  <Area type="monotone" dataKey="count" name="Count" stroke={chartColors.warning} fill={chartColors.warning} fillOpacity={0.3} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* Game Loads Chart */}
          <ChartCard title="Game Loads (Wallet vs Bonus)" notAvailable={gameLoadsChart.notAvailable}>
            {gameLoadsChart.data.length === 0 ? (
              <EmptyChartState />
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={gameLoadsChart.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                  <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                  <YAxis stroke="#A1A1AA" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A' }}
                    labelStyle={{ color: '#FAFAFA' }}
                  />
                  <Legend />
                  <Bar dataKey="wallet_sum" name="Wallet ($)" fill={chartColors.primary} />
                  <Bar dataKey="bonus_sum" name="Bonus ($)" fill={chartColors.secondary} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* Redeems/Fees/Voided Chart */}
          <ChartCard title="Redeems, Fees & Voided" notAvailable={redeemsChart.notAvailable}>
            {redeemsChart.data.length === 0 ? (
              <EmptyChartState />
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={redeemsChart.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                  <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                  <YAxis stroke="#A1A1AA" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A' }}
                    labelStyle={{ color: '#FAFAFA' }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="redeems_total" name="Redeems ($)" stroke={chartColors.primary} strokeWidth={2} />
                  <Line type="monotone" dataKey="fees_total" name="Fees ($)" stroke={chartColors.secondary} strokeWidth={2} />
                  <Line type="monotone" dataKey="voided_total" name="Voided ($)" stroke={chartColors.danger} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>

        {/* Referral Chart - Full Width */}
        <ChartCard title="Referral Settlement (Pending vs Unlocked)" notAvailable={referralChart.notAvailable}>
          {referralChart.data.length === 0 ? (
            <EmptyChartState />
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={referralChart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
                <YAxis stroke="#A1A1AA" fontSize={12} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A' }}
                  labelStyle={{ color: '#FAFAFA' }}
                />
                <Legend />
                <Area type="monotone" dataKey="pending" name="Pending ($)" stroke={chartColors.warning} fill={chartColors.warning} fillOpacity={0.3} />
                <Area type="monotone" dataKey="unlocked" name="Unlocked ($)" stroke={chartColors.secondary} fill={chartColors.secondary} fillOpacity={0.3} />
                <Area type="monotone" dataKey="net_settlement" name="Net Settlement ($)" stroke={chartColors.primary} fill={chartColors.primary} fillOpacity={0.3} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

export default FinancePage;
