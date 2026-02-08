import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { FiltersBar } from '@/components/admin/FiltersBar';
import { DataTableOrCards } from '@/components/admin/DataTableOrCards';
import { DetailDrawer } from '@/components/admin/DetailDrawer';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { NotAvailableState, EmptyState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { 
  Gamepad2, RefreshCcw, Plus, Edit, Link2, Search, Trash2, Save,
  AlertTriangle, Info, Percent, DollarSign, TestTube, Check, X, Loader2, Power, Image
} from 'lucide-react';
import gamesService from '@/services/gamesService';
import api from '@/services/api';

// Default form values for new game
const DEFAULT_GAME_FORM = {
  name: '',
  code: '',
  description: '',
  image_url: '',
  category: 'Gaming',
  provider_code: '',
  provider_game_id: '',
  first_time_bonus: 0,
  regular_bonus: 0,
  min_load: 10,
  max_load: 1000,
  min_redeem: 10,
  max_redeem: 10000,
  min_multiplier: 3,
  max_multiplier: 10,
  is_enabled: true,
};

export function GamesAdminPage({ embedded = false }) {
  const [games, setGames] = useState([]);
  const [providers, setProviders] = useState([]);
  const [multiplierRules, setMultiplierRules] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notAvailable, setNotAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGame, setSelectedGame] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bonusConfig, setBonusConfig] = useState(null);
  const [providerGames, setProviderGames] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedProviderGame, setSelectedProviderGame] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Add/Edit Game Dialog
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [gameForm, setGameForm] = useState({ ...DEFAULT_GAME_FORM });
  const [isEditing, setIsEditing] = useState(false);

  // Provider dropdown states
  const [availableProviders, setAvailableProviders] = useState([]);
  const [providerGamesList, setProviderGamesList] = useState([]);
  const [loadingProviderGames, setLoadingProviderGames] = useState(false);

  const [gameProviders, setGameProviders] = useState([]);
  const [editingGlobalRules, setEditingGlobalRules] = useState(false);
  const [globalRulesForm, setGlobalRulesForm] = useState({});
  const [gameRulesForm, setGameRulesForm] = useState({});
  const [editingGameRules, setEditingGameRules] = useState(false);
  
  // Test states
  const [testResults, setTestResults] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    
    const [gamesRes, providersRes, rulesRes, gameProvidersRes] = await Promise.all([
      gamesService.listGames(),
      gamesService.getProviders(),
      gamesService.getMultiplierRules(),
      api.get('/admin/integrations/game-providers'),
    ]);

    if (gamesRes.success) {
      setGames(gamesRes.data?.items || gamesRes.data || []);
    } else if (gamesRes.notAvailable) {
      setNotAvailable(true);
    }

    if (providersRes.success) {
      setProviders(providersRes.data || []);
    }

    // Load available providers for dropdown
    if (gameProvidersRes?.items || gameProvidersRes?.providers) {
      setAvailableProviders(gameProvidersRes.items || gameProvidersRes.providers || []);
    }

    if (rulesRes.success) {
      setMultiplierRules(rulesRes.data);
      setGlobalRulesForm({
        min_game_load: rulesRes.data?.min_game_load || 10,
        max_game_load: rulesRes.data?.max_game_load || 1000,
        min_withdraw_multiplier: rulesRes.data?.min_withdraw_multiplier || 3,
        max_payable_multiplier: rulesRes.data?.max_payable_multiplier || 10,
      });
    }

    setLoading(false);
  };

  // Load games for a specific provider (from provider's available catalog)
  const loadProviderGamesForDropdown = async (providerCode) => {
    if (!providerCode) {
      setProviderGamesList([]);
      return;
    }
    setLoadingProviderGames(true);
    try {
      // Fetch games AVAILABLE at the provider (not just our linked games)
      const res = await api.get(`/admin/integrations/providers/${providerCode}/available-games`);
      setProviderGamesList(res.available_games || []);
    } catch (e) {
      console.error('Failed to load provider games:', e);
      setProviderGamesList([]);
    }
    setLoadingProviderGames(false);
  };

  const handleToggleGameStatus = async (gameId, currentEnabled) => {
    setActionLoading(true);
    try {
      await api.post(`/admin/games/${gameId}/toggle-status`, { enabled: !currentEnabled });
      toast.success(`Game ${currentEnabled ? 'disabled' : 'enabled'}`);
      loadData();
      if (selectedGame && selectedGame.id === gameId) {
        setSelectedGame({ ...selectedGame, enabled: !currentEnabled, is_enabled: !currentEnabled });
      }
    } catch (e) {
      toast.error('Failed to toggle game status');
    }
    setActionLoading(false);
  };

  const handleTestGame = async () => {
    if (!selectedGame) return;
    
    setTesting(true);
    setTestResults(null);
    
    const results = {
      providerConnection: { status: 'pending', message: '' },
      createAccount: { status: 'pending', message: '' },
      getBalance: { status: 'pending', message: '' },
      rulesCheck: { status: 'pending', message: '' },
    };
    setTestResults({ ...results });
    
    try {
      // Test 1: Check if game is linked to provider
      if (!selectedGame.provider_code) {
        results.providerConnection = { status: 'error', message: 'Game not linked to any provider' };
        setTestResults({ ...results });
        setTesting(false);
        return;
      }
      results.providerConnection = { status: 'success', message: `Linked to ${selectedGame.provider_code}` };
      setTestResults({ ...results });
      
      // Test 2: Check game rules exist
      const rulesRes = await gamesService.getGameRules(selectedGame.id);
      if (rulesRes.success && rulesRes.data) {
        results.rulesCheck = { 
          status: 'success', 
          message: `Load: $${rulesRes.data.min_load || 10}-$${rulesRes.data.max_load || 1000}`
        };
      } else {
        results.rulesCheck = { status: 'warning', message: 'Using global defaults' };
      }
      setTestResults({ ...results });
      
      // Test 3: Try to get balance (this tests the provider API connection)
      try {
        const balanceRes = await api.get(`/games/balance?game_id=${selectedGame.id}`);
        if (balanceRes.has_account) {
          results.getBalance = { 
            status: 'success', 
            message: `Balance: $${balanceRes.balance || 0}` 
          };
          results.createAccount = { status: 'success', message: 'Account exists' };
        } else {
          results.getBalance = { status: 'warning', message: 'No account yet' };
          results.createAccount = { status: 'warning', message: 'No account created' };
        }
      } catch (e) {
        results.getBalance = { status: 'error', message: e.message || 'API error' };
        results.createAccount = { status: 'error', message: 'Cannot verify' };
      }
      setTestResults({ ...results });
      
    } catch (e) {
      toast.error('Test failed: ' + e.message);
    }
    
    setTesting(false);
  };

  const handleSaveGlobalRules = async () => {
    setActionLoading(true);
    const res = await gamesService.updateMultiplierRules(globalRulesForm);
    if (res.success) {
      toast.success('Global rules updated');
      setEditingGlobalRules(false);
      loadData();
    } else {
      toast.error(res.error || 'Failed to update rules');
    }
    setActionLoading(false);
  };

  const handleEditGameRules = async () => {
    // Load current game-specific rules
    const res = await gamesService.getGameRules(selectedGame.id);
    if (res.success) {
      setGameRulesForm({
        min_load: res.data?.min_load || multiplierRules?.min_game_load || 10,
        max_load: res.data?.max_load || multiplierRules?.max_game_load || 1000,
        min_redeem: res.data?.min_redeem || multiplierRules?.min_game_load || 10,
        max_redeem: res.data?.max_redeem || multiplierRules?.max_game_load || 1000,
        min_withdraw_multiplier: res.data?.min_withdraw_multiplier || multiplierRules?.min_withdraw_multiplier || 3,
        max_payable_multiplier: res.data?.max_payable_multiplier || multiplierRules?.max_payable_multiplier || 10,
        first_time_bonus: res.data?.first_time_bonus || selectedGame?.first_time_bonus || 0,
        regular_bonus: res.data?.regular_bonus || selectedGame?.regular_bonus || 0,
      });
    } else {
      // Use defaults
      setGameRulesForm({
        min_load: multiplierRules?.min_game_load || 10,
        max_load: multiplierRules?.max_game_load || 1000,
        min_redeem: multiplierRules?.min_game_load || 10,
        max_redeem: multiplierRules?.max_game_load || 1000,
        min_withdraw_multiplier: multiplierRules?.min_withdraw_multiplier || 3,
        max_payable_multiplier: multiplierRules?.max_payable_multiplier || 10,
        first_time_bonus: selectedGame?.first_time_bonus || 0,
        regular_bonus: selectedGame?.regular_bonus || 0,
      });
    }
    setEditingGameRules(true);
  };

  const handleSaveGameRules = async () => {
    setActionLoading(true);
    const res = await gamesService.updateGameRules(selectedGame.id, gameRulesForm);
    if (res.success) {
      toast.success(`Rules saved for ${selectedGame.name}`);
      setEditingGameRules(false);
    } else {
      toast.error(res.error || 'Failed to update game rules');
    }
    setActionLoading(false);
  };

  // ========================================
  // ADD / EDIT GAME HANDLERS
  // ========================================
  
  const handleOpenAddGame = () => {
    setGameForm({ ...DEFAULT_GAME_FORM });
    setIsEditing(false);
    setShowAddDialog(true);
  };

  const handleOpenEditGame = (game) => {
    setGameForm({
      name: game.name || '',
      code: game.code || '',
      description: game.description || '',
      image_url: game.image_url || game.image || '',
      category: game.category || 'Gaming',
      provider_code: game.provider_code || '',
      provider_game_id: game.provider_game_id || '',
      first_time_bonus: game.first_time_bonus || 0,
      regular_bonus: game.regular_bonus || 0,
      min_load: game.min_load || 10,
      max_load: game.max_load || 1000,
      min_redeem: game.min_redeem || 10,
      max_redeem: game.max_redeem || 10000,
      min_multiplier: game.min_multiplier || 3,
      max_multiplier: game.max_multiplier || 10,
      is_enabled: game.is_enabled ?? game.enabled ?? true,
    });
    setIsEditing(true);
    setSelectedGame(game);
    setShowAddDialog(true);
    // Load provider games if game has a provider
    if (game.provider_code) {
      loadProviderGamesForDropdown(game.provider_code);
    } else {
      setProviderGamesList([]);
    }
  };

  const handleSaveGame = async () => {
    if (!gameForm.name.trim()) {
      toast.error('Game name is required');
      return;
    }

    setActionLoading(true);
    try {
      if (isEditing && selectedGame) {
        // Update existing game
        const res = await api.patch(`/admin/games/${selectedGame.id}`, gameForm);
        if (res.success !== false) {
          toast.success('Game updated successfully');
          setShowAddDialog(false);
          loadData();
        } else {
          toast.error(res.error || 'Failed to update game');
        }
      } else {
        // Create new game
        const res = await api.post('/admin/games', gameForm);
        if (res.id) {
          toast.success('Game created successfully');
          setShowAddDialog(false);
          loadData();
        } else {
          toast.error(res.error || 'Failed to create game');
        }
      }
    } catch (e) {
      toast.error(e.message || 'Failed to save game');
    }
    setActionLoading(false);
  };

  const handleDeleteGame = async (gameId) => {
    if (!confirm('Are you sure you want to delete this game?')) return;
    
    setActionLoading(true);
    try {
      const res = await api.delete(`/admin/games/${gameId}`);
      if (res.success) {
        toast.success('Game deleted');
        setDrawerOpen(false);
        loadData();
      } else {
        toast.error(res.error || 'Failed to delete game');
      }
    } catch (e) {
      toast.error(e.message || 'Failed to delete game');
    }
    setActionLoading(false);
  };

  const handleGameClick = async (game) => {
    setSelectedGame(game);
    setDrawerOpen(true);
    setTestResults(null);
    setEditingGameRules(false);
    
    // Load bonus config for this game
    const bonusRes = await gamesService.getGameBonusConfig(game.id);
    if (bonusRes.success) {
      setBonusConfig(bonusRes.data);
    } else {
      setBonusConfig(null);
    }
    
    // Pre-fill provider selector
    if (game.provider_code) {
      setSelectedProvider(game.provider_code);
      setSelectedProviderGame(game.provider_game_id || '');
    } else {
      setSelectedProvider('');
      setSelectedProviderGame('');
    }
  };

  const handleProviderChange = async (providerCode) => {
    setSelectedProvider(providerCode);
    setSelectedProviderGame('');
    setProviderGames([]);
    
    if (providerCode) {
      console.log('Fetching games for provider:', providerCode);
      const res = await gamesService.getProviderGames(providerCode);
      console.log('Provider games response:', res);
      
      if (res.success && res.data && res.data.length > 0) {
        setProviderGames(res.data);
        toast.success(`Loaded ${res.data.length} games from ${providerCode}`);
      } else if (res.notAvailable) {
        setProviderGames([]);
        toast.info('Provider games list not available. Manual entry only.');
      } else {
        // Fallback: show our own games list
        const gamesRes = await gamesService.listGames();
        if (gamesRes.success) {
          const gamesList = gamesRes.data?.games || gamesRes.data || [];
          setProviderGames(gamesList.map(g => ({ id: g.id, name: g.name })));
          toast.info(`Showing ${gamesList.length} available games`);
        }
      }
    }
  };

  const handleLinkProvider = async () => {
    if (!selectedProvider || !selectedProviderGame) {
      toast.error('Please select provider and game');
      return;
    }

    setActionLoading(true);
    const res = await gamesService.linkToProvider(
      selectedGame.id, 
      selectedProvider, 
      selectedProviderGame
    );
    
    if (res.success) {
      toast.success('Game linked to provider successfully');
      loadData();
      // Update local state
      setSelectedGame({ 
        ...selectedGame, 
        provider_code: selectedProvider, 
        provider_game_id: selectedProviderGame,
        is_linked: true
      });
    } else if (res.notAvailable) {
      toast.error('Link provider endpoint not available in contract');
    } else {
      toast.error(res.error || 'Failed to link provider');
    }
    setActionLoading(false);
  };

  const TestResultItem = ({ label, result }) => {
    if (!result) return null;
    const icons = {
      success: <Check className="w-4 h-4 text-green-500" />,
      error: <X className="w-4 h-4 text-red-500" />,
      warning: <AlertTriangle className="w-4 h-4 text-yellow-500" />,
      pending: <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />,
    };
    const colors = {
      success: 'text-green-600',
      error: 'text-red-600',
      warning: 'text-yellow-600',
      pending: 'text-muted-foreground',
    };
    return (
      <div className="flex items-center justify-between py-2 border-b last:border-0">
        <span className="text-sm">{label}</span>
        <div className="flex items-center gap-2">
          <span className={`text-xs ${colors[result.status]}`}>{result.message}</span>
          {icons[result.status]}
        </div>
      </div>
    );
  };

  const columns = [
    { 
      key: 'name', 
      label: 'Game', 
      render: (item) => (
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
            <Gamepad2 className="w-5 h-5 text-primary" />
          </div>
          <span className="font-medium">{item.name}</span>
        </div>
      )
    },
    { key: 'provider_code', label: 'Provider', render: (item) => <Badge variant="outline">{item.provider_code || 'Not Linked'}</Badge> },
    { key: 'provider_game_id', label: 'Provider Game ID', render: (item) => <code className="text-xs">{item.provider_game_id || '—'}</code> },
    { 
      key: 'status', 
      label: 'Status', 
      render: (item) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={(item.enabled || item.is_enabled) ? 'enabled' : 'disabled'} />
          {item.is_linked && <Badge variant="secondary" className="text-xs">Linked</Badge>}
        </div>
      )
    },
  ];

  if (notAvailable) {
    return (
      <div className="flex-1 flex flex-col" data-testid="games-admin-page">
        <AdminHeader title="Games Admin" subtitle="Game catalog and provider management" />
        <div className="flex-1 p-6">
          <NotAvailableState feature="Games catalog (A7/A16)" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col" data-testid="games-admin-page">
      <AdminHeader title="Games Admin" subtitle="Game catalog and provider mapping" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Global Rules - Editable */}
        <Card className="admin-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <Info className="w-5 h-5 text-primary" />
                Global Rules (Default for all games)
              </CardTitle>
              {editingGlobalRules ? (
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleSaveGlobalRules} disabled={actionLoading}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingGlobalRules(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setEditingGlobalRules(true)}>
                  <Edit className="w-4 h-4 mr-1" />
                  Edit
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {editingGlobalRules ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <Label className="text-sm text-muted-foreground">Min Game Load</Label>
                  <Input
                    type="number"
                    value={globalRulesForm.min_game_load}
                    onChange={(e) => setGlobalRulesForm({...globalRulesForm, min_game_load: parseFloat(e.target.value)})}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground">Max Game Load</Label>
                  <Input
                    type="number"
                    value={globalRulesForm.max_game_load}
                    onChange={(e) => setGlobalRulesForm({...globalRulesForm, max_game_load: parseFloat(e.target.value)})}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground">Min Withdraw Multiplier</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={globalRulesForm.min_withdraw_multiplier || 3}
                    onChange={(e) => setGlobalRulesForm({...globalRulesForm, min_withdraw_multiplier: parseFloat(e.target.value)})}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground">Max Payable Multiplier</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={globalRulesForm.max_payable_multiplier || 10}
                    onChange={(e) => setGlobalRulesForm({...globalRulesForm, max_payable_multiplier: parseFloat(e.target.value)})}
                    className="mt-1"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Min Game Load</p>
                  <p className="font-mono-data text-xl font-bold">${multiplierRules?.min_game_load || 10}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Max Game Load</p>
                  <p className="font-mono-data text-xl font-bold">${multiplierRules?.max_game_load || 1000}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Min Multiplier</p>
                  <p className="font-mono-data text-xl font-bold">{multiplierRules?.min_withdraw_multiplier || 3}x</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Max Multiplier</p>
                  <p className="font-mono-data text-xl font-bold">{multiplierRules?.max_payable_multiplier || 10}x</p>
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-3">
              These are default limits. Individual games can override these in their settings.
            </p>
          </CardContent>
        </Card>

        {/* Search/Filter */}
        <div className="flex gap-3">
          <div className="flex-1 relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games..."
              className="pl-9"
              data-testid="games-search-input"
            />
          </div>
          <Button variant="outline" onClick={loadData} data-testid="refresh-games-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={handleOpenAddGame} data-testid="add-game-btn">
            <Plus className="w-4 h-4 mr-2" />
            Add Game
          </Button>
        </div>

        {/* Games Table */}
        <DataTableOrCards
          columns={columns}
          data={games.filter(g => 
            !searchQuery || 
            g.name?.toLowerCase().includes(searchQuery.toLowerCase())
          )}
          loading={loading}
          emptyMessage="No games found. Click 'Add Game' to create your first game."
          onRowClick={(game) => handleGameClick(game)}
        />
      </div>

      {/* Add/Edit Game Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit Game' : 'Add New Game'}</DialogTitle>
            <DialogDescription>
              {isEditing ? 'Update game settings and configuration' : 'Create a new game with custom settings'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {/* Basic Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Game Name *</Label>
                <Input
                  id="name"
                  value={gameForm.name}
                  onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })}
                  placeholder="e.g., Fire Kirin"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">Game Code</Label>
                <Input
                  id="code"
                  value={gameForm.code}
                  onChange={(e) => setGameForm({ ...gameForm, code: e.target.value })}
                  placeholder="e.g., fire_kirin"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={gameForm.description}
                onChange={(e) => setGameForm({ ...gameForm, description: e.target.value })}
                placeholder="Game description..."
                rows={2}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Game Image</Label>
                <div className="space-y-2">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const formData = new FormData();
                        formData.append('file', file);
                        try {
                          const res = await api.post('/admin/games/upload-image', formData, {
                            headers: { 'Content-Type': 'multipart/form-data' }
                          });
                          if (res.ok && res.data?.image_url) {
                            setGameForm({ ...gameForm, image_url: res.data.image_url });
                            toast.success('Image uploaded');
                          }
                        } catch (err) {
                          toast.error('Failed to upload image');
                        }
                      }
                    }}
                    className="cursor-pointer"
                  />
                  <p className="text-xs text-muted-foreground">Or enter URL:</p>
                  <Input
                    id="image_url"
                    value={gameForm.image_url}
                    onChange={(e) => setGameForm({ ...gameForm, image_url: e.target.value })}
                    placeholder="https://... or /uploads/games/..."
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Input
                  id="category"
                  value={gameForm.category}
                  onChange={(e) => setGameForm({ ...gameForm, category: e.target.value })}
                  placeholder="Gaming"
                />
              </div>
            </div>

            {/* Preview image if URL provided */}
            {gameForm.image_url && (
              <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                <img 
                  src={gameForm.image_url.startsWith('/') ? gameForm.image_url : gameForm.image_url} 
                  alt="Preview" 
                  className="w-16 h-16 rounded object-cover"
                  onError={(e) => e.target.style.display = 'none'}
                />
                <span className="text-sm text-muted-foreground">Image Preview</span>
              </div>
            )}

            <Separator />

            {/* Provider Linking */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Link2 className="w-4 h-4" />
                Provider Linking (Optional)
              </Label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Select Provider</Label>
                  <Select
                    value={gameForm.provider_code || 'none'}
                    onValueChange={(value) => {
                      const providerCode = value === 'none' ? '' : value;
                      setGameForm({ ...gameForm, provider_code: providerCode, provider_game_id: '' });
                      if (providerCode) {
                        loadProviderGamesForDropdown(providerCode);
                      } else {
                        setProviderGamesList([]);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a provider..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No Provider</SelectItem>
                      {availableProviders.map((p) => (
                        <SelectItem key={p.code} value={p.code}>
                          {p.name || p.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Select Provider Game</Label>
                  <Select
                    value={gameForm.provider_game_id || 'none'}
                    onValueChange={(value) => setGameForm({ ...gameForm, provider_game_id: value === 'none' ? '' : value })}
                    disabled={!gameForm.provider_code || loadingProviderGames}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={loadingProviderGames ? "Loading games..." : "Select game from provider..."} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (Enter manually below)</SelectItem>
                      {providerGamesList.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name} ({g.id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {gameForm.provider_code && (
                    <div className="space-y-1">
                      <Input
                        placeholder="Or enter provider game ID manually..."
                        value={gameForm.provider_game_id || ''}
                        onChange={(e) => setGameForm({ ...gameForm, provider_game_id: e.target.value })}
                        className="text-sm"
                      />
                      <p className="text-xs text-muted-foreground">
                        {providerGamesList.length > 0 
                          ? `${providerGamesList.length} games available at ${gameForm.provider_code}`
                          : 'Enter the game ID from the provider platform'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <Separator />

            {/* Bonus Settings */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Percent className="w-4 h-4" />
                Bonus Settings
              </Label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="first_time_bonus" className="text-xs text-muted-foreground">First-Time Bonus %</Label>
                  <Input
                    id="first_time_bonus"
                    type="number"
                    value={gameForm.first_time_bonus}
                    onChange={(e) => setGameForm({ ...gameForm, first_time_bonus: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="regular_bonus" className="text-xs text-muted-foreground">Regular Bonus %</Label>
                  <Input
                    id="regular_bonus"
                    type="number"
                    value={gameForm.regular_bonus}
                    onChange={(e) => setGameForm({ ...gameForm, regular_bonus: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                  />
                </div>
              </div>
            </div>

            <Separator />

            {/* Load/Redeem Limits */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                Load & Redeem Limits
              </Label>
              <div className="grid grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Min Load</Label>
                  <Input
                    type="number"
                    value={gameForm.min_load}
                    onChange={(e) => setGameForm({ ...gameForm, min_load: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Max Load</Label>
                  <Input
                    type="number"
                    value={gameForm.max_load}
                    onChange={(e) => setGameForm({ ...gameForm, max_load: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Min Redeem</Label>
                  <Input
                    type="number"
                    value={gameForm.min_redeem}
                    onChange={(e) => setGameForm({ ...gameForm, min_redeem: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Max Redeem</Label>
                  <Input
                    type="number"
                    value={gameForm.max_redeem}
                    onChange={(e) => setGameForm({ ...gameForm, max_redeem: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>
            </div>

            {/* Multiplier Rules */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Min Withdraw Multiplier</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={gameForm.min_multiplier}
                  onChange={(e) => setGameForm({ ...gameForm, min_multiplier: parseFloat(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Max Payable Multiplier</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={gameForm.max_multiplier}
                  onChange={(e) => setGameForm({ ...gameForm, max_multiplier: parseFloat(e.target.value) || 0 })}
                />
              </div>
            </div>

            <Separator />

            {/* Status */}
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Game Status</Label>
                <p className="text-sm text-muted-foreground">Enable or disable this game</p>
              </div>
              <Switch
                checked={gameForm.is_enabled}
                onCheckedChange={(checked) => setGameForm({ ...gameForm, is_enabled: checked })}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            {isEditing && (
              <Button 
                variant="destructive" 
                onClick={() => handleDeleteGame(selectedGame.id)}
                disabled={actionLoading}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </Button>
            )}
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveGame} disabled={actionLoading}>
              {actionLoading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              {isEditing ? 'Save Changes' : 'Create Game'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Game Detail Drawer - Simplified */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedGame?.name || 'Game Details'}
        description={`ID: ${selectedGame?.id || 'N/A'}`}
        size="md"
      >
        {selectedGame && (
          <div className="space-y-6">
            {/* Game Info & Quick Actions */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                {selectedGame.image_url ? (
                  <img src={selectedGame.image_url} alt={selectedGame.name} className="w-16 h-16 rounded-lg object-cover" />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center">
                    <Gamepad2 className="w-8 h-8 text-primary" />
                  </div>
                )}
                <div>
                  <h3 className="font-bold text-lg">{selectedGame.name}</h3>
                  <p className="text-sm text-muted-foreground">{selectedGame.category || 'Gaming'}</p>
                  {selectedGame.description && (
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{selectedGame.description}</p>
                  )}
                </div>
              </div>
            </div>
            
            {/* Quick Stats */}
            <Card className="bg-muted/30">
              <CardContent className="p-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Provider:</span>
                    <Badge variant="outline" className="ml-2">{selectedGame.provider_code || 'Not Linked'}</Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground">First Bonus:</span>
                    <span className="ml-2 font-mono-data">{selectedGame.first_time_bonus || 0}%</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Regular Bonus:</span>
                    <span className="ml-2 font-mono-data">{selectedGame.regular_bonus || 0}%</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Load Range:</span>
                    <span className="ml-2 font-mono-data">${selectedGame.min_load || 10} - ${selectedGame.max_load || 1000}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Enable/Disable Toggle */}
            <Card className={(selectedGame.enabled || selectedGame.is_enabled) ? "bg-green-500/10 border-green-500/30" : "bg-red-500/10 border-red-500/30"}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Power className={`w-5 h-5 ${(selectedGame.enabled || selectedGame.is_enabled) ? 'text-green-500' : 'text-red-500'}`} />
                    <div>
                      <p className="font-medium">{(selectedGame.enabled || selectedGame.is_enabled) ? 'Game Enabled' : 'Game Disabled'}</p>
                      <p className="text-xs text-muted-foreground">
                        {(selectedGame.enabled || selectedGame.is_enabled) ? 'Players can see and play this game' : 'Game hidden from players'}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={selectedGame.enabled || selectedGame.is_enabled}
                    onCheckedChange={() => handleToggleGameStatus(selectedGame.id, selectedGame.enabled || selectedGame.is_enabled)}
                    disabled={actionLoading}
                    data-testid="game-enabled-switch"
                  />
                </div>
              </CardContent>
            </Card>

            <Separator />

            {/* Test Game Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="font-heading flex items-center gap-2">
                  <TestTube className="w-4 h-4" />
                  Test Game Connection
                </Label>
                <Button 
                  onClick={handleTestGame} 
                  disabled={testing}
                  variant="outline"
                  size="sm"
                  data-testid="test-game-btn"
                >
                  {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <TestTube className="w-4 h-4" />}
                </Button>
              </div>
              
              {testResults && (
                <Card className="bg-muted/30">
                  <CardContent className="p-3 text-sm">
                    <TestResultItem label="Provider" result={testResults.providerConnection} />
                    <TestResultItem label="Rules" result={testResults.rulesCheck} />
                    <TestResultItem label="Balance" result={testResults.getBalance} />
                  </CardContent>
                </Card>
              )}
            </div>

            <Separator />

            {/* Action Buttons */}
            <div className="flex gap-3">
              <Button className="flex-1" onClick={() => handleOpenEditGame(selectedGame)} data-testid="edit-game-btn">
                <Edit className="w-4 h-4 mr-2" />
                Edit Game
              </Button>
              <Button 
                variant="destructive" 
                onClick={() => handleDeleteGame(selectedGame.id)}
                disabled={actionLoading}
                data-testid="delete-game-btn"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export default GamesAdminPage;
