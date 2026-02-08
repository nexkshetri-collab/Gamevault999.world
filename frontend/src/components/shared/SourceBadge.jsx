/**
 * SourceBadge Component
 * 
 * Displays the source/origin of orders, transactions, and payment requests.
 * Used in admin panels to distinguish between app, chatwoot, and external sources.
 */
import React from 'react';
import { Globe, MessageCircle, Smartphone, ExternalLink } from 'lucide-react';

const SOURCE_CONFIGS = {
  app: {
    label: 'App',
    color: 'emerald',
    Icon: Smartphone,
    description: 'From mobile/web app'
  },
  chatwoot: {
    label: 'Chatwoot',
    color: 'violet',
    Icon: MessageCircle,
    description: 'From Chatwoot chat'
  },
  external: {
    label: 'External',
    color: 'amber',
    Icon: ExternalLink,
    description: 'From external site'
  },
  webhook: {
    label: 'Webhook',
    color: 'blue',
    Icon: Globe,
    description: 'Via webhook API'
  }
};

const COLOR_CLASSES = {
  emerald: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  violet: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
  amber: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  blue: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  gray: 'bg-gray-500/20 text-gray-400 border-gray-500/30'
};

export function SourceBadge({ source, size = 'sm', showIcon = true, className = '' }) {
  if (!source) return null;
  
  // Parse source - handle "external:<site>" format
  let sourceKey = source.toLowerCase();
  let siteName = null;
  
  if (sourceKey.startsWith('external:')) {
    siteName = sourceKey.replace('external:', '');
    sourceKey = 'external';
  }
  
  const config = SOURCE_CONFIGS[sourceKey] || {
    label: source,
    color: 'gray',
    Icon: Globe,
    description: 'Unknown source'
  };
  
  const { label, color, Icon } = config;
  const colorClass = COLOR_CLASSES[color] || COLOR_CLASSES.gray;
  
  const sizeClasses = {
    xs: 'text-[10px] px-1.5 py-0.5',
    sm: 'text-xs px-2 py-0.5',
    md: 'text-sm px-2.5 py-1'
  };
  
  return (
    <span 
      className={`inline-flex items-center gap-1 rounded-full border font-medium ${colorClass} ${sizeClasses[size]} ${className}`}
      title={siteName ? `External: ${siteName}` : config.description}
      data-testid={`source-badge-${sourceKey}`}
    >
      {showIcon && <Icon className={size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} />}
      <span>{siteName || label}</span>
    </span>
  );
}

export function WalletlessBadge({ isWalletless, size = 'sm', className = '' }) {
  if (!isWalletless) return null;
  
  const sizeClasses = {
    xs: 'text-[10px] px-1.5 py-0.5',
    sm: 'text-xs px-2 py-0.5',
    md: 'text-sm px-2.5 py-1'
  };
  
  return (
    <span 
      className={`inline-flex items-center gap-1 rounded-full border font-medium bg-cyan-500/20 text-cyan-400 border-cyan-500/30 ${sizeClasses[size]} ${className}`}
      title="Walletless order - wallet not affected"
      data-testid="walletless-badge"
    >
      <Globe className={size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      <span>Walletless</span>
    </span>
  );
}

export default SourceBadge;
