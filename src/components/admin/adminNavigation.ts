
export interface AdminAccessCheck {
  hasPermission: (code: string) => boolean;
  isSuperAdmin: boolean;
}

export interface AdminRouteAccess {
  prefix: string;
  permissions?: string[];
  superAdminOnly?: boolean;
}

export const ADMIN_ROUTE_ACCESS: AdminRouteAccess[] = [
  { prefix: '/admin/needs-attention', permissions: ['DASHBOARD_READ'] },
  { prefix: '/admin/security/mfa-recovery', permissions: ['USERS_MFA_RECOVER'] },
  { prefix: '/admin/custom-orders', permissions: ['MODERATION_READ'] },
  {
    prefix: '/admin/users',
    permissions: ['USERS_READ', 'BRANDS_READ', 'BRANDS_VERIFY'],
  },
  {
    prefix: '/admin/brands',
    permissions: ['USERS_READ', 'BRANDS_READ', 'BRANDS_VERIFY'],
  },
  {
    prefix: '/admin/verification/visits',
    permissions: [
      'VERIFICATION_PHYSICAL_READ',
      'VERIFICATION_PHYSICAL_CLAIM',
      'VERIFICATION_PHYSICAL_DECIDE',
    ],
  },
  {
    prefix: '/admin/verification',
    permissions: ['USERS_READ', 'BRANDS_READ', 'BRANDS_VERIFY'],
  },
  {
    prefix: '/admin/content',
    permissions: ['PRODUCTS_READ', 'COLLECTIONS_READ', 'CONTENT_REVIEW_READ'],
  },
  { prefix: '/admin/taxonomy', permissions: ['TAXONOMY_READ'] },
  { prefix: '/admin/tags', permissions: ['TAGS_READ'] },
  { prefix: '/admin/orders', permissions: ['PAYOUTS_READ'] },
  { prefix: '/admin/finance', permissions: ['PAYOUTS_READ'] },
  { prefix: '/admin/payouts', permissions: ['PAYOUTS_READ'] },
  { prefix: '/admin/disputes', permissions: ['DISPUTES_READ'] },
  { prefix: '/admin/messaging', permissions: ['MESSAGING_READ'] },
  { prefix: '/admin/moderation', permissions: ['MODERATION_READ'] },
  { prefix: '/admin/reviews', permissions: ['MODERATION_READ'] },
  { prefix: '/admin/audit', permissions: ['AUDIT_READ'] },
  { prefix: '/admin/monitoring', permissions: ['ALERTS_READ'] },
  { prefix: '/admin/alerts', permissions: ['ALERTS_READ'] },
  { prefix: '/admin/sponsored-placements', permissions: ['sponsorship.read'] },
  {
    prefix: '/admin/market-governance',
    permissions: ['MARKET_GOVERNANCE_READ'],
  },
  {
    prefix: '/admin/settings',
    permissions: [
      'SYSTEM_SLA_READ',
      'SYSTEM_FEATURE_FLAGS_WRITE',
      'SYSTEM_SETTINGS_WRITE',
    ],
    superAdminOnly: true,
  },
];

import type { AruIconDefinition } from '@/components/icons/aruIconTypes';
import { dashboardIconDef } from '@/components/icons/definitions/dashboard';
import { ordersIconDef } from '@/components/icons/definitions/orders';
import { meIconDef } from '@/components/icons/definitions/me';
import { locationIconDef } from '@/components/icons/definitions/location';
import { financeIconDef } from '@/components/icons/definitions/finance';
import { bankPayoutIconDef } from '@/components/icons/definitions/bank-payout';
import { commentsChatIconDef } from '@/components/icons/definitions/comments-chat';
import { protectionIconDef } from '@/components/icons/definitions/protection';
import { reviewsIconDef } from '@/components/icons/definitions/reviews';
import { settingsIconDef } from '@/components/icons/definitions/settings';

export interface AdminNavItem {
  key: string;
  label: string;
  path: string;
  emoji: string;
  iconDef?: AruIconDefinition;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/admin', emoji: '📊', iconDef: dashboardIconDef },
  { key: 'needs-attention', label: 'Needs Attention', path: '/admin/needs-attention', emoji: '🚩' },
  { key: 'orders', label: 'Orders', path: '/admin/orders', emoji: '🧾', iconDef: ordersIconDef },
  { key: 'users', label: 'Users', path: '/admin/users', emoji: '👤', iconDef: meIconDef },
  { key: 'mfa-recovery', label: 'Sign-in security recovery', path: '/admin/security/mfa-recovery', emoji: '🔐' },
  {
    key: 'content',
    label: 'Content Management',
    path: '/admin/content',
    emoji: '🧰',
  },
  { key: 'taxonomy', label: 'Taxonomy', path: '/admin/taxonomy', emoji: '🧬' },
  { key: 'tags', label: 'Hashtag moderation', path: '/admin/tags', emoji: '🏷️' },
  {
    key: 'verification-visits',
    label: 'Verification visits',
    path: '/admin/verification/visits',
    emoji: '📍',
    iconDef: locationIconDef,
  },
  { key: 'finance', label: 'Finance', path: '/admin/finance', emoji: '🏦', iconDef: financeIconDef },
  { key: 'payouts', label: 'Payouts', path: '/admin/payouts', emoji: '💰', iconDef: bankPayoutIconDef },
  { key: 'disputes', label: 'Disputes', path: '/admin/disputes', emoji: '⚖️' },
  { key: 'messaging', label: 'Messaging', path: '/admin/messaging', emoji: '💬', iconDef: commentsChatIconDef },
  { key: 'moderation', label: 'Moderation', path: '/admin/moderation', emoji: '🛡️', iconDef: protectionIconDef },
  { key: 'reviews', label: 'Reviews', path: '/admin/reviews', emoji: '⭐', iconDef: reviewsIconDef },
  { key: 'audit', label: 'Audit', path: '/admin/audit', emoji: '📋' },
  { key: 'settings', label: 'Settings', path: '/admin/settings', emoji: '⚙️', iconDef: settingsIconDef },
  { key: 'monitoring', label: 'Monitoring', path: '/admin/monitoring', emoji: 'MON' },
  { key: 'sponsored-placements', label: 'Sponsored placements', path: '/admin/sponsored-placements', emoji: '📣' },
  {
    key: 'market-governance',
    label: 'Market Governance',
    path: '/admin/market-governance',
    emoji: 'MG',
  },
];

const pathOf = (to: string): string => to.split('?')[0].split('#')[0];

export function resolveAdminRouteAccess(to: string): AdminRouteAccess | null {
  const path = pathOf(to);
  let match: AdminRouteAccess | null = null;
  for (const rule of ADMIN_ROUTE_ACCESS) {
    if (path !== rule.prefix && !path.startsWith(`${rule.prefix}/`)) continue;
    if (!match || rule.prefix.length > match.prefix.length) match = rule;
  }
  return match;
}

export function canAccessAdminPath(to: string, access: AdminAccessCheck): boolean {
  const rule = resolveAdminRouteAccess(to);
  if (!rule) return true;
  if (rule.superAdminOnly && !access.isSuperAdmin) return false;
  if (access.isSuperAdmin) return true;
  if (!rule.permissions || rule.permissions.length === 0) return true;
  return rule.permissions.some((code) => access.hasPermission(code));
}

