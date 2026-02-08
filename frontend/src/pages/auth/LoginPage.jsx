import { useState } from 'react';
import { motion } from 'framer-motion';
import { Gamepad2, User, Lock, Eye, EyeOff, ArrowRight, MessageCircle } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/shared/UXComponents';
import { login } from '@/services/authService';
import { useApp } from '@/context/AppContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setUser } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      showToast.error('Missing Fields', 'Please enter username and password');
      return;
    }

    setIsLoading(true);
    try {
      const response = await login(username, password);
      if (response.user) {
        setUser(response.user);
      }
      showToast.success('Welcome back!', 'Login successful');
      navigate('/');
    } catch (error) {
      showToast.error('Login Failed', error.message || 'Invalid credentials');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMagicLink = () => {
    navigate('/auth/magic-link');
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
            <h1 className="text-3xl font-bold text-white mb-2">Welcome Back</h1>
            <p className="text-gray-400">Sign in to continue to Neon Hub</p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Username */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Username</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your username"
                  className="pl-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="login-username-input"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-10 h-12 bg-white/5 border-white/10 text-white"
                  data-testid="login-password-input"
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

            {/* Forgot Password */}
            <div className="text-right">
              <button
                type="button"
                className="text-sm text-violet-400 hover:text-violet-300"
                onClick={() => showToast.info('Coming Soon', 'Password reset will be available soon')}
              >
                Forgot password?
              </button>
            </div>

            {/* Submit Button */}
            <motion.button
              type="submit"
              disabled={isLoading}
              whileTap={{ scale: 0.98 }}
              className="w-full py-4 rounded-xl gradient-primary text-white font-bold text-lg flex items-center justify-center gap-2 disabled:opacity-50 glow-purple"
              data-testid="login-submit-btn"
            >
              {isLoading ? (
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Sign In
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </motion.button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-sm text-gray-500">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Magic Link Button */}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={handleMagicLink}
            className="w-full py-4 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 font-semibold flex items-center justify-center gap-2 transition-colors"
            data-testid="magic-link-btn"
          >
            <MessageCircle className="w-5 h-5" />
            Sign in with Messenger (Magic Link)
          </motion.button>

          {/* Sign Up Link */}
          <p className="text-center mt-6 text-gray-400">
            Don't have an account?{' '}
            <Link to="/auth/signup" className="text-violet-400 hover:text-violet-300 font-medium">
              Sign up
            </Link>
          </p>

          {/* Legal Links */}
          <div className="flex items-center justify-center gap-4 mt-8 text-xs text-gray-500">
            <Link to="/terms" className="hover:text-gray-300">Terms</Link>
            <span>•</span>
            <Link to="/privacy" className="hover:text-gray-300">Privacy</Link>
            <span>•</span>
            <Link to="/rules/how-it-works" className="hover:text-gray-300">How It Works</Link>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
