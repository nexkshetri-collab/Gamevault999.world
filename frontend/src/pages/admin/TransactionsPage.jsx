import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { format } from 'date-fns';
import { 
  RefreshCcw, Calendar as CalendarIcon, Download, ArrowDownToLine, 
  ArrowUpFromLine, Gamepad2, Gift, Users, DollarSign
} from 'lucide-react';
import transactionsService from '@/services/transactionsService';

const TX_TYPES = [
  { value: 'all', label: 'All Types' },
  { value: 'deposit', label: 'Deposits' },
  { value: 'withdrawal', label: 'Withdrawals' },
  { value: 'game_load', label: 'Game Loads' },
  { value: 'game_redeem', label: 'Game Redeems' },
  { value: 'referral', label: 'Referral' },
  { value: 'reward', label: 'Rewards' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Status' },
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export function TransactionsPage() {
  const [activeTab, setActiveTab] = useState('all');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedTx, setSelectedTx] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    loadTransactions();
  }, [activeTab, typeFilter, statusFilter]);

  const loadTransactions = async () => {
    setLoading(true);
    const params = {};
    if (typeFilter && typeFilter !== 'all') params.type = typeFilter;
    if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
    if (dateRange.from) params.from_date = dateRange.from.toISOString();
    if (dateRange.to) params.to_date = dateRange.to.toISOString();

    let res;
    switch (activeTab) {
      case 'deposits':
        res = await transactionsService.getDeposits(params);
        break;
      case 'withdrawals':
        res = await transactionsService.getWithdrawals(params);
        break;
      case 'game_loads':
        res = await transactionsService.getGameLoads(params);
        break;
      case 'game_redeems':
        res = await transactionsService.getGameRedeems(params);
        break;
      case 'referrals':
        res = await transactionsService.getReferralLedger(params);
        break;
      case 'rewards':
        res = await transactionsService.getRewardsLedger(params);
        break;
      default:
        res = await transactionsService.getAll(params);
    }

    if (res.success) {
      // Handle different response formats from various endpoints
      const data = res.data?.transactions || res.data?.deposits || res.data?.withdrawals || 
                   res.data?.game_loads || res.data?.game_redeems || res.data?.ledger ||
                   res.data?.items || res.data || [];
      setTransactions(Array.isArray(data) ? data : []);
      setNotAvailable(false);
    } else if (res.notAvailable) {
      setNotAvailable(true);
      setTransactions([]);
    }
    setLoading(false);
  };

  const handleTxClick = (tx) => {
    setSelectedTx(tx);
    setDrawerOpen(true);
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'deposit': return <ArrowDownToLine className="w-4 h-4 text-secondary" />;
      case 'withdrawal': return <ArrowUpFromLine className="w-4 h-4 text-destructive" />;
      case 'game_load': return <Gamepad2 className="w-4 h-4 text-primary" />;
      case 'game_redeem': return <Gamepad2 className="w-4 h-4 text-yellow-500" />;
      case 'referral': return <Users className="w-4 h-4 text-blue-500" />;
      case 'reward': return <Gift className="w-4 h-4 text-pink-500" />;
      default: return <DollarSign className="w-4 h-4" />;
    }
  };

  const columns = [
    { 
      key: 'type', 
      label: 'Type',
      render: (item) => (
        <div className="flex items-center gap-2">
          {getTypeIcon(item.type)}
          <Badge variant="outline">{item.type || 'N/A'}</Badge>
        </div>
      )
    },
    { key: 'id', label: 'ID', render: (item) => <span className="font-mono-data text-xs">{item.id?.slice(0, 8)}...</span> },
    { key: 'user_id', label: 'User', render: (item) => <span className="text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { 
      key: 'amount', 
      label: 'Amount', 
      render: (item) => (
        <span className={`font-mono-data font-medium ${item.type === 'deposit' || item.type === 'game_redeem' || item.type === 'commission' ? 'text-green-400' : item.type === 'withdrawal' || item.type === 'game_load' ? 'text-red-400' : 'text-foreground'}`}>
          ${item.amount?.toFixed(2) || '0.00'}
        </span>
      )
    },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'pending'} /> },
    { key: 'created_at', label: 'Date', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A' },
  ];

  // Mobile card render
  const mobileCardRender = (item) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {getTypeIcon(item.type)}
          <Badge variant="outline">{item.type}</Badge>
        </div>
        <StatusBadge status={item.status || 'pending'} />
      </div>
      <div className="flex justify-between items-center">
        <span className="text-xs text-muted-foreground">Amount</span>
        <span className={`font-mono-data font-bold text-lg ${item.type === 'deposit' || item.type === 'game_redeem' || item.type === 'commission' ? 'text-green-400' : item.type === 'withdrawal' || item.type === 'game_load' ? 'text-red-400' : 'text-foreground'}`}>
          ${item.amount?.toFixed(2)}
        </span>
      </div>
      <div className="flex justify-between items-center">
        <span className="text-xs text-muted-foreground">User</span>
        <code className="text-xs">{item.user_id?.slice(0, 12)}...</code>
      </div>
      <div className="flex justify-between items-center">
        <span className="text-xs text-muted-foreground">Date</span>
        <span className="text-xs">{item.created_at ? new Date(item.created_at).toLocaleString() : 'N/A'}</span>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col" data-testid="transactions-page">
      <AdminHeader title="Transactions" subtitle="Unified transaction history explorer" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-7 w-full">
            <TabsTrigger value="all" data-testid="tab-all">All</TabsTrigger>
            <TabsTrigger value="deposits" data-testid="tab-deposits">Deposits</TabsTrigger>
            <TabsTrigger value="withdrawals" data-testid="tab-withdrawals">Withdrawals</TabsTrigger>
            <TabsTrigger value="game_loads" data-testid="tab-game-loads">Game Loads</TabsTrigger>
            <TabsTrigger value="game_redeems" data-testid="tab-game-redeems">Redeems</TabsTrigger>
            <TabsTrigger value="referrals" data-testid="tab-referrals">Referrals</TabsTrigger>
            <TabsTrigger value="rewards" data-testid="tab-rewards">Rewards</TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Filters */}
        <Card className="admin-card">
          <CardContent className="p-4 space-y-4">
            <FiltersBar
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search by ID, user..."
              filters={[
                {
                  key: 'status',
                  label: 'Status',
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: STATUS_OPTIONS.slice(1),
                },
              ]}
              onClearFilters={() => { setSearchQuery(''); setStatusFilter('all'); setDateRange({ from: null, to: null }); }}
            />
            
            {/* Date Range */}
            <div className="flex flex-wrap items-center gap-3">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-[180px] justify-start" data-testid="date-from-picker">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange.from ? format(dateRange.from, "MMM dd, yyyy") : "From date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={dateRange.from}
                    onSelect={(date) => setDateRange({ ...dateRange, from: date })}
                  />
                </PopoverContent>
              </Popover>
              <span className="text-muted-foreground">to</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-[180px] justify-start" data-testid="date-to-picker">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange.to ? format(dateRange.to, "MMM dd, yyyy") : "To date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={dateRange.to}
                    onSelect={(date) => setDateRange({ ...dateRange, to: date })}
                  />
                </PopoverContent>
              </Popover>
              <Button onClick={loadTransactions} data-testid="apply-filters-btn">Apply</Button>
              <Button variant="outline" onClick={loadTransactions} data-testid="refresh-transactions-btn">
                <RefreshCcw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Transactions Table/Cards */}
        {notAvailable ? (
          <NotAvailableState feature={`${activeTab} transactions`} />
        ) : (
          <DataTableOrCards
            columns={columns}
            data={transactions.filter(tx => 
              !searchQuery ||
              tx.id?.includes(searchQuery) ||
              tx.user_id?.includes(searchQuery)
            )}
            loading={loading}
            emptyMessage="No transactions found"
            onRowClick={handleTxClick}
            mobileCardRender={mobileCardRender}
          />
        )}
      </div>

      {/* Transaction Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Transaction Details"
        description={`ID: ${selectedTx?.id || 'N/A'}`}
        size="lg"
      >
        {selectedTx && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-muted-foreground">Type</Label>
                <div className="flex items-center gap-2">
                  {getTypeIcon(selectedTx.type)}
                  <Badge variant="outline" className="text-base">{selectedTx.type}</Badge>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Amount</Label>
                <p className="font-mono-data text-2xl font-bold">${selectedTx.amount?.toFixed(2)}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Status</Label>
                <StatusBadge status={selectedTx.status} />
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">User ID</Label>
                <code className="text-sm bg-muted px-2 py-1 rounded">{selectedTx.user_id}</code>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Created</Label>
                <p className="text-sm">{selectedTx.created_at ? new Date(selectedTx.created_at).toLocaleString() : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-muted-foreground">Updated</Label>
                <p className="text-sm">{selectedTx.updated_at ? new Date(selectedTx.updated_at).toLocaleString() : 'N/A'}</p>
              </div>
            </div>

            <Separator />

            {/* Additional Details based on type */}
            {selectedTx.type === 'deposit' && (
              <div className="space-y-4">
                <Label className="text-lg font-heading">Deposit Details</Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Payment Method</Label>
                    <Badge>{selectedTx.payment_method || 'N/A'}</Badge>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Bonus Applied</Label>
                    <p className="font-mono-data text-secondary">+${selectedTx.bonus_amount?.toFixed(2) || '0.00'}</p>
                  </div>
                </div>
              </div>
            )}

            {selectedTx.type === 'withdrawal' && (
              <div className="space-y-4">
                <Label className="text-lg font-heading">Withdrawal Details</Label>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Fee</Label>
                    <p className="font-mono-data">${selectedTx.fee?.toFixed(2) || '0.00'}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Voided</Label>
                    <p className="font-mono-data text-destructive">${selectedTx.voided_amount?.toFixed(2) || '0.00'}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Net Payout</Label>
                    <p className="font-mono-data text-secondary">${((selectedTx.amount || 0) - (selectedTx.fee || 0) - (selectedTx.voided_amount || 0)).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            )}

            {(selectedTx.type === 'game_load' || selectedTx.type === 'game_redeem') && (
              <div className="space-y-4">
                <Label className="text-lg font-heading">Game Details</Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Provider</Label>
                    <Badge>{selectedTx.provider_code || 'N/A'}</Badge>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Game</Label>
                    <p className="text-sm">{selectedTx.game_name || selectedTx.game_id || 'N/A'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Meta/Notes */}
            {selectedTx.notes && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Notes</Label>
                <Card className="bg-muted/30">
                  <CardContent className="p-4">
                    <p className="text-sm">{selectedTx.notes}</p>
                  </CardContent>
                </Card>
              </div>
            )}

            {selectedTx.meta && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Metadata</Label>
                <Card className="bg-muted/30">
                  <CardContent className="p-4">
                    <pre className="text-xs overflow-auto max-h-32 whitespace-pre-wrap font-mono-data">
                      {JSON.stringify(selectedTx.meta, null, 2)}
                    </pre>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export default TransactionsPage;
