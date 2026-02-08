import React from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

export function StatCard({ 
  title, 
  value, 
  change, 
  changeType = 'neutral', // positive | negative | neutral
  icon: Icon,
  loading = false,
  className 
}) {
  const changeColors = {
    positive: 'text-secondary',
    negative: 'text-destructive',
    neutral: 'text-muted-foreground',
  };

  if (loading) {
    return (
      <div className={cn("stat-card", className)} data-testid="stat-card-loading">
        <Skeleton className="h-4 w-24 mb-2" />
        <Skeleton className="h-8 w-32 mb-1" />
        <Skeleton className="h-3 w-16" />
      </div>
    );
  }

  return (
    <div className={cn("stat-card group", className)} data-testid="stat-card">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{title}</span>
        {Icon && (
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
            <Icon className="w-5 h-5 text-primary" />
          </div>
        )}
      </div>
      <div className="flex items-baseline gap-2 mt-2">
        <span className="font-heading font-bold text-3xl text-foreground font-mono-data">
          {value}
        </span>
        {change && (
          <span className={cn("text-sm font-medium", changeColors[changeType])}>
            {changeType === 'positive' && '+'}
            {change}
          </span>
        )}
      </div>
    </div>
  );
}

export default StatCard;
