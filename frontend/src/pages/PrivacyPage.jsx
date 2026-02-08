import { motion } from 'framer-motion';
import { Shield, ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageTransition } from '@/components/layout/Navigation';

export default function PrivacyPage() {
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
            <h1 className="text-lg font-bold">Privacy Policy</h1>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 lg:p-8"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                <Shield className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold">Privacy Policy</h2>
                <p className="text-sm text-gray-400">Last updated: January 2025</p>
              </div>
            </div>

            <div className="prose prose-invert prose-sm max-w-none space-y-6">
              <section>
                <h3 className="text-lg font-semibold text-white mb-2">1. Information We Collect</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  We collect information you provide directly to us, such as when you create an account, make a transaction, 
                  or contact us for support. This may include your name, email address, phone number, and payment information.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">2. How We Use Your Information</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  We use the information we collect to provide, maintain, and improve our services, process transactions, 
                  send you technical notices and support messages, and respond to your comments and questions.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">3. Information Sharing</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  We do not share your personal information with third parties except as described in this policy. 
                  We may share information with vendors, consultants, and other service providers who need access to 
                  such information to carry out work on our behalf.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">4. Data Security</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  We take reasonable measures to help protect information about you from loss, theft, misuse, unauthorized 
                  access, disclosure, alteration, and destruction. All sensitive data is encrypted using industry-standard protocols.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">5. Cookies and Tracking</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  We use cookies and similar tracking technologies to track activity on our service and hold certain information. 
                  You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">6. Your Rights</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  You have the right to access, update, or delete your personal information at any time. 
                  Contact us if you wish to exercise any of these rights.
                </p>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-white mb-2">7. Contact Us</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  If you have any questions about this Privacy Policy, please contact us via WhatsApp at +1 662 705 2767 
                  or through our Facebook page.
                </p>
              </section>
            </div>
          </motion.div>
        </main>
      </div>
    </PageTransition>
  );
}
