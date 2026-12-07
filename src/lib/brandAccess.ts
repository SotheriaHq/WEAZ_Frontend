import type {
  AuthBrandMembershipDto,
  AuthUserDto,
  BrandMemberRole,
} from '@/types/auth';

export const ARU_ACTIVE_BRAND_STORAGE_KEY = 'aru.activeBrandId';
export const LEGACY_ACTIVE_BRAND_STORAGE_KEY = 'wiez.activeBrandId';
export const ACTIVE_BRAND_STORAGE_KEY = ARU_ACTIVE_BRAND_STORAGE_KEY;

const ACTIVE_STATUS = 'ACTIVE';

const CATALOG_WRITE_ROLES = new Set<BrandMemberRole>([
  'OWNER',
  'MANAGER',
  'CATALOG_MANAGER',
]);
const ORDERS_READ_ROLES = new Set<BrandMemberRole>([
  'OWNER',
  'MANAGER',
  'ORDER_MANAGER',
  'SUPPORT_AGENT',
  'VIEWER',
]);
const ORDERS_UPDATE_ROLES = new Set<BrandMemberRole>([
  'OWNER',
  'MANAGER',
  'ORDER_MANAGER',
]);
const MESSAGES_READ_ROLES = new Set<BrandMemberRole>([
  'OWNER',
  'MANAGER',
  'SUPPORT_AGENT',
]);
const MESSAGES_REPLY_ROLES = new Set<BrandMemberRole>([
  'OWNER',
  'MANAGER',
  'SUPPORT_AGENT',
]);
const PAYOUTS_READ_ROLES = new Set<BrandMemberRole>(['OWNER']);

const readStoredActiveBrandId = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const primary = window.localStorage.getItem(ARU_ACTIVE_BRAND_STORAGE_KEY);
    if (primary && primary.trim().length > 0) return primary;

    const legacy = window.localStorage.getItem(LEGACY_ACTIVE_BRAND_STORAGE_KEY);
    if (legacy && legacy.trim().length > 0) {
      try {
        window.localStorage.setItem(ARU_ACTIVE_BRAND_STORAGE_KEY, legacy);
        window.localStorage.removeItem(LEGACY_ACTIVE_BRAND_STORAGE_KEY);
      } catch {
        // Migration best effort
      }
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
};

export const setStoredActiveBrandId = (brandId: string | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (brandId) {
      window.localStorage.setItem(ARU_ACTIVE_BRAND_STORAGE_KEY, brandId);
      try {
        window.localStorage.removeItem(LEGACY_ACTIVE_BRAND_STORAGE_KEY);
      } catch {
        // Best effort
      }
    } else {
      window.localStorage.removeItem(ARU_ACTIVE_BRAND_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_ACTIVE_BRAND_STORAGE_KEY);
    }
  } catch {
    // Storage availability must not block auth rendering.
  }
};

const getMemberships = (user?: Pick<AuthUserDto, 'brandMemberships'> | null) =>
  Array.isArray(user?.brandMemberships) ? user.brandMemberships : [];

const getActiveMemberships = (user?: Pick<AuthUserDto, 'brandMemberships'> | null) =>
  getMemberships(user).filter((membership) => membership.status === ACTIVE_STATUS);

export function getActiveBrandMembership(
  user?: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null,
): AuthBrandMembershipDto | null {
  const activeMemberships = getActiveMemberships(user);
  if (activeMemberships.length === 0) {
    if (user?.type === 'BRAND' && user.storeId) {
      return {
        brandId: user.storeId,
        brandName: user.brandFullName ?? '',
        role: 'OWNER',
        status: 'ACTIVE',
        isOwner: true,
      };
    }
    return null;
  }

  const storedBrandId = readStoredActiveBrandId();
  const backendBrandId = user?.activeBrandId ?? null;
  const selected =
    (storedBrandId && activeMemberships.find((membership) => membership.brandId === storedBrandId)) ||
    (backendBrandId && activeMemberships.find((membership) => membership.brandId === backendBrandId)) ||
    activeMemberships[0];

  if (storedBrandId && !activeMemberships.some((membership) => membership.brandId === storedBrandId)) {
    setStoredActiveBrandId(selected?.brandId ?? null);
  }

  return selected ?? null;
}

export function getActiveBrandId(
  user?: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null,
): string | null {
  return getActiveBrandMembership(user)?.brandId ?? user?.activeBrandId ?? user?.storeId ?? null;
}

export function hasActiveBrandMembership(user?: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null): boolean {
  return Boolean(getActiveBrandMembership(user));
}

export function isBrandAccount(
  user?: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null,
): boolean {
  if (!user) return false;
  return user.type === 'BRAND' || hasActiveBrandMembership(user);
}

export function resolveAccountDisplayName(
  user?:
    | Pick<
        AuthUserDto,
        | 'type'
        | 'brandFullName'
        | 'firstName'
        | 'lastName'
        | 'username'
        | 'brandMemberships'
        | 'activeBrandId'
        | 'storeId'
      >
    | null,
): string {
  if (user?.type === 'BRAND') {
    const brandName = (
      user.brandFullName ||
      getActiveBrandMembership(user)?.brandName ||
      ''
    ).trim();
    if (brandName) return brandName;
  }
  const personal = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
  return personal || (user?.username ?? '').trim();
}

export function isBrandOwner(
  user?: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null,
  brandId?: string | null,
): boolean {
  const membership = brandId
    ? getActiveMemberships(user).find((entry) => entry.brandId === brandId)
    : getActiveBrandMembership(user);
  return Boolean(membership?.isOwner || membership?.role === 'OWNER');
}

export function hasBrandRole(
  user: Pick<AuthUserDto, 'brandMemberships' | 'activeBrandId' | 'storeId' | 'type' | 'brandFullName'> | null | undefined,
  roles: Iterable<BrandMemberRole>,
  brandId?: string | null,
): boolean {
  const roleSet = new Set(roles);
  const membership = brandId
    ? getActiveMemberships(user).find((entry) => entry.brandId === brandId)
    : getActiveBrandMembership(user);
  return Boolean(membership && roleSet.has(membership.role));
}

export const canManageCatalog = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, CATALOG_WRITE_ROLES, brandId);

export const canReadOrders = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, ORDERS_READ_ROLES, brandId);

export const canUpdateOrders = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, ORDERS_UPDATE_ROLES, brandId);

export const canReadMessages = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, MESSAGES_READ_ROLES, brandId);

export const canReplyMessages = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, MESSAGES_REPLY_ROLES, brandId);

export const canReadPayouts = (user?: AuthUserDto | null, brandId?: string | null) =>
  hasBrandRole(user, PAYOUTS_READ_ROLES, brandId);

export const canManageStaff = (user?: AuthUserDto | null, brandId?: string | null) =>
  isBrandOwner(user, brandId);
