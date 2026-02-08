import React from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronRight } from 'lucide-react';
import { EmptyState, NotAvailableState } from './EmptyState';

export function DataTableOrCards({
  columns, // { key, label, render?, className? }
  data,
  loading = false,
  notAvailable = false,
  emptyMessage = "No data found",
  onRowClick,
  mobileCardRender, // (item) => ReactNode - for mobile view
  className,
}) {
  // Loading state
  if (loading) {
    return (
      <div className={cn("rounded-lg border border-border bg-card overflow-hidden", className)}>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              {columns.map((col) => (
                <TableHead key={col.key} className={col.className}>
                  <Skeleton className="h-4 w-20" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {[1, 2, 3, 4, 5].map((i) => (
              <TableRow key={i}>
                {columns.map((col) => (
                  <TableCell key={col.key}>
                    <Skeleton className="h-4 w-full max-w-[120px]" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  // Not available state
  if (notAvailable) {
    return <NotAvailableState feature="This data" />;
  }

  // Empty state
  if (!data || data.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }

  return (
    <>
      {/* Desktop Table */}
      <div className={cn("hidden md:block rounded-lg border border-border bg-card overflow-hidden", className)} data-testid="data-table">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              {columns.map((col) => (
                <TableHead 
                  key={col.key} 
                  className={cn("text-xs uppercase tracking-wider font-medium text-muted-foreground", col.className)}
                >
                  {col.label}
                </TableHead>
              ))}
              {onRowClick && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item, idx) => (
              <TableRow 
                key={item.id || idx} 
                className={cn(
                  "border-b border-border hover:bg-muted/30 transition-colors",
                  onRowClick && "cursor-pointer"
                )}
                onClick={() => onRowClick?.(item)}
              >
                {columns.map((col) => (
                  <TableCell key={col.key} className={cn("py-3", col.className)}>
                    {col.render ? col.render(item) : item[col.key]}
                  </TableCell>
                ))}
                {onRowClick && (
                  <TableCell className="py-3">
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3" data-testid="data-cards">
        {data.map((item, idx) => (
          <Card 
            key={item.id || idx}
            className={cn(
              "p-4 bg-card border-border",
              onRowClick && "cursor-pointer hover:border-primary/50 transition-colors"
            )}
            onClick={() => onRowClick?.(item)}
          >
            {mobileCardRender ? (
              mobileCardRender(item)
            ) : (
              <div className="space-y-2">
                {columns.slice(0, 4).map((col) => (
                  <div key={col.key} className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{col.label}</span>
                    <span className="text-sm font-medium">
                      {col.render ? col.render(item) : item[col.key]}
                    </span>
                  </div>
                ))}
                {onRowClick && (
                  <Button variant="ghost" size="sm" className="w-full mt-2">
                    View Details
                    <ChevronRight className="w-4 h-4 ml-2" />
                  </Button>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}

export default DataTableOrCards;
