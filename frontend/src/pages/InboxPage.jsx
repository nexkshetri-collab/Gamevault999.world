import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, CheckCircle, AlertCircle, Info, AlertTriangle, Check, ChevronLeft } from 'lucide-react';
import { TopHeader, PageTransition } from '@/components/layout/Navigation';
import { useApp } from '@/context/AppContext';
import { EmptyState } from '@/components/shared/UXComponents';
import { useNavigate } from 'react-router-dom';

// Notification Icon by type
const notificationIcons = {
  success: { icon: CheckCircle, color: 'text-emerald-400', bg: 'from-emerald-500/20 to-green-500/20', glow: 'bg-emerald-500' },
  error: { icon: AlertCircle, color: 'text-red-400', bg: 'from-red-500/20 to-rose-500/20', glow: 'bg-red-500' },
  warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'from-amber-500/20 to-orange-500/20', glow: 'bg-amber-500' },
  info: { icon: Info, color: 'text-violet-400', bg: 'from-violet-500/20 to-purple-500/20', glow: 'bg-violet-500' },
};

// Notification Row
function NotificationRow({ notification, onMarkRead }) {
  const config = notificationIcons[notification.type] || notificationIcons.info;
  const Icon = config.icon;
  const timeAgo = getTimeAgo(notification.createdAt);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      onClick={() => !notification.read && onMarkRead(notification.id)}
      className={`glass-card rounded-xl p-4 flex items-start gap-3 cursor-pointer transition-all ${
        notification.read ? 'opacity-60' : 'hover:bg-white/5'
      }`}
      data-testid={`notification-${notification.id}`}
    >
      {/* Icon */}
      <div className={`relative w-10 h-10 rounded-xl bg-gradient-to-br ${config.bg} flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-5 h-5 ${config.color}`} />
        {!notification.read && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${config.glow} ring-2 ring-[#0a0a0f]`}
          />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h4 className={`text-sm font-semibold ${notification.read ? 'text-gray-400' : 'text-white'}`}>
            {notification.title}
          </h4>
          <span className="text-xs text-gray-500 flex-shrink-0">{timeAgo}</span>
        </div>
        <p className={`text-xs ${notification.read ? 'text-gray-500' : 'text-gray-400'} line-clamp-2`}>
          {notification.message}
        </p>
      </div>
    </motion.div>
  );
}

// Time ago helper
function getTimeAgo(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString();
}

// Inbox Page Component
export default function InboxPage() {
  const navigate = useNavigate();
  const { notifications, markAsRead, markAllAsRead, unreadCount } = useApp();

  return (
    <PageTransition>
      <TopHeader 
        title="Inbox" 
        showInbox={false}
        rightAction={
          unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-500/20 text-violet-400 text-xs font-medium hover:bg-violet-500/30 transition-colors"
              data-testid="mark-all-read-btn"
            >
              <Check className="w-3 h-3" />
              Mark all read
            </button>
          )
        }
      />
      
      <main className="max-w-4xl mx-auto px-4 py-4 safe-bottom" data-testid="inbox-page">
        {notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="You'll see important updates and messages here"
          />
        ) : (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {notifications.map((notification, index) => (
                <motion.div
                  key={notification.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                >
                  <NotificationRow
                    notification={notification}
                    onMarkRead={markAsRead}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>
    </PageTransition>
  );
}
