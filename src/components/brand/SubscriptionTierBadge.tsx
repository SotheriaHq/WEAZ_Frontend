import React from 'react';
import { AruIcon } from '@/components/icons/AruIcon';

export type SubscriptionTierIconName = 'creative-free' | 'aso-oke' | 'aru' | 'igwe';

export interface SubscriptionTierBadgeMeta {
  normalizedKey: string;
  iconName: SubscriptionTierIconName | null;
  tierLabel: string;
  chipLabel: string;
  chipClass: string;
}

const TIER_MAP: Record<string, SubscriptionTierBadgeMeta> = {
  FREE: {
    normalizedKey: 'CREATIVE_FREE',
    iconName: 'creative-free',
    tierLabel: 'ARU Creative Free',
    chipLabel: 'FREE TIER',
    chipClass:
      'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  },
  CREATIVE_FREE: {
    normalizedKey: 'CREATIVE_FREE',
    iconName: 'creative-free',
    tierLabel: 'ARU Creative Free',
    chipLabel: 'FREE TIER',
    chipClass:
      'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  },
  CREATIVE: {
    normalizedKey: 'CREATIVE_FREE',
    iconName: 'creative-free',
    tierLabel: 'ARU Creative Free',
    chipLabel: 'FREE TIER',
    chipClass:
      'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  },
  ASO_OKE: {
    normalizedKey: 'ASO_OKE',
    iconName: 'aso-oke',
    tierLabel: 'Aso-oke',
    chipLabel: 'ASO-OKE',
    chipClass:
      'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300',
  },
  ARU: {
    normalizedKey: 'ARU',
    iconName: 'aru',
    tierLabel: 'Aru',
    chipLabel: 'POPULAR',
    chipClass:
      'bg-purple-500/20 text-purple-700 dark:text-purple-300',
  },
  IGWE: {
    normalizedKey: 'IGWE',
    iconName: 'igwe',
    tierLabel: 'Igwe',
    chipLabel: 'COUTURE',
    chipClass:
      'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  },
  THREAD: {
    normalizedKey: 'THREAD',
    iconName: null,
    tierLabel: 'Thread',
    chipLabel: 'ESSENTIAL',
    chipClass:
      'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
};

/**
 * Resolves authoritative membership tier presentation.
 * Unknown/legacy/entry THREAD values fall back cleanly without inventing an icon
 * or implying brand verification.
 */
export function resolveSubscriptionTierBadge(tierKey?: string | null): SubscriptionTierBadgeMeta {
  const normalized = typeof tierKey === 'string'
    ? tierKey.trim().toUpperCase().replace(/[\s-]+/g, '_')
    : '';

  if (normalized && Object.prototype.hasOwnProperty.call(TIER_MAP, normalized)) {
    return TIER_MAP[normalized];
  }

  return {
    normalizedKey: normalized || 'UNKNOWN',
    iconName: null,
    tierLabel: normalized ? normalized.replace(/_/g, ' ') : 'Standard',
    chipLabel: normalized ? normalized.replace(/_/g, ' ') : 'STANDARD',
    chipClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  };
}

export interface SubscriptionTierBadgeProps {
  tierKey?: string | null;
  size?: number;
  variant?: 'pill' | 'icon' | 'inline';
  labelOverride?: string;
  showLabel?: boolean;
  active?: boolean;
  className?: string;
}

export const SubscriptionTierBadge: React.FC<SubscriptionTierBadgeProps> = ({
  tierKey,
  size = 18,
  variant = 'pill',
  labelOverride,
  showLabel = true,
  active = true,
  className = '',
}) => {
  const meta = resolveSubscriptionTierBadge(tierKey);
  const label = labelOverride ?? (variant === 'pill' ? meta.chipLabel : meta.tierLabel);

  if (variant === 'icon') {
    if (!meta.iconName) return null;
    return (
      <span
        role="img"
        aria-label={`${meta.tierLabel} tier`}
        title={`${meta.tierLabel} tier`}
        data-tier-key={meta.normalizedKey}
        className={`inline-flex flex-shrink-0 items-center justify-center ${className}`.trim()}
      >
        <AruIcon name={meta.iconName} size={size} active={active} />
      </span>
    );
  }

  if (variant === 'inline') {
    return (
      <span
        data-tier-key={meta.normalizedKey}
        className={`inline-flex flex-wrap items-center gap-1.5 ${className}`.trim()}
      >
        {meta.iconName ? <AruIcon name={meta.iconName} size={size} active={active} /> : null}
        {showLabel ? <span>{label}</span> : null}
      </span>
    );
  }

  return (
    <span
      data-tier-key={meta.normalizedKey}
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-snug ${meta.chipClass} ${className}`.trim()}
    >
      {meta.iconName ? <AruIcon name={meta.iconName} size={Math.max(14, size)} active={active} /> : null}
      {showLabel ? <span>{label}</span> : null}
    </span>
  );
};

export default SubscriptionTierBadge;
