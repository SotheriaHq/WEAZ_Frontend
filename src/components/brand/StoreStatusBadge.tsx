import React from 'react';
import { AruIcon } from '@/components/icons/AruIcon';
import { MIN_LEGIBLE_SEAL_SIZE } from './VerifiedBrandBadge';

export type StoreAvailabilityState = 'OPEN' | 'CLOSED' | 'LIMITED' | 'UNKNOWN';
export type StoreStatusInput =
  | 'OPEN'
  | 'CLOSED'
  | 'LIMITED'
  | 'PENDING_VERIFICATION'
  | 'UNAVAILABLE'
  | 'CUSTOM_ONLY'
  | string
  | null
  | undefined;

export interface StoreStatusDescriptor {
  state: Exclude<StoreAvailabilityState, 'UNKNOWN'>;
  iconName: 'store-open' | 'store-closed' | 'store-limited';
  label: string;
  fullLabel: string;
  title: string;
  pillClass: string;
}

export const STORE_STATUS_DESCRIPTORS: Record<
  Exclude<StoreAvailabilityState, 'UNKNOWN'>,
  StoreStatusDescriptor
> = {
  OPEN: {
    state: 'OPEN',
    iconName: 'store-open',
    label: 'Open',
    fullLabel: 'Store open',
    title: 'Store open — this brand is taking orders',
    pillClass:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  CLOSED: {
    state: 'CLOSED',
    iconName: 'store-closed',
    label: 'Closed',
    fullLabel: 'Store closed',
    title: 'Store closed — not taking orders right now',
    pillClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
  },
  LIMITED: {
    state: 'LIMITED',
    iconName: 'store-limited',
    label: 'Limited',
    fullLabel: 'Store limited',
    title: 'Store limited — custom-only or awaiting verification',
    pillClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  },
};

export function resolveStoreAvailabilityState({
  storeStatus,
  isStoreOpen,
}: {
  storeStatus?: StoreStatusInput;
  isStoreOpen?: boolean | null;
}): StoreAvailabilityState {
  const normalized = typeof storeStatus === 'string' ? storeStatus.trim().toUpperCase() : '';

  if (normalized === 'OPEN' || normalized === 'ACTIVE') return 'OPEN';
  if (normalized === 'CLOSED') return 'CLOSED';
  if (
    normalized === 'LIMITED' ||
    normalized === 'PENDING_VERIFICATION' ||
    normalized === 'UNAVAILABLE' ||
    normalized === 'CUSTOM_ONLY'
  ) {
    return 'LIMITED';
  }

  if (typeof isStoreOpen === 'boolean') {
    return isStoreOpen ? 'OPEN' : 'CLOSED';
  }

  return 'UNKNOWN';
}

export interface StoreStatusBadgeProps {
  storeStatus?: StoreStatusInput;
  isStoreOpen?: boolean | null;
  size?: number;
  showLabel?: boolean;
  fullText?: boolean;
  active?: boolean;
  neutralWhenInactive?: boolean;
  className?: string;
}

export const StoreStatusBadge: React.FC<StoreStatusBadgeProps> = ({
  storeStatus,
  isStoreOpen,
  size = 23,
  showLabel = false,
  fullText = false,
  active = true,
  neutralWhenInactive = false,
  className = '',
}) => {
  const state = resolveStoreAvailabilityState({ storeStatus, isStoreOpen });
  if (state === 'UNKNOWN') return null;

  const meta = STORE_STATUS_DESCRIPTORS[state];
  const text = fullText ? meta.fullLabel : meta.label;

  if (!showLabel) {
    const renderedSize = Math.max(MIN_LEGIBLE_SEAL_SIZE, size);
    return (
      <span
        role="img"
        title={meta.title}
        aria-label={meta.fullLabel}
        data-store-status={state}
        className={`inline-flex flex-shrink-0 items-center justify-center align-middle ${className}`.trim()}
      >
        <AruIcon name={meta.iconName} size={renderedSize} active={active} monochrome={neutralWhenInactive && !active} />
      </span>
    );
  }

  const chipIconSize = Math.max(14, size);
  return (
    <span
      title={meta.title}
      aria-label={meta.fullLabel}
      data-store-status={state}
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-snug ${meta.pillClass} ${className}`.trim()}
    >
      <AruIcon name={meta.iconName} size={chipIconSize} active={active} monochrome={neutralWhenInactive && !active} />
      <span>{text}</span>
    </span>
  );
};

export default StoreStatusBadge;

export function StoreAvailabilityTabLabel({ storeStatus, isStoreOpen }: Pick<StoreStatusBadgeProps, 'storeStatus' | 'isStoreOpen'>) {
  const state = resolveStoreAvailabilityState({ storeStatus, isStoreOpen });
  if (state === 'UNKNOWN') return <>Store</>;
  const label = STORE_STATUS_DESCRIPTORS[state].fullLabel;
  const color = state === 'OPEN' ? 'bg-emerald-600 dark:bg-emerald-400' : state === 'LIMITED' ? 'bg-amber-600 dark:bg-amber-400' : 'bg-gray-500 dark:bg-gray-400';
  return (
    <span className="inline-flex items-center gap-1.5">
      Store
      <span aria-hidden="true" data-store-availability={state} title={label} className={`size-2 shrink-0 rounded-full ${color}`} />
      <span className="sr-only"> ({label})</span>
    </span>
  );
}
