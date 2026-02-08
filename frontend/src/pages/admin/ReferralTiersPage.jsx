import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { 
  Users, Edit2, Save, X, Trash2, Plus, RefreshCw, 
  Award, TrendingUp, Lock, Unlock, DollarSign 
} from 'lucide-react';
import { useAdmin } from '@/context/AdminContext';
import api from '@/services/api';
import { toast } from 'sonner';

export default function ReferralTiersPage() {
  const { adminToken, adminId } = useAdmin();
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingTier, setEditingTier] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [lockedSummary, setLockedSummary] = useState(null);

  const loadTiers = async () => {
    setLoading(true);
    try {
      // Phase 3: Bearer token added automatically by api.js
      const res = await api.get('/admin/referral-tiers');
      setTiers(res.tiers || []);
    } catch (e) {
      toast.error('Failed to load tiers');
    } finally {
      setLoading(false);
    }
  };

  const loadLockedSummary = async () => {
    try {
      const res = await api.get('/admin/locked-commissions');
      // Map backend response to frontend expected format
      setLockedSummary({
        total_locked: res?.total_locked || 0,
        total_users: res?.users_with_locked || res?.total_users || 0,
        users: res?.users || []
      });
    } catch (e) {
      console.error('Failed to load locked summary');
    }
  };

  useEffect(() => {
    loadTiers();
    loadLockedSummary();
  }, []);

  const handleEdit = (tier) => {
    setEditingTier(tier.tier);
    setEditForm({
      min_referrals: tier.min_referrals,
      commission_percent: tier.commission_percent,
      unlocks_2layer: tier.unlocks_2layer || false
    });
  };

  const handleSave = async (tierName) => {
    try {
      await api.put(`/admin/referral-tiers/${tierName}`, editForm);
      toast.success(`Tier "${tierName}" updated`);
      setEditingTier(null);
      loadTiers();
    } catch (e) {
      toast.error('Failed to update tier');
    }
  };

  const handleSeedDefaults = async () => {
    try {
      await api.post('/admin/referral-tiers/seed-defaults', {});
      toast.success('Default tiers seeded');
      loadTiers();
    } catch (e) {
      toast.error('Failed to seed defaults');
    }
  };

  const handleUnlockCommissions = async () => {
    try {
      const res = await api.post('/admin/unlock-commissions', {});
      toast.success(`Unlocked ${res.unlocked_count} commissions`);
      loadLockedSummary();
    } catch (e) {
      toast.error('Failed to unlock commissions');
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-violet-400" />
            Referral Tiers Management
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Configure commission percentages and tier requirements
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadTiers}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={handleSeedDefaults}>
            <Plus className="w-4 h-4 mr-2" />
            Seed Defaults
          </Button>
        </div>
      </div>

      {/* Locked Commissions Summary */}
      {lockedSummary && (
        <Card className="bg-amber-500/10 border-amber-500/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 text-amber-400">
              <Lock className="w-5 h-5" />
              Locked Commissions Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex gap-6">
                <div>
                  <p className="text-xs text-gray-400">Total Locked</p>
                  <p className="text-xl font-bold text-amber-400">${lockedSummary.total_locked?.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Users with Locked</p>
                  <p className="text-xl font-bold text-white">{lockedSummary.total_users}</p>
                </div>
              </div>
              <Button onClick={handleUnlockCommissions} variant="outline" className="border-amber-500/50 text-amber-400">
                <Unlock className="w-4 h-4 mr-2" />
                Process Unlocks Now
              </Button>
            </div>
            {lockedSummary.users?.length > 0 && (
              <div className="mt-4 max-h-32 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-gray-400 text-xs">
                      <th className="text-left pb-2">User</th>
                      <th className="text-right pb-2">Locked Amount</th>
                      <th className="text-right pb-2">Entries</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lockedSummary.users.map((u, i) => (
                      <tr key={i} className="border-t border-white/5">
                        <td className="py-1 text-white">{u.username}</td>
                        <td className="py-1 text-right text-amber-400">${u.locked_balance?.toFixed(2)}</td>
                        <td className="py-1 text-right text-gray-400">{u.locked_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tiers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full flex justify-center py-10">
            <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
          </div>
        ) : tiers.length === 0 ? (
          <div className="col-span-full text-center py-10">
            <p className="text-gray-400">No tiers configured. Click "Seed Defaults" to create default tiers.</p>
          </div>
        ) : (
          tiers.map((tier) => (
            <Card key={tier.tier} className="bg-white/5 border-white/10">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-violet-400" />
                    {tier.tier}
                  </CardTitle>
                  {editingTier !== tier.tier ? (
                    <Button variant="ghost" size="sm" onClick={() => handleEdit(tier)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                  ) : (
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => handleSave(tier.tier)}>
                        <Save className="w-4 h-4 text-green-400" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditingTier(null)}>
                        <X className="w-4 h-4 text-red-400" />
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {editingTier === tier.tier ? (
                  <>
                    <div>
                      <Label className="text-xs text-gray-400">Min Referrals</Label>
                      <Input
                        type="number"
                        value={editForm.min_referrals}
                        onChange={(e) => setEditForm({ ...editForm, min_referrals: parseInt(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-gray-400">Commission %</Label>
                      <Input
                        type="number"
                        step="0.5"
                        value={editForm.commission_percent}
                        onChange={(e) => setEditForm({ ...editForm, commission_percent: parseFloat(e.target.value) })}
                        className="mt-1"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-gray-400">Unlocks 2-Layer</Label>
                      <Switch
                        checked={editForm.unlocks_2layer}
                        onCheckedChange={(v) => setEditForm({ ...editForm, unlocks_2layer: v })}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-400">Min Referrals</span>
                      <span className="text-lg font-bold text-white">{tier.min_referrals}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-400">Commission</span>
                      <span className="text-lg font-bold text-emerald-400">{tier.commission_percent}%</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-400">2-Layer Earnings</span>
                      {tier.unlocks_2layer ? (
                        <Badge variant="success" className="bg-emerald-500/20 text-emerald-400">Enabled</Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-gray-500/20 text-gray-400">Disabled</Badge>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Commission Split Explanation */}
      <Card className="bg-violet-500/10 border-violet-500/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2 text-violet-400">
            <DollarSign className="w-5 h-5" />
            How Commission Split Works
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-gray-300 space-y-2">
          <p>
            <strong>Game Transactions:</strong> Commission is calculated on every game load (adds) and game redeem (subtracts).
          </p>
          <p>
            <strong>Split Logic:</strong> The main referrer's % is the maximum pool. Direct referrer gets their full %, 
            and indirect referrer gets the remaining (main % - direct %).
          </p>
          <p className="text-amber-400">
            <strong>Example:</strong> Main Referrer (10% Gold), Direct Referee (5% Bronze), Client loads $100
            <br />→ Direct gets 5% = $5, Main gets (10%-5%) = $5. Total = $10 (matches main referrer's tier %)
          </p>
          <p className="text-amber-400">
            <strong>Lock Period:</strong> All commissions are locked for 7 days before being released to play credits.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
