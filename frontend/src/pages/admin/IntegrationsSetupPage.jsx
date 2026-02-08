/**
 * Integrations Setup Page - Phase 6
 * 
 * Admin UI for configuring Telegram and Email integrations.
 * Features:
 * - Display current status with health info (last_error, last_success_at)
 * - Update secrets (never re-display full secret after save)
 * - Send test notifications with toast feedback
 * - Confirmation modal before saving secrets
 * - Audit-friendly error messages
 */
import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Bot, Mail, RefreshCcw, Check, X, AlertTriangle, 
  Eye, EyeOff, Send, Clock, AlertCircle, Settings, Shield
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import { showToast } from '@/components/shared/UXComponents';
import integrationsService from '@/services/integrationsSettingsService';
import api from '@/services/api';

// Confirmation Modal Component
function ConfirmModal({ isOpen, onClose, onConfirm, title, message, confirmText = 'Confirm' }) {
  if (!isOpen) return null;
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md glass-card rounded-2xl p-6"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-amber-500/20">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          </div>
          <h3 className="text-lg font-bold text-white">{title}</h3>
        </div>
        <p className="text-gray-400 mb-6">{message}</p>
        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-violet-500 text-white hover:bg-violet-600 transition-colors"
          >
            {confirmText}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// Secret Input Component (shows masked after save)
function SecretInput({ value, onChange, placeholder, saved, label }) {
  const [showValue, setShowValue] = useState(false);
  
  return (
    <div className="space-y-1">
      <label className="text-xs text-gray-400">{label}</label>
      <div className="relative">
        <input
          type={showValue ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={saved ? '••••••••••••' : placeholder}
          className="w-full px-4 py-2.5 pr-10 rounded-xl bg-white/5 border border-white/10 text-white placeholder-gray-500 focus:outline-none focus:border-violet-500/50 font-mono text-sm"
          data-testid={`secret-input-${label.toLowerCase().replace(/\s/g, '-')}`}
        />
        <button
          type="button"
          onClick={() => setShowValue(!showValue)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
        >
          {showValue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {saved && !value && (
        <p className="text-xs text-gray-500">Leave empty to keep current value</p>
      )}
    </div>
  );
}

// Integration Card Component
function IntegrationCard({ 
  title, icon: Icon, status, loading, onRefresh, onTest, onSave, 
  children, testLoading, saveLoading, hasChanges 
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${
            status?.status === 'active' ? 'bg-emerald-500/20' :
            status?.status === 'disabled' ? 'bg-amber-500/20' :
            'bg-gray-500/20'
          }`}>
            <Icon className={`w-5 h-5 ${
              status?.status === 'active' ? 'text-emerald-400' :
              status?.status === 'disabled' ? 'text-amber-400' :
              'text-gray-400'
            }`} />
          </div>
          <div>
            <h3 className="font-bold text-white">{title}</h3>
            <p className="text-xs text-gray-400">
              {status?.status === 'active' ? 'Connected & Active' :
               status?.status === 'disabled' ? 'Disabled' :
               status?.configured ? 'Configured' : 'Not Configured'}
            </p>
          </div>
        </div>
        
        <button
          onClick={onRefresh}
          disabled={loading}
          className="p-2 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50"
        >
          <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      
      {/* Status Info */}
      {status && (
        <div className="p-4 border-b border-white/5 grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-400">Status</span>
            <div className={`mt-1 flex items-center gap-2 ${
              status.status === 'active' ? 'text-emerald-400' :
              status.status === 'disabled' ? 'text-amber-400' :
              'text-gray-400'
            }`}>
              {status.status === 'active' ? <Check className="w-4 h-4" /> : 
               status.status === 'disabled' ? <AlertTriangle className="w-4 h-4" /> :
               <X className="w-4 h-4" />}
              {status.status || 'Unknown'}
            </div>
          </div>
          
          {status.last_success_at && (
            <div>
              <span className="text-gray-400">Last Success</span>
              <div className="mt-1 flex items-center gap-2 text-gray-300">
                <Clock className="w-4 h-4 text-gray-500" />
                {new Date(status.last_success_at).toLocaleString()}
              </div>
            </div>
          )}
          
          {status.last_error && (
            <div className="col-span-2">
              <span className="text-gray-400">Last Error</span>
              <div className="mt-1 p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono">
                {status.last_error}
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Configuration Form */}
      <div className="p-4 space-y-4">
        {children}
      </div>
      
      {/* Actions */}
      <div className="p-4 border-t border-white/5 flex items-center justify-between">
        <button
          onClick={onTest}
          disabled={testLoading || !status?.configured}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 text-gray-400 hover:bg-violet-500/20 hover:text-violet-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          data-testid={`test-${title.toLowerCase().replace(/\s/g, '-')}`}
        >
          {testLoading ? (
            <RefreshCcw className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          Send Test
        </button>
        
        <button
          onClick={onSave}
          disabled={saveLoading || !hasChanges}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-500 text-white hover:bg-violet-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          data-testid={`save-${title.toLowerCase().replace(/\s/g, '-')}`}
        >
          {saveLoading ? (
            <RefreshCcw className="w-4 h-4 animate-spin" />
          ) : (
            <Check className="w-4 h-4" />
          )}
          Save Changes
        </button>
      </div>
    </motion.div>
  );
}

export default function IntegrationsSetupPage() {
  // Telegram state
  const [telegramStatus, setTelegramStatus] = useState(null);
  const [telegramLoading, setTelegramLoading] = useState(true);
  const [telegramTestLoading, setTelegramTestLoading] = useState(false);
  const [telegramSaveLoading, setTelegramSaveLoading] = useState(false);
  const [telegramForm, setTelegramForm] = useState({ bot_token: '', chat_id: '' });
  
  // Email state
  const [emailStatus, setEmailStatus] = useState(null);
  const [emailLoading, setEmailLoading] = useState(true);
  const [emailTestLoading, setEmailTestLoading] = useState(false);
  const [emailSaveLoading, setEmailSaveLoading] = useState(false);
  const [emailForm, setEmailForm] = useState({ api_key: '', test_email: '' });
  
  // Confirm modal
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, type: null });

  // Load statuses
  const loadTelegramStatus = useCallback(async () => {
    setTelegramLoading(true);
    try {
      const res = await integrationsService.getTelegramStatus();
      if (res.success) {
        setTelegramStatus(res.data);
      }
    } catch (e) {
      showToast.error('Error', 'Failed to load Telegram status');
    } finally {
      setTelegramLoading(false);
    }
  }, []);

  const loadEmailStatus = useCallback(async () => {
    setEmailLoading(true);
    try {
      const res = await integrationsService.getEmailStatus?.() || 
                  await api.get('/admin/integrations/email/status').then(d => ({ success: true, data: d })).catch(() => ({ success: false }));
      if (res.success) {
        setEmailStatus(res.data);
      }
    } catch (e) {
      showToast.error('Error', 'Failed to load Email status');
    } finally {
      setEmailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTelegramStatus();
    loadEmailStatus();
  }, [loadTelegramStatus, loadEmailStatus]);

  // Test handlers
  const handleTelegramTest = async () => {
    setTelegramTestLoading(true);
    try {
      const res = await integrationsService.testTelegramWebhook();
      if (res.success && res.data?.success) {
        showToast.success('Success', 'Test message sent to Telegram');
        loadTelegramStatus(); // Refresh to show updated last_success_at
      } else {
        showToast.error('Test Failed', res.data?.message || res.error || 'Failed to send test message');
      }
    } catch (e) {
      showToast.error('Error', e.message || 'Test failed');
    } finally {
      setTelegramTestLoading(false);
    }
  };

  const handleEmailTest = async () => {
    if (!emailForm.test_email) {
      showToast.error('Required', 'Please enter a test email address');
      return;
    }
    
    setEmailTestLoading(true);
    try {
      const res = await api.post(`/admin/integrations/email/test?test_email=${encodeURIComponent(emailForm.test_email)}`);
      if (res.success) {
        showToast.success('Success', `Test email sent to ${emailForm.test_email}`);
        loadEmailStatus();
      } else {
        showToast.error('Test Failed', res.message || 'Failed to send test email');
      }
    } catch (e) {
      showToast.error('Error', e.serverMessage || e.message || 'Test failed');
    } finally {
      setEmailTestLoading(false);
    }
  };

  // Save handlers with confirmation
  const handleTelegramSave = () => {
    setConfirmModal({ isOpen: true, type: 'telegram' });
  };

  const handleEmailSave = () => {
    setConfirmModal({ isOpen: true, type: 'email' });
  };

  const confirmSave = async () => {
    const type = confirmModal.type;
    setConfirmModal({ isOpen: false, type: null });
    
    if (type === 'telegram') {
      setTelegramSaveLoading(true);
      try {
        const payload = {};
        if (telegramForm.bot_token) payload.bot_token = telegramForm.bot_token;
        if (telegramForm.chat_id) payload.chat_id = telegramForm.chat_id;
        
        const res = await api.post('/admin/integrations/telegram/configure', payload);
        if (res.configured || res.status) {
          showToast.success('Saved', 'Telegram configuration updated');
          setTelegramForm({ bot_token: '', chat_id: '' }); // Clear form (secrets not re-displayed)
          loadTelegramStatus();
        } else {
          showToast.error('Failed', 'Could not save Telegram configuration');
        }
      } catch (e) {
        showToast.error('Error', e.serverMessage || 'Failed to save');
      } finally {
        setTelegramSaveLoading(false);
      }
    } else if (type === 'email') {
      setEmailSaveLoading(true);
      try {
        // Email API key update would go here if endpoint exists
        showToast.info('Info', 'Email configuration is managed via environment variables');
        setEmailForm({ ...emailForm, api_key: '' });
      } catch (e) {
        showToast.error('Error', e.serverMessage || 'Failed to save');
      } finally {
        setEmailSaveLoading(false);
      }
    }
  };

  const hasTelegramChanges = telegramForm.bot_token || telegramForm.chat_id;
  const hasEmailChanges = emailForm.api_key;

  return (
    <AdminLayout title="Integrations Setup">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telegram Integration */}
        <IntegrationCard
          title="Telegram"
          icon={Bot}
          status={telegramStatus}
          loading={telegramLoading}
          onRefresh={loadTelegramStatus}
          onTest={handleTelegramTest}
          onSave={handleTelegramSave}
          testLoading={telegramTestLoading}
          saveLoading={telegramSaveLoading}
          hasChanges={hasTelegramChanges}
        >
          <SecretInput
            label="Bot Token"
            value={telegramForm.bot_token}
            onChange={(v) => setTelegramForm({ ...telegramForm, bot_token: v })}
            placeholder="123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"
            saved={telegramStatus?.bot_token_set}
          />
          <SecretInput
            label="Chat ID"
            value={telegramForm.chat_id}
            onChange={(v) => setTelegramForm({ ...telegramForm, chat_id: v })}
            placeholder="-100123456789"
            saved={telegramStatus?.chat_id_set}
          />
          
          {/* Current Config Status */}
          <div className="p-3 rounded-xl bg-white/5 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">Bot Token</span>
              <span className={telegramStatus?.bot_token_set ? 'text-emerald-400' : 'text-gray-500'}>
                {telegramStatus?.bot_token_set ? '✓ Configured' : 'Not set'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Chat ID</span>
              <span className={telegramStatus?.chat_id_set ? 'text-emerald-400' : 'text-gray-500'}>
                {telegramStatus?.chat_id_set ? '✓ Configured' : 'Not set'}
              </span>
            </div>
            {telegramStatus?.message_count > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-400">Messages Sent</span>
                <span className="text-white">{telegramStatus.message_count}</span>
              </div>
            )}
          </div>
        </IntegrationCard>
        
        {/* Email Integration */}
        <IntegrationCard
          title="Email (Resend)"
          icon={Mail}
          status={emailStatus}
          loading={emailLoading}
          onRefresh={loadEmailStatus}
          onTest={handleEmailTest}
          onSave={handleEmailSave}
          testLoading={emailTestLoading}
          saveLoading={emailSaveLoading}
          hasChanges={hasEmailChanges}
        >
          <SecretInput
            label="API Key"
            value={emailForm.api_key}
            onChange={(v) => setEmailForm({ ...emailForm, api_key: v })}
            placeholder="re_123abc..."
            saved={emailStatus?.configured}
          />
          
          {/* Test Email Input */}
          <div className="space-y-1">
            <label className="text-xs text-gray-400">Test Email Address</label>
            <input
              type="email"
              value={emailForm.test_email}
              onChange={(e) => setEmailForm({ ...emailForm, test_email: e.target.value })}
              placeholder="admin@example.com"
              className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-gray-500 focus:outline-none focus:border-violet-500/50"
              data-testid="email-test-address"
            />
          </div>
          
          {/* Current Config Status */}
          <div className="p-3 rounded-xl bg-white/5 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">API Key</span>
              <span className={emailStatus?.configured ? 'text-emerald-400' : 'text-gray-500'}>
                {emailStatus?.configured ? '✓ Configured' : 'Not set'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Sender Email</span>
              <span className="text-white font-mono text-xs">{emailStatus?.sender_email || '-'}</span>
            </div>
            {emailStatus?.emails_sent > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-400">Emails Sent</span>
                <span className="text-white">{emailStatus.emails_sent}</span>
              </div>
            )}
          </div>
        </IntegrationCard>
      </div>
      
      {/* Info Banner */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="mt-6 p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-start gap-3"
      >
        <Shield className="w-5 h-5 text-blue-400 mt-0.5" />
        <div>
          <h4 className="font-medium text-blue-400">Security Note</h4>
          <p className="text-sm text-gray-400 mt-1">
            Secrets (API keys, tokens) are never displayed after saving. Only masked indicators show if they're configured.
            All configuration changes are audit logged.
          </p>
        </div>
      </motion.div>
      
      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, type: null })}
        onConfirm={confirmSave}
        title="Save Configuration"
        message={`Are you sure you want to update the ${confirmModal.type} configuration? This action will be logged for audit purposes.`}
        confirmText="Save"
      />
    </AdminLayout>
  );
}
