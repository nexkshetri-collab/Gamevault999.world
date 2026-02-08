import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Puzzle,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  Server,
  Loader2,
  Search,
  Settings,
  Gamepad2,
  TestTube,
  Eye,
  EyeOff,
  Save,
  Link2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { toast } from "sonner";
import api from "@/services/api";
import integrationsSettingsService from "@/services/integrationsSettingsService";

// Component to show games linked to a provider
function ProviderGamesSection({ providerCode }) {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    loadGames();
  }, [providerCode]);

  const loadGames = async () => {
    setLoading(true);
    try {
      const res = await api.get(
        `/admin/integrations/providers/${providerCode}/games`
      );
      setGames(res.items || res.data || []);
    } catch (e) {
      console.error("Failed to load provider games:", e);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="mb-3 p-2 bg-muted/30 rounded-lg">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Loading games...</span>
        </div>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="mb-3 p-2 bg-orange-500/10 border border-orange-500/20 rounded-lg">
        <div className="flex items-center gap-2 text-xs text-orange-600">
          <AlertCircle className="w-3 h-3" />
          <span>No games linked to this provider</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3">
      <Collapsible open={expanded} onOpenChange={setExpanded}>
        <CollapsibleTrigger className="w-full">
          <div className="flex items-center justify-between p-2 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-2 text-xs">
              <Gamepad2 className="w-3 h-3 text-primary" />
              <span className="font-medium">{games.length} Games Linked</span>
            </div>
            {expanded ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-2 space-y-1 max-h-32 overflow-y-auto">
            {games.map((game) => (
              <div
                key={game.id}
                className="flex items-center gap-2 p-1.5 bg-background/50 rounded text-xs"
              >
                {game.image_url ? (
                  <img
                    src={game.image_url}
                    alt={game.name}
                    className="w-5 h-5 rounded object-cover"
                  />
                ) : (
                  <Gamepad2 className="w-4 h-4 text-muted-foreground" />
                )}
                <span className="flex-1 truncate">{game.name}</span>
                <Badge variant="outline" className="text-[10px] px-1">
                  {game.is_enabled || game.enabled ? "On" : "Off"}
                </Badge>
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

export default function GameProvidersPage() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);
  const [deleteProvider, setDeleteProvider] = useState(null);
  const [formData, setFormData] = useState({ code: "", name: "" });
  const [saving, setSaving] = useState(false);
  const [testResults, setTestResults] = useState({});

  // Global Automation Settings
  const [automationSettings, setAutomationSettings] = useState(null);
  const [automationLoading, setAutomationLoading] = useState(true);
  const [showAutomationForm, setShowAutomationForm] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [automationForm, setAutomationForm] = useState({
    base_url: "",
    token: "",
    create_endpoint: "/api/game/create-account/",
    load_endpoint: "/api/game/recharge/",
    redeem_endpoint: "/api/game/redeem/",
    balance_endpoint: "/api/game/get-balance/{game_id}/{user_id}/",
    timeout_ms: 100000,
    enabled: true,
  });
  const [showToken, setShowToken] = useState(false);
  const [savingAutomation, setSavingAutomation] = useState(false);
  const [testingAutomation, setTestingAutomation] = useState(false);

  // NEW: show providers details after saving automation settings
  const [showProvidersAfterSave, setShowProvidersAfterSave] = useState(false);
  const [providersAfterSave, setProvidersAfterSave] = useState([]);

  const loadAutomationSettings = useCallback(async () => {
    setAutomationLoading(true);
    try {
      const res = await integrationsSettingsService.getAllIntegrationSettings();
      if (res.success && res.data?.game_automation) {
        const ga = res.data.game_automation;
        setAutomationSettings(ga);
        setAutomationForm({
          base_url: ga.base_url || "",
          token: ga.token || "",
          create_endpoint: ga.create_endpoint || "/api/game/create-account/",
          load_endpoint: ga.load_endpoint || "/api/game/recharge/",
          redeem_endpoint: ga.redeem_endpoint || "/api/game/redeem/",
          balance_endpoint:
            ga.balance_endpoint || "/api/game/get-balance/{game_id}/{user_id}/",
          timeout_ms: ga.timeout_ms || 100000,
          enabled: ga.enabled !== false,
        });
      }
    } catch (e) {
      console.error("Failed to load automation settings:", e);
    }
    setAutomationLoading(false);
  }, []);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/integrations/game-providers");
      const list = res.providers || [];
      setProviders(list);
      return list; // NEW: return list so callers can use the fresh data immediately
    } catch (e) {
      console.error("Failed to load providers:", e);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviders();
    loadAutomationSettings();
  }, [loadProviders, loadAutomationSettings]);

  const handleSaveAutomation = async () => {
    setSavingAutomation(true);
    try {
      const res =
        await integrationsSettingsService.updateGameAutomationSettings(
          automationForm
        );
      if (res.success) {
        toast.success("Game Automation settings saved");
        setShowAutomationForm(false);

        // keep existing behavior
        loadAutomationSettings();

        // NEW: fetch all providers and show details after save succeeds
        const freshProviders = await loadProviders();
        setProvidersAfterSave(freshProviders);
        setShowProvidersAfterSave(true);
      } else {
        toast.error(res.error || "Failed to save settings");
      }
    } catch (e) {
      toast.error("Failed to save settings");
    }
    setSavingAutomation(false);
  };

  const handleTestAutomation = async () => {
    setTestingAutomation(true);
    try {
      const res =
        await integrationsSettingsService.testGameAutomationConnection();
      if (res.success && res.data?.success) {
        toast.success(res.data.message || "Connection successful!");
      } else {
        toast.error(res.data?.message || res.error || "Connection failed");
      }
    } catch (e) {
      toast.error("Connection test failed");
    }
    setTestingAutomation(false);
  };

  const handleCreate = async () => {
    if (!formData.code || !formData.name) return;
    setSaving(true);
    try {
      await api.post("/admin/integrations/game-providers", formData);
      toast.success("Provider created successfully");
      setShowCreateDialog(false);
      setFormData({ code: "", name: "" });
      loadProviders();
    } catch (e) {
      toast.error("Failed to create provider");
    }
    setSaving(false);
  };

  const handleUpdate = async () => {
    if (!editingProvider || !formData.name) return;
    setSaving(true);
    try {
      await api.put(
        `/admin/integrations/game-providers/${editingProvider.code}`,
        {
          name: formData.name,
          status: formData.status || "active",
        }
      );
      toast.success("Provider updated successfully");
      setEditingProvider(null);
      setFormData({ code: "", name: "" });
      loadProviders();
    } catch (e) {
      toast.error("Failed to update provider");
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteProvider) return;
    try {
      await api.delete(
        `/admin/integrations/game-providers/${deleteProvider.code}`
      );
      toast.success("Provider deleted successfully");
      setDeleteProvider(null);
      loadProviders();
    } catch (e) {
      toast.error("Failed to delete provider");
    }
  };

  const handleTestConnection = async (providerCode) => {
    if (!automationSettings?.base_url) {
      toast.error("Please configure Game Automation API first");
      return;
    }

    setTestResults((prev) => ({ ...prev, [providerCode]: "testing" }));
    try {
      const res = await api.post(
        `/admin/integrations/game-providers/${providerCode}/test`
      );
      if (res.success) {
        setTestResults((prev) => ({ ...prev, [providerCode]: "success" }));
        toast.success(`${providerCode} connection test passed`);
      } else {
        setTestResults((prev) => ({ ...prev, [providerCode]: "failed" }));
        toast.error(res.message || `${providerCode} connection test failed`);
      }
    } catch (e) {
      setTestResults((prev) => ({ ...prev, [providerCode]: "failed" }));
      toast.error(`${providerCode} connection test failed`);
    }
    setTimeout(() => {
      setTestResults((prev) => {
        const newResults = { ...prev };
        delete newResults[providerCode];
        return newResults;
      });
    }, 5000);
  };

  const openEditDialog = (provider) => {
    setEditingProvider(provider);
    setFormData({
      code: provider.code,
      name: provider.name,
      status: provider.status || "active",
    });
  };

  const filteredProviders = providers.filter(
    (p) =>
      p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.code?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isAutomationConfigured =
    automationSettings?.base_url && automationSettings?.token;

  return (
    <div className="flex-1 flex flex-col p-6" data-testid="game-providers-page">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Puzzle className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Game Providers</h1>
            <p className="text-sm text-muted-foreground">
              Manage game provider integrations
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              loadProviders();
              loadAutomationSettings();
            }}
            disabled={loading}
            data-testid="refresh-providers-btn"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            onClick={() => setShowCreateDialog(true)}
            data-testid="add-provider-btn"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Provider
          </Button>
        </div>
      </div>

      {/* Game Automation API Settings Card */}
      <Card className="mb-6 border-2 border-primary/20">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                <Gamepad2 className="w-5 h-5 text-green-500" />
              </div>
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  Game Automation API
                  {isAutomationConfigured ? (
                    <Badge variant="default" className="bg-green-500">
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="destructive">Not Configured</Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  Global automation service for all game providers
                </CardDescription>
              </div>
            </div>
            <Button
              variant={showAutomationForm ? "secondary" : "outline"}
              size="sm"
              onClick={() => setShowAutomationForm(!showAutomationForm)}
              data-testid="toggle-automation-settings-btn"
            >
              <Settings className="w-4 h-4 mr-2" />
              {showAutomationForm ? "Hide Settings" : "Configure"}
            </Button>
          </div>
        </CardHeader>

        {!showAutomationForm && isAutomationConfigured && (
          <CardContent className="pt-0">
            <div className="flex items-center gap-4 p-3 bg-muted/30 rounded-lg">
              <div className="flex-1 space-y-1">
                <p className="text-xs text-muted-foreground">Base URL</p>
                <p className="font-mono text-sm">
                  {automationSettings.base_url}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={automationSettings.enabled ? "default" : "secondary"}
                >
                  {automationSettings.enabled ? "Enabled" : "Disabled"}
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestAutomation}
                  disabled={testingAutomation}
                  data-testid="test-automation-btn"
                >
                  {testingAutomation ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <TestTube className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        )}

        {!showAutomationForm && !isAutomationConfigured && (
          <CardContent className="pt-0">
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-500">
                    Configuration Required
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Please configure the Game Automation API to enable provider
                    testing and game operations.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        )}

        {showAutomationForm && (
          <CardContent className="space-y-4">
            <Separator />

            {/* Basic Settings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="automation-base-url">Base URL *</Label>
                <Input
                  id="automation-base-url"
                  type="text"
                  placeholder="https://automation.joycegames.vip"
                  value={automationForm.base_url}
                  onChange={(e) =>
                    setAutomationForm({
                      ...automationForm,
                      base_url: e.target.value,
                    })
                  }
                  data-testid="automation-base-url-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="automation-token">API Token *</Label>
                <div className="relative">
                  <Input
                    id="automation-token"
                    type={showToken ? "text" : "password"}
                    placeholder="your-api-token"
                    value={automationForm.token}
                    onChange={(e) =>
                      setAutomationForm({
                        ...automationForm,
                        token: e.target.value,
                      })
                    }
                    data-testid="automation-token-input"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowToken(!showToken)}
                  >
                    {showToken ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Advanced Settings Collapsible */}
            <Collapsible open={showAdvanced} onOpenChange={setShowAdvanced}>
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-between p-3 bg-muted/30 hover:bg-muted/50"
                  data-testid="toggle-advanced-btn"
                >
                  <span className="font-medium">
                    Advanced Settings (Endpoints)
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="create-endpoint">
                      Create Account Endpoint
                    </Label>
                    <Input
                      id="create-endpoint"
                      type="text"
                      placeholder="/api/game/create-account/"
                      value={automationForm.create_endpoint}
                      onChange={(e) =>
                        setAutomationForm({
                          ...automationForm,
                          create_endpoint: e.target.value,
                        })
                      }
                      data-testid="automation-create-endpoint-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="load-endpoint">
                      Load/Recharge Endpoint
                    </Label>
                    <Input
                      id="load-endpoint"
                      type="text"
                      placeholder="/api/game/recharge/"
                      value={automationForm.load_endpoint}
                      onChange={(e) =>
                        setAutomationForm({
                          ...automationForm,
                          load_endpoint: e.target.value,
                        })
                      }
                      data-testid="automation-load-endpoint-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="redeem-endpoint">Redeem Endpoint</Label>
                    <Input
                      id="redeem-endpoint"
                      type="text"
                      placeholder="/api/game/redeem/"
                      value={automationForm.redeem_endpoint}
                      onChange={(e) =>
                        setAutomationForm({
                          ...automationForm,
                          redeem_endpoint: e.target.value,
                        })
                      }
                      data-testid="automation-redeem-endpoint-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="balance-endpoint">
                      Get Balance Endpoint
                    </Label>
                    <Input
                      id="balance-endpoint"
                      type="text"
                      placeholder="/api/game/get-balance/{game_id}/{user_id}/"
                      value={automationForm.balance_endpoint}
                      onChange={(e) =>
                        setAutomationForm({
                          ...automationForm,
                          balance_endpoint: e.target.value,
                        })
                      }
                      data-testid="automation-balance-endpoint-input"
                    />
                    <p className="text-xs text-muted-foreground">
                      Use {"{game_id}"} and {"{user_id}"} as placeholders
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="timeout-ms">Timeout (ms)</Label>
                    <Input
                      id="timeout-ms"
                      type="number"
                      placeholder="100000"
                      value={automationForm.timeout_ms}
                      onChange={(e) =>
                        setAutomationForm({
                          ...automationForm,
                          timeout_ms: parseInt(e.target.value) || 100000,
                        })
                      }
                      data-testid="automation-timeout-input"
                    />
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <Label>Enabled</Label>
              <Switch
                checked={automationForm.enabled}
                onCheckedChange={(c) =>
                  setAutomationForm({ ...automationForm, enabled: c })
                }
                data-testid="automation-enabled-switch"
              />
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleSaveAutomation}
                disabled={
                  savingAutomation ||
                  !automationForm.base_url ||
                  !automationForm.token
                }
                data-testid="save-automation-btn"
              >
                {savingAutomation ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Save Settings
              </Button>
              <Button
                variant="outline"
                onClick={handleTestAutomation}
                disabled={testingAutomation || !automationForm.base_url}
                data-testid="test-automation-connection-btn"
              >
                {testingAutomation ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <TestTube className="w-4 h-4 mr-2" />
                )}
                Test Connection
              </Button>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search providers..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 max-w-md"
          data-testid="search-providers-input"
        />
      </div>

      {/* Provider Count */}
      <div className="mb-4 text-sm text-muted-foreground">
        Showing {filteredProviders.length} of {providers.length} providers
      </div>

      {/* Providers List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : filteredProviders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Puzzle className="w-12 h-12 mb-4 opacity-50" />
          <p className="text-lg font-medium">No providers found</p>
          <p className="text-sm">Add a game provider to get started</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {filteredProviders.map((provider, index) => (
              <motion.div
                key={provider.code}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: index * 0.03 }}
                className="bg-card border rounded-xl p-4 hover:shadow-lg transition-shadow"
                data-testid={`provider-card-${provider.code}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Server className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">{provider.name}</h3>
                      <p className="text-xs text-muted-foreground font-mono">
                        {provider.code}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      provider.status === "active" ? "default" : "secondary"
                    }
                    className="text-xs"
                  >
                    {provider.status || "active"}
                  </Badge>
                </div>

                {/* Connection Status via Global Automation */}
                <div className="mb-3 p-2 bg-muted/30 rounded-lg">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Link2 className="w-3 h-3" />
                    <span>Uses Global Automation API</span>
                  </div>
                </div>

                {/* Games Linked to this Provider */}
                <ProviderGamesSection providerCode={provider.code} />

                {/* Test Result */}
                {testResults[provider.code] && (
                  <div
                    className={`mb-3 p-2 rounded-lg flex items-center gap-2 ${
                      testResults[provider.code] === "testing"
                        ? "bg-blue-500/10 text-blue-500"
                        : testResults[provider.code] === "success"
                        ? "bg-emerald-500/10 text-emerald-500"
                        : "bg-red-500/10 text-red-500"
                    }`}
                  >
                    {testResults[provider.code] === "testing" ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span className="text-xs">Testing...</span>
                      </>
                    ) : testResults[provider.code] === "success" ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span className="text-xs">Connected</span>
                      </>
                    ) : (
                      <>
                        <X className="w-3 h-3" />
                        <span className="text-xs">Failed</span>
                      </>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs h-8"
                    onClick={() => handleTestConnection(provider.code)}
                    disabled={
                      !isAutomationConfigured ||
                      testResults[provider.code] === "testing"
                    }
                    data-testid={`test-provider-${provider.code}`}
                  >
                    <ExternalLink className="w-3 h-3 mr-1" />
                    Test
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    onClick={() => openEditDialog(provider)}
                    data-testid={`edit-provider-${provider.code}`}
                  >
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    onClick={() => setDeleteProvider(provider)}
                    data-testid={`delete-provider-${provider.code}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* NEW: Providers details dialog (shown right after Save Settings succeeds) */}
      <Dialog
        open={showProvidersAfterSave}
        onOpenChange={setShowProvidersAfterSave}
      >
        <DialogContent data-testid="providers-after-save-dialog">
          <DialogHeader>
            <DialogTitle>Providers (Refreshed)</DialogTitle>
            <DialogDescription>
              Game Automation settings saved successfully. Here are the latest
              provider details.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 max-h-[420px] overflow-y-auto space-y-2">
            {providersAfterSave.length === 0 ? (
              <div className="p-4 bg-muted/30 rounded-lg text-sm text-muted-foreground">
                No providers found.
              </div>
            ) : (
              providersAfterSave.map((p) => (
                <div key={p.code} className="p-3 border rounded-lg bg-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{p.name}</div>
                      <div className="text-xs text-muted-foreground font-mono truncate">
                        {p.code}
                      </div>
                    </div>
                    <Badge
                      variant={
                        (p.status || "active") === "active"
                          ? "default"
                          : "secondary"
                      }
                      className="text-xs"
                    >
                      {p.status || "active"}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button onClick={() => setShowProvidersAfterSave(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent data-testid="create-provider-dialog">
          <DialogHeader>
            <DialogTitle>Add Game Provider</DialogTitle>
            <DialogDescription>
              Add a new game provider. All providers use the global Game
              Automation API.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="code">Provider Code *</Label>
              <Input
                id="code"
                placeholder="e.g., firekirin"
                value={formData.code}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    code: e.target.value.toLowerCase().replace(/\s+/g, "_"),
                  })
                }
                data-testid="provider-code-input"
              />
              <p className="text-xs text-muted-foreground">
                Unique identifier (lowercase, no spaces)
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Display Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Fire Kirin"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                data-testid="provider-name-input"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={saving || !formData.code || !formData.name}
              data-testid="save-provider-btn"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Add Provider
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={!!editingProvider}
        onOpenChange={(open) => !open && setEditingProvider(null)}
      >
        <DialogContent data-testid="edit-provider-dialog">
          <DialogHeader>
            <DialogTitle>Edit Provider</DialogTitle>
            <DialogDescription>
              Update the game provider settings.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Provider Code</Label>
              <Input value={formData.code} disabled className="bg-muted" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-name">Display Name *</Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                data-testid="edit-provider-name-input"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingProvider(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleUpdate}
              disabled={saving || !formData.name}
              data-testid="update-provider-btn"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Check className="w-4 h-4 mr-2" />
              )}
              Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteProvider}
        onOpenChange={(open) => !open && setDeleteProvider(null)}
      >
        <AlertDialogContent data-testid="delete-provider-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Provider</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <strong>{deleteProvider?.name}</strong>? This will remove the
              provider from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!deleteProvider) return;
                try {
                  await api.delete(
                    `/admin/integrations/game-providers/${deleteProvider.code}`
                  );
                  toast.success("Provider deleted successfully");
                  setDeleteProvider(null);
                  loadProviders();
                } catch (e) {
                  toast.error(
                    "Failed to delete provider: " +
                      (e.message || "Unknown error")
                  );
                }
              }}
            >
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
