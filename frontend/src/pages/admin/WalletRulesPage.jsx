import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Save, RefreshCw, DollarSign, Calendar, Hash, Gamepad2, AlertTriangle } from 'lucide-react';
import api from '@/services/api';
import { toast } from 'sonner';

export default function WalletRulesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rules, setRules] = useState({
    min_deposit: 10,
    max_deposit: 5000,
    min_withdrawal: 20,
    max_withdrawal: 5000,
    max_daily_deposit_count: 10,
    max_daily_deposit_total: 20000,
    max_daily_withdraw_count: 5,
    max_daily_withdraw_total: 10000,
    max_game_balance_for_deposit: 5
  });

  useEffect(() => {
    loadRules();
  }, []);

  const loadRules = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/wallet-rules');
      // api.get returns response.data directly, so res is already the rules object
      if (res && typeof res === 'object') {
        setRules(prev => ({
          ...prev,
          ...res
        }));
      }
    } catch (err) {
      console.error('Failed to load wallet rules:', err);
    }
    setLoading(false);
  };

  const saveRules = async () => {
    setSaving(true);
    try {
      await api.put('/admin/wallet-rules', rules);
      toast.success('Wallet rules saved successfully');
    } catch (err) {
      toast.error('Failed to save wallet rules');
    }
    setSaving(false);
  };

  const handleChange = (field, value) => {
    setRules(prev => ({ ...prev, [field]: parseFloat(value) || 0 }));
  };

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="p-6 space-y-6" data-testid="wallet-rules-page">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Wallet Rules</h1>
            <p className="text-muted-foreground">Configure deposit and withdrawal limits</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={loadRules} disabled={loading}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Button onClick={saveRules} disabled={saving} data-testid="save-wallet-rules-btn">
              <Save className="w-4 h-4 mr-2" />
              {saving ? 'Saving...' : 'Save Rules'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Deposit Rules */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-green-500" />
                Deposit Rules
              </CardTitle>
              <CardDescription>Per-transaction and daily deposit limits</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Minimum Deposit</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                    <Input
                      type="number"
                      value={rules.min_deposit}
                      onChange={(e) => handleChange('min_deposit', e.target.value)}
                      className="pl-7"
                      data-testid="min-deposit-input"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Maximum Deposit</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                    <Input
                      type="number"
                      value={rules.max_deposit}
                      onChange={(e) => handleChange('max_deposit', e.target.value)}
                      className="pl-7"
                      data-testid="max-deposit-input"
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Daily Deposit Limits
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Max Transactions</Label>
                    <Input
                      type="number"
                      value={rules.max_daily_deposit_count}
                      onChange={(e) => handleChange('max_daily_deposit_count', e.target.value)}
                      data-testid="max-daily-deposit-count-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Max Total Amount</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                      <Input
                        type="number"
                        value={rules.max_daily_deposit_total}
                        onChange={(e) => handleChange('max_daily_deposit_total', e.target.value)}
                        className="pl-7"
                        data-testid="max-daily-deposit-total-input"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Withdrawal Rules */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-red-500" />
                Withdrawal Rules
              </CardTitle>
              <CardDescription>Per-transaction and daily withdrawal limits</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Minimum Withdrawal</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                    <Input
                      type="number"
                      value={rules.min_withdrawal}
                      onChange={(e) => handleChange('min_withdrawal', e.target.value)}
                      className="pl-7"
                      data-testid="min-withdraw-input"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Maximum Withdrawal</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                    <Input
                      type="number"
                      value={rules.max_withdrawal}
                      onChange={(e) => handleChange('max_withdrawal', e.target.value)}
                      className="pl-7"
                      data-testid="max-withdraw-input"
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Daily Withdrawal Limits
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Max Transactions</Label>
                    <Input
                      type="number"
                      value={rules.max_daily_withdraw_count}
                      onChange={(e) => handleChange('max_daily_withdraw_count', e.target.value)}
                      data-testid="max-daily-withdraw-count-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Max Total Amount</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                      <Input
                        type="number"
                        value={rules.max_daily_withdraw_total}
                        onChange={(e) => handleChange('max_daily_withdraw_total', e.target.value)}
                        className="pl-7"
                        data-testid="max-daily-withdraw-total-input"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Game Balance Block Rule */}
        <Card className="border-orange-200 dark:border-orange-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-orange-500" />
              Game Balance Deposit Block
            </CardTitle>
            <CardDescription>
              Block new deposits when user has existing game balance above this threshold.
              This encourages users to redeem or play their existing game credits before depositing more.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-4">
              <div className="flex-1 space-y-2">
                <Label>Maximum Game Balance for New Deposits</Label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                  <Input
                    type="number"
                    value={rules.max_game_balance_for_deposit}
                    onChange={(e) => handleChange('max_game_balance_for_deposit', e.target.value)}
                    className="pl-7 max-w-xs"
                    data-testid="max-game-balance-input"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Set to 0 or negative to disable this rule. Default: $5.00
                </p>
              </div>
              <div className="p-4 rounded-lg bg-orange-50 dark:bg-orange-950 border border-orange-200 dark:border-orange-800 max-w-sm">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-4 h-4 text-orange-500" />
                  <span className="font-medium text-orange-900 dark:text-orange-100">How it works</span>
                </div>
                <p className="text-sm text-orange-700 dark:text-orange-300">
                  When a user tries to deposit, the system checks all their game accounts.
                  If any game account has a balance above ${rules.max_game_balance_for_deposit || 5}, the deposit is blocked.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Info Card */}
        <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <Hash className="w-5 h-5 text-blue-500 mt-0.5" />
              <div>
                <h3 className="font-medium text-blue-900 dark:text-blue-100">Note: Game Rules Are Separate</h3>
                <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                  These rules apply to wallet deposits and withdrawals only. 
                  Game load/redeem rules (3x/10x multipliers) are configured in the Games Admin page.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
  );
}
