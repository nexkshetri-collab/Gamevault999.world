import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Settings, Save, RefreshCw, AlertCircle, 
  TrendingUp, DollarSign, Percent, Info
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import adminService from '@/services/adminService';
import { showToast } from '@/components/shared/UXComponents';

export default function AdminRulesPage() {
  const [rules, setRules] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    min_withdraw_multiplier: 3,
    max_payable_multiplier: 10,
    min_deposit: 10,
    max_deposit: 10000,
    min_withdraw: 20,
    max_withdraw: 5000
  });

  useEffect(() => {
    loadRules();
  }, []);

  const loadRules = async () => {
    setLoading(true);
    try {
      const res = await adminService.getRules();
      const data = res?.data || res;
      setRules(data);
      setFormData({
        min_withdraw_multiplier: data.min_withdraw_multiplier || 3,
        max_payable_multiplier: data.max_payable_multiplier || 10,
        min_deposit: data.min_deposit || 10,
        max_deposit: data.max_deposit || 10000,
        min_withdraw: data.min_withdraw || 20,
        max_withdraw: data.max_withdraw || 5000
      });
      setHasChanges(false);
    } catch (e) {
      setError(e.message || 'Failed to load rules');
      showToast.error('Error', 'Failed to load rules');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: parseFloat(value) || 0 }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminService.updateRules(formData);
      showToast.success('Saved', 'Rules updated successfully');
      setHasChanges(false);
      loadRules();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to save rules');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (rules) {
      setFormData({
        min_withdraw_multiplier: rules.min_withdraw_multiplier || 3,
        max_payable_multiplier: rules.max_payable_multiplier || 10,
        min_deposit: rules.min_deposit || 10,
        max_deposit: rules.max_deposit || 10000,
        min_withdraw: rules.min_withdraw || 20,
        max_withdraw: rules.max_withdraw || 5000
      });
      setHasChanges(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout title="Rules Engine">
        <div className="glass-card rounded-2xl p-6 animate-pulse">
          <div className="h-8 w-48 bg-white/5 rounded mb-4" />
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-white/5 rounded-xl" />
            ))}
          </div>
        </div>
      </AdminLayout>
    );
  }

  if (error) {
    return (
      <AdminLayout title="Rules Engine">
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-400" />
          <div>
            <h3 className="font-medium text-white">Error Loading Rules</h3>
            <p className="text-sm text-gray-400">{error}</p>
          </div>
          <button
            onClick={loadRules}
            className="ml-auto px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm"
          >
            Retry
          </button>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Rules Engine">
      <div className="space-y-6">
        {/* Multiplier Rules */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-6"
          data-testid="multiplier-rules-card"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-xl bg-violet-500/20">
              <Percent className="w-5 h-5 text-violet-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Multiplier Rules</h2>
              <p className="text-sm text-gray-400">Control withdrawal eligibility and payout caps</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 3x Rule */}
            <div className="p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2 rounded-lg bg-emerald-500/20">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-medium text-white">Minimum Withdrawal Multiplier</h3>
                  <p className="text-xs text-gray-400">User must have balance ≥ this × last deposit to withdraw</p>
                </div>
              </div>
              
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="10"
                  value={formData.min_withdraw_multiplier}
                  onChange={(e) => handleChange('min_withdraw_multiplier', e.target.value)}
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-white/5 border border-white/10 text-white text-lg font-bold focus:border-violet-500 focus:outline-none"
                  data-testid="min-withdraw-multiplier-input"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">×</span>
              </div>
              
              <div className="mt-3 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <p className="text-xs text-emerald-400">
                  <Info className="w-3 h-3 inline mr-1" />
                  Example: If last deposit = $100, user needs ${100 * formData.min_withdraw_multiplier} balance to withdraw
                </p>
              </div>
            </div>

            {/* 10x Rule */}
            <div className="p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2 rounded-lg bg-amber-500/20">
                  <DollarSign className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-medium text-white">Maximum Payable Multiplier</h3>
                  <p className="text-xs text-gray-400">Max payout is this × total deposits (excess voided)</p>
                </div>
              </div>
              
              <div className="relative">
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  value={formData.max_payable_multiplier}
                  onChange={(e) => handleChange('max_payable_multiplier', e.target.value)}
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-white/5 border border-white/10 text-white text-lg font-bold focus:border-violet-500 focus:outline-none"
                  data-testid="max-payable-multiplier-input"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">×</span>
              </div>
              
              <div className="mt-3 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <p className="text-xs text-amber-400">
                  <Info className="w-3 h-3 inline mr-1" />
                  Example: If total deposits = $100, max payout = ${100 * formData.max_payable_multiplier}
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Amount Limits */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card rounded-2xl p-6"
          data-testid="amount-limits-card"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-xl bg-cyan-500/20">
              <DollarSign className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Amount Limits</h2>
              <p className="text-sm text-gray-400">Set minimum and maximum transaction amounts</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Min Deposit</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input
                  type="number"
                  min="1"
                  value={formData.min_deposit}
                  onChange={(e) => handleChange('min_deposit', e.target.value)}
                  className="w-full px-4 py-3 pl-7 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
                  data-testid="min-deposit-input"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-1 block">Max Deposit</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input
                  type="number"
                  min="1"
                  value={formData.max_deposit}
                  onChange={(e) => handleChange('max_deposit', e.target.value)}
                  className="w-full px-4 py-3 pl-7 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
                  data-testid="max-deposit-input"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-1 block">Min Withdraw</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input
                  type="number"
                  min="1"
                  value={formData.min_withdraw}
                  onChange={(e) => handleChange('min_withdraw', e.target.value)}
                  className="w-full px-4 py-3 pl-7 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
                  data-testid="min-withdraw-input"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-1 block">Max Withdraw</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input
                  type="number"
                  min="1"
                  value={formData.max_withdraw}
                  onChange={(e) => handleChange('max_withdraw', e.target.value)}
                  className="w-full px-4 py-3 pl-7 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
                  data-testid="max-withdraw-input"
                />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-center justify-between"
        >
          <div className="text-sm text-gray-400">
            {rules?.updated_at && (
              <span>Last updated: {new Date(rules.updated_at).toLocaleString()}</span>
            )}
          </div>
          
          <div className="flex items-center gap-3">
            <button
              onClick={handleReset}
              disabled={!hasChanges}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 font-medium transition-colors disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4 inline mr-2" />
              Reset
            </button>
            
            <button
              onClick={handleSave}
              disabled={saving || !hasChanges}
              className="px-6 py-2 rounded-xl gradient-primary text-white font-bold flex items-center gap-2 disabled:opacity-50"
              data-testid="save-rules-button"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </motion.div>

        {/* Unsaved Changes Warning */}
        {hasChanges && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-amber-400" />
            <span className="text-sm text-amber-400">You have unsaved changes</span>
          </motion.div>
        )}
      </div>
    </AdminLayout>
  );
}
