/**
 * Entity List - Standardized list/table component
 * 
 * Features:
 * - Desktop table / Mobile cards
 * - Built-in loading, empty, error states
 * - Row click to open drawer
 * - Bulk selection support
 * - Pagination
 */
import React from 'react';
import { DataTableOrCards } from './DataTableOrCards';
import { EmptyState, NotAvailableState } from './EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function EntityList({
  columns,
  data = [],
  loading = false,
  notAvailable = false,
  emptyTitle = 'No items found',
  emptyDescription = 'Try adjusting your filters or create a new item.',
  emptyIcon,
  onRowClick,
  selectedIds = [],
  onSelectionChange,
  pagination,
  className,
  ledgerBadge, // 'wallet' | 'game' | 'ops' - for ledger distinction
  'data-testid': testId
}) {
  // Add ledger badge column if specified
  const columnsWithBadge = ledgerBadge ? [
    {
      key: '_ledger_badge',
      label: 'Type',
      render: (item) => (
        <LedgerBadge type={item._ledger_type || ledgerBadge} />
      ),
      className: 'w-20'
    },
    ...columns
  ] : columns;

  if (notAvailable) {
    return <NotAvailableState feature="This data" />;
  }

  if (loading) {
    return (
      <div className="space-y-3" data-testid={testId}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={emptyIcon}
      />
    );
  }

  return (
    <div className={cn("space-y-4", className)} data-testid={testId}>
      <DataTableOrCards
        columns={columnsWithBadge}
        data={data}
        onRowClick={onRowClick}
        selectedIds={selectedIds}
        onSelectionChange={onSelectionChange}
      />
      
      {pagination && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {data.length} of {pagination.total} items
          </p>
          {pagination.component}
        </div>
      )}
    </div>
  );
}

/**
 * Ledger Badge - Visual distinction for wallet vs game transactions
 */
export function LedgerBadge({ type, className }) {
  const config = {
    wallet: { label: 'Wallet', variant: 'default', className: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
    game: { label: 'Game', variant: 'secondary', className: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
    ops: { label: 'Ops', variant: 'outline', className: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
    void: { label: 'Void', variant: 'destructive', className: 'bg-red-500/20 text-red-400 border-red-500/30' },
  };
  
  const { label, className: badgeClass } = config[type] || config.wallet;
  
  return (
    <Badge 
      variant="outline" 
      className={cn("text-xs font-medium", badgeClass, className)}
    >
      {label}
    </Badge>
  );
}

/**
 * Operations Status Indicator
 */
export function OpsStatusIndicator({ status, hasProof }) {
  return (
    <div className="flex items-center gap-2">
      <Badge 
        variant={status === 'pending' ? 'secondary' : status === 'approved' ? 'default' : 'destructive'}
        className="capitalize"
      >
        {status}
      </Badge>
      {hasProof && (
        <Badge variant="outline" className="text-xs bg-green-500/10 text-green-400 border-green-500/30">
          Proof
        </Badge>
      )}
    </div>
  );
}

export default EntityList;
