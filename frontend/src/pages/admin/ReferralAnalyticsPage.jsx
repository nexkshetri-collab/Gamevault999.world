import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Users, TrendingUp, DollarSign, Award, RefreshCw, 
  ArrowUpRight, ArrowDownRight, Lock, Crown, BarChart3, PieChart
} from 'lucide-react';
import { useAdmin } from '@/context/AdminContext';
import api from '@/services/api';
import { toast } from 'sonner';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart
} from 'recharts';

const TIER_COLORS = {
  'Starter': '#6b7280',
  'Bronze': '#cd7f32',
  'Silver': '#c0c0c0',
  'Gold': '#ffd700',
  'Platinum': '#e5e4e2',
  'Diamond': '#b9f2ff'
};

const PIE_COLORS = ['#6b7280', '#cd7f32', '#c0c0c0', '#ffd700', '#e5e4e2', '#b9f2ff'];

export default function ReferralAnalyticsPage() {
  const { adminId } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30d');
  const [overview, setOverview] = useState(null);
  const [topReferrers, setTopReferrers] = useState([]);
  const [commissionTrends, setCommissionTrends] = useState([]);
  const [referralTrends, setReferralTrends] = useState([]);
  const [tierDistribution, setTierDistribution] = useState([]);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      // Phase 3: X-Admin-ID removed - Bearer token added automatically by api.js
      const [overviewRes, topRes, trendsRes, refTrendsRes, distRes] = await Promise.all([
        api.get(`/admin/analytics/referrals/overview?period=${period}`),
        api.get('/admin/analytics/referrals/top-referrers?limit=10'),
        api.get(`/admin/analytics/referrals/commission-trends?period=${period}`),
        api.get(`/admin/analytics/charts/referrals?period=${period}`),
        api.get('/admin/analytics/referrals/tier-distribution')
      ]);
      
      // Map backend response fields to frontend expected fields
      setOverview({
        total_referrers: overviewRes?.total_referrers || 0,
        total_referred_users: overviewRes?.total_referred || overviewRes?.total_referred_users || 0,
        new_referrals_in_period: overviewRes?.new_referrals || overviewRes?.new_referrals_in_period || 0,
        total_commission_all_time: overviewRes?.total_commissions_paid || overviewRes?.total_commission_all_time || 0,
        commission_in_period: overviewRes?.commission_in_period || overviewRes?.total_commissions_paid || 0,
        locked_commission: overviewRes?.locked_commission || 0
      });
      
      // Map referrers response
      const referrers = topRes?.referrers || topRes?.top_referrers || [];
      setTopReferrers(referrers.map(r => ({
        user_id: r.id || r.user_id,
        username: r.username,
        referral_code: r.referral_code || 'N/A',
        tier: r.tier || 'Starter',
        direct_referrals: r.referral_count || r.direct_referrals || 0,
        total_commission: r.total_commission || 0,
        locked_commission: r.locked_commission || 0
      })));
      
      // Map commission trends - backend returns 'trends' not 'chart_data'
      setCommissionTrends(trendsRes?.trends || trendsRes?.chart_data || []);
      
      // Map referral trends - backend returns 'data' with '_id' for date
      const refData = refTrendsRes?.data || refTrendsRes?.chart_data || [];
      setReferralTrends(refData.map(r => ({
        date: r._id || r.date,
        count: r.count || 0
      })));
      
      setTierDistribution(distRes?.distribution || []);
    } catch (e) {
      console.error('Failed to load analytics:', e);
      toast.error('Failed to load referral analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [period]);

  const formatCurrency = (value) => {
    if (value === undefined || value === null) return '$0.00';
    return `$${Math.abs(value).toFixed(2)}`;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getTierBadge = (tier) => {
    const colors = {
      'Starter': 'bg-gray-500/20 text-gray-400',
      'Bronze': 'bg-orange-500/20 text-orange-400',
      'Silver': 'bg-gray-300/20 text-gray-300',
      'Gold': 'bg-yellow-500/20 text-yellow-400',
      'Platinum': 'bg-purple-500/20 text-purple-300',
      'Diamond': 'bg-cyan-500/20 text-cyan-300'
    };
    return colors[tier] || 'bg-gray-500/20 text-gray-400';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6" data-testid="referral-analytics-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-violet-400" />
            Referral Analytics
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Detailed insights into your referral program performance
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-white/5 rounded-lg p-1">
            {['7d', '30d', '90d'].map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  period === p 
                    ? 'bg-violet-500 text-white' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={loadAnalytics}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-violet-500/10 to-purple-500/10 border-violet-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Total Referrers</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {overview?.total_referrers || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-violet-500/20 flex items-center justify-center">
                <Users className="w-5 h-5 text-violet-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-500/10 to-green-500/10 border-emerald-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Total Referred Users</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {overview?.total_referred_users || 0}
                </p>
                <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" />
                  +{overview?.new_referrals_in_period || 0} this {period}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500/10 to-yellow-500/10 border-amber-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Total Commission Paid</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {formatCurrency(overview?.total_commission_all_time)}
                </p>
                <p className="text-xs text-amber-400 mt-1">
                  {formatCurrency(overview?.commission_in_period)} this {period}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border-orange-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Locked Commission</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {formatCurrency(overview?.locked_commission)}
                </p>
                <p className="text-xs text-orange-400 mt-1 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  7-day unlock period
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
                <Lock className="w-5 h-5 text-orange-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Commission Trends Chart */}
        <Card className="bg-white/5 border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-white">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              Commission Trends
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              {commissionTrends.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={commissionTrends}>
                    <defs>
                      <linearGradient id="commissionGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={formatDate}
                      stroke="#6b7280"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                    />
                    <YAxis 
                      stroke="#6b7280"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1f2937', 
                        border: '1px solid #374151',
                        borderRadius: '8px'
                      }}
                      labelFormatter={formatDate}
                      formatter={(value) => [formatCurrency(value), 'Commission']}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="amount" 
                      stroke="#10b981" 
                      fillOpacity={1}
                      fill="url(#commissionGradient)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No commission data available
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* New Referrals Chart */}
        <Card className="bg-white/5 border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-white">
              <Users className="w-5 h-5 text-violet-400" />
              New Referrals
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              {referralTrends.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={referralTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={formatDate}
                      stroke="#6b7280"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                    />
                    <YAxis 
                      stroke="#6b7280"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1f2937', 
                        border: '1px solid #374151',
                        borderRadius: '8px'
                      }}
                      labelFormatter={formatDate}
                      formatter={(value) => [value, 'New Referrals']}
                    />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  No referral data available
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Referrers */}
        <Card className="lg:col-span-2 bg-white/5 border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-white">
              <Crown className="w-5 h-5 text-yellow-400" />
              Top Referrers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-400 text-xs border-b border-white/10">
                    <th className="text-left pb-3 font-medium">Rank</th>
                    <th className="text-left pb-3 font-medium">Username</th>
                    <th className="text-left pb-3 font-medium">Tier</th>
                    <th className="text-right pb-3 font-medium">Referrals</th>
                    <th className="text-right pb-3 font-medium">Commission</th>
                    <th className="text-right pb-3 font-medium">Locked</th>
                  </tr>
                </thead>
                <tbody>
                  {topReferrers.length > 0 ? (
                    topReferrers.map((referrer, idx) => (
                      <tr key={referrer.user_id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="py-3">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            idx === 0 ? 'bg-yellow-500 text-black' :
                            idx === 1 ? 'bg-gray-300 text-black' :
                            idx === 2 ? 'bg-orange-600 text-white' :
                            'bg-gray-600 text-white'
                          }`}>
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-3">
                          <span className="text-white font-medium">{referrer.username}</span>
                          <span className="text-gray-500 text-xs ml-2">({referrer.referral_code})</span>
                        </td>
                        <td className="py-3">
                          <Badge className={getTierBadge(referrer.tier)}>
                            {referrer.tier}
                          </Badge>
                        </td>
                        <td className="py-3 text-right text-white">{referrer.direct_referrals}</td>
                        <td className="py-3 text-right text-emerald-400 font-medium">
                          {formatCurrency(referrer.total_commission)}
                        </td>
                        <td className="py-3 text-right text-orange-400">
                          {formatCurrency(referrer.locked_commission)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="py-8 text-center text-gray-500">
                        No referrers found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Tier Distribution */}
        <Card className="bg-white/5 border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-white">
              <PieChart className="w-5 h-5 text-cyan-400" />
              Tier Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              {tierDistribution.length > 0 && tierDistribution.some(t => t.count > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={tierDistribution.filter(t => t.count > 0)}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="count"
                      nameKey="tier"
                      label={({ tier, count }) => `${tier}: ${count}`}
                      labelLine={false}
                    >
                      {tierDistribution.filter(t => t.count > 0).map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={TIER_COLORS[entry.tier] || PIE_COLORS[index % PIE_COLORS.length]} 
                        />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1f2937', 
                        border: '1px solid #374151',
                        borderRadius: '8px'
                      }}
                      formatter={(value, name) => [value, name]}
                    />
                  </RechartsPieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                  <PieChart className="w-12 h-12 mb-2 opacity-30" />
                  <p>No tier data available</p>
                </div>
              )}
            </div>
            {/* Legend */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              {tierDistribution.map((tier) => (
                <div key={tier.tier} className="flex items-center gap-2">
                  <div 
                    className="w-3 h-3 rounded-full" 
                    style={{ backgroundColor: TIER_COLORS[tier.tier] || '#6b7280' }}
                  />
                  <span className="text-gray-400">{tier.tier}</span>
                  <span className="text-white font-medium ml-auto">{tier.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
