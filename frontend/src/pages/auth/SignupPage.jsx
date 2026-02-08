import { useState } from 'react';
import { motion } from 'framer-motion';
import { Gamepad2, Mail, Lock, Eye, EyeOff, ArrowRight, User, Tag, Info, AlertTriangle } from 'lucide-react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/shared/UXComponents';
import { signup } from '@/services/authService';
import { useApp } from '@/context/AppContext';

export default function SignupPage() {
  const navigate = useNavigate();
  const { setUser } = useApp();
  const [searchParams] = useSearchParams();
  const initialRefCode = searchParams.get('ref') || '';

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    referralCode: initialRefCode,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleChange = (field, value) => {
    // Referral code becomes read-only if pre-filled from URL
    if (field === 'referralCode' && initialRefCode) return;
    setFormData({ ...formData, [field]: value });
  };

  const handleSignup = async (e) => {
    e.preventDefault();

    if (!formData.username || !formData.email || !formData.password) {
      showToast.error('Missing Fields', 'Please fill in all required fields');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      showToast.error('Password Mismatch', 'Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      showToast.error('Weak Password', 'Password must be at least 8 characters');
      return;
    }

    if (!acceptedTerms) {
      showToast.error('Terms Required', 'Please accept the Terms & Conditions');
      return;
    }

    setIsLoading(true);
    try {
      const response = await signup({
        username: formData.username,
        password: formData.password,
        email: formData.email,
        referralCode: formData.referralCode || null
      });
      
      if (response.user) {
        setUser(response.user);
      }
      showToast.success('Account Created!', 'Welcome to Neon Hub');
      navigate('/');
    } catch (error) {
      const message = error.response?.data?.detail || error.message || 'Signup failed';
      showToast.error('Signup Failed', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex flex-col">
      {/* Header */}
      <header className="p-4">
        <Link to="/landing" className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
            <Gamepad2 className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-bold text-white">Neon Hub</span>
        </Link>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          {/* Title */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white mb-2">Create Account</h1>
            <p className="text-gray-400">Join Neon Hub and start winning</p>
          </div>

          {/* Signup Form */}
          <form onSubmit={handleSignup} className="space-y-4">
            {/* Username */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Username</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  value={formData.username}
                  onChange={(e) => handleChange('username', e.target.value)}
                  placeholder="coolplayer123"
                  className="pl-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="signup-username-input"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  placeholder="you@example.com"
                  className="pl-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="signup-email-input"
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="signup-password-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) => handleChange('confirmPassword', e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="signup-confirm-password-input"
                />
              </div>
            </div>

            {/* Referral Code (Optional) */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">
                Referral Code <span className="text-gray-500">(optional)</span>
              </label>
              <div className="relative">
                <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  value={formData.referralCode}
                  onChange={(e) => handleChange('referralCode', e.target.value.toUpperCase())}
                  placeholder="FRIEND123"
                  disabled={!!initialRefCode}
                  className={`pl-10 h-12 bg-white/5 border-white/10 text-white uppercase ${
                    initialRefCode ? 'opacity-70 cursor-not-allowed' : ''
                  }`}
                  data-testid="signup-referral-input"
                />
                {initialRefCode && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-emerald-400">Applied</span>
                )}
              </div>
            </div>

            {/* Referral Rewards Notice */}
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20"
            >
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-amber-300 leading-relaxed">
                  <strong>Important:</strong> Referral rewards unlock only after your Messenger account and App account are linked. 
                  Make sure to complete the linking process after signup.
                </p>
              </div>
            </motion.div>

            {/* Terms Checkbox */}
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-5 h-5 rounded border-white/20 bg-white/5 text-violet-500 focus:ring-violet-500 mt-0.5"
              />
              <span className="text-sm text-gray-400">
                I agree to the{' '}
                <Link to="/terms" className="text-violet-400 hover:underline">Terms & Conditions</Link>
                {' '}and{' '}
                <Link to="/privacy" className="text-violet-400 hover:underline">Privacy Policy</Link>
              </span>
            </label>

            {/* Submit Button */}
            <motion.button
              type="submit"
              disabled={isLoading}
              whileTap={{ scale: 0.98 }}
              className="w-full py-4 rounded-xl gradient-primary text-white font-bold text-lg flex items-center justify-center gap-2 disabled:opacity-50 glow-purple"
              data-testid="signup-submit-btn"
            >
              {isLoading ? (
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Create Account
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </motion.button>
          </form>

          {/* Sign In Link */}
          <p className="text-center mt-6 text-gray-400">
            Already have an account?{' '}
            <Link to="/auth/login" className="text-violet-400 hover:text-violet-300 font-medium">
              Sign in
            </Link>
          </p>

          {/* Legal Links */}
          <div className="flex items-center justify-center gap-4 mt-8 text-xs text-gray-500">
            <Link to="/rules/how-it-works" className="hover:text-gray-300">How It Works</Link>
            <span>•</span>
            <Link to="/rules/referrals" className="hover:text-gray-300">Referral Rules</Link>
            <span>•</span>
            <Link to="/rules/tiers" className="hover:text-gray-300">Tier System</Link>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
