/**
 * Admin Sidebar - Phase 11
 * 
 * Navigation sidebar with permission-based visibility
 */
import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, Users, CreditCard, ArrowDownToLine, ArrowUpFromLine,
  Gift, Scale, Bell, Shield, FileText, Puzzle, Gamepad2, MessageSquare,
  Lock, Webhook, ChevronLeft, ChevronRight, LogOut, Settings, DollarSign, Trophy, Award, BarChart3, AlertTriangle, KeyRound, Grid3X3, UserCog
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermissions } from '@/context/PermissionsContext';
import { ROUTE_PERMISSIONS } from '@/constants/permissions';

const navItems = [
  // Dashboard - visible to all (monitor-only)
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  
  // NEW CANONICAL NAVIGATION
  { to: '/admin/operations', icon: Settings, label: 'Operations', description: 'Approvals & workflow' },
  { to: '/admin/ledger', icon: FileText, label: 'Ledger', description: 'Transaction history' },
  { to: '/admin/analytics', icon: BarChart3, label: 'Analytics', description: 'Charts & KPIs' },
  { to: '/admin/games-content', icon: Gamepad2, label: 'Games & Content', description: 'Games, providers, promos' },
  { to: '/admin/rules-limits', icon: Scale, label: 'Rules & Limits', description: 'Config & policies' },
  { to: '/admin/integrations-hub', icon: Puzzle, label: 'Integrations', description: 'External systems' },
  { to: '/admin/access', icon: Users, label: 'Identity & Access', description: 'Users & staff' },
  { to: '/admin/security-audit', icon: Shield, label: 'Security & Audit', description: 'Risk & logs' },
];

export function AdminSidebar({ collapsed, onToggle, onNavClick }) {
  const location = useLocation();
  const { canAny, isLoading, adminProfile, permissions } = usePermissions();
  
  // Filter nav items based on permissions
  // Admin role or wildcard (*) permission grants all access
  const hasFullAccess = adminProfile?.role === 'admin' || permissions?.includes('*');
  
  const visibleNavItems = navItems.filter(item => {
    // Show all items for admin role or wildcard permission
    if (hasFullAccess) return true;
    // While loading, show all items to avoid flash
    if (isLoading) return true;
    
    const routePerms = ROUTE_PERMISSIONS[item.to];
    // If no permissions required, show it
    if (!routePerms || routePerms.length === 0) return true;
    // Otherwise check if user has any of the required permissions
    return canAny(routePerms);
  });

  const handleNavClick = () => {
    if (onNavClick) onNavClick();
  };

  return (
    <TooltipProvider delayDuration={0}>
      <aside 
        className={cn(
          "h-screen bg-card border-r border-border flex flex-col transition-all duration-300",
          "md:sticky md:top-0",
          collapsed ? "w-16" : "w-64"
        )}
        data-testid="admin-sidebar"
      >
        {/* Logo */}
        <div className={cn(
          "h-16 flex items-center border-b border-border px-4",
          collapsed ? "justify-center" : "justify-between"
        )}>
          {!collapsed && (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">N</span>
              </div>
              <span className="font-heading font-bold text-lg">NexusAdmin</span>
            </div>
          )}
          {collapsed && (
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">N</span>
            </div>
          )}
        </div>

        {/* Navigation */}
        <ScrollArea className="flex-1 py-4">
          <nav className="flex flex-col gap-1 px-2">
            {visibleNavItems.map((item) => {
              const isActive = item.exact 
                ? location.pathname === item.to 
                : location.pathname.startsWith(item.to);
              
              const linkContent = (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={handleNavClick}
                  data-testid={`nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group",
                    isActive 
                      ? "bg-primary text-primary-foreground neon-glow" 
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    collapsed && "justify-center px-2"
                  )}
                >
                  <item.icon className={cn("w-5 h-5 shrink-0", isActive && "text-primary-foreground")} />
                  {!collapsed && (
                    <span className="font-medium text-sm truncate">{item.label}</span>
                  )}
                </NavLink>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.to}>
                    <TooltipTrigger asChild>
                      {linkContent}
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      {item.label}
                    </TooltipContent>
                  </Tooltip>
                );
              }
              return linkContent;
            })}
          </nav>
        </ScrollArea>

        {/* Footer */}
        <div className="border-t border-border p-2">
          <Separator className="mb-2" />
          <div className={cn("flex", collapsed ? "flex-col gap-1" : "justify-between items-center")}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size={collapsed ? "icon" : "sm"}
                  className="text-muted-foreground"
                  data-testid="settings-btn"
                >
                  <Settings className="w-4 h-4" />
                  {!collapsed && <span className="ml-2">Settings</span>}
                </Button>
              </TooltipTrigger>
              {collapsed && <TooltipContent side="right">Settings</TooltipContent>}
            </Tooltip>
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggle}
                  className="text-muted-foreground"
                  data-testid="toggle-sidebar-btn"
                >
                  {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {collapsed ? "Expand" : "Collapse"}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </aside>
    </TooltipProvider>
  );
}

export default AdminSidebar;
