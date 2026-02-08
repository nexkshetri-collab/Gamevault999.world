import React from 'react';
import { AlertCircle, RefreshCcw, FileQuestion } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function EmptyState({ 
  icon: Icon = FileQuestion,
  title = "No data available",
  description = "There's nothing to display here yet.",
  action,
  actionLabel = "Refresh",
  variant = "default", // default | not-available | error
  className
}) {
  const variants = {
    default: {
      iconClass: "text-muted-foreground",
      bgClass: "bg-muted/20",
    },
    "not-available": {
      iconClass: "text-yellow-500",
      bgClass: "bg-yellow-500/10",
    },
    error: {
      iconClass: "text-destructive",
      bgClass: "bg-destructive/10",
    },
  };

  const v = variants[variant];

  return (
    <div 
      className={cn(
        "flex flex-col items-center justify-center py-16 px-4 text-center",
        className
      )}
      data-testid="empty-state"
    >
      <div className={cn("w-16 h-16 rounded-full flex items-center justify-center mb-4", v.bgClass)}>
        <Icon className={cn("w-8 h-8", v.iconClass)} />
      </div>
      <h3 className="font-heading font-semibold text-lg text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-md mb-4">{description}</p>
      {action && (
        <Button variant="outline" onClick={action} data-testid="empty-state-action">
          <RefreshCcw className="w-4 h-4 mr-2" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function NotAvailableState({ feature = "This feature" }) {
  return (
    <EmptyState
      icon={AlertCircle}
      title="Not available in contract"
      description={`${feature} endpoint is not available in the current backend contract.`}
      variant="not-available"
    />
  );
}

export default EmptyState;
