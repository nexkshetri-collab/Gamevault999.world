/**
 * Permission-Gated Button - Phase 11
 * 
 * Button that is disabled with tooltip when user lacks permission.
 */
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Lock } from 'lucide-react';
import { usePermissions } from '@/context/PermissionsContext';
import { PERMISSIONS, FEATURE_GATES } from '@/constants/permissions';
import { isRateLimited, getRateLimitRemaining, subscribeToRateLimits } from '@/services/api';

/**
 * Button that checks permissions before allowing action
 * 
 * @param {string} permission - Single permission to check
 * @param {string} feature - Feature gate name to check
 * @param {string} rateLimitGroup - Rate limit group to check (e.g., 'promotions:notify')
 * @param {boolean} showLockIcon - Show lock icon when disabled
 * @param {string} disabledTooltip - Custom tooltip text when disabled
 */
export function PermissionGatedButton({
  permission,
  feature,
  rateLimitGroup,
  showLockIcon = true,
  disabledTooltip,
  children,
  onClick,
  disabled: externalDisabled,
  ...props
}) {
  const { can, canFeature, getPermissionInfo, getMissingPermissions, isLoading } = usePermissions();
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  
  // Check permission or feature gate
  const hasPermission = permission ? can(permission) : feature ? canFeature(feature) : true;
  
  // Check rate limit
  useEffect(() => {
    if (!rateLimitGroup) return;
    
    // Initial check
    setRateLimitSeconds(getRateLimitRemaining(rateLimitGroup));
    
    // Subscribe to rate limit changes
    const unsubscribe = subscribeToRateLimits((group, seconds) => {
      if (group === rateLimitGroup) {
        setRateLimitSeconds(seconds);
      }
    });
    
    // Countdown timer
    const interval = setInterval(() => {
      setRateLimitSeconds(getRateLimitRemaining(rateLimitGroup));
    }, 1000);
    
    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [rateLimitGroup]);
  
  const isRateLimitedNow = rateLimitSeconds > 0;
  const isDisabled = externalDisabled || !hasPermission || isRateLimitedNow || isLoading;
  
  // Build tooltip content
  let tooltipText = disabledTooltip;
  if (!hasPermission && !tooltipText) {
    if (permission) {
      const info = getPermissionInfo(permission);
      tooltipText = `Requires permission: ${info.name}`;
    } else if (feature) {
      const missing = getMissingPermissions(feature);
      if (missing.length > 0) {
        tooltipText = `Missing permissions: ${missing.map(p => getPermissionInfo(p).name).join(', ')}`;
      }
    }
  }
  if (isRateLimitedNow) {
    tooltipText = `Rate limited. Try again in ${rateLimitSeconds}s`;
  }
  
  const handleClick = (e) => {
    if (isDisabled) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };
  
  const buttonContent = (
    <Button
      {...props}
      disabled={isDisabled}
      onClick={handleClick}
      className={`${props.className || ''} ${!hasPermission ? 'opacity-50' : ''}`}
    >
      {showLockIcon && !hasPermission && (
        <Lock className="w-3 h-3 mr-1 opacity-70" />
      )}
      {isRateLimitedNow ? `Wait ${rateLimitSeconds}s...` : children}
    </Button>
  );
  
  // If disabled due to permission or rate limit, wrap in tooltip
  if ((!hasPermission || isRateLimitedNow) && tooltipText) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="inline-flex">
              {buttonContent}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            <p className="text-sm">{tooltipText}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  
  return buttonContent;
}

/**
 * Wrapper component that conditionally renders based on permission
 */
export function PermissionGate({ permission, feature, fallback = null, children }) {
  const { can, canFeature, isLoading } = usePermissions();
  
  if (isLoading) {
    return null;
  }
  
  const hasAccess = permission ? can(permission) : feature ? canFeature(feature) : true;
  
  if (!hasAccess) {
    return fallback;
  }
  
  return children;
}

/**
 * Component that shows a message when permission is missing
 */
export function PermissionRequired({ permission, feature, children }) {
  const { can, canFeature, getPermissionInfo, getMissingPermissions } = usePermissions();
  
  const hasAccess = permission ? can(permission) : feature ? canFeature(feature) : true;
  
  if (!hasAccess) {
    const missing = permission ? [permission] : getMissingPermissions(feature);
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-500">
        <Lock className="w-4 h-4" />
        <span className="text-sm">
          This action requires: {missing.map(p => getPermissionInfo(p).name).join(', ')}
        </span>
      </div>
    );
  }
  
  return children;
}

export default PermissionGatedButton;
