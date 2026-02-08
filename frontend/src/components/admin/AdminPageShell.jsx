/**
 * Admin Page Shell - Standardized page wrapper with tabs
 * 
 * Provides consistent layout for all admin pages:
 * - Header with title/subtitle
 * - Tab navigation synced to URL
 * - Permission checks per tab
 * - Responsive layout
 */
import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminHeader } from './AdminHeader';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/context/PermissionsContext';
import { Lock } from 'lucide-react';

export function AdminPageShell({
  title,
  subtitle,
  tabs = [],
  defaultTab,
  children,
  headerActions,
  className,
  'data-testid': testId
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { canAny, isLoading: permissionsLoading } = usePermissions();
  
  // Get current tab from URL or use default
  const currentTab = searchParams.get('tab') || defaultTab || tabs[0]?.value;
  
  // Filter tabs based on permissions
  const visibleTabs = tabs.filter(tab => {
    if (!tab.permissions || tab.permissions.length === 0) return true;
    return canAny(tab.permissions);
  });
  
  // Handle tab change - update URL
  const handleTabChange = (value) => {
    setSearchParams({ tab: value }, { replace: true });
  };
  
  // If current tab is not visible, redirect to first visible tab
  useEffect(() => {
    if (!permissionsLoading && visibleTabs.length > 0) {
      const isCurrentTabVisible = visibleTabs.some(t => t.value === currentTab);
      if (!isCurrentTabVisible) {
        setSearchParams({ tab: visibleTabs[0].value }, { replace: true });
      }
    }
  }, [currentTab, visibleTabs, permissionsLoading, setSearchParams]);

  return (
    <div className={cn("flex-1 flex flex-col", className)} data-testid={testId}>
      <AdminHeader 
        title={title} 
        subtitle={subtitle}
        actions={headerActions}
      />
      
      <div className="flex-1 p-4 md:p-6">
        {tabs.length > 0 ? (
          <Tabs value={currentTab} onValueChange={handleTabChange} className="space-y-4">
            <TabsList className="flex-wrap h-auto gap-1 bg-muted/50 p-1">
              {visibleTabs.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="data-[state=active]:bg-background data-[state=active]:shadow-sm gap-2"
                  data-testid={`tab-${tab.value}`}
                >
                  {tab.icon && <tab.icon className="w-4 h-4" />}
                  {tab.label}
                  {tab.badge && (
                    <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-primary/20 text-primary">
                      {tab.badge}
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            
            {visibleTabs.map((tab) => (
              <TabsContent 
                key={tab.value} 
                value={tab.value}
                className="mt-4 focus-visible:outline-none"
              >
                {tab.content}
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/**
 * Hook for URL-synced query state
 */
export function useQueryState(key, defaultValue) {
  const [searchParams, setSearchParams] = useSearchParams();
  
  const value = searchParams.get(key) ?? defaultValue;
  
  const setValue = (newValue) => {
    const newParams = new URLSearchParams(searchParams);
    if (newValue === defaultValue || newValue === null || newValue === undefined) {
      newParams.delete(key);
    } else {
      newParams.set(key, newValue);
    }
    setSearchParams(newParams, { replace: true });
  };
  
  return [value, setValue];
}

/**
 * Permission-gated content wrapper
 */
export function PermissionGate({ permissions = [], children, fallback = null }) {
  const { canAny, isLoading } = usePermissions();
  
  if (isLoading) return null;
  
  if (permissions.length === 0 || canAny(permissions)) {
    return children;
  }
  
  return fallback || (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
      <Lock className="w-8 h-8 mb-2" />
      <p>You don't have permission to view this content</p>
    </div>
  );
}

export default AdminPageShell;
