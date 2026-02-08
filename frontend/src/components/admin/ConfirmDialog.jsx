import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AlertTriangle, Trash2, CheckCircle, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  variant = "default", // default | destructive | success | warning
  loading = false,
  auditInfo,
}) {
  const variants = {
    default: {
      icon: CheckCircle,
      iconClass: "text-primary bg-primary/10",
      buttonClass: "bg-primary hover:bg-primary/90",
    },
    destructive: {
      icon: Trash2,
      iconClass: "text-destructive bg-destructive/10",
      buttonClass: "bg-destructive hover:bg-destructive/90",
    },
    success: {
      icon: CheckCircle,
      iconClass: "text-secondary bg-secondary/10",
      buttonClass: "bg-secondary hover:bg-secondary/90",
    },
    warning: {
      icon: AlertTriangle,
      iconClass: "text-yellow-500 bg-yellow-500/10",
      buttonClass: "bg-yellow-500 hover:bg-yellow-600",
    },
  };

  const v = variants[variant];
  const Icon = v.icon;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-card border-border" data-testid="confirm-dialog">
        <AlertDialogHeader>
          <div className="flex items-start gap-4">
            <div className={cn("w-12 h-12 rounded-full flex items-center justify-center shrink-0", v.iconClass)}>
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <AlertDialogTitle className="font-heading">{title}</AlertDialogTitle>
              <AlertDialogDescription className="mt-2">{description}</AlertDialogDescription>
              
              {auditInfo && (
                <div className="mt-4 p-3 rounded-lg bg-muted/50 border border-border">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Impact Information</p>
                  <p className="text-sm text-foreground">{auditInfo}</p>
                </div>
              )}
            </div>
          </div>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading} data-testid="confirm-dialog-cancel">
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={loading}
            className={cn(v.buttonClass, "text-white")}
            data-testid="confirm-dialog-confirm"
          >
            {loading ? "Processing..." : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default ConfirmDialog;
