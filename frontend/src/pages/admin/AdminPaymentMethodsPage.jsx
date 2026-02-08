import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CreditCard, Plus, Edit2, Trash2, Upload, Eye, 
  Check, X, AlertCircle, Image, FileText, ToggleLeft, ToggleRight
} from 'lucide-react';
import { AdminLayout } from './AdminDashboardPage';
import adminService from '@/services/adminService';
import { showToast, ListSkeleton } from '@/components/shared/UXComponents';

export default function AdminPaymentMethodsPage() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState(''); // '', 'deposit', 'withdraw'
  const [editingMethod, setEditingMethod] = useState(null);
  const [showQRPreview, setShowQRPreview] = useState(null);

  useEffect(() => {
    loadMethods();
  }, [filter]);

  const loadMethods = async () => {
    setLoading(true);
    try {
      const data = await adminService.getPaymentMethods(filter || null);
      setMethods(data.payment_methods || []);
    } catch (e) {
      setError(e.message || 'Failed to load payment methods');
      showToast.error('Error', 'Failed to load payment methods');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (method) => {
    try {
      await adminService.togglePaymentMethod(method.id, !method.is_enabled);
      showToast.success('Updated', `${method.name} ${method.is_enabled ? 'disabled' : 'enabled'}`);
      loadMethods();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to toggle');
    }
  };

  const handleQRUpload = async (methodId, file) => {
    try {
      await adminService.uploadQRImage(methodId, file);
      showToast.success('Uploaded', 'QR image updated successfully');
      loadMethods();
    } catch (e) {
      showToast.error('Error', e.message || 'Failed to upload QR');
    }
  };

  return (
    <AdminLayout title="Payment Methods">
      {/* Filters */}
      <div className="glass-card rounded-2xl p-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="flex rounded-xl bg-white/5 p-1">
            {[
              { value: '', label: 'All' },
              { value: 'deposit', label: 'Deposit' },
              { value: 'withdraw', label: 'Withdraw' }
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => setFilter(opt.value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filter === opt.value
                    ? 'bg-violet-500 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
                data-testid={`filter-${opt.value || 'all'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Methods Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card rounded-2xl p-4 h-48 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-400" />
          <p className="text-white">{error}</p>
        </div>
      ) : methods.length === 0 ? (
        <div className="text-center py-12">
          <CreditCard className="w-12 h-12 text-gray-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-2">No Payment Methods</h3>
          <p className="text-gray-400">No payment methods found for this filter</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="payment-methods-grid">
          {methods.map((method) => (
            <motion.div
              key={method.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-2xl p-4"
              data-testid={`method-${method.id}`}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${
                    method.is_enabled ? 'bg-emerald-500/20' : 'bg-gray-500/20'
                  }`}>
                    <CreditCard className={`w-5 h-5 ${
                      method.is_enabled ? 'text-emerald-400' : 'text-gray-400'
                    }`} />
                  </div>
                  <div>
                    <h3 className="font-bold text-white">{method.name}</h3>
                    <p className="text-xs text-gray-400 capitalize">{method.flow}</p>
                  </div>
                </div>
                
                {/* Toggle */}
                <button
                  onClick={() => handleToggle(method)}
                  className={`p-1 rounded-lg transition-colors ${
                    method.is_enabled 
                      ? 'text-emerald-400 hover:bg-emerald-500/20' 
                      : 'text-gray-400 hover:bg-white/10'
                  }`}
                  title={method.is_enabled ? 'Disable' : 'Enable'}
                  data-testid={`toggle-${method.id}`}
                >
                  {method.is_enabled 
                    ? <ToggleRight className="w-6 h-6" />
                    : <ToggleLeft className="w-6 h-6" />
                  }
                </button>
              </div>

              {/* QR Image */}
              <div className="mb-4">
                {method.qr_image_url ? (
                  <div className="relative group">
                    <img
                      src={method.qr_image_url}
                      alt={`${method.name} QR`}
                      className="w-full h-32 object-contain rounded-xl bg-white/5"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-2">
                      <button
                        onClick={() => setShowQRPreview(method.qr_image_url)}
                        className="p-2 rounded-lg bg-white/20 text-white hover:bg-white/30"
                        data-testid={`preview-qr-${method.id}`}
                      >
                        <Eye className="w-5 h-5" />
                      </button>
                      <label className="p-2 rounded-lg bg-white/20 text-white hover:bg-white/30 cursor-pointer">
                        <Upload className="w-5 h-5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) {
                              handleQRUpload(method.id, e.target.files[0]);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 rounded-xl border-2 border-dashed border-white/10 hover:border-violet-500/50 cursor-pointer transition-colors">
                    <Image className="w-8 h-8 text-gray-500 mb-2" />
                    <span className="text-xs text-gray-400">Upload QR Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleQRUpload(method.id, e.target.files[0]);
                        }
                      }}
                      data-testid={`upload-qr-${method.id}`}
                    />
                  </label>
                )}
              </div>

              {/* Note */}
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-4 h-4 text-gray-400" />
                  <span className="text-xs text-gray-400">Payment Note</span>
                </div>
                <p className="text-sm text-gray-300 bg-white/5 rounded-lg p-2 min-h-[40px]">
                  {method.note || <span className="text-gray-500 italic">No note set</span>}
                </p>
              </div>

              {/* Edit Button */}
              <button
                onClick={() => setEditingMethod(method)}
                className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                data-testid={`edit-${method.id}`}
              >
                <Edit2 className="w-4 h-4" />
                Edit Details
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      <AnimatePresence>
        {editingMethod && (
          <EditMethodModal
            method={editingMethod}
            onClose={() => setEditingMethod(null)}
            onSave={async (data) => {
              try {
                await adminService.updatePaymentMethod(editingMethod.id, data);
                showToast.success('Updated', 'Payment method updated');
                setEditingMethod(null);
                loadMethods();
              } catch (e) {
                showToast.error('Error', e.message || 'Failed to update');
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* QR Preview Modal */}
      <AnimatePresence>
        {showQRPreview && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/80 z-50"
              onClick={() => setShowQRPreview(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-4 md:inset-20 z-50 flex items-center justify-center"
              onClick={() => setShowQRPreview(null)}
            >
              <img
                src={showQRPreview}
                alt="QR Code"
                className="max-w-full max-h-full rounded-xl bg-white p-4"
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}

// Edit Modal Component
function EditMethodModal({ method, onClose, onSave }) {
  const [name, setName] = useState(method.name || '');
  const [note, setNote] = useState(method.note || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ name, note });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-md mx-auto"
        data-testid="edit-method-modal"
      >
        <h3 className="text-lg font-bold text-white mb-4">Edit Payment Method</h3>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none"
              data-testid="edit-name-input"
            />
          </div>
          
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Payment Note</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Instructions for users when making payment..."
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:border-violet-500 focus:outline-none resize-none h-24"
              data-testid="edit-note-input"
            />
            <p className="text-xs text-gray-500 mt-1">This note will be shown to users during deposit/withdrawal</p>
          </div>
          
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-xl gradient-primary text-white font-bold disabled:opacity-50"
              data-testid="save-method-button"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}
