/**
 * Admin Route Guard - Phase 11
 * 
 * Protects admin routes with authentication and permission checks.
 * Shows Not Authorized page when permission is denied.
 */
import { Navigate, useLocation } from 'react-router-dom';
import { useAdmin } from '@/context/AdminContext';
import { usePermissions } from '@/context/PermissionsContext';
import { ROUTE_PERMISSIONS } from '@/constants/permissions';
import NotAuthorizedPage from '@/pages/admin/NotAuthorizedPage';

export function AdminRouteGuard({ children }) {
  const { isAuthenticated, isLoading: authLoading } = useAdmin();
  const { canAny, isLoading: permLoading } = usePermissions();
  const location = useLocation();

  // Show loading while checking auth
  if (authLoading || permLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  // Check route permissions
  const routePerms = ROUTE_PERMISSIONS[location.pathname];
  if (routePerms && routePerms.length > 0) {
    const hasAccess = canAny(routePerms);
    if (!hasAccess) {
      return <NotAuthorizedPage requiredPermissions={routePerms} />;
    }
  }

  return children;
}

export default AdminRouteGuard;
