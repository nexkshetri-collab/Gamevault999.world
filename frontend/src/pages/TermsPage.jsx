import { motion } from 'framer-motion';
import { FileText, ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

export default function TermsPage() {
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
            <h1 className="text-lg font-bold">Terms & Conditions</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 lg:p-8"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-violet-500/20 flex items-center justify-center">
                <FileText className="w-6 h-6 text-violet-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold">Terms of Service</h2>
                <p className="text-sm text-gray-400">Last updated: January 2025</p>
              </div>
            </div>

            <div className="prose prose-invert prose-sm max-w-none space-y-6">
              <section>
                <h3 className="text-lg font-semibold text-white mb-2">1. Acceptance of Terms</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  By accessing and using Neon Hub, you accept and agree to be bound by the terms and provision of this agreement. 
                  If you do not agree to abide by the above, please do not use this service.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">2. Use License</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  Permission is granted to temporarily access the materials (information or software) on Neon Hub for personal, 
                  non-commercial transitory viewing only. This is the grant of a license, not a transfer of title.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">3. User Responsibilities</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  Users are responsible for maintaining the confidentiality of their account information and for all activities 
                  that occur under their account. You agree to notify us immediately of any unauthorized use of your account.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">4. Referral Program</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  Participation in the referral program is subject to additional terms. Commission rates and tier benefits may 
                  change at our discretion. Pending commissions are subject to a 7-day verification period before becoming available.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">5. Deposits and Withdrawals</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  All transactions are subject to verification. Withdrawal processing times may vary based on the payment method 
                  selected. We reserve the right to request additional verification for security purposes.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">6. Disclaimer</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  The materials on Neon Hub are provided on an 'as is' basis. Neon Hub makes no warranties, expressed or implied, 
                  and hereby disclaims and negates all other warranties including, without limitation, implied warranties or 
                  conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">7. Contact</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  For any questions regarding these terms, please contact us via WhatsApp at +1 662 705 2767 or through our 
                  Facebook page.
                </p>
              </section>
            </div>
          </motion.div>
        </main>
      </div>
    </PageTransition>
  );
}
