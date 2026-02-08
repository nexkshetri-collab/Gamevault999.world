/**
 * Identity & Access Page - Users, staff, and RBAC
 * 
 * Canonical home for:
 * - Users (end users management)
 * - Staff (roles + permissions)
 * - Permissions Matrix (read-only)
 */
import React from 'react';
import { AdminPageShell } from '@/components/admin/AdminPageShell';
import { Users, Shield, Grid3X3 } from 'lucide-react';

// Import existing components - use default imports
import UsersPage from './UsersPage';
import StaffManagementPage from './StaffManagementPage';
import PermissionsMatrixPage from './PermissionsMatrixPage';

function UsersTab() {
  return <UsersPage embedded />;
}

function StaffTab() {
  return <StaffManagementPage embedded />;
}

function MatrixTab() {
  return <PermissionsMatrixPage embedded />;
}

export function AccessPage() {
  const tabs = [
    { value: 'users', label: 'Users', icon: Users, content: <UsersTab /> },
    { value: 'staff', label: 'Staff', icon: Shield, content: <StaffTab /> },
    { value: 'matrix', label: 'Permissions Matrix', icon: Grid3X3, content: <MatrixTab /> },
  ];

  return (
    <AdminPageShell
      title="Identity & Access"
      subtitle="User management, staff roles, and permissions"
      tabs={tabs}
      defaultTab="users"
      data-testid="access-page"
    />
  );
}

export default AccessPage;
