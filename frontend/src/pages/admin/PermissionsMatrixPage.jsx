/**
 * Permissions Matrix Page - Phase 11
 * 
 * Shows roles vs permissions matrix (read-only)
 */
import React from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  CheckCircle2, XCircle, Shield, Users, Lock, Grid3X3,
  CreditCard, Bell, Gift, Settings, Gamepad2, BarChart3, FileText, Puzzle
} from 'lucide-react';
import { PERMISSIONS, ROLES, PERMISSION_CATEGORIES } from '@/constants/permissions';
import { usePermissions } from '@/context/PermissionsContext';
import { cn } from '@/lib/utils';

const iconMap = {
  CreditCard, Users, Puzzle, Bell, Gift, Shield, FileText, Lock, Settings, Gamepad2, BarChart3
};

export function PermissionsMatrixPage() {
  const { adminProfile, role } = usePermissions();
  
  // Group permissions by category
  const permissionsByCategory = PERMISSION_CATEGORIES.map(cat => ({
    ...cat,
    permissions: Object.entries(PERMISSIONS)
      .filter(([_, info]) => info.category === cat.id)
      .map(([key, info]) => ({ key, ...info }))
  })).filter(cat => cat.permissions.length > 0);
  
  const roleKeys = Object.keys(ROLES);
  
  return (
    <div className="flex-1 flex flex-col" data-testid="permissions-matrix-page">
      <AdminHeader 
        title="Permissions Matrix" 
        subtitle="Role-based access control overview"
      />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Current User Info */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              Your Access Level
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-primary/10">
                <Users className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Logged in as</p>
                <p className="font-semibold text-lg">{adminProfile?.username || 'Unknown'}</p>
                <Badge variant="outline" className="mt-1 capitalize">{role}</Badge>
              </div>
              <div className="ml-auto text-right">
                <p className="text-sm text-muted-foreground">Permissions</p>
                <p className="font-mono-data text-2xl font-bold text-primary">
                  {adminProfile?.permissions?.length || 0}
                </p>
                <p className="text-xs text-muted-foreground">of {Object.keys(PERMISSIONS).length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* Role Descriptions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {roleKeys.map(roleKey => {
            const roleInfo = ROLES[roleKey];
            const isCurrentRole = role === roleKey;
            return (
              <Card 
                key={roleKey} 
                className={cn(
                  "admin-card transition-all",
                  isCurrentRole && "border-primary/50 bg-primary/5"
                )}
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    {roleInfo.name}
                    {isCurrentRole && <Badge variant="secondary" className="text-xs">You</Badge>}
                  </CardTitle>
                  <CardDescription>{roleInfo.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm">
                    <span className="font-mono-data text-lg font-bold text-primary">
                      {roleInfo.permissions.length}
                    </span>
                    <span className="text-muted-foreground ml-1">permissions</span>
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        
        {/* Permissions Matrix */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Grid3X3 className="w-5 h-5 text-primary" />
              Permission Matrix
            </CardTitle>
            <CardDescription>
              Overview of which roles have access to each permission
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Permission</th>
                    {roleKeys.map(roleKey => (
                      <th key={roleKey} className="text-center py-3 px-4 font-medium text-muted-foreground capitalize">
                        {ROLES[roleKey].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {permissionsByCategory.map(category => (
                    <React.Fragment key={category.id}>
                      {/* Category Header */}
                      <tr className="bg-muted/30">
                        <td colSpan={roleKeys.length + 1} className="py-2 px-4">
                          <div className="flex items-center gap-2 font-medium">
                            {iconMap[category.icon] && React.createElement(iconMap[category.icon], { className: "w-4 h-4 text-primary" })}
                            {category.name}
                          </div>
                        </td>
                      </tr>
                      {/* Permissions in category */}
                      {category.permissions.map(perm => (
                        <tr key={perm.key} className="border-b border-border/50 hover:bg-muted/20">
                          <td className="py-2 px-4">
                            <div>
                              <span className="font-medium">{perm.name}</span>
                              <Badge 
                                variant="outline" 
                                className={cn(
                                  "ml-2 text-xs",
                                  perm.risk === 'critical' && "border-red-500/50 text-red-500",
                                  perm.risk === 'high' && "border-orange-500/50 text-orange-500",
                                  perm.risk === 'medium' && "border-yellow-500/50 text-yellow-500",
                                  perm.risk === 'low' && "border-green-500/50 text-green-500"
                                )}
                              >
                                {perm.risk}
                              </Badge>
                            </div>
                            <code className="text-xs text-muted-foreground">{perm.key}</code>
                          </td>
                          {roleKeys.map(roleKey => {
                            const hasPermission = ROLES[roleKey].permissions.includes(perm.key);
                            return (
                              <td key={roleKey} className="text-center py-2 px-4">
                                {hasPermission ? (
                                  <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
                                ) : (
                                  <XCircle className="w-5 h-5 text-muted-foreground/30 mx-auto" />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
        
        {/* Legend */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="text-base">Risk Level Legend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-green-500/50 text-green-500">low</Badge>
                <span className="text-sm text-muted-foreground">Read-only operations</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-yellow-500/50 text-yellow-500">medium</Badge>
                <span className="text-sm text-muted-foreground">Modifying non-critical data</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-orange-500/50 text-orange-500">high</Badge>
                <span className="text-sm text-muted-foreground">Sensitive operations</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-red-500/50 text-red-500">critical</Badge>
                <span className="text-sm text-muted-foreground">Financial/security impact</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default PermissionsMatrixPage;
