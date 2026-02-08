import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetClose } from '@/components/ui/sheet';

export function DetailDrawer({ 
  open, 
  onClose, 
  title, 
  description,
  children,
  footer,
  size = 'default', // sm | default | lg | xl | full
  className 
}) {
  const sizes = {
    sm: 'sm:max-w-sm',
    default: 'sm:max-w-lg',
    lg: 'sm:max-w-xl',
    xl: 'sm:max-w-2xl',
    full: 'sm:max-w-full',
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent 
        className={cn("flex flex-col bg-card", sizes[size], className)}
        data-testid="detail-drawer"
      >
        <SheetHeader className="border-b border-border pb-4">
          <div className="flex items-center justify-between">
            <div>
              <SheetTitle className="font-heading">{title}</SheetTitle>
              {description && (
                <SheetDescription>{description}</SheetDescription>
              )}
            </div>
          </div>
        </SheetHeader>
        
        <div className="flex-1 overflow-y-auto py-4">
          {children}
        </div>
        
        {footer && (
          <div className="border-t border-border pt-4 flex justify-end gap-2">
            {footer}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default DetailDrawer;
