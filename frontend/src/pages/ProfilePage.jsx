import { useState } from 'react';
import { motion } from 'framer-motion';
import { User, Trophy, Link2, LogOut, ChevronRight, Check, Settings, Phone, MessageCircle, Facebook, Shield, FileText, Lock, HelpCircle, Users, Gift, CreditCard, Mail, AlertCircle } from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { useApp } from '@/context/AppContext';
import { tierDefinitions, contactInfo } from '@/data/mockData';
import { ConfirmDialog, showToast } from '@/components/shared/UXComponents';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import api from '@/services/api';

// Change Password Modal
function ChangePasswordModal({ open, onClose }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSubmit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showToast.error('Missing Fields', 'Please fill in all fields');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast.error('Mismatch', 'New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      showToast.error('Too Short', 'Password must be at least 8 characters');
      return;
    }
    
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword
      });
      showToast.success('Password Updated', 'Your password has been changed successfully');
      onClose();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      const message = error.response?.data?.detail || 'Failed to change password';
      showToast.error('Error', message);
    }
  };

  if (!open) return null;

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
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-sm mx-auto"
        data-testid="change-password-modal"
      >
        <h3 className="text-lg font-bold text-white mb-4">Change Password</h3>
        
        <div className="space-y-4">
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Current Password</label>
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="bg-white/5 border-white/10 text-white"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">New Password</label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="bg-white/5 border-white/10 text-white"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Confirm New Password</label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="bg-white/5 border-white/10 text-white"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="flex-1 py-3 rounded-xl gradient-primary text-white font-bold"
          >
            Update
          </button>
        </div>
      </motion.div>
    </>
  );
}

// Email Edit Modal
function EmailEditModal({ open, onClose, currentEmail, emailEditable }) {
  const [newEmail, setNewEmail] = useState('');

  const handleSubmit = async () => {
    if (!newEmail || !newEmail.includes('@')) {
      showToast.error('Invalid Email', 'Please enter a valid email address');
      return;
    }
    
    try {
      await api.patch('/auth/me', { email: newEmail });
      showToast.success('Email Updated', 'Your email has been updated successfully');
      onClose();
      setNewEmail('');
      // Reload page to refresh user data
      window.location.reload();
    } catch (error) {
      const message = error.response?.data?.detail || 'Failed to update email';
      showToast.error('Error', message);
    }
  };

  if (!open) return null;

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
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-sm mx-auto"
        data-testid="email-edit-modal"
      >
        <h3 className="text-lg font-bold text-white mb-2">Update Email</h3>
        <p className="text-sm text-gray-400 mb-4">Current: {currentEmail}</p>
        
        {emailEditable ? (
          <>
            <div className="space-y-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">New Email Address</label>
                <Input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new@email.com"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                className="flex-1 py-3 rounded-xl gradient-primary text-white font-bold"
              >
                Update
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-400 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-300">Email Change Restricted</p>
                  <p className="text-xs text-gray-400 mt-1">
                    For security reasons, email changes require contacting support. Please reach out via WhatsApp or call us.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href={contactInfo.whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 rounded-xl bg-green-500/20 text-green-400 font-medium text-center flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <a
                href={`tel:${contactInfo.phone.replace(/\s/g, '')}`}
                className="py-3 rounded-xl bg-violet-500/20 text-violet-400 font-medium text-center flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                Call Us
              </a>
            </div>

            <button
              onClick={onClose}
              className="w-full mt-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
            >
              Close
            </button>
          </>
        )}
      </motion.div>
    </>
  );
}

// Username Edit Modal (One Time Only)
function UsernameEditModal({ open, onClose, currentUsername, usernameEditable, onUpdate }) {
  const [newUsername, setNewUsername] = useState('');

  const handleSubmit = async () => {
    if (!newUsername || newUsername.length < 3) {
      showToast.error('Invalid Username', 'Username must be at least 3 characters');
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(newUsername)) {
      showToast.error('Invalid Username', 'Username can only contain letters, numbers, and underscores');
      return;
    }
    
    try {
      await api.patch('/auth/me', { username: newUsername });
      showToast.success('Username Updated', `Your username has been changed to ${newUsername}`);
      onUpdate?.(newUsername);
      onClose();
      setNewUsername('');
      // Reload page to refresh user data
      window.location.reload();
    } catch (error) {
      const message = error.response?.data?.detail || 'Failed to update username';
      showToast.error('Error', message);
    }
  };

  if (!open) return null;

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
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-sm mx-auto"
        data-testid="username-edit-modal"
      >
        <h3 className="text-lg font-bold text-white mb-2">Edit Username</h3>
        <p className="text-sm text-gray-400 mb-4">Current: @{currentUsername}</p>
        
        {usernameEditable ? (
          <>
            <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-amber-300">
                  <strong>One-time change:</strong> You can only change your username once. Choose wisely!
                </p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">New Username</label>
                <Input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                  placeholder="newusername"
                  className="bg-white/5 border-white/10 text-white"
                  maxLength={20}
                />
                <p className="text-xs text-gray-500 mt-1">Letters, numbers, and underscores only</p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                className="flex-1 py-3 rounded-xl gradient-primary text-white font-bold"
              >
                Change Username
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-4 bg-gray-500/10 rounded-xl border border-gray-500/20 mb-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-gray-300">Username Already Changed</p>
                  <p className="text-xs text-gray-400 mt-1">
                    You have already used your one-time username change. Contact support if you need assistance.
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
            >
              Close
            </button>
          </>
        )}
      </motion.div>
    </>
  );
}

// Chatwoot Link Modal -> Messenger Code Modal
function MessengerCodeModal({ open, onClose, isLinked }) {
  const [generatedCode, setGeneratedCode] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [step, setStep] = useState('generate'); // 'generate' or 'verify'
  const { user } = useApp();

  const generateLinkCode = async () => {
    setIsGenerating(true);
    try {
      const response = await api.post('/auth/link-code/generate');
      setGeneratedCode(response.link_code);
      setExpiresAt(response.expires_at);
      setStep('verify');
      showToast.success('Code Generated', `Your link code is: ${response.link_code}`);
    } catch (e) {
      showToast.error('Error', e.response?.data?.detail || e.message || 'Failed to generate code');
    } finally {
      setIsGenerating(false);
    }
  };

  const copyCode = () => {
    if (generatedCode) {
      navigator.clipboard.writeText(generatedCode);
      showToast.success('Copied!', 'Link code copied to clipboard');
    }
  };

  const handleClose = () => {
    setGeneratedCode(null);
    setExpiresAt(null);
    setStep('generate');
    onClose();
  };

  if (!open) return null;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
        onClick={handleClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-sm mx-auto"
        data-testid="messenger-code-modal"
      >
        <h3 className="text-lg font-bold text-white mb-2">Account Link Code</h3>
        
        {step === 'generate' && (
          <>
            <p className="text-sm text-gray-400 mb-4">
              Generate a one-time code to link your account with external services (Messenger, Chatwoot, etc.). This helps agents assist you faster.
            </p>
            
            <div className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20 mb-4">
              <div className="flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-violet-400 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-violet-300">How it works</p>
                  <ol className="text-xs text-gray-400 mt-1 space-y-1 list-decimal list-inside">
                    <li>Generate a linking code below</li>
                    <li>Share the code with support agent</li>
                    <li>Agent will verify and link your account</li>
                  </ol>
                </div>
              </div>
            </div>

            <button
              onClick={generateLinkCode}
              disabled={isGenerating}
              className="w-full py-3 rounded-xl gradient-primary text-white font-bold disabled:opacity-50"
              data-testid="generate-link-code-btn"
            >
              {isGenerating ? 'Generating...' : 'Generate Link Code'}
            </button>
          </>
        )}

        {step === 'verify' && generatedCode && (
          <>
            <p className="text-sm text-gray-400 mb-4">
              Share this code with a support agent to link your account. Code expires in 5 minutes.
            </p>
            
            <div className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/20 mb-4">
              <p className="text-xs text-gray-400 mb-2">Your Link Code:</p>
              <div className="flex items-center gap-3">
                <code className="flex-1 text-2xl font-mono font-bold text-emerald-400 tracking-widest" data-testid="link-code-display">
                  {generatedCode}
                </code>
                <button 
                  onClick={copyCode}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                  data-testid="copy-link-code-btn"
                >
                  <Link2 className="w-5 h-5 text-gray-400" />
                </button>
              </div>
            </div>

            <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-4">
              <p className="text-xs text-amber-300">
                <AlertCircle className="w-4 h-4 inline mr-1" />
                After linking, only support staff can unlink your account.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleClose}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
              >
                Close
              </button>
              <button
                onClick={generateLinkCode}
                className="flex-1 py-3 rounded-xl bg-violet-500/20 text-violet-400 font-medium transition-colors"
              >
                New Code
              </button>
            </div>
          </>
        )}
      </motion.div>
    </>
  );
}

// Profile Page Component
export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout, setUser } = useApp();
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showMessengerModal, setShowMessengerModal] = useState(false);
  const [showUsernameModal, setShowUsernameModal] = useState(false);
  
  const currentTierData = tierDefinitions.find(t => t.id === user.tier);

  const handleLogout = async () => {
    try {
      await logout();
      showToast.info('Logged Out', 'You have been logged out successfully');
      setShowLogoutDialog(false);
      navigate('/auth/login');
    } catch (e) {
      showToast.error('Logout Failed', e.message || 'Please try again');
    }
  };

  const handleUsernameUpdate = (newUsername) => {
    setUser({ ...user, username: newUsername, usernameEditable: false });
  };

  const accountMenuItems = [
    {
      id: 'username',
      label: 'Username',
      description: `@${user.username}`,
      icon: User,
      iconColor: '#06b6d4',
      onClick: () => setShowUsernameModal(true),
      badge: user.usernameEditable !== false ? 'Edit Once' : null,
    },
    {
      id: 'tier',
      label: 'My Tier',
      description: currentTierData?.name,
      icon: Trophy,
      iconColor: currentTierData?.color,
      onClick: () => navigate('/referrals'),
    },
    {
      id: 'email',
      label: 'Email',
      description: user.email,
      icon: Mail,
      iconColor: '#3b82f6',
      onClick: () => setShowEmailModal(true),
    },
    {
      id: 'password',
      label: 'Change Password',
      description: 'Update your password',
      icon: Lock,
      iconColor: '#8b5cf6',
      onClick: () => setShowPasswordModal(true),
    },
    {
      id: 'messenger',
      label: 'Messenger Code',
      description: user.messengerLinked ? user.messengerPageName : 'Not linked',
      icon: Link2,
      iconColor: user.messengerLinked ? '#22c55e' : '#6b7280',
      status: user.messengerLinked ? 'connected' : 'disconnected',
      onClick: () => !user.messengerLinked && setShowMessengerModal(true),
    },
    {
      id: 'settings',
      label: 'Settings',
      description: 'Notifications, preferences',
      icon: Settings,
      iconColor: '#6b7280',
      onClick: () => showToast.info('Coming Soon', 'Settings will be available soon'),
    },
  ];

  const supportItems = [
    {
      id: 'phone',
      label: 'Call Us',
      description: contactInfo.phone,
      icon: Phone,
      iconColor: '#22c55e',
      href: `tel:${contactInfo.phone.replace(/\s/g, '')}`,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      description: contactInfo.whatsapp,
      icon: MessageCircle,
      iconColor: '#25D366',
      href: contactInfo.whatsappLink,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      description: 'Message us',
      icon: Facebook,
      iconColor: '#1877F2',
      href: contactInfo.facebook,
    },
  ];

  const legalItems = [
    {
      id: 'how-it-works',
      label: 'How It Works',
      icon: HelpCircle,
      onClick: () => navigate('/rules/how-it-works'),
    },
    {
      id: 'referral-rules',
      label: 'Referral Rules',
      icon: Users,
      onClick: () => navigate('/rules/referrals'),
    },
    {
      id: 'tier-system',
      label: 'Tier System',
      icon: Trophy,
      onClick: () => navigate('/rules/tiers'),
    },
    {
      id: 'bonuses',
      label: 'Bonuses & Promotions',
      icon: Gift,
      onClick: () => navigate('/rules/bonuses'),
    },
    {
      id: 'payments',
      label: 'Payments Guide',
      icon: CreditCard,
      onClick: () => navigate('/rules/payments'),
    },
    {
      id: 'terms',
      label: 'Terms & Conditions',
      icon: FileText,
      onClick: () => navigate('/terms'),
    },
    {
      id: 'privacy',
      label: 'Privacy Policy',
      icon: Shield,
      onClick: () => navigate('/privacy'),
    },
  ];

  return (
    <PageTransition>
      <TopHeader title="Profile" />
      
      <main className="max-w-5xl mx-auto px-4 py-4 safe-bottom" data-testid="profile-page">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column */}
          <div className="space-y-5">
            {/* User Identity Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-2xl p-5"
              data-testid="user-identity-card"
            >
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/30 to-cyan-500/30 flex items-center justify-center">
                  {user.avatar ? (
                    <img src={user.avatar} alt={user.displayName} className="w-full h-full rounded-2xl object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-violet-400" />
                  )}
                </div>
                <div className="flex-1">
                  <h2 className="text-lg font-bold text-white">{user.displayName}</h2>
                  <p className="text-sm text-gray-400">@{user.username}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span 
                      className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{ 
                        backgroundColor: `${currentTierData?.color}20`,
                        color: currentTierData?.color 
                      }}
                    >
                      {currentTierData?.name}
                    </span>
                    <span className="text-xs text-gray-500">
                      Since {new Date(user.joinedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Account Menu Items */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="glass-card rounded-2xl overflow-hidden"
            >
              {accountMenuItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + index * 0.05 }}
                    onClick={item.onClick}
                    className={`w-full flex items-center gap-4 p-4 hover:bg-white/5 transition-colors tap-scale ${
                      index !== accountMenuItems.length - 1 ? 'border-b border-white/5' : ''
                    }`}
                    data-testid={`menu-${item.id}`}
                  >
                    <div 
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${item.iconColor}20` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: item.iconColor }} />
                    </div>
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium text-white">{item.label}</p>
                      <p className="text-xs text-gray-400 truncate">{item.description}</p>
                    </div>
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] font-semibold">
                        {item.badge}
                      </span>
                    )}
                    {item.status === 'connected' && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs">
                        <Check className="w-3 h-3" />
                        Linked
                      </div>
                    )}
                    {item.status === 'disconnected' && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs">
                        Link Now
                      </div>
                    )}
                    {!item.status && !item.badge && <ChevronRight className="w-5 h-5 text-gray-500" />}
                  </motion.button>
                );
              })}
            </motion.div>

            {/* Chatwoot Info -> Messenger Info */}
            {user.messengerLinked && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/20"
                data-testid="messenger-info"
              >
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-400">Messenger Connected</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Your page &ldquo;{user.messengerPageName}&rdquo; is linked. 
                    </p>
                    <p className="text-xs text-amber-400 mt-1">
                      <AlertCircle className="w-3 h-3 inline mr-1" />
                      Only staff/admin can unlink your account.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* Right Column */}
          <div className="space-y-5">
            {/* Support Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="glass-card rounded-2xl p-5"
            >
              <h3 className="text-sm font-semibold text-gray-300 mb-4">Support & Help</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {supportItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 bg-white/5 rounded-xl hover:bg-white/10 transition-colors"
                      data-testid={`support-${item.id}`}
                    >
                      <div 
                        className="w-10 h-10 rounded-xl flex items-center justify-center"
                        style={{ backgroundColor: `${item.iconColor}20` }}
                      >
                        <Icon className="w-5 h-5" style={{ color: item.iconColor }} />
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">{item.label}</p>
                        <p className="text-sm font-medium text-white">{item.description}</p>
                      </div>
                    </a>
                  );
                })}
              </div>
            </motion.div>

            {/* Legal Section - Terms & Conditions, Privacy, Rules grouped */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="glass-card rounded-2xl overflow-hidden"
            >
              <div className="p-4 border-b border-white/5">
                <h3 className="text-sm font-semibold text-gray-300">Rules & Legal</h3>
              </div>
              {legalItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className={`w-full flex items-center gap-4 p-4 hover:bg-white/5 transition-colors tap-scale ${
                      index !== legalItems.length - 1 ? 'border-b border-white/5' : ''
                    }`}
                    data-testid={`legal-${item.id}`}
                  >
                    <Icon className="w-5 h-5 text-gray-400" />
                    <span className="flex-1 text-left text-sm text-gray-300">{item.label}</span>
                    <ChevronRight className="w-4 h-4 text-gray-500" />
                  </button>
                );
              })}
            </motion.div>

            {/* Logout Button */}
            <motion.button
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowLogoutDialog(true)}
              className="w-full py-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 font-medium flex items-center justify-center gap-2 transition-colors"
              data-testid="logout-btn"
            >
              <LogOut className="w-5 h-5" />
              Log Out
            </motion.button>
          </div>
        </div>

        {/* Modals */}
        <ConfirmDialog
          open={showLogoutDialog}
          onClose={() => setShowLogoutDialog(false)}
          onConfirm={handleLogout}
          title="Log Out"
          description="Are you sure you want to log out? You'll need to sign in again to access your account."
        />
        <ChangePasswordModal 
          open={showPasswordModal} 
          onClose={() => setShowPasswordModal(false)} 
        />
        <EmailEditModal
          open={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          currentEmail={user.email}
          emailEditable={user.emailEditable}
        />
        <MessengerCodeModal
          open={showMessengerModal}
          onClose={() => setShowMessengerModal(false)}
          isLinked={user.messengerLinked}
        />
        <UsernameEditModal
          open={showUsernameModal}
          onClose={() => setShowUsernameModal(false)}
          currentUsername={user.username}
          usernameEditable={user.usernameEditable !== false}
          onUpdate={handleUsernameUpdate}
        />
      </main>
    </PageTransition>
  );
}
