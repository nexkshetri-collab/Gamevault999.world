import React, { useState, useEffect } from 'react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { NotAvailableState } from '@/components/admin/EmptyState';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RefreshCcw, Layers, DollarSign, Percent, Gift, User, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import rulesService from '@/services/rulesService';

export function RulesPage() {
  const [loading, setLoading] = useState(true);
  const [tiers, setTiers] = useState({ data: [], notAvailable: false });
  const [paymentFees, setPaymentFees] = useState({ data: [], notAvailable: false });
  const [feeOverrides, setFeeOverrides] = useState({ data: [], notAvailable: false });
  const [promoRules, setPromoRules] = useState({ data: [], notAvailable: false });
  const [multiplierRules, setMultiplierRules] = useState({ data: null, notAvailable: false });
  const [bonusRules, setBonusRules] = useState({ data: [], notAvailable: false });
  const [userLookup, setUserLookup] = useState('');
  const [effectiveRules, setEffectiveRules] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  useEffect(() => {
    loadAllRules();
  }, []);

  const loadAllRules = async () => {
    setLoading(true);
    
    const [tiersRes, feesRes, overridesRes, promosRes, multiplierRes, bonusRes] = await Promise.all([
      rulesService.getTiers(),
      rulesService.getPaymentFees(),
      rulesService.getFeeOverrides(),
      rulesService.getPromotionRules(),
      rulesService.getMultiplierRules(),
      rulesService.getBonusRules(),
    ]);

    // Extract arrays from response objects - backend returns {tiers: [...]} not [...]
    const extractArray = (res, key) => {
      if (!res.data) return [];
      if (Array.isArray(res.data)) return res.data;
      if (res.data[key] && Array.isArray(res.data[key])) return res.data[key];
      return [];
    };
    
    setTiers({ data: extractArray(tiersRes, 'tiers'), notAvailable: tiersRes.notAvailable });
    // Payment fees is an object, not array
    setPaymentFees({ data: feesRes.data || {}, notAvailable: feesRes.notAvailable });
    setFeeOverrides({ data: extractArray(overridesRes, 'overrides'), notAvailable: overridesRes.notAvailable });
    // Promo rules is an object, not array
    setPromoRules({ data: promosRes.data || {}, notAvailable: promosRes.notAvailable });
    setMultiplierRules({ data: multiplierRes.data, notAvailable: multiplierRes.notAvailable });
    // bonusRules is an object, not an array - convert to array format for display
    const bonusData = bonusRes.data ? [bonusRes.data] : [];
    setBonusRules({ data: bonusData, notAvailable: bonusRes.notAvailable });

    setLoading(false);
  };

  const lookupEffectiveRules = async () => {
    if (!userLookup.trim()) return;
    setLookupLoading(true);
    const res = await rulesService.getEffectiveRulesForUser(userLookup);
    if (res.success) {
      setEffectiveRules(res.data);
    } else {
      setEffectiveRules(null);
    }
    setLookupLoading(false);
  };

  const RuleCard = ({ title, data, notAvailable: na, renderItem }) => (
    <Card className="admin-card">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {na ? (
          <NotAvailableState feature={title} />
        ) : loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : data.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-4">No {title.toLowerCase()} configured</p>
        ) : (
          <div className="space-y-2">
            {data.map((item, idx) => renderItem(item, idx))}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="flex-1 flex flex-col" data-testid="rules-page">
      <AdminHeader title="Rules Explorer" subtitle="View platform rules configuration (read-only)" />
      
      <div className="flex-1 p-6 space-y-6">
        {/* Refresh */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={loadAllRules} data-testid="refresh-rules-btn">
            <RefreshCcw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>

        {/* User Lookup */}
        <Card className="admin-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Effective Rules for User
            </CardTitle>
            <CardDescription>Look up the effective rules applied to a specific user</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3">
              <div className="flex-1 max-w-md">
                <Input
                  value={userLookup}
                  onChange={(e) => setUserLookup(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && lookupEffectiveRules()}
                  placeholder="Enter User ID..."
                  data-testid="user-lookup-input"
                />
              </div>
              <Button onClick={lookupEffectiveRules} disabled={lookupLoading} data-testid="lookup-user-btn">
                <Search className="w-4 h-4 mr-2" />
                {lookupLoading ? 'Looking up...' : 'Lookup'}
              </Button>
            </div>
            {effectiveRules && (
              <Card className="bg-muted/30">
                <CardContent className="p-4">
                  <pre className="text-xs overflow-auto max-h-48 whitespace-pre-wrap font-mono-data">
                    {JSON.stringify(effectiveRules, null, 2)}
                  </pre>
                </CardContent>
              </Card>
            )}
          </CardContent>
        </Card>

        {/* Rules Tabs */}
        <Tabs defaultValue="tiers" className="w-full">
          <TabsList className="w-full grid grid-cols-5">
            <TabsTrigger value="tiers" data-testid="tab-tiers">
              <Layers className="w-4 h-4 mr-2" />
              Tiers
            </TabsTrigger>
            <TabsTrigger value="payment-fees" data-testid="tab-payment-fees">
              <DollarSign className="w-4 h-4 mr-2" />
              Payment Fees
            </TabsTrigger>
            <TabsTrigger value="overrides" data-testid="tab-overrides">
              <Percent className="w-4 h-4 mr-2" />
              Overrides
            </TabsTrigger>
            <TabsTrigger value="promos" data-testid="tab-promos">
              <Gift className="w-4 h-4 mr-2" />
              Promos
            </TabsTrigger>
            <TabsTrigger value="multipliers" data-testid="tab-multipliers">
              Multipliers
            </TabsTrigger>
          </TabsList>

          <TabsContent value="tiers" className="mt-6">
            <RuleCard
              title="Referral Tiers"
              data={tiers.data}
              notAvailable={tiers.notAvailable}
              renderItem={(tier, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                  <div>
                    <p className="font-medium">{tier.tier || tier.name}</p>
                    <p className="text-xs text-muted-foreground">Min Referrals: {tier.min_referrals || 0}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm">Commission: <span className="font-mono-data text-primary">{tier.commission_percent || 0}%</span></p>
                    {tier.unlocks_2layer && (
                      <Badge variant="secondary" className="text-xs">L2: {tier.l2_percent || 0}%</Badge>
                    )}
                  </div>
                </div>
              )}
            />
          </TabsContent>

          <TabsContent value="payment-fees" className="mt-6">
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="text-base">Payment Fees</CardTitle>
              </CardHeader>
              <CardContent>
                {paymentFees.notAvailable ? (
                  <NotAvailableState feature="Payment Fees" />
                ) : loading ? (
                  <div className="space-y-2">
                    {[1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Deposit Fee</p>
                      <p className="font-mono-data text-2xl font-bold text-green-500">{paymentFees.data?.deposit_fee_percent || 0}%</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Withdrawal Fee</p>
                      <p className="font-mono-data text-2xl font-bold text-red-500">{paymentFees.data?.withdrawal_fee_percent || 0}%</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Min Fee</p>
                      <p className="font-mono-data text-2xl font-bold">${paymentFees.data?.min_fee || 0}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Max Fee</p>
                      <p className="font-mono-data text-2xl font-bold">${paymentFees.data?.max_fee || 100}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="overrides" className="mt-6">
            <RuleCard
              title="Fee Overrides"
              data={feeOverrides.data}
              notAvailable={feeOverrides.notAvailable}
              renderItem={(override, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                  <div>
                    <p className="font-medium">User: {override.user_id?.slice(0, 8)}...</p>
                    <p className="text-xs text-muted-foreground">{override.reason || 'Custom override'}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-data">{override.fee_percent}%</p>
                    <Badge variant={override.active ? 'default' : 'secondary'}>
                      {override.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
              )}
            />
          </TabsContent>

          <TabsContent value="promos" className="mt-6">
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="text-base">Promotion Rules</CardTitle>
              </CardHeader>
              <CardContent>
                {promoRules.notAvailable ? (
                  <NotAvailableState feature="Promotion Rules" />
                ) : loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : promoRules.data && (Array.isArray(promoRules.data) ? promoRules.data.length > 0 : Object.keys(promoRules.data).length > 0) ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Max Active Promos</p>
                      <p className="font-mono-data text-2xl font-bold">{promoRules.data?.max_active_promos || promoRules.data[0]?.max_active_promos || 10}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Default Bonus</p>
                      <p className="font-mono-data text-2xl font-bold text-green-500">{promoRules.data?.default_bonus_percent || promoRules.data[0]?.default_bonus_percent || 10}%</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Max Bonus Amount</p>
                      <p className="font-mono-data text-2xl font-bold">${promoRules.data?.max_bonus_amount || promoRules.data[0]?.max_bonus_amount || 500}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Min Deposit for Bonus</p>
                      <p className="font-mono-data text-2xl font-bold">${promoRules.data?.min_deposit_for_bonus || promoRules.data[0]?.min_deposit_for_bonus || 50}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Wagering Requirement</p>
                      <p className="font-mono-data text-2xl font-bold">{promoRules.data?.wagering_requirement || promoRules.data[0]?.wagering_requirement || 5}x</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Code Expiry</p>
                      <p className="font-mono-data text-2xl font-bold">{promoRules.data?.promo_code_expiry_days || promoRules.data[0]?.promo_code_expiry_days || 30} days</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm text-center py-4">No promotion rules configured</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="multipliers" className="mt-6">
            <Card className="admin-card">
              <CardHeader>
                <CardTitle className="text-base">Multiplier Rules</CardTitle>
              </CardHeader>
              <CardContent>
                {multiplierRules.notAvailable ? (
                  <NotAvailableState feature="Multiplier rules" />
                ) : loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : multiplierRules.data ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Min Multiplier</p>
                      <p className="font-mono-data text-2xl font-bold">{multiplierRules.data.min || 3}x</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/30 text-center">
                      <p className="text-sm text-muted-foreground">Max Multiplier</p>
                      <p className="font-mono-data text-2xl font-bold">{multiplierRules.data.max || 10}x</p>
                    </div>
                    <div className="col-span-2 p-4 rounded-lg bg-destructive/10 border border-destructive/30">
                      <p className="text-sm text-muted-foreground">Excess Rule</p>
                      <p className="text-sm text-destructive">Amounts exceeding max are <strong>VOIDED</strong></p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">Default multiplier rules: min=3x, max=10x</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default RulesPage;
