import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  AlertTriangle, RefreshCw, DollarSign, TrendingDown, Calendar, User, Search
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useAdmin } from '@/context/AdminContext';
import api from '@/services/api';
import { toast } from 'sonner';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

export default function VoidedAmountsPage() {
  const { adminId } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30d');
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      // Phase 3: Bearer token added automatically by api.js
      const [summaryRes, txRes] = await Promise.all([
        api.get(`/admin/analytics/voided-amounts/summary?period=${period}`),
        api.get('/admin/analytics/voided-amounts?limit=100')
      ]);
      setSummary(summaryRes);
      setTransactions(txRes.voided_transactions || []);
    } catch (e) {
      console.error('Failed to load voided amounts:', e);
      toast.error('Failed to load audit data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [period]);

  const formatCurrency = (v) => `$${(v || 0).toFixed(2)}`;
  const formatDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const formatDateTime = (d) => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const filteredTx = transactions.filter(tx => 
    !searchQuery || 
    tx.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    tx.id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6" data-testid="voided-amounts-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-orange-400" />
            Voided Amounts Audit
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Track amounts voided by game rules (10x multiplier cap)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-white/5 rounded-lg p-1">
            {['7d', '30d', '90d'].map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  period === p ? 'bg-orange-500 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border-orange-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Total Voided ({period})</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {formatCurrency(summary?.total_voided_amount || summary?.total_voided)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-orange-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-500/10 to-pink-500/10 border-red-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Voided Transactions</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {summary?.voided_count || 0}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-red-500/20 flex items-center justify-center">
                <TrendingDown className="w-5 h-5 text-red-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500/10 to-yellow-500/10 border-amber-500/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Avg per Transaction</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {formatCurrency(summary?.voided_count ? ((summary.total_voided_amount || summary.total_voided || 0) / summary.voided_count) : 0)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card className="bg-white/5 border-white/10">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2 text-white">
            <TrendingDown className="w-5 h-5 text-orange-400" />
            Voided Amounts Trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            {(summary?.daily_breakdown?.length > 0 || summary?.daily?.length > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary.daily_breakdown || summary.daily}>
                  <defs>
                    <linearGradient id="voidedGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="date" tickFormatter={formatDate} stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
                  <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
                    labelFormatter={formatDate}
                    formatter={(v) => [formatCurrency(v), 'Voided']}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#f97316" fillOpacity={1} fill="url(#voidedGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                No voided amounts in this period
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Transactions Table */}
      <Card className="bg-white/5 border-white/10">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2 text-white">
            <AlertTriangle className="w-5 h-5 text-orange-400" />
            Voided Transactions
          </CardTitle>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <Input
              placeholder="Search by username..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-white/5 border-white/10"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 text-xs border-b border-white/10">
                  <th className="text-left pb-3 font-medium">Date</th>
                  <th className="text-left pb-3 font-medium">User</th>
                  <th className="text-left pb-3 font-medium">Type</th>
                  <th className="text-right pb-3 font-medium">Original</th>
                  <th className="text-right pb-3 font-medium">Voided</th>
                  <th className="text-right pb-3 font-medium">Final</th>
                  <th className="text-left pb-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.length > 0 ? (
                  filteredTx.map((tx, idx) => (
                    <tr key={tx.id || idx} className="border-b border-white/5 hover:bg-white/5">
                      <td className="py-3 text-gray-400">{formatDateTime(tx.created_at)}</td>
                      <td className="py-3">
                        <span className="text-white font-medium flex items-center gap-1">
                          <User className="w-3 h-3 text-gray-500" />
                          {tx.username}
                        </span>
                      </td>
                      <td className="py-3">
                        <Badge variant="outline" className="text-xs">
                          {tx.type || 'redeem'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right text-white">
                        {formatCurrency((tx.amount || 0) + (tx.voided_amount || 0))}
                      </td>
                      <td className="py-3 text-right text-orange-400 font-medium">
                        -{formatCurrency(tx.voided_amount)}
                      </td>
                      <td className="py-3 text-right text-emerald-400">
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3">
                        <span className="text-gray-400 text-xs">
                          {tx.void_reason || '10x multiplier cap'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-gray-500">
                      <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      No voided transactions found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
