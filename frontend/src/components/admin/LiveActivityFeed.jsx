/**
 * Live Activity Feed Component - Phase 6
 * 
 * Real-time admin activity panel using SSE.
 * Features:
 * - Toggle ON/OFF (persisted in localStorage)
 * - Filter chips: All, Payments, Users, Security
 * - Last 50 events (newest first)
 * - Auto-reconnect with backoff
 * - Graceful 401/403 handling
 */
import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Activity, Wifi, WifiOff, Trash2, Clock, AlertTriangle,
  CreditCard, User, Shield, Filter, RefreshCcw, ChevronDown, Lock
} from 'lucide-react';
import { useAdminSSE } from '@/hooks/useAdminSSE';

// Event type to category mapping
const EVENT_CATEGORIES = {
  'payment_request.approved': 'payments',
  'payment_request.rejected': 'payments',
  'payment_request.completed': 'payments',
  'payment_request.created': 'payments',
  'wallet.adjusted': 'payments',
  'user.disabled': 'users',
  'user.enabled': 'users',
  'user.force_logout': 'users',
  'security.ip_blocked': 'security',
  'security.ip_unblocked': 'security',
  'security.risk_alert_created': 'security',
  'security.risk_alert_acknowledged': 'security',
  'integration.config_changed': 'security',
};

// Filter options
const FILTERS = [
  { key: 'all', label: 'All', icon: Filter },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'users', label: 'Users', icon: User },
  { key: 'security', label: 'Security', icon: Shield },
];

// Event type display config
const EVENT_DISPLAY = {
  'payment_request.approved': { label: 'Approved', color: 'emerald', icon: '✓' },
  'payment_request.rejected': { label: 'Rejected', color: 'red', icon: '✗' },
  'payment_request.completed': { label: 'Completed', color: 'blue', icon: '✓' },
  'payment_request.created': { label: 'Created', color: 'violet', icon: '+' },
  'wallet.adjusted': { label: 'Wallet Adjusted', color: 'amber', icon: '$' },
  'user.disabled': { label: 'User Disabled', color: 'red', icon: '⊘' },
  'user.enabled': { label: 'User Enabled', color: 'emerald', icon: '✓' },
  'user.force_logout': { label: 'Force Logout', color: 'amber', icon: '⏏' },
  'security.ip_blocked': { label: 'IP Blocked', color: 'red', icon: '🚫' },
  'security.ip_unblocked': { label: 'IP Unblocked', color: 'emerald', icon: '✓' },
  'security.risk_alert_created': { label: 'Risk Alert', color: 'amber', icon: '⚠' },
  'security.risk_alert_acknowledged': { label: 'Alert Acknowledged', color: 'blue', icon: '✓' },
  'integration.config_changed': { label: 'Config Changed', color: 'violet', icon: '⚙' },
};

function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const now = new Date();
  const time = new Date(timestamp);
  const diff = Math.floor((now - time) / 1000);

  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return time.toLocaleDateString();
}

function formatEventSummary(event) {
  const { type, target_type, target_id, payload } = event;
  
  switch (type) {
    case 'payment_request.approved':
    case 'payment_request.rejected':
    case 'payment_request.completed':
      return `${payload?.type || 'Request'} ${target_id?.slice(0, 8)}... ${payload?.amount ? `$${payload.amount}` : ''}`;
    case 'wallet.adjusted':
      return `${payload?.type === 'credit' ? '+' : '-'}$${Math.abs(payload?.amount || 0)} ${payload?.reason || ''}`;
    case 'user.disabled':
    case 'user.enabled':
    case 'user.force_logout':
      return `User ${target_id?.slice(0, 8)}...`;
    case 'security.ip_blocked':
    case 'security.ip_unblocked':
      return `IP: ${target_id}`;
    case 'security.risk_alert_created':
      return `New risk alert`;
    case 'integration.config_changed':
      return `Integration: ${target_id}`;
    default:
      return `${target_type}: ${target_id?.slice(0, 12)}...`;
  }
}

function ActivityItem({ event, index }) {
  const display = EVENT_DISPLAY[event.type] || { label: event.type, color: 'gray', icon: '•' };
  const colorClasses = {
    emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    red: 'bg-red-500/10 border-red-500/20 text-red-400',
    amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    blue: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    violet: 'bg-violet-500/10 border-violet-500/20 text-violet-400',
    gray: 'bg-white/5 border-white/10 text-gray-400',
  };
  
  return (
    <motion.div
      initial={{ opacity: 0, x: -20, height: 0 }}
      animate={{ opacity: 1, x: 0, height: 'auto' }}
      exit={{ opacity: 0, x: 20, height: 0 }}
      transition={{ duration: 0.2, delay: index * 0.03 }}
      className={`flex items-center gap-3 p-3 rounded-xl border ${colorClasses[display.color]}`}
      data-testid={`activity-item-${event.id}`}
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${colorClasses[display.color]}`}>
        {display.icon}
      </div>
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-medium ${colorClasses[display.color].split(' ').pop()}`}>
            {display.label}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400 truncate">
          <span className="truncate">{formatEventSummary(event)}</span>
        </div>
      </div>
      
      <div className="text-xs text-gray-500 whitespace-nowrap flex flex-col items-end">
        <span>{formatTimeAgo(event.ts)}</span>
        <span className="text-[10px] text-gray-600 truncate max-w-[80px]" title={event.actor_admin_id}>
          by {event.actor_admin_id?.slice(0, 8)}...
        </span>
      </div>
    </motion.div>
  );
}

export default function LiveActivityFeed() {
  const { 
    enabled, isConnected, events, error, authError, 
    toggle, connect, clearEvents 
  } = useAdminSSE();
  
  const [expanded, setExpanded] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');

  // Filter events by category
  const filteredEvents = useMemo(() => {
    if (activeFilter === 'all') return events;
    return events.filter(e => EVENT_CATEGORIES[e.type] === activeFilter);
  }, [events, activeFilter]);

  // Count by category
  const counts = useMemo(() => ({
    all: events.length,
    payments: events.filter(e => EVENT_CATEGORIES[e.type] === 'payments').length,
    users: events.filter(e => EVENT_CATEGORIES[e.type] === 'users').length,
    security: events.filter(e => EVENT_CATEGORIES[e.type] === 'security').length,
  }), [events]);

  return (
    <div className="glass-card rounded-2xl overflow-hidden" data-testid="live-activity-feed">
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${
            !enabled ? 'bg-gray-500/20' :
            isConnected ? 'bg-emerald-500/20' : 'bg-amber-500/20'
          }`}>
            <Activity className={`w-5 h-5 ${
              !enabled ? 'text-gray-400' :
              isConnected ? 'text-emerald-400' : 'text-amber-400'
            }`} />
          </div>
          <div>
            <h3 className="font-bold text-white flex items-center gap-2">
              Live Activity
              {enabled && isConnected && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
              )}
            </h3>
            <p className="text-xs text-gray-400">
              {!enabled ? 'Disabled' :
               authError ? 'Authentication required' :
               isConnected ? 'Connected (SSE)' : 
               error ? 'Reconnecting...' : 'Connecting...'}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Toggle ON/OFF */}
          <button
            onClick={toggle}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              enabled 
                ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30' 
                : 'bg-white/5 text-gray-400 hover:bg-white/10'
            }`}
            data-testid="activity-toggle-btn"
          >
            {enabled ? 'ON' : 'OFF'}
          </button>
          
          {/* Connection indicator */}
          <button
            onClick={connect}
            disabled={!enabled}
            className={`p-2 rounded-lg transition-colors ${
              !enabled ? 'bg-white/5 text-gray-600 cursor-not-allowed' :
              isConnected 
                ? 'bg-emerald-500/20 text-emerald-400' 
                : 'bg-amber-500/20 text-amber-400 hover:bg-emerald-500/20'
            }`}
            title={isConnected ? 'Connected' : 'Click to reconnect'}
            data-testid="activity-connection-btn"
          >
            {isConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          </button>
          
          {/* Clear */}
          {events.length > 0 && (
            <button
              onClick={clearEvents}
              className="p-2 rounded-lg bg-white/5 text-gray-400 hover:bg-red-500/20 hover:text-red-400 transition-colors"
              title="Clear events"
              data-testid="activity-clear-btn"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          
          {/* Expand/Collapse */}
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-2 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
            data-testid="activity-expand-btn"
          >
            <motion.div animate={{ rotate: expanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
              <ChevronDown className="w-4 h-4" />
            </motion.div>
          </button>
        </div>
      </div>
      
      {/* Content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            {/* Auth Error Banner */}
            {authError && (
              <div className="p-4 bg-red-500/10 border-b border-red-500/20 flex items-center gap-3">
                <Lock className="w-5 h-5 text-red-400" />
                <div className="flex-1">
                  <p className="text-sm text-red-400 font-medium">{authError}</p>
                </div>
                <button
                  onClick={connect}
                  className="px-3 py-1 rounded-lg bg-red-500/20 text-red-400 text-xs hover:bg-red-500/30"
                >
                  Retry
                </button>
              </div>
            )}
            
            {/* Filter Chips */}
            {enabled && !authError && (
              <div className="p-3 border-b border-white/5 flex items-center gap-2 overflow-x-auto">
                {FILTERS.map((filter) => {
                  const Icon = filter.icon;
                  const isActive = activeFilter === filter.key;
                  const count = counts[filter.key];
                  
                  return (
                    <button
                      key={filter.key}
                      onClick={() => setActiveFilter(filter.key)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                        isActive 
                          ? 'bg-violet-500/20 text-violet-400 border border-violet-500/30' 
                          : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-transparent'
                      }`}
                      data-testid={`filter-${filter.key}`}
                    >
                      <Icon className="w-3 h-3" />
                      {filter.label}
                      {count > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          isActive ? 'bg-violet-500/30' : 'bg-white/10'
                        }`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            
            {/* Events List */}
            <div className="p-4 space-y-2 max-h-80 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
              {!enabled ? (
                <div className="text-center py-8">
                  <WifiOff className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">Live activity is disabled</p>
                  <p className="text-gray-600 text-xs mt-1">
                    Click the ON button to enable real-time updates
                  </p>
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="text-center py-8">
                  <Clock className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">
                    {activeFilter === 'all' ? 'No recent activity' : `No ${activeFilter} events`}
                  </p>
                  <p className="text-gray-600 text-xs mt-1">
                    Admin actions will appear here in real-time
                  </p>
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {filteredEvents.map((event, index) => (
                    <ActivityItem 
                      key={event.id} 
                      event={event} 
                      index={index}
                    />
                  ))}
                </AnimatePresence>
              )}
            </div>
            
            {/* Stats Footer */}
            {events.length > 0 && enabled && (
              <div className="px-4 py-3 border-t border-white/5 bg-white/[0.02]">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-4">
                    <span className="text-gray-400">
                      <span className="text-violet-400 font-medium">{counts.payments}</span> payments
                    </span>
                    <span className="text-gray-400">
                      <span className="text-cyan-400 font-medium">{counts.users}</span> users
                    </span>
                    <span className="text-gray-400">
                      <span className="text-amber-400 font-medium">{counts.security}</span> security
                    </span>
                  </div>
                  <span className="text-gray-500">
                    {filteredEvents.length} shown / {events.length} total
                  </span>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
