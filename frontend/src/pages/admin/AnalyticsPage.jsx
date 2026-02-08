/**
 * Analytics Page - Unified charts and KPIs
 * 
 * Canonical home for ALL analytics:
 * - Finance Analytics (charts, KPIs)
 * - Referral Analytics (commission trends, network)
 * 
 * Charts only - no operational lists.
 */
import React, { useState, useEffect } from 'react';
import { AdminPageShell, useQueryState } from '@/components/admin/AdminPageShell';
import { StatCard } from '@/components/admin/StatCard';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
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
  ArrowDownToLine, ArrowUpFromLine, Users, Award, ExternalLink
} from 'lucide-react';
import { Link } from 'react-router-dom';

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

// ============ FINANCE ANALYTICS TAB ============
function FinanceAnalyticsTab() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useQueryState('period', '7d');
  const [overview, setOverview] = useState({ data: null, notAvailable: false });
  const [walletSummary, setWalletSummary] = useState({ data: null, notAvailable: false });
  const [depositsChart, setDepositsChart] = useState({ data: [], notAvailable: false });
  const [withdrawalsChart, setWithdrawalsChart] = useState({ data: [], notAvailable: false });
  const [gameLoadsChart, setGameLoadsChart] = useState({ data: [], notAvailable: false });
  const [redeemsChart, setRedeemsChart] = useState({ data: [], notAvailable: false });
  const [referralChart, setReferralChart] = useState({ data: [], notAvailable: false });

  useEffect(() => { loadData(); }, [period]);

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

  const ChartCard = ({ title, children, notAvailable: na, viewInLedger }) => (
    <Card className="admin-card">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-heading">{title}</CardTitle>
        {viewInLedger && (
          <Link to={`/admin/ledger?tab=${viewInLedger}`}>
            <Button variant="ghost" size="sm">
              <ExternalLink className="w-3 h-3 mr-1" />
              View in Ledger
            </Button>
          </Link>
        )}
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
    <div className="space-y-6">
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
        <Button variant="outline" onClick={loadData} data-testid="refresh-analytics-btn">
          <RefreshCcw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Deposits"
          value={loading ? null : `$${(overview.data?.total_deposits || overview.data?.deposits?.volume || 0).toLocaleString()}`}
          icon={ArrowDownToLine}
          loading={loading}
        />
        <StatCard
          title="Total Withdrawals"
          value={loading ? null : `$${(overview.data?.total_withdrawals || overview.data?.withdrawals?.volume || 0).toLocaleString()}`}
          icon={ArrowUpFromLine}
          loading={loading}
        />
        <StatCard
          title="Net Revenue"
          value={loading ? null : `$${((overview.data?.total_deposits || 0) - (overview.data?.total_withdrawals || 0)).toLocaleString()}`}
          icon={TrendingUp}
          loading={loading}
        />
        <StatCard
          title="Total Fees"
          value={loading ? null : `$${(overview.data?.fees_total || 0).toLocaleString()}`}
          icon={DollarSign}
          loading={loading}
        />
      </div>

      {/* Wallet Summary */}
      {walletSummary.data && !walletSummary.notAvailable && (
        <Card className="admin-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-heading">Combined User Wallets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4 text-center">
              <div><p className="text-2xl font-bold">${walletSummary.data.total_cash?.toLocaleString()}</p><p className="text-xs text-muted-foreground">Total Cash</p></div>
              <div><p className="text-2xl font-bold text-purple-400">${walletSummary.data.total_play_credits?.toLocaleString()}</p><p className="text-xs text-muted-foreground">Play Credits</p></div>
              <div><p className="text-2xl font-bold text-amber-400">${walletSummary.data.total_pending?.toLocaleString()}</p><p className="text-xs text-muted-foreground">Pending</p></div>
              <div><p className="text-2xl font-bold text-blue-400">${walletSummary.data.total_locked?.toLocaleString()}</p><p className="text-xs text-muted-foreground">Locked</p></div>
              <div><p className="text-2xl font-bold text-green-400">${walletSummary.data.combined_total?.toLocaleString()}</p><p className="text-xs text-muted-foreground">Combined</p></div>
              <div><p className="text-2xl font-bold">{walletSummary.data.user_count}</p><p className="text-xs text-muted-foreground">Users</p></div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Deposits (Total & Count)" notAvailable={depositsChart.notAvailable} viewInLedger="wallet">
          {depositsChart.data.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={depositsChart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 10 }} />
                <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a2e', border: 'none' }} />
                <Legend />
                <Line type="monotone" dataKey="total" stroke={chartColors.primary} name="Total ($)" />
                <Line type="monotone" dataKey="count" stroke={chartColors.secondary} name="Count" />
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyChartState />}
        </ChartCard>

        <ChartCard title="Withdrawals (Total & Count)" notAvailable={withdrawalsChart.notAvailable} viewInLedger="wallet">
          {withdrawalsChart.data.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={withdrawalsChart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 10 }} />
                <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a2e', border: 'none' }} />
                <Legend />
                <Line type="monotone" dataKey="total" stroke={chartColors.danger} name="Total ($)" />
                <Line type="monotone" dataKey="count" stroke={chartColors.warning} name="Count" />
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyChartState />}
        </ChartCard>

        <ChartCard title="Game Loads (Wallet vs Bonus)" notAvailable={gameLoadsChart.notAvailable} viewInLedger="game">
          {gameLoadsChart.data.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={gameLoadsChart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 10 }} />
                <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a2e', border: 'none' }} />
                <Legend />
                <Bar dataKey="bonus_sum" fill={chartColors.secondary} name="Bonus" stackId="a" />
                <Bar dataKey="wallet_sum" fill={chartColors.primary} name="Wallet" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChartState />}
        </ChartCard>

        <ChartCard title="Referral Settlement (Pending vs Unlocked)" notAvailable={referralChart.notAvailable}>
          {referralChart.data.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={referralChart.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 10 }} />
                <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a2e', border: 'none' }} />
                <Legend />
                <Area type="monotone" dataKey="pending" stackId="1" stroke={chartColors.warning} fill={chartColors.warning} fillOpacity={0.3} name="Pending" />
                <Area type="monotone" dataKey="unlocked" stackId="1" stroke={chartColors.secondary} fill={chartColors.secondary} fillOpacity={0.3} name="Unlocked" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyChartState />}
        </ChartCard>
      </div>
    </div>
  );
}

// ============ REFERRAL ANALYTICS TAB ============
function ReferralAnalyticsTab() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useQueryState('period', '30d');
  const [stats, setStats] = useState(null);
  const [commissionTrends, setCommissionTrends] = useState([]);
  const [notAvailable, setNotAvailable] = useState(false);

  useEffect(() => { loadData(); }, [period]);

  const loadData = async () => {
    setLoading(true);
    
    try {
      // Try to load referral analytics
      const trendsRes = await analyticsService.getReferralChart({ period });
      if (trendsRes.success) {
        setCommissionTrends(trendsRes.data?.chart_data || trendsRes.data || []);
      } else if (trendsRes.notAvailable) {
        setNotAvailable(true);
      }
      
      // Load basic stats from dashboard
      const dashRes = await analyticsService.getDashboardStats();
      if (dashRes.success) {
        setStats(dashRes.data);
      }
    } catch {
      setNotAvailable(true);
    }
    
    setLoading(false);
  };

  if (notAvailable) {
    return <NotAvailableState feature="Referral Analytics" />;
  }

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="flex justify-between items-center">
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map(p => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={loadData}>
          <RefreshCcw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Commission Trends Chart */}
      <Card className="admin-card">
        <CardHeader>
          <CardTitle className="text-base font-heading">Commission Trends</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-[300px] w-full" />
          ) : commissionTrends.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={commissionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 10 }} />
                <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a2e', border: 'none' }} />
                <Legend />
                <Area type="monotone" dataKey="pending" stackId="1" stroke={chartColors.warning} fill={chartColors.warning} fillOpacity={0.3} name="Pending Commissions" />
                <Area type="monotone" dataKey="unlocked" stackId="1" stroke={chartColors.secondary} fill={chartColors.secondary} fillOpacity={0.3} name="Unlocked Commissions" />
                <Area type="monotone" dataKey="net_settlement" stroke={chartColors.primary} fill={chartColors.primary} fillOpacity={0.1} name="Net Settlement" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground">
              No commission data available for this period
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Links */}
      <Card className="admin-card">
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <Link to="/admin/rules-limits?tab=tiers">
              <Button variant="outline">
                <Award className="w-4 h-4 mr-2" />
                Manage Tiers
              </Button>
            </Link>
            <Link to="/admin/access?tab=users">
              <Button variant="outline">
                <Users className="w-4 h-4 mr-2" />
                View Users
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============ MAIN PAGE ============
export function AnalyticsPage() {
  const tabs = [
    { value: 'finance', label: 'Finance Analytics', icon: DollarSign, content: <FinanceAnalyticsTab /> },
    { value: 'referrals', label: 'Referral Analytics', icon: Users, content: <ReferralAnalyticsTab /> },
  ];

  return (
    <AdminPageShell
      title="Analytics"
      subtitle="Charts and KPIs - Finance and referral performance"
      tabs={tabs}
      defaultTab="finance"
      data-testid="analytics-page"
    />
  );
}

export default AnalyticsPage;
