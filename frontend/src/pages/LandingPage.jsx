import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Gamepad2, Users, DollarSign, ArrowRight, Play, Star, ChevronDown, ChevronLeft, ChevronRight, Trophy, Zap, Shield, Gift, Phone, MessageCircle, Facebook } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// Games data from Daltons Club
const gamesData = [
  { id: 'ultra-panda', name: 'Ultra Panda', logo: 'https://daltonsclub.com/wp-content/uploads/2023/04/ultrapanda-removebg-preview.png', link: 'https://www.ultrapanda.mobi/', hot: true },
  { id: 'milky-way', name: 'Milky Way', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/ic_launcher-web.png', link: 'https://milkywayapp.xyz/', hot: true },
  { id: 'juwa', name: 'Juwa', logo: 'https://daltonsclub.com/wp-content/uploads/2026/01/image-removebg-preview-2.png', link: 'https://m.juwa2.com/' },
  { id: 'juwa777', name: 'Juwa 777', logo: 'https://daltonsclub.com/wp-content/uploads/2023/01/Group-31-1024x1024.png', link: 'https://dl.juwa777.com/' },
  { id: 'game-vault', name: 'Game Vault', logo: 'https://daltonsclub.com/wp-content/uploads/2023/04/gamebvault-removebg-preview.png', link: 'https://download.gamevault999.com/', hot: true },
  { id: 'fire-kirin', name: 'Fire Kirin', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/fire-k-logo.png', link: 'http://start.firekirin.xyz:8580/' },
  { id: 'vblink', name: 'VBlink', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/vblink.webp', link: 'https://www.vblink777.club/' },
  { id: 'orion-stars', name: 'Orion Stars', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/ic_launcher-web-copy.png', link: 'http://start.orionstars.vip:8580/', hot: true },
  { id: 'panda-master', name: 'Panda Master', logo: 'https://daltonsclub.com/wp-content/uploads/2023/07/cropped-Panda-Master-Logo-2.png', link: 'https://pandamaster.vip:8888/index.html' },
  { id: 'cash-machine', name: 'Cash Machine', logo: 'https://daltonsclub.com/wp-content/uploads/2023/03/logo-1.png', link: 'http://www.cashmachine777.com/' },
  { id: 'gameroom', name: 'Gameroom 777', logo: 'https://daltonsclub.com/wp-content/uploads/2023/03/logo-1-1.png', link: 'https://www.gameroom777.com/' },
  { id: 'winstar', name: 'Winstar', logo: 'https://daltonsclub.com/wp-content/uploads/2023/04/logo.png', link: 'http://server.winstar99999.com:8009/' },
  { id: 'mafia', name: 'Mafia 777', logo: 'https://daltonsclub.com/wp-content/uploads/2023/02/mafia.png', link: 'http://www.mafia77777.com/' },
  { id: 'yolo', name: 'Yolo 777', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/h3rqod-removebg-preview-1.png', link: 'https://yolo777.game/' },
  { id: 'big-bang', name: 'Big Bang Casino', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/logo-3.png', link: 'http://www.bigbangcasino.vegas/' },
  { id: 'noble', name: 'Noble 777', logo: 'https://daltonsclub.com/wp-content/uploads/2024/04/logo-4.png', link: 'http://www.noble777.com/' },
  { id: 'spincity', name: 'Spin City', logo: 'https://daltonsclub.com/wp-content/uploads/2024/11/spincity-logo.jpg', link: 'https://play.spincity777.vip/' },
  { id: 'vegas-sweeps', name: 'Vegas Sweeps', logo: 'https://daltonsclub.com/wp-content/uploads/2023/07/image-removebg-preview-1.png', link: 'https://m.lasvegassweeps.com/' },
];

// Promo slides for carousel
const promoSlides = [
  {
    id: 1,
    title: 'Welcome Bonus',
    subtitle: 'Get 200% on your first deposit!',
    gradient: 'from-violet-600 to-purple-800',
    image: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=1200&h=500&fit=crop',
  },
  {
    id: 2,
    title: 'Refer & Earn Forever',
    subtitle: 'Up to 50% lifetime commissions',
    gradient: 'from-emerald-600 to-cyan-800',
    image: 'https://images.unsplash.com/photo-1553481187-be93c21490a9?w=1200&h=500&fit=crop',
  },
  {
    id: 3,
    title: 'VIP Rewards',
    subtitle: 'Exclusive bonuses for top players',
    gradient: 'from-amber-600 to-orange-800',
    image: 'https://images.unsplash.com/photo-1518893063132-36e46dbe2428?w=1200&h=500&fit=crop',
  },
  {
    id: 4,
    title: '24/7 Support',
    subtitle: 'We are always here to help',
    gradient: 'from-blue-600 to-indigo-800',
    image: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=1200&h=500&fit=crop',
  },
];

// Stats data
const stats = [
  { value: '115K+', label: 'Active Players' },
  { value: '$13,692', label: 'Avg Monthly Earnings' },
  { value: '18+', label: 'Premium Games' },
  { value: '24/7', label: 'Support' },
];

// Features data
const features = [
  { icon: DollarSign, title: 'Lifetime Commissions', desc: 'Earn forever from your referrals' },
  { icon: Zap, title: 'Instant Payouts', desc: 'Get paid within 24 hours' },
  { icon: Shield, title: 'Secure Platform', desc: 'Bank-level encryption' },
  { icon: Gift, title: 'Bonus Rewards', desc: 'Extra bonuses every week' },
];

// Contact info
const contactInfo = {
  phone: '+1 832 390 0660',
  whatsapp: '+1 662 705 2767',
  whatsappLink: 'https://wa.me/16627052767',
  facebook: 'https://www.facebook.com/profile.php?id=61585726593782',
};

// Hero Carousel Component
function HeroCarousel() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % promoSlides.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + promoSlides.length) % promoSlides.length);
  }, []);

  // Auto-advance slides
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(nextSlide, 5000);
    return () => clearInterval(timer);
  }, [isPaused, nextSlide]);

  return (
    <div 
      className="relative w-full aspect-[21/9] md:aspect-[3/1] rounded-2xl overflow-hidden"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      data-testid="hero-carousel"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSlide}
          initial={{ opacity: 0, x: 100 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -100 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0"
        >
          <div className={`absolute inset-0 bg-gradient-to-r ${promoSlides[currentSlide].gradient}`} />
          <img
            src={promoSlides[currentSlide].image}
            alt={promoSlides[currentSlide].title}
            className="absolute inset-0 w-full h-full object-cover mix-blend-overlay opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-end p-6 md:p-10">
            <h2 className="text-2xl md:text-4xl font-bold text-white mb-2">{promoSlides[currentSlide].title}</h2>
            <p className="text-sm md:text-lg text-gray-200">{promoSlides[currentSlide].subtitle}</p>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Navigation Arrows */}
      <button
        onClick={prevSlide}
        className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white transition-colors z-10"
        data-testid="carousel-prev"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>
      <button
        onClick={nextSlide}
        className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white transition-colors z-10"
        data-testid="carousel-next"
      >
        <ChevronRight className="w-6 h-6" />
      </button>

      {/* Dots Indicator */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10">
        {promoSlides.map((_, index) => (
          <button
            key={index}
            onClick={() => setCurrentSlide(index)}
            className={`w-2 h-2 rounded-full transition-all ${
              index === currentSlide ? 'w-6 bg-white' : 'bg-white/50 hover:bg-white/70'
            }`}
            data-testid={`carousel-dot-${index}`}
          />
        ))}
      </div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white overflow-x-hidden">
      {/* Header */}
      <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? 'glass border-b border-white/5' : ''}`}>
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold">Neon Hub</span>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate('/')}
              className="text-sm text-gray-400 hover:text-white transition-colors hidden sm:block"
            >
              Login
            </button>
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-violet-500/30 transition-shadow"
              data-testid="get-started-btn"
            >
              Get Started
            </motion.button>
          </div>
        </div>
      </header>

      {/* Hero Section with Carousel */}
      <section className="pt-20 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          {/* Trust Badge */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="flex justify-center mb-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass border border-violet-500/30">
              <Star className="w-4 h-4 text-violet-400" />
              <span className="text-sm text-gray-300">Trusted by 115K+ Players</span>
            </div>
          </motion.div>

          {/* Main Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-4xl sm:text-5xl md:text-6xl font-bold mb-6 text-center"
          >
            Play. Refer.{' '}
            <span className="gradient-primary-text">Earn Forever</span>
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-lg text-gray-400 mb-8 max-w-2xl mx-auto text-center"
          >
            Join the #1 gaming platform where referrers earn up to{' '}
            <span className="text-emerald-400 font-semibold">$13,692/month</span>{' '}
            in lifetime commissions.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="flex flex-col sm:flex-row gap-4 justify-center mb-10"
          >
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/referrals')}
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white font-bold text-lg flex items-center justify-center gap-2 hover:shadow-xl hover:shadow-violet-500/30 transition-all glow-purple"
              data-testid="refer-earn-btn"
            >
              <DollarSign className="w-5 h-5" />
              Refer & Earn Lifetime
              <ArrowRight className="w-5 h-5" />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/games')}
              className="px-8 py-4 rounded-xl glass border border-white/20 text-white font-bold text-lg flex items-center justify-center gap-2 hover:bg-white/5 transition-colors"
              data-testid="start-playing-btn"
            >
              <Play className="w-5 h-5" />
              Start Playing
            </motion.button>
          </motion.div>

          {/* Hero Carousel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
          >
            <HeroCarousel />
          </motion.div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-12 px-4 border-y border-white/5 bg-gradient-to-r from-violet-500/5 via-transparent to-purple-500/5">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="text-center"
              >
                <p className="text-3xl md:text-4xl font-bold gradient-primary-text mb-1">{stat.value}</p>
                <p className="text-sm text-gray-400">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Active Referrers Section */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex items-center justify-center gap-3 mb-4"
          >
            <div className="flex -space-x-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500/50 to-cyan-500/50 border-2 border-[#0a0a0f] flex items-center justify-center"
                >
                  <Users className="w-4 h-4 text-white/80" />
                </div>
              ))}
            </div>
            <span className="text-violet-400 font-semibold">+8K</span>
          </motion.div>
          <motion.h3
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-xl font-bold mb-2"
          >
            Active Referrers
          </motion.h3>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="text-gray-400"
          >
            earning up to <span className="text-emerald-400 font-semibold">$13,692</span> each month
          </motion.p>
        </div>
      </section>

      {/* Games Section */}
      <section className="py-16 px-4 bg-gradient-to-b from-transparent via-violet-500/5 to-transparent">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Premium <span className="gradient-primary-text">Games</span>
            </h2>
            <p className="text-gray-400 max-w-2xl mx-auto">
              Click any game to download and start playing. All games are available 24/7.
            </p>
          </motion.div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-4 md:gap-6">
            {gamesData.map((game, index) => (
              <motion.a
                key={game.id}
                href={game.link}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.03 }}
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                className="relative group"
                data-testid={`game-${game.id}`}
              >
                <div className="aspect-square rounded-2xl overflow-hidden glass border border-white/10 group-hover:border-violet-500/50 group-hover:glow-purple transition-all p-2">
                  <img
                    src={game.logo}
                    alt={game.name}
                    className="w-full h-full object-contain"
                    loading="lazy"
                  />
                </div>
                {game.hot && (
                  <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
                    HOT
                  </span>
                )}
                <p className="text-xs text-center text-gray-400 mt-2 group-hover:text-white transition-colors truncate">
                  {game.name}
                </p>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Why Choose <span className="gradient-primary-text">Neon Hub</span>?
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  className="glass-card rounded-2xl p-6 text-center hover:scale-[1.02] transition-transform"
                >
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-500/20 flex items-center justify-center mx-auto mb-4">
                    <Icon className="w-7 h-7 text-violet-400" />
                  </div>
                  <h3 className="text-lg font-bold mb-2">{feature.title}</h3>
                  <p className="text-sm text-gray-400">{feature.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 px-4">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="glass-card rounded-3xl p-8 md:p-12 text-center glow-purple"
          >
            <Trophy className="w-16 h-16 text-violet-400 mx-auto mb-6" />
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Ready to Start <span className="gradient-primary-text">Earning</span>?
            </h2>
            <p className="text-gray-400 mb-8 max-w-xl mx-auto">
              Join thousands of players who are already earning lifetime commissions. 
              Start your journey today!
            </p>
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/')}
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white font-bold text-lg hover:shadow-xl hover:shadow-violet-500/30 transition-all"
            >
              Get Started Now
            </motion.button>
          </motion.div>
        </div>
      </section>

      {/* Contact Section / Footer */}
      <footer className="py-12 px-4 border-t border-white/5 bg-gradient-to-t from-violet-500/5 to-transparent">
        <div className="max-w-6xl mx-auto">
          {/* Contact Cards */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12"
          >
            {/* Phone */}
            <a
              href={`tel:${contactInfo.phone.replace(/\s/g, '')}`}
              className="glass-card rounded-2xl p-6 flex items-center gap-4 hover:scale-[1.02] transition-transform"
              data-testid="contact-phone"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500/20 to-green-500/20 flex items-center justify-center">
                <Phone className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-1">Call Us</p>
                <p className="text-lg font-semibold text-white">{contactInfo.phone}</p>
              </div>
            </a>

            {/* WhatsApp */}
            <a
              href={contactInfo.whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-card rounded-2xl p-6 flex items-center gap-4 hover:scale-[1.02] transition-transform"
              data-testid="contact-whatsapp"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500/20 to-emerald-500/20 flex items-center justify-center">
                <MessageCircle className="w-6 h-6 text-green-400" />
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-1">WhatsApp</p>
                <p className="text-lg font-semibold text-white">{contactInfo.whatsapp}</p>
              </div>
            </a>

            {/* Facebook */}
            <a
              href={contactInfo.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-card rounded-2xl p-6 flex items-center gap-4 hover:scale-[1.02] transition-transform"
              data-testid="contact-facebook"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 flex items-center justify-center">
                <Facebook className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-1">Facebook</p>
                <p className="text-lg font-semibold text-white">Neon Hub</p>
              </div>
            </a>
          </motion.div>

          {/* Bottom Footer */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-8 border-t border-white/5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
                <Gamepad2 className="w-4 h-4 text-white" />
              </div>
              <span className="text-lg font-bold">Neon Hub</span>
            </div>
            <div className="flex items-center gap-6 text-sm text-gray-400">
              <button onClick={() => navigate('/terms')} className="hover:text-white transition-colors">Terms & Conditions</button>
              <button onClick={() => navigate('/privacy')} className="hover:text-white transition-colors">Privacy Policy</button>
            </div>
            <p className="text-sm text-gray-500">
              © 2025 Neon Hub. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
