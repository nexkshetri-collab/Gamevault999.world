/**
 * Games & Content Page - Platform content management
 * 
 * Canonical home for:
 * - Games Catalog (rules, provider linking)
 * - Game Providers (CRUD, automation, tests)
 * - Promotions (CRUD, toggle, notify)
 * - Achievements (CRUD, toggle)
 */
import React, { useState, useEffect } from 'react';
import { AdminPageShell, useQueryState } from '@/components/admin/AdminPageShell';
import { EntityList } from '@/components/admin/EntityList';
import { ActionBar } from '@/components/admin/ActionBar';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { 
  Gamepad2, Puzzle, Gift, Trophy, Plus, RefreshCcw,
  Settings, Play, Zap, Edit, Trash2
} from 'lucide-react';

// Import existing page components - use correct export types
import GamesAdminPage from './GamesAdminPage';
import GameProvidersPage from './GameProvidersPage';
import PromotionsPage from './PromotionsPage';
import AchievementsAdminPage from './AchievementsAdminPage';

// ============ GAMES TAB ============
function GamesTab() {
  // Render existing GamesAdminPage content
  // This preserves all existing functionality
  return <GamesAdminPage embedded />;
}

// ============ PROVIDERS TAB ============
function ProvidersTab() {
  // Render existing GameProvidersPage content
  return <GameProvidersPage embedded />;
}

// ============ PROMOTIONS TAB ============
function PromotionsTab() {
  // Render existing PromotionsPage content
  return <PromotionsPage embedded />;
}

// ============ ACHIEVEMENTS TAB ============
function AchievementsTab() {
  // Render existing AchievementsAdminPage content
  return <AchievementsAdminPage embedded />;
}

// ============ MAIN PAGE ============
export function GamesContentPage() {
  const tabs = [
    { value: 'games', label: 'Games Catalog', icon: Gamepad2, content: <GamesTab /> },
    { value: 'providers', label: 'Game Providers', icon: Puzzle, content: <ProvidersTab /> },
    { value: 'promotions', label: 'Promotions', icon: Gift, content: <PromotionsTab /> },
    { value: 'achievements', label: 'Achievements', icon: Trophy, content: <AchievementsTab /> },
  ];

  return (
    <AdminPageShell
      title="Games & Content"
      subtitle="Manage games, providers, promotions, and achievements"
      tabs={tabs}
      defaultTab="games"
      data-testid="games-content-page"
    />
  );
}

export default GamesContentPage;
