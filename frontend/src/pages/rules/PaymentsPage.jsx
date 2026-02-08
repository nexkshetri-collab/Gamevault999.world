import { motion } from 'framer-motion';
import { ChevronLeft, Wallet, CreditCard, Bitcoin, Clock, CheckCircle, AlertTriangle, Info, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

const paymentMethods = [
  { name: 'CashApp', type: 'E-Wallet', deposit: true, withdraw: true, time: 'Instant', fee: 'Free' },
  { name: 'PayPal', type: 'E-Wallet', deposit: true, withdraw: true, time: 'Instant', fee: 'Free' },
  { name: 'Venmo', type: 'E-Wallet', deposit: true, withdraw: true, time: 'Instant', fee: 'Free' },
  { name: 'Zelle', type: 'Bank', deposit: true, withdraw: true, time: '5-30 min', fee: 'Free' },
  { name: 'Bitcoin (BTC)', type: 'Crypto', deposit: true, withdraw: true, time: '10-30 min', fee: 'Network fee' },
  { name: 'USDT (TRC20)', type: 'Crypto', deposit: true, withdraw: true, time: '5-15 min', fee: 'Network fee' },
  { name: 'Visa/Mastercard', type: 'Card', deposit: false, withdraw: true, time: '1-3 days', fee: 'Free' },
];

const depositSteps = [
  'Go to Wallet → Deposit tab',
  'Select your preferred payment method',
  'Enter the amount you want to deposit',
  'Follow the payment instructions (QR code or account details)',
  'Upload proof of payment (screenshot or receipt)',
  'Submit and wait for verification (usually 5-15 minutes)',
];

const withdrawSteps = [
  'Go to Wallet → Withdraw tab',
  'Select your preferred payout method',
  'Enter your payout details (e.g., $cashtag, email, wallet address)',
  'Enter the amount you want to withdraw',
  'Upload proof if required',
  'Submit and wait for processing (5-30 minutes average)',
];

export default function PaymentsPage() {
  const navigate = useNavigate();

  return (
    <PageTransition>
      <div className="min-h-screen bg-[#0a0a0f] text-white">
        {/* Header */}
        <header className="sticky top-0 z-30 glass border-b border-white/5">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold">Withdrawals & Payments</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-12"
          >
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 flex items-center justify-center mx-auto mb-4">
              <Wallet className="w-8 h-8 text-emerald-400" />
            </div>
            <h2 className="text-3xl font-bold mb-2">Payments Guide</h2>
            <p className="text-gray-400 max-w-md mx-auto">
              Fast, secure deposits and withdrawals with multiple payment options
            </p>
          </motion.div>

          {/* Payment Methods Table */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card rounded-2xl p-6 mb-8 overflow-x-auto"
          >
            <h3 className="text-lg font-bold mb-4">Supported Payment Methods</h3>
            <table className="w-full min-w-[500px]">
              <thead>
                <tr className="text-left text-xs text-gray-400 border-b border-white/10">
                  <th className="pb-3">Method</th>
                  <th className="pb-3">Type</th>
                  <th className="pb-3 text-center">Deposit</th>
                  <th className="pb-3 text-center">Withdraw</th>
                  <th className="pb-3">Time</th>
                  <th className="pb-3">Fee</th>
                </tr>
              </thead>
              <tbody>
                {paymentMethods.map((method, index) => (
                  <tr key={method.name} className="text-sm border-b border-white/5 last:border-0">
                    <td className="py-3 font-medium text-white">{method.name}</td>
                    <td className="py-3 text-gray-400">{method.type}</td>
                    <td className="py-3 text-center">
                      {method.deposit ? (
                        <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="py-3 text-center">
                      {method.withdraw ? (
                        <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="py-3 text-gray-400">{method.time}</td>
                    <td className="py-3 text-gray-400">{method.fee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>

          {/* How To Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            {/* Deposit */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="glass-card rounded-2xl p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-green-500/20 flex items-center justify-center">
                  <ArrowDownLeft className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold">How to Deposit</h3>
              </div>
              <ol className="space-y-2">
                {depositSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 text-xs">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </motion.div>

            {/* Withdraw */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="glass-card rounded-2xl p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
                  <ArrowUpRight className="w-5 h-5 text-amber-400" />
                </div>
                <h3 className="text-lg font-bold">How to Withdraw</h3>
              </div>
              <ol className="space-y-2">
                {withdrawSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                    <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center flex-shrink-0 text-xs">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </motion.div>
          </div>

          {/* Processing Times */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20 mb-8"
          >
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-violet-400 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="font-semibold text-violet-400 mb-2">Processing Times</h4>
                <ul className="space-y-1 text-sm text-gray-400">
                  <li>• <strong>Deposits:</strong> Usually verified within 5-15 minutes</li>
                  <li>• <strong>Withdrawals:</strong> Average processing time is 5-30 minutes</li>
                  <li>• <strong>Bank/Card:</strong> May take 1-3 business days</li>
                  <li>• <strong>Peak hours:</strong> Processing may take slightly longer</li>
                </ul>
              </div>
            </div>
          </motion.div>

          {/* Important Notes */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-8"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="font-semibold text-amber-400 mb-2">Important Notes</h4>
                <ul className="space-y-1 text-sm text-gray-400">
                  <li>• Always double-check payment details before submitting</li>
                  <li>• Proof of payment is required for all deposits</li>
                  <li>• Minimum withdrawal amount: $25</li>
                  <li>• Maximum withdrawal per day: $10,000 (higher limits for VIP)</li>
                  <li>• Contact support if your transaction is delayed beyond expected time</li>
                </ul>
              </div>
            </div>
          </motion.div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="text-center"
          >
            <Link
              to="/wallet"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl gradient-primary text-white font-bold"
            >
              Go to Wallet
            </Link>
          </motion.div>

          {/* Related Links */}
          <div className="mt-12 pt-8 border-t border-white/10">
            <h4 className="text-sm font-semibold text-gray-400 mb-4">Related Pages</h4>
            <div className="flex flex-wrap gap-2">
              <Link to="/rules/bonuses" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Bonuses</Link>
              <Link to="/rules/how-it-works" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">How It Works</Link>
              <Link to="/profile" className="px-3 py-1.5 rounded-lg bg-white/5 text-sm text-gray-300 hover:bg-white/10">Support</Link>
            </div>
          </div>
        </main>
      </div>
    </PageTransition>
  );
}
