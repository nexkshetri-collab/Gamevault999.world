import React, { useEffect, useState } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatCard } from '@/components/admin/StatCard';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { EmptyState, NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { 
  Users, DollarSign, Gamepad2, ArrowDownToLine, ArrowUpFromLine,
  AlertTriangle, TrendingUp, Clock, RefreshCcw, ExternalLink
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import analyticsService from '@/services/analyticsService';
import paymentRequestsService from '@/services/paymentRequestsService';
import securityService from '@/services/securityService';
import LiveActivityFeed from '@/components/admin/LiveActivityFeed';

export function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [pendingApprovals, setPendingApprovals] = useState({ data: [], notAvailable: false });
  const [riskAlerts, setRiskAlerts] = useState({ data: [], notAvailable: false });
  const [statsNotAvailable, setStatsNotAvailable] = useState(false);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    
    // Load all data in parallel
    const [statsRes, pendingRes, riskRes] = await Promise.all([
      analyticsService.getDashboardStats(),
      paymentRequestsService.list({ status: 'pending', limit: 5 }),
      securityService.getRiskAlerts({ limit: 5 }),
    ]);

    if (statsRes.success) {
      setStats(statsRes.data);
    } else if (statsRes.notAvailable) {
      setStatsNotAvailable(true);
    }

    if (pendingRes.success) {
      // Handle both array format and {items: [...]} format
      const pendingData = Array.isArray(pendingRes.data) ? pendingRes.data : (pendingRes.data?.items || []);
      setPendingApprovals({ data: pendingData, notAvailable: false });
    } else if (pendingRes.notAvailable) {
      setPendingApprovals({ data: [], notAvailable: true });
    }

    if (riskRes.success) {
      // Handle both array format and {items: [...]} format
      const riskData = Array.isArray(riskRes.data) ? riskRes.data : (riskRes.data?.items || []);
      setRiskAlerts({ data: riskData, notAvailable: false });
    } else if (riskRes.notAvailable) {
      setRiskAlerts({ data: [], notAvailable: true });
    }

    setLoading(false);
  };

  const pendingColumns = [
    { key: 'id', label: 'ID', render: (item) => <span className="font-mono-data text-xs">{item.id?.slice(0, 8)}...</span> },
    { key: 'type', label: 'Type', render: (item) => <Badge variant="outline">{item.type || 'N/A'}</Badge> },
    { key: 'amount', label: 'Amount', render: (item) => <span className="font-mono-data">${item.amount?.toFixed(2) || '0.00'}</span> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'pending'} /> },
    { key: 'created_at', label: 'Time', render: (item) => item.created_at ? new Date(item.created_at).toLocaleTimeString() : 'N/A' },
  ];

  const riskColumns = [
    { key: 'user_id', label: 'User', render: (item) => <span className="font-mono-data text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'type', label: 'Alert Type' },
    { key: 'severity', label: 'Severity', render: (item) => <StatusBadge status={item.severity || 'medium'} /> },
    { key: 'message', label: 'Message', className: 'max-w-[200px] truncate' },
  ];

  return (
    <div className="flex-1 flex flex-col" data-testid="admin-dashboard">
      <AdminHeader 
        title="Dashboard" 
        subtitle="Overview of platform activity"
      />
      
      <div className="flex-1 p-4 md:p-6 space-y-4 md:space-y-6 overflow-x-hidden">
        {/* KPI Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statsNotAvailable ? (
            <div className="col-span-full">
              <Card className="bg-yellow-500/10 border-yellow-500/30">
                <CardContent className="p-4 flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-500" />
                  <span className="text-sm text-yellow-500">Analytics endpoints not available in contract. Showing placeholder stats.</span>
                </CardContent>
              </Card>
            </div>
          ) : null}
          
          <StatCard
            title="Total Users"
            value={loading ? null : (stats?.total_users?.toLocaleString() || '—')}
            change={stats?.users_change}
            changeType={stats?.users_change > 0 ? 'positive' : 'neutral'}
            icon={Users}
            loading={loading}
          />
          <StatCard
            title="Total Deposits"
            value={loading ? null : (stats?.total_deposits ? `$${stats.total_deposits.toLocaleString()}` : '—')}
            change={stats?.deposits_change}
            changeType={stats?.deposits_change > 0 ? 'positive' : 'neutral'}
            icon={ArrowDownToLine}
            loading={loading}
          />
          <StatCard
            title="Total Withdrawals"
            value={loading ? null : (stats?.total_withdrawals ? `$${stats.total_withdrawals.toLocaleString()}` : '—')}
            change={stats?.withdrawals_change}
            changeType={stats?.withdrawals_change > 0 ? 'positive' : 'neutral'}
            icon={ArrowUpFromLine}
            loading={loading}
          />
          <StatCard
            title="Active Games"
            value={loading ? null : (stats?.active_games?.toLocaleString() || '—')}
            icon={Gamepad2}
            loading={loading}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pending Approvals */}
          <Card className="admin-card">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="font-heading text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-primary" />
                Pending Approvals
              </CardTitle>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => navigate('/admin/payment-requests')}
                data-testid="view-all-pending-btn"
              >
                View All
                <ExternalLink className="w-4 h-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              {pendingApprovals.notAvailable ? (
                <NotAvailableState feature="Payment requests" />
              ) : (
                <DataTableOrCards
                  columns={pendingColumns}
                  data={pendingApprovals.data}
                  loading={loading}
                  emptyMessage="No pending approvals"
                  onRowClick={(item) => navigate(`/admin/payment-requests?id=${item.id}`)}
                />
              )}
            </CardContent>
          </Card>

          {/* Risk Alerts */}
          <Card className="admin-card">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="font-heading text-lg flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-yellow-500" />
                Risk Alerts
              </CardTitle>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => navigate('/admin/security')}
                data-testid="view-all-risks-btn"
              >
                View All
                <ExternalLink className="w-4 h-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              {riskAlerts.notAvailable ? (
                <NotAvailableState feature="Security alerts" />
              ) : (
                <DataTableOrCards
                  columns={riskColumns}
                  data={riskAlerts.data}
                  loading={loading}
                  emptyMessage="No active risk alerts"
                  onRowClick={(item) => navigate(`/admin/security?alert=${item.id}`)}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="font-heading text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => navigate('/admin/users')} data-testid="quick-action-users">
                <Users className="w-4 h-4 mr-2" />
                Manage Users
              </Button>
              <Button variant="outline" onClick={() => navigate('/admin/deposits')} data-testid="quick-action-deposits">
                <ArrowDownToLine className="w-4 h-4 mr-2" />
                Review Deposits
              </Button>
              <Button variant="outline" onClick={() => navigate('/admin/withdrawals')} data-testid="quick-action-withdrawals">
                <ArrowUpFromLine className="w-4 h-4 mr-2" />
                Review Withdrawals
              </Button>
              <Button variant="outline" onClick={() => navigate('/admin/integrations')} data-testid="quick-action-integrations">
                <TrendingUp className="w-4 h-4 mr-2" />
                Check Integrations
              </Button>
              <Button variant="ghost" onClick={loadDashboardData} data-testid="refresh-dashboard-btn">
                <RefreshCcw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Live Activity Feed - Real-time WebSocket notifications */}
        <LiveActivityFeed />
      </div>
    </div>
  );
}

export default Dashboard;
