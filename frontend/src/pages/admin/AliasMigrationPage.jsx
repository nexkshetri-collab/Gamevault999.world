/**
 * Alias Migration Page - Phase 7 Updated
 * 
 * Now shows "Aliases Removed" completion state.
 * Historical reference for migration tracking.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Route, RefreshCcw, AlertTriangle, Check, X, Clock, 
  Shield, FileText, ExternalLink, ChevronRight, Info, CheckCircle2
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import { showToast } from '@/components/shared/UXComponents';
import api from '@/services/api';

// Phase 7: Aliases have been removed
const ALIASES_REMOVED = true;

// Recommendation badges
const RECOMMENDATION_CONFIG = {
  aliases_removed: {
    label: 'Aliases Removed',
    color: 'emerald',
    icon: CheckCircle2,
    description: 'Phase 7 complete. Legacy alias routes have been permanently removed.'
  },
  safe_to_remove: { 
    label: 'Safe to Remove', 
    color: 'emerald', 
    icon: Check,
    description: 'No alias usage detected. Aliases can be safely removed.'
  },
  low_usage: { 
    label: 'Low Usage', 
    color: 'blue', 
    icon: Info,
    description: 'Very low alias usage. Consider disabling soon.'
  },
  active_usage: { 
    label: 'Active Usage', 
    color: 'amber', 
    icon: AlertTriangle,
    description: 'Aliases are still being used. Wait for migration to complete.'
  },
  migration_required: { 
    label: 'Migration Required', 
    color: 'red', 
    icon: X,
    description: 'Legacy X-Admin-ID auth is still in use. Must migrate before removal.'
  },
};

function StatCard({ label, value, icon: Icon, color = 'violet' }) {
  const colorClasses = {
    violet: 'from-violet-500 to-purple-500',
    emerald: 'from-emerald-500 to-green-500',
    amber: 'from-amber-500 to-orange-500',
    red: 'from-red-500 to-rose-500',
    blue: 'from-blue-500 to-cyan-500',
  };
  
  return (
    <div className="glass-card rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg bg-gradient-to-br ${colorClasses[color]}`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="text-sm text-gray-400">{label}</p>
        </div>
      </div>
    </div>
  );
}

export default function AliasMigrationPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/admin/ops/alias-usage-report?days=14');
      setReport(data);
    } catch (e) {
      // Expected to fail or return minimal data in Phase 7
      setReport({
        total_hits: 0,
        by_route: {},
        by_auth_type: { bearer: 0, x_admin_id: 0 },
        config: { ADMIN_ALIASES_ENABLED: false, ADMIN_ALIASES_SUNSET_DATE: 'N/A' },
        recommendation: 'aliases_removed',
        recommended_removal_date: 'completed'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  // Phase 7: Show completion state
  const recommendation = ALIASES_REMOVED 
    ? RECOMMENDATION_CONFIG.aliases_removed
    : (report?.recommendation ? RECOMMENDATION_CONFIG[report.recommendation] : null);
  const RecommendationIcon = recommendation?.icon || Info;

  return (
    <AdminLayout title="Alias Migration">
      {/* Phase 7 Completion Banner */}
      {ALIASES_REMOVED && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 p-6 rounded-2xl bg-gradient-to-r from-emerald-500/20 to-green-500/20 border border-emerald-500/30"
        >
          <div className="flex items-center gap-4">
            <div className="p-4 rounded-2xl bg-emerald-500/30">
              <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-emerald-400">Phase 7 Complete</h2>
              <p className="text-gray-300 mt-1">
                Legacy alias routes and X-Admin-ID authentication have been permanently removed.
              </p>
              <p className="text-gray-400 text-sm mt-2">
                All admin endpoints now use canonical paths with Bearer token authentication only.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Header Actions */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <span className="text-gray-400">Historical Migration Status</span>
        </div>
        
        <button
          onClick={loadReport}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50"
          data-testid="refresh-report-btn"
        >
          <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard 
          label="Aliases Status" 
          value={ALIASES_REMOVED ? "Removed" : "Active"} 
          icon={ALIASES_REMOVED ? Check : Route}
          color="emerald"
        />
        <StatCard 
          label="Auth Method" 
          value="Bearer Only" 
          icon={Shield}
          color="emerald"
        />
        <StatCard 
          label="Legacy X-Admin-ID" 
          value="Disabled" 
          icon={X}
          color="emerald"
        />
        <StatCard 
          label="Phase" 
          value="7 Complete" 
          icon={CheckCircle2}
          color="emerald"
        />
      </div>

      {/* Migration Timeline */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card rounded-2xl overflow-hidden mb-6"
      >
        <div className="p-4 border-b border-white/5">
          <h3 className="font-bold text-white">Migration Timeline</h3>
        </div>
        <div className="p-4 space-y-4">
          {[
            { phase: 'Phase 4', status: 'Complete', desc: 'Deprecation headers + kill switch added' },
            { phase: 'Phase 5', status: 'Complete', desc: 'SSE activity feed + CI pipeline' },
            { phase: 'Phase 6', status: 'Complete', desc: 'Frontend live ops + migration UI' },
            { phase: 'Phase 7', status: 'Complete', desc: 'Aliases removed, legacy auth purged' },
          ].map((item, idx) => (
            <div key={idx} className="flex items-center gap-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Check className="w-5 h-5 text-emerald-400" />
              <div className="flex-1">
                <span className="font-medium text-emerald-400">{item.phase}</span>
                <span className="text-gray-400 ml-2">- {item.desc}</span>
              </div>
              <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 text-xs">
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Documentation Links */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20"
      >
        <div className="flex items-start gap-3">
          <FileText className="w-5 h-5 text-blue-400 mt-0.5" />
          <div>
            <h4 className="font-medium text-blue-400">Documentation</h4>
            <p className="text-sm text-gray-400 mt-1">
              For details on the completed migration, see:
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <span className="inline-flex items-center gap-1 text-xs text-blue-400 font-mono">
                /app/docs/api/admin_phase7_cutover.md
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-blue-400 font-mono">
                /app/docs/api/admin_contract.md
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </AdminLayout>
  );
}
