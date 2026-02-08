import React from 'react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { 
  CheckCircle, XCircle, Clock, AlertTriangle, 
  Loader2, Ban, Send, ArrowRight 
} from 'lucide-react';

const statusConfig = {
  // Generic
  active: { icon: CheckCircle, color: 'bg-green-500/20 text-green-500 border-green-500/30', label: 'Active' },
  inactive: { icon: XCircle, color: 'bg-muted text-muted-foreground border-muted', label: 'Inactive' },
  enabled: { icon: CheckCircle, color: 'bg-green-500/20 text-green-500 border-green-500/30', label: 'Enabled' },
  disabled: { icon: Ban, color: 'bg-muted text-muted-foreground border-muted', label: 'Disabled' },
  
  // Payment statuses
  pending: { icon: Clock, color: 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30', label: 'Pending' },
  approved: { icon: CheckCircle, color: 'bg-blue-500/20 text-blue-500 border-blue-500/30', label: 'Approved' },
  rejected: { icon: XCircle, color: 'bg-destructive/20 text-destructive border-destructive/30', label: 'Rejected' },
  confirmed: { icon: CheckCircle, color: 'bg-purple-500/20 text-purple-500 border-purple-500/30', label: 'Confirmed' },
  completed: { icon: CheckCircle, color: 'bg-green-500/20 text-green-500 border-green-500/30', label: 'Completed' },
  failed: { icon: XCircle, color: 'bg-destructive/20 text-destructive border-destructive/30', label: 'Failed' },
  processing: { icon: Loader2, color: 'bg-primary/20 text-primary border-primary/30', label: 'Processing', animate: true },
  
  // Telegram
  sent: { icon: Send, color: 'bg-blue-500/20 text-blue-500 border-blue-500/30', label: 'Sent' },
  delivered: { icon: CheckCircle, color: 'bg-secondary/20 text-secondary border-secondary/30', label: 'Delivered' },
  
  // Health
  healthy: { icon: CheckCircle, color: 'bg-secondary/20 text-secondary border-secondary/30', label: 'Healthy' },
  unhealthy: { icon: XCircle, color: 'bg-destructive/20 text-destructive border-destructive/30', label: 'Unhealthy' },
  degraded: { icon: AlertTriangle, color: 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30', label: 'Degraded' },
  unknown: { icon: AlertTriangle, color: 'bg-muted text-muted-foreground border-muted', label: 'Unknown' },
  
  // Risk
  low: { icon: CheckCircle, color: 'bg-secondary/20 text-secondary border-secondary/30', label: 'Low Risk' },
  medium: { icon: AlertTriangle, color: 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30', label: 'Medium Risk' },
  high: { icon: AlertTriangle, color: 'bg-orange-500/20 text-orange-500 border-orange-500/30', label: 'High Risk' },
  critical: { icon: XCircle, color: 'bg-destructive/20 text-destructive border-destructive/30', label: 'Critical' },
};

export function StatusBadge({ status, label, className }) {
  const config = statusConfig[status?.toLowerCase()] || statusConfig.unknown;
  const Icon = config.icon;
  const displayLabel = label || config.label;

  return (
    <Badge 
      variant="outline"
      className={cn(
        "gap-1.5 px-2 py-0.5 font-medium border",
        config.color,
        className
      )}
      data-testid={`status-badge-${status}`}
    >
      <Icon className={cn("w-3 h-3", config.animate && "animate-spin")} />
      {displayLabel}
    </Badge>
  );
}

export default StatusBadge;
