import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, ToggleLeft, ToggleRight, Trophy, Wallet, Users, Gamepad2, Flame, Star, Calendar, Gift, Target, Award, Coins, DollarSign } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import api from '@/services/api';

const ICONS = [
  { id: 'trophy', label: 'Trophy', Icon: Trophy },
  { id: 'wallet', label: 'Wallet', Icon: Wallet },
  { id: 'users', label: 'Users', Icon: Users },
  { id: 'gamepad', label: 'Gamepad', Icon: Gamepad2 },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
  { id: 'gift', label: 'Gift', Icon: Gift },
  { id: 'target', label: 'Target', Icon: Target },
  { id: 'award', label: 'Award', Icon: Award },
];

const getIconComponent = (iconId) => {
  const found = ICONS.find(i => i.id === iconId);
  return found ? found.Icon : Trophy;
};

export default function AchievementsAdminPage() {
  const [achievements, setAchievements] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [rewardTypes, setRewardTypes] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingAchievement, setEditingAchievement] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    icon: 'trophy',
    max_progress: 1,
    reward: 10,
    reward_type: 'cash',
    condition: '',
    enabled: true,
    order: 99
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [achievementsRes, statsRes] = await Promise.all([
        api.get('/admin/achievements'),
        api.get('/admin/achievements/stats/overview')
      ]);
      
      // Map backend response to frontend expected format
      const mappedAchievements = (achievementsRes.achievements || []).map(a => ({
        id: a.id,
        title: a.name || a.title,
        description: a.description,
        icon: a.icon?.includes('💰') ? 'wallet' : a.icon?.includes('👥') ? 'users' : a.icon || 'trophy',
        max_progress: a.max_progress || a.required_count || 1,
        reward: a.reward_amount || a.reward_value || a.reward || 0,
        reward_type: a.reward_type === 'bonus' ? 'cash' : a.reward_type || 'cash',
        condition: a.type || a.condition || 'custom',
        enabled: a.is_active !== undefined ? a.is_active : (a.enabled !== undefined ? a.enabled : true),
        order: a.order || 99
      }));
      setAchievements(mappedAchievements);
      
      // Set default conditions if not returned
      setConditions(achievementsRes.conditions || [
        { id: 'first_deposit', label: 'First Deposit', description: 'User makes their first deposit' },
        { id: 'referral', label: 'Referral Count', description: 'User refers X friends' },
        { id: 'total_deposits', label: 'Total Deposits', description: 'User deposits X amount total' },
        { id: 'total_plays', label: 'Total Plays', description: 'User plays X games' },
        { id: 'consecutive_logins', label: 'Consecutive Logins', description: 'User logs in X days in a row' },
        { id: 'milestone', label: 'Milestone', description: 'General milestone achievement' },
        { id: 'custom', label: 'Custom', description: 'Custom condition' }
      ]);
      
      setRewardTypes(achievementsRes.reward_types || [
        { id: 'cash', label: 'Cash Bonus' },
        { id: 'play_credits', label: 'Play Credits' },
        { id: 'tier_upgrade', label: 'Tier Upgrade' }
      ]);
      
      // Map stats
      setStats({
        total_achievements: statsRes?.total || statsRes?.total_achievements || 0,
        enabled_achievements: statsRes?.active || statsRes?.enabled_achievements || 0,
        total_claims: statsRes?.awarded_total || statsRes?.total_claims || 0,
        total_rewards_paid: statsRes?.total_rewards_paid || 0
      });
    } catch (e) {
      toast.error('Failed to load achievements');
    } finally {
      setLoading(false);
    }
  };

  const openCreateDialog = () => {
    setEditingAchievement(null);
    setFormData({
      title: '',
      description: '',
      icon: 'trophy',
      max_progress: 1,
      reward: 10,
      reward_type: 'cash',
      condition: conditions[0]?.id || '',
      enabled: true,
      order: achievements.length + 1
    });
    setShowDialog(true);
  };

  const openEditDialog = (achievement) => {
    setEditingAchievement(achievement);
    setFormData({
      title: achievement.title,
      description: achievement.description,
      icon: achievement.icon,
      max_progress: achievement.max_progress,
      reward: achievement.reward,
      reward_type: achievement.reward_type || 'cash',
      condition: achievement.condition,
      enabled: achievement.enabled,
      order: achievement.order || 99
    });
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    try {
      // Map frontend field names to backend expected names
      const payload = {
        name: formData.title,  // backend uses 'name' not 'title'
        title: formData.title,
        description: formData.description,
        icon: formData.icon,
        required_count: formData.max_progress,  // backend uses 'required_count'
        max_progress: formData.max_progress,
        reward_value: formData.reward,  // backend uses 'reward_value'
        reward: formData.reward,
        reward_type: formData.reward_type === 'cash' ? 'bonus' : formData.reward_type,
        type: formData.condition,  // backend uses 'type' not 'condition'
        condition: formData.condition,
        is_active: formData.enabled,  // backend uses 'is_active'
        enabled: formData.enabled,
        order: formData.order
      };
      
      if (editingAchievement) {
        await api.put(`/admin/achievements/${editingAchievement.id}`, payload);
        toast.success('Achievement updated');
      } else {
        await api.post('/admin/achievements', payload);
        toast.success('Achievement created');
      }
      setShowDialog(false);
      loadData();
    } catch (e) {
      toast.error(e.message || 'Failed to save achievement');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this achievement?')) return;
    try {
      await api.delete(`/admin/achievements/${id}`);
      toast.success('Achievement deleted');
      loadData();
    } catch (e) {
      toast.error('Failed to delete achievement');
    }
  };

  const handleToggle = async (id) => {
    try {
      const res = await api.post(`/admin/achievements/${id}/toggle`);
      // Backend returns is_active, map to enabled for toast
      const isEnabled = res?.is_active !== undefined ? res.is_active : res?.enabled;
      toast.success(`Achievement ${isEnabled ? 'enabled' : 'disabled'}`);
      loadData();
    } catch (e) {
      toast.error('Failed to toggle achievement');
    }
  };

  const getConditionLabel = (conditionId) => {
    const found = conditions.find(c => c.id === conditionId);
    return found ? found.label : conditionId;
  };

  const getRewardDisplay = (achievement) => {
    const rewardType = achievement.reward_type || 'cash';
    const rewardValue = achievement.reward ?? 0;
    if (rewardType === 'play_credits') {
      return { value: rewardValue, label: 'Credits', icon: Coins, color: 'text-cyan-400' };
    }
    return { value: `$${rewardValue}`, label: 'Cash', icon: DollarSign, color: 'text-emerald-400' };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Achievements</h1>
          <p className="text-muted-foreground">Manage user achievements and rewards</p>
        </div>
        <Button onClick={openCreateDialog} data-testid="create-achievement-btn">
          <Plus className="w-4 h-4 mr-2" />
          Create Achievement
        </Button>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-500/20 rounded-lg">
                  <Trophy className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total</p>
                  <p className="text-xl font-bold">{stats.total_achievements}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 rounded-lg">
                  <ToggleRight className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Active</p>
                  <p className="text-xl font-bold">{stats.enabled_achievements}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-cyan-500/20 rounded-lg">
                  <Award className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Claims</p>
                  <p className="text-xl font-bold">{stats.total_claims}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 rounded-lg">
                  <Wallet className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Paid Out</p>
                  <p className="text-xl font-bold">${stats.total_rewards_paid}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Achievements Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Achievements</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {achievements.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No achievements yet. Create your first one!
              </div>
            ) : (
              achievements.map((achievement) => {
                const IconComponent = getIconComponent(achievement.icon);
                const rewardDisplay = getRewardDisplay(achievement);
                const RewardIcon = rewardDisplay.icon;
                return (
                  <div 
                    key={achievement.id} 
                    className={`flex items-center justify-between p-4 rounded-lg border ${
                      achievement.enabled ? 'bg-card' : 'bg-muted/50 opacity-60'
                    }`}
                    data-testid={`achievement-${achievement.id}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`p-3 rounded-xl ${
                        achievement.enabled 
                          ? 'bg-gradient-to-br from-violet-500/20 to-cyan-500/20' 
                          : 'bg-muted'
                      }`}>
                        <IconComponent className={`w-6 h-6 ${
                          achievement.enabled ? 'text-violet-400' : 'text-muted-foreground'
                        }`} />
                      </div>
                      <div>
                        <h3 className="font-semibold flex items-center gap-2">
                          {achievement.title}
                          {!achievement.enabled && (
                            <Badge variant="secondary">Disabled</Badge>
                          )}
                        </h3>
                        <p className="text-sm text-muted-foreground">{achievement.description}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <Badge variant="outline" className="text-xs">
                            {getConditionLabel(achievement.condition)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            Target: {achievement.max_progress}
                          </span>
                          <Badge variant="outline" className={`text-xs ${rewardDisplay.color}`}>
                            <RewardIcon className="w-3 h-3 mr-1" />
                            {rewardDisplay.label}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className={`text-lg font-bold ${rewardDisplay.color}`}>{rewardDisplay.value}</p>
                        <p className="text-xs text-muted-foreground">Reward</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleToggle(achievement.id)}
                          data-testid={`toggle-${achievement.id}`}
                        >
                          {achievement.enabled ? (
                            <ToggleRight className="w-5 h-5 text-emerald-400" />
                          ) : (
                            <ToggleLeft className="w-5 h-5 text-muted-foreground" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(achievement)}
                          data-testid={`edit-${achievement.id}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(achievement.id)}
                          className="text-red-400 hover:text-red-300"
                          data-testid={`delete-${achievement.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingAchievement ? 'Edit Achievement' : 'Create Achievement'}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Achievement title"
                  data-testid="achievement-title-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Icon</Label>
                <Select
                  value={formData.icon}
                  onValueChange={(v) => setFormData({ ...formData, icon: v })}
                >
                  <SelectTrigger data-testid="achievement-icon-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ICONS.map(({ id, label, Icon }) => (
                      <SelectItem key={id} value={id}>
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          {label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="What the user needs to do"
                data-testid="achievement-description-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Condition</Label>
                <Select
                  value={formData.condition}
                  onValueChange={(v) => setFormData({ ...formData, condition: v })}
                >
                  <SelectTrigger data-testid="achievement-condition-select">
                    <SelectValue placeholder="Select condition..." />
                  </SelectTrigger>
                  <SelectContent>
                    {conditions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <div>
                          <p className="font-medium">{c.label}</p>
                          <p className="text-xs text-muted-foreground">{c.description}</p>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reward Type</Label>
                <Select
                  value={formData.reward_type}
                  onValueChange={(v) => setFormData({ ...formData, reward_type: v })}
                >
                  <SelectTrigger data-testid="achievement-reward-type-select">
                    <SelectValue placeholder="Select reward type..." />
                  </SelectTrigger>
                  <SelectContent>
                    {rewardTypes.map((rt) => (
                      <SelectItem key={rt.id} value={rt.id}>
                        <div className="flex items-center gap-2">
                          {rt.id === 'cash' ? <DollarSign className="w-4 h-4 text-emerald-400" /> : <Coins className="w-4 h-4 text-cyan-400" />}
                          {rt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Target Progress</Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.max_progress}
                  onChange={(e) => setFormData({ ...formData, max_progress: parseInt(e.target.value) || 1 })}
                  data-testid="achievement-progress-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Reward {formData.reward_type === 'cash' ? '($)' : '(Credits)'}</Label>
                <Input
                  type="number"
                  min="0"
                  step={formData.reward_type === 'cash' ? '0.01' : '1'}
                  value={formData.reward}
                  onChange={(e) => setFormData({ ...formData, reward: parseFloat(e.target.value) || 0 })}
                  data-testid="achievement-reward-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Order</Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.order}
                  onChange={(e) => setFormData({ ...formData, order: parseInt(e.target.value) || 1 })}
                  data-testid="achievement-order-input"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} data-testid="save-achievement-btn">
              {editingAchievement ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
