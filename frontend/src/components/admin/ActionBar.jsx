/**
 * Action Bar - Standardized action buttons for entities
 * 
 * Features:
 * - Context-aware actions based on entity type and status
 * - Permission-gated buttons
 * - Confirm dialogs with reason input
 * - Loading states
 */
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from './ConfirmDialog';
import { PermissionGatedButton } from './PermissionGatedButton';
import { cn } from '@/lib/utils';
import { 
  CheckCircle, XCircle, Send, Play, Eye, Trash2, 
  Edit, MoreHorizontal, Loader2, AlertTriangle
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// Standard action configurations
const ACTION_CONFIG = {
  approve: { 
    label: 'Approve', 
    icon: CheckCircle, 
    variant: 'default',
    confirmTitle: 'Confirm Approval',
    confirmMessage: 'Are you sure you want to approve this item?',
    requiresReason: false,
    successMessage: 'Approved successfully'
  },
  reject: { 
    label: 'Reject', 
    icon: XCircle, 
    variant: 'destructive',
    confirmTitle: 'Confirm Rejection',
    confirmMessage: 'Are you sure you want to reject this item?',
    requiresReason: true,
    successMessage: 'Rejected successfully'
  },
  confirm: { 
    label: 'Confirm', 
    icon: CheckCircle, 
    variant: 'default',
    confirmTitle: 'Confirm Action',
    confirmMessage: 'Are you sure you want to confirm this item?',
    requiresReason: false,
    successMessage: 'Confirmed successfully'
  },
  fail: { 
    label: 'Fail', 
    icon: XCircle, 
    variant: 'destructive',
    confirmTitle: 'Confirm Failure',
    confirmMessage: 'Are you sure you want to mark this as failed?',
    requiresReason: true,
    successMessage: 'Marked as failed'
  },
  complete: { 
    label: 'Complete', 
    icon: CheckCircle, 
    variant: 'default',
    confirmTitle: 'Mark Complete',
    confirmMessage: 'Are you sure you want to mark this as complete?',
    requiresReason: false,
    successMessage: 'Marked as complete'
  },
  resendTelegram: { 
    label: 'Resend Telegram', 
    icon: Send, 
    variant: 'outline',
    confirmTitle: 'Resend Notification',
    confirmMessage: 'Resend Telegram notification for this item?',
    requiresReason: false,
    successMessage: 'Notification resent'
  },
  viewProof: { 
    label: 'View Proof', 
    icon: Eye, 
    variant: 'outline',
    noConfirm: true
  },
  edit: { 
    label: 'Edit', 
    icon: Edit, 
    variant: 'outline',
    noConfirm: true
  },
  delete: { 
    label: 'Delete', 
    icon: Trash2, 
    variant: 'destructive',
    confirmTitle: 'Confirm Delete',
    confirmMessage: 'Are you sure you want to delete this item? This action cannot be undone.',
    requiresReason: false,
    successMessage: 'Deleted successfully'
  },
  enable: { 
    label: 'Enable', 
    icon: CheckCircle, 
    variant: 'outline',
    confirmTitle: 'Enable Item',
    confirmMessage: 'Enable this item?',
    requiresReason: false,
    successMessage: 'Enabled successfully'
  },
  disable: { 
    label: 'Disable', 
    icon: XCircle, 
    variant: 'outline',
    confirmTitle: 'Disable Item',
    confirmMessage: 'Disable this item?',
    requiresReason: false,
    successMessage: 'Disabled successfully'
  },
};

export function ActionBar({
  actions = [], // Array of action keys or custom action objects
  entity,
  onAction, // async (actionKey, entity, reason?) => void
  loading = false,
  size = 'default',
  layout = 'inline', // 'inline' | 'dropdown' | 'drawer'
  className,
  'data-testid': testId
}) {
  const [confirmDialog, setConfirmDialog] = useState({ open: false, action: null });
  const [actionLoading, setActionLoading] = useState(null);
  const [reason, setReason] = useState('');

  const handleActionClick = (actionKey, config) => {
    if (config.noConfirm) {
      onAction?.(actionKey, entity);
      return;
    }
    setConfirmDialog({ open: true, action: actionKey, config });
    setReason('');
  };

  const handleConfirm = async () => {
    const { action, config } = confirmDialog;
    setActionLoading(action);
    
    try {
      await onAction?.(action, entity, config.requiresReason ? reason : undefined);
    } finally {
      setActionLoading(null);
      setConfirmDialog({ open: false, action: null });
      setReason('');
    }
  };

  // Normalize actions to config objects
  const normalizedActions = actions.map(action => {
    if (typeof action === 'string') {
      return { key: action, ...ACTION_CONFIG[action] };
    }
    return { ...ACTION_CONFIG[action.key], ...action };
  }).filter(a => a.label);

  if (normalizedActions.length === 0) return null;

  // Dropdown layout for many actions
  if (layout === 'dropdown' || normalizedActions.length > 3) {
    const primaryAction = normalizedActions[0];
    const secondaryActions = normalizedActions.slice(1);

    return (
      <div className={cn("flex items-center gap-2", className)} data-testid={testId}>
        {primaryAction && (
          <Button
            variant={primaryAction.variant}
            size={size}
            onClick={() => handleActionClick(primaryAction.key, primaryAction)}
            disabled={loading || actionLoading === primaryAction.key}
            data-testid={`action-${primaryAction.key}`}
          >
            {actionLoading === primaryAction.key ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              primaryAction.icon && <primaryAction.icon className="w-4 h-4 mr-2" />
            )}
            {primaryAction.label}
          </Button>
        )}
        
        {secondaryActions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size={size}>
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {secondaryActions.map((action, idx) => (
                <React.Fragment key={action.key}>
                  {action.variant === 'destructive' && idx > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    onClick={() => handleActionClick(action.key, action)}
                    className={action.variant === 'destructive' ? 'text-destructive' : ''}
                    data-testid={`action-${action.key}`}
                  >
                    {action.icon && <action.icon className="w-4 h-4 mr-2" />}
                    {action.label}
                  </DropdownMenuItem>
                </React.Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <ConfirmDialog
          open={confirmDialog.open}
          onClose={() => setConfirmDialog({ open: false, action: null })}
          onConfirm={handleConfirm}
          title={confirmDialog.config?.confirmTitle}
          description={confirmDialog.config?.confirmMessage}
          loading={actionLoading !== null}
          requiresReason={confirmDialog.config?.requiresReason}
          reason={reason}
          onReasonChange={setReason}
          variant={confirmDialog.config?.variant === 'destructive' ? 'destructive' : 'default'}
        />
      </div>
    );
  }

  // Inline layout for few actions
  return (
    <div className={cn("flex items-center gap-2 flex-wrap", className)} data-testid={testId}>
      {normalizedActions.map((action) => (
        <Button
          key={action.key}
          variant={action.variant}
          size={size}
          onClick={() => handleActionClick(action.key, action)}
          disabled={loading || actionLoading === action.key}
          data-testid={`action-${action.key}`}
        >
          {actionLoading === action.key ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            action.icon && <action.icon className="w-4 h-4 mr-2" />
          )}
          {action.label}
        </Button>
      ))}
      
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog({ open: false, action: null })}
        onConfirm={handleConfirm}
        title={confirmDialog.config?.confirmTitle}
        description={confirmDialog.config?.confirmMessage}
        loading={actionLoading !== null}
        requiresReason={confirmDialog.config?.requiresReason}
        reason={reason}
        onReasonChange={setReason}
        variant={confirmDialog.config?.variant === 'destructive' ? 'destructive' : 'default'}
      />
    </div>
  );
}

export default ActionBar;
