/**
 * Ledger Page - Unified transaction history
 * 
 * Canonical home for ALL transaction history:
 * - Wallet Ledger (money controlled by app)
 * - Game Transfers (value inside provider/game credits)
 * - Voids & Adjustments
 * - Linked Transfers (wallet↔game correlation)
 * 
 * This page is READ-ONLY. No approval actions here.
 */
import React, { useState, useEffect } from 'react';
import { AdminPageShell, useQueryState } from '@/components/admin/AdminPageShell';
import { EntityList, LedgerBadge } from '@/components/admin/EntityList';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Wallet, Gamepad2, AlertTriangle, Link2, ExternalLink,
  ArrowRight, User, Calendar, DollarSign
} from 'lucide-react';

// Services
import transactionsService from '@/services/transactionsService';

const WALLET_TYPES = [
  'deposit', 'withdrawal', 'deposit_bonus', 'referral_commission',
  'wallet_adjustment', 'withdrawal_fee', 'redeem_fee'
];

const GAME_TYPES = [
  'game_load', 'game_redeem', 'webhook_order', 'webhook_order_blocked'
];

// ============ WALLET LEDGER TAB ============
function WalletLedgerTab() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [statusFilter, setStatusFilter] = useQueryState('status', 'all');
  const [typeFilter, setTypeFilter] = useQueryState('type', 'all');
  const [selectedTx, setSelectedTx] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => { loadTransactions(); }, [statusFilter, typeFilter]);

  const loadTransactions = async () => {
    setLoading(true);
    const params = {};
    if (statusFilter !== 'all') params.status = statusFilter;
    if (typeFilter !== 'all') params.type = typeFilter;
    
    const res = await transactionsService.list(params);
    if (res.success) {
      // Filter to wallet-related transactions only
      const allTx = res.data?.items || res.data || [];
      const walletTx = allTx.filter(tx => WALLET_TYPES.includes(tx.type));
      setTransactions(walletTx);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const columns = [
    { 
      key: 'type', 
      label: 'Type', 
      render: (item) => (
        <div className="flex items-center gap-2">
          <LedgerBadge type="wallet" />
          <span className="capitalize text-sm">{item.type?.replace(/_/g, ' ')}</span>
        </div>
      )
    },
    { key: 'amount', label: 'Amount', render: (item) => (
      <span className={`font-mono ${item.amount >= 0 ? 'text-green-500' : 'text-red-500'}`}>
        {item.amount >= 0 ? '+' : ''}{item.amount?.toFixed(2)}
      </span>
    )},
    { key: 'description', label: 'Description', render: (item) => <span className="text-sm text-muted-foreground truncate max-w-[200px]">{item.description || '—'}</span> },
    { key: 'user_id', label: 'User', render: (item) => <span className="font-mono text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'status', label: 'Status', render: (item) => <StatusBadge status={item.status || 'completed'} /> },
    { key: 'created_at', label: 'Date', render: (item) => new Date(item.created_at).toLocaleDateString() },
  ];

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search wallet transactions..."
        statusOptions={[
          { value: 'all', label: 'All Statuses' },
          { value: 'completed', label: 'Completed' },
          { value: 'pending', label: 'Pending' },
          { value: 'failed', label: 'Failed' },
        ]}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        extraFilters={
          <select 
            value={typeFilter} 
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            <option value="all">All Types</option>
            {WALLET_TYPES.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        }
        onRefresh={loadTransactions}
      />
      
      <EntityList
        columns={columns}
        data={transactions}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No wallet transactions"
        emptyDescription="There are no wallet transactions matching your filters."
        onRowClick={(item) => { setSelectedTx(item); setDrawerOpen(true); }}
        data-testid="wallet-ledger-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Wallet Transaction Details"
      >
        {selectedTx && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <LedgerBadge type="wallet" />
              <span className="text-lg font-semibold capitalize">{selectedTx.type?.replace(/_/g, ' ')}</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div><Label className="text-muted-foreground">ID</Label><p className="font-mono text-sm">{selectedTx.id}</p></div>
              <div><Label className="text-muted-foreground">Amount</Label>
                <p className={`font-mono ${selectedTx.amount >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  ${selectedTx.amount?.toFixed(2)}
                </p>
              </div>
              <div><Label className="text-muted-foreground">User ID</Label><p className="font-mono text-sm">{selectedTx.user_id}</p></div>
              <div><Label className="text-muted-foreground">Status</Label><StatusBadge status={selectedTx.status || 'completed'} /></div>
              <div className="col-span-2"><Label className="text-muted-foreground">Description</Label><p>{selectedTx.description || '—'}</p></div>
              <div><Label className="text-muted-foreground">Reference ID</Label><p className="font-mono text-sm">{selectedTx.reference_id || '—'}</p></div>
              <div><Label className="text-muted-foreground">Created</Label><p>{new Date(selectedTx.created_at).toLocaleString()}</p></div>
            </div>
            
            <Separator />
            
            <p className="text-xs text-muted-foreground">
              This is a read-only view. Workflow actions are available in the Operations page.
            </p>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ GAME TRANSFERS TAB ============
function GameTransfersTab() {
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [typeFilter, setTypeFilter] = useQueryState('type', 'all');
  const [selectedTx, setSelectedTx] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => { loadTransfers(); }, [typeFilter]);

  const loadTransfers = async () => {
    setLoading(true);
    const params = {};
    if (typeFilter !== 'all') params.type = typeFilter;
    
    const res = await transactionsService.list(params);
    if (res.success) {
      // Filter to game-related transactions only
      const allTx = res.data?.items || res.data || [];
      const gameTx = allTx.filter(tx => GAME_TYPES.includes(tx.type));
      setTransfers(gameTx);
    } else if (res.notAvailable) {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const columns = [
    { 
      key: 'type', 
      label: 'Type', 
      render: (item) => (
        <div className="flex items-center gap-2">
          <LedgerBadge type="game" />
          <span className="capitalize text-sm">{item.type?.replace(/_/g, ' ')}</span>
        </div>
      )
    },
    { key: 'game_code', label: 'Game', render: (item) => (
      <Badge variant="outline" className="font-mono text-xs">
        {item.game_code || '—'}
      </Badge>
    )},
    { key: 'wallet_amount', label: 'Wallet', render: (item) => (
      <span className={`font-mono ${(item.wallet_amount || 0) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
        ${Math.abs(item.wallet_amount || item.amount || 0).toFixed(2)}
      </span>
    )},
    { key: 'bonus_amount', label: 'Bonus', render: (item) => (
      <span className="font-mono text-purple-400">
        ${(item.bonus_amount || 0).toFixed(2)}
      </span>
    )},
    { key: 'user_id', label: 'User', render: (item) => <span className="font-mono text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'created_at', label: 'Date', render: (item) => new Date(item.created_at).toLocaleDateString() },
  ];

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search game transfers..."
        extraFilters={
          <select 
            value={typeFilter} 
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            <option value="all">All Types</option>
            {GAME_TYPES.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        }
        onRefresh={loadTransfers}
      />
      
      <EntityList
        columns={columns}
        data={transfers}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No game transfers"
        emptyDescription="There are no game transfers matching your filters."
        onRowClick={(item) => { setSelectedTx(item); setDrawerOpen(true); }}
        data-testid="game-transfers-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Game Transfer Details"
      >
        {selectedTx && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <LedgerBadge type="game" />
              <span className="text-lg font-semibold capitalize">{selectedTx.type?.replace(/_/g, ' ')}</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div><Label className="text-muted-foreground">ID</Label><p className="font-mono text-sm">{selectedTx.id}</p></div>
              <div><Label className="text-muted-foreground">Game</Label><Badge variant="outline">{selectedTx.game_code || '—'}</Badge></div>
              <div><Label className="text-muted-foreground">Wallet Amount</Label>
                <p className={`font-mono ${(selectedTx.wallet_amount || 0) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  ${(selectedTx.wallet_amount || selectedTx.amount || 0).toFixed(2)}
                </p>
              </div>
              <div><Label className="text-muted-foreground">Bonus Amount</Label>
                <p className="font-mono text-purple-400">${(selectedTx.bonus_amount || 0).toFixed(2)}</p>
              </div>
              <div><Label className="text-muted-foreground">User ID</Label><p className="font-mono text-sm">{selectedTx.user_id}</p></div>
              <div><Label className="text-muted-foreground">Status</Label><StatusBadge status={selectedTx.status || 'completed'} /></div>
              <div className="col-span-2"><Label className="text-muted-foreground">Description</Label><p>{selectedTx.description || '—'}</p></div>
              {selectedTx.reference_id && (
                <div className="col-span-2">
                  <Label className="text-muted-foreground">Linked Wallet TX</Label>
                  <Button variant="link" size="sm" className="p-0 h-auto">
                    <Link2 className="w-3 h-3 mr-1" />
                    {selectedTx.reference_id}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ VOIDS TAB ============
function VoidsTab() {
  const [voids, setVoids] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [selectedVoid, setSelectedVoid] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => { loadVoids(); }, []);

  const loadVoids = async () => {
    setLoading(true);
    // Try voided amounts endpoint first, fallback to transactions with void status
    try {
      const res = await transactionsService.list({ status: 'voided' });
      if (res.success) {
        setVoids(res.data?.items || res.data || []);
      } else if (res.notAvailable) {
        setNotAvailable(true);
      }
    } catch {
      setNotAvailable(true);
    }
    setLoading(false);
  };

  const columns = [
    { 
      key: 'type', 
      label: 'Type', 
      render: (item) => (
        <div className="flex items-center gap-2">
          <LedgerBadge type="void" />
          <span className="capitalize text-sm">{item.type?.replace(/_/g, ' ')}</span>
        </div>
      )
    },
    { key: 'amount', label: 'Amount', render: (item) => (
      <span className="font-mono text-red-500">-${Math.abs(item.amount || item.voided_amount || 0).toFixed(2)}</span>
    )},
    { key: 'reason', label: 'Reason', render: (item) => <span className="text-sm">{item.reason || item.void_reason || '—'}</span> },
    { key: 'user_id', label: 'User', render: (item) => <span className="font-mono text-xs">{item.user_id?.slice(0, 8)}...</span> },
    { key: 'created_at', label: 'Date', render: (item) => new Date(item.created_at).toLocaleDateString() },
  ];

  return (
    <div className="space-y-4">
      <FiltersBar
        searchPlaceholder="Search voided transactions..."
        onRefresh={loadVoids}
      />
      
      <EntityList
        columns={columns}
        data={voids}
        loading={loading}
        notAvailable={notAvailable}
        emptyTitle="No voided transactions"
        emptyDescription="There are no voided or adjusted transactions."
        onRowClick={(item) => { setSelectedVoid(item); setDrawerOpen(true); }}
        data-testid="voids-list"
      />

      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Voided Transaction Details"
      >
        {selectedVoid && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <LedgerBadge type="void" />
              <span className="text-lg font-semibold">Voided Transaction</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div><Label className="text-muted-foreground">Original ID</Label><p className="font-mono text-sm">{selectedVoid.id || selectedVoid.original_tx_id}</p></div>
              <div><Label className="text-muted-foreground">Amount Voided</Label>
                <p className="font-mono text-red-500">-${Math.abs(selectedVoid.amount || selectedVoid.voided_amount || 0).toFixed(2)}</p>
              </div>
              <div className="col-span-2"><Label className="text-muted-foreground">Reason</Label><p>{selectedVoid.reason || selectedVoid.void_reason || '—'}</p></div>
              <div><Label className="text-muted-foreground">Voided By</Label><p className="font-mono text-sm">{selectedVoid.voided_by || selectedVoid.admin_id || '—'}</p></div>
              <div><Label className="text-muted-foreground">Voided At</Label><p>{new Date(selectedVoid.voided_at || selectedVoid.created_at).toLocaleString()}</p></div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

// ============ LINKED TRANSFERS TAB ============
function LinkedTransfersTab() {
  const [linkedTx, setLinkedTx] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchId, setSearchId] = useState('');

  const searchLinked = async () => {
    if (!searchId.trim()) return;
    setLoading(true);
    // This would ideally call a backend endpoint to find linked transactions
    // For now, we show a placeholder
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <Label>Transaction ID</Label>
              <input
                type="text"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Enter wallet or game transaction ID"
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
              />
            </div>
            <Button onClick={searchLinked}>
              <Link2 className="w-4 h-4 mr-2" />
              Find Linked
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          <Link2 className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <h3 className="font-semibold mb-2">Linked Transfers View</h3>
          <p className="text-sm">
            Enter a transaction ID above to see the correlation between wallet and game transfers.
          </p>
          <p className="text-xs mt-4">
            Game loads deduct from wallet → credit to game provider<br />
            Game redeems credit wallet → deduct from game provider
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ============ MAIN PAGE ============
export function LedgerPage() {
  const tabs = [
    { value: 'wallet', label: 'Wallet Ledger', icon: Wallet, content: <WalletLedgerTab /> },
    { value: 'game', label: 'Game Transfers', icon: Gamepad2, content: <GameTransfersTab /> },
    { value: 'voids', label: 'Voids & Adjustments', icon: AlertTriangle, content: <VoidsTab /> },
    { value: 'linked', label: 'Linked Transfers', icon: Link2, content: <LinkedTransfersTab /> },
  ];

  return (
    <AdminPageShell
      title="Ledger"
      subtitle="Transaction history - Wallet, game transfers, voids, and correlations (read-only)"
      tabs={tabs}
      defaultTab="wallet"
      data-testid="ledger-page"
    />
  );
}

export default LedgerPage;
