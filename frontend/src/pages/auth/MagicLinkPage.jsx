import { motion } from 'framer-motion';
import { Gamepad2, MessageCircle, Link2, ArrowRight, CheckCircle, Info, ExternalLink } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';

export default function MagicLinkPage() {
  const navigate = useNavigate();

  const steps = [
    {
      number: 1,
      title: 'Message Us on Messenger',
      description: 'Send "LOGIN" to our Facebook page messenger',
      icon: MessageCircle,
    },
    {
      number: 2,
      title: 'Receive Magic Link',
      description: 'We\'ll send you a secure one-time login link',
      icon: Link2,
    },
    {
      number: 3,
      title: 'Click & Access',
      description: 'Click the link to instantly log into your account',
      icon: CheckCircle,
    },
  ];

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
          className="w-full max-w-lg"
        >
          {/* Title */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 flex items-center justify-center mx-auto mb-4">
              <MessageCircle className="w-8 h-8 text-blue-400" />
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">Magic Link Login</h1>
            <p className="text-gray-400">Sign in securely via Facebook Messenger</p>
          </div>

          {/* Steps */}
          <div className="space-y-4 mb-8">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-xl p-4 flex items-center gap-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center flex-shrink-0">
                    <span className="text-lg font-bold text-violet-400">{step.number}</span>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                    <p className="text-xs text-gray-400">{step.description}</p>
                  </div>
                  <Icon className="w-5 h-5 text-gray-500" />
                </motion.div>
              );
            })}
          </div>

          {/* Info Notice */}
          <div className="p-4 bg-blue-500/10 rounded-xl border border-blue-500/20 mb-6">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-blue-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm text-blue-300 font-medium mb-1">For Chatwoot Users</p>
                <p className="text-xs text-gray-400 leading-relaxed">
                  If your Messenger account is linked to Chatwoot, the magic link will automatically 
                  log you into your connected Neon Hub account. No password needed!
                </p>
              </div>
            </div>
          </div>

          {/* CTA Button */}
          <motion.a
            href="https://m.me/casinolightning"
            target="_blank"
            rel="noopener noreferrer"
            whileTap={{ scale: 0.98 }}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-lg flex items-center justify-center gap-2 hover:shadow-lg hover:shadow-blue-500/30 transition-all"
            data-testid="open-messenger-btn"
          >
            <MessageCircle className="w-5 h-5" />
            Open Messenger
            <ExternalLink className="w-4 h-4" />
          </motion.a>

          {/* Alternative Options */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-sm text-gray-500">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => navigate('/auth/login')}
              className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 font-medium transition-colors"
            >
              Sign in with Email
            </button>
            <button
              onClick={() => navigate('/auth/signup')}
              className="flex-1 py-3 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-400 font-medium transition-colors"
            >
              Create Account
            </button>
          </div>

          {/* Back Link */}
          <button
            onClick={() => navigate(-1)}
            className="w-full mt-6 text-center text-sm text-gray-500 hover:text-gray-300"
          >
            ← Back
          </button>
        </motion.div>
      </main>
    </div>
  );
}
