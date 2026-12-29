import { parseBrandOutboundLink } from '@/utils/brandOutboundLink';

const LEGACY_LOCAL_PROGRESS_KEY = 'store-progress';
const LOCAL_PROGRESS_KEY_PREFIX = 'store-progress:';
const LEGACY_STORE_OPEN_PENDING_KEY = 'store-open-pending-at';
const STORE_OPEN_PENDING_KEY_PREFIX = 'store-open-pending-at:';
const STORE_OPEN_PENDING_WINDOW_MS = 45_000;
const BRAND_SETTLEMENT_NOTE_KEY_PREFIX = 'brand-settlement-note-seen:';
const ANONYMOUS_SCOPE_KEY = 'anonymous';

const SOCIAL_LINK_FIELDS = ['instagram', 'tiktok', 'twitter'] as const;
export type StoreSocialLinkField = (typeof SOCIAL_LINK_FIELDS)[number];

export const STORE_WEBSITE_MAX_LENGTH = 200;
export const STORE_SOCIAL_INPUT_MAX_LENGTH = 512;
export type StoreLinkFields = StoreSocialLinkField | 'website';
export type StoreLinkValues = Partial<Record<StoreLinkFields,string>>;
const socialHosts: Record<StoreSocialLinkField,readonly string[]> = {
  instagram:['instagram.com','www.instagram.com'],
  tiktok:['tiktok.com','www.tiktok.com'],
  twitter:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'],
};
const allSocialHosts = [...Object.values(socialHosts).flat(),'facebook.com','www.facebook.com','m.facebook.com'];
const instagramReserved = new Set('p reel reels stories explore accounts direct about share developer legal privacy terms help api graphql challenge'.split(' '));
const twitterReserved = new Set('home explore search notifications messages settings compose i intent share hashtag login signup account about privacy tos help'.split(' '));
const privateSuffixes = new Set('localhost local internal home lan intranet test invalid example onion arpa'.split(' '));
// eslint-disable-next-line no-control-regex
const unsafeLinkCharacters = /[\s\x00-\x1f\x7f<>"'`\\]/;

export function normalizeStoreWebsite(value: string): string | null {
  if (!value.trim()) return '';
  const authority=value.trim().match(/^(?:https:\/\/)?([^/?#]+)/i)?.[1];
  if(!authority || Array.from(authority).some(char=>char.charCodeAt(0)>127)) return null;
  const parsed = parseBrandOutboundLink('website', value);
  if (!parsed || parsed.href.length > STORE_WEBSITE_MAX_LENGTH || parsed.hostname.split('.').some(label=>label.startsWith('xn--')) || privateSuffixes.has(parsed.hostname.split('.').at(-1)??'')) return null;
  return parsed.href;
}

export function normalizeStoreSocialProfile(platform: StoreSocialLinkField, input: string): string | null {
  const value = input.trim();
  if (!value) return '';
  if (value.length > STORE_SOCIAL_INPUT_MAX_LENGTH || unsafeLinkCharacters.test(value)) return null;
  let handle:string;
  if (/^@?[A-Za-z0-9._]+$/.test(value) && (value.startsWith('@') || !allSocialHosts.includes(value.toLowerCase()))) {
    handle = value.replace(/^@/,'');
  } else {
    // Validate the raw path, not URL-normalized traversal or encoded path segments.
    const raw = value.match(/^(?:https:\/\/)?([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i);
    if (!raw || !socialHosts[platform].includes(raw[1].toLowerCase()) || !raw[2]) return null;
    const path = raw[2];
    const match = platform === 'tiktok' ? path.match(/^\/@([A-Za-z0-9._]+)\/?$/) : path.match(/^\/([A-Za-z0-9._]+)\/?$/);
    if (!match) return null;
    handle = match[1];
  }
  const lower=handle.toLowerCase();
  if (platform === 'instagram' && (!/^[A-Za-z0-9._]{1,30}$/.test(handle) || handle.startsWith('.') || handle.endsWith('.') || handle.includes('..') || instagramReserved.has(lower))) return null;
  if (platform === 'twitter' && (!/^[A-Za-z0-9_]{1,15}$/.test(handle) || twitterReserved.has(lower))) return null;
  if (platform === 'tiktok' && (!/^[A-Za-z0-9._]{2,24}$/.test(handle) || handle.endsWith('.') || handle.includes('..'))) return null;
  return `https://${socialHosts[platform][0]}/${platform==='tiktok'?'@':''}${handle}`;
}

export function validateStoreSocialHandle(platform: string, value: string): boolean {
  return SOCIAL_LINK_FIELDS.includes(platform as StoreSocialLinkField) && normalizeStoreSocialProfile(platform as StoreSocialLinkField,value) !== null;
}

export function normalizeStoreLink(field: StoreLinkFields,value:string):string|null {
  return field==='website'?normalizeStoreWebsite(value):normalizeStoreSocialProfile(field,value);
}

// A historical value is not claimed valid; unchanged values are omitted from PATCH.
// A missing server baseline must never turn an empty draft into an accidental clear.
export function buildStoreLinkUpdates(values:StoreLinkValues,saved:StoreLinkValues) {
  const updates: Partial<Record<'socialInstagram'|'socialTiktok'|'socialTwitter'|'socialWebsite',string>> = {};
  const keys = {instagram:'socialInstagram',tiktok:'socialTiktok',twitter:'socialTwitter',website:'socialWebsite'} as const;
  for (const field of [...SOCIAL_LINK_FIELDS,'website'] as const) {
    const value=values[field]??'';
    if(value===saved[field] || (!value.trim() && saved[field]===undefined)) continue;
    const normalized=normalizeStoreLink(field,value);
    if(normalized!==null) updates[keys[field]]=normalized;
  }
  return updates;
}

export const sanitizeSingleSocialLink = <
  T extends Record<StoreSocialLinkField, string | undefined | null>,
>(
  data: T,
): Pick<T, StoreSocialLinkField> => {
  const filled = SOCIAL_LINK_FIELDS.filter((field) => String(data[field] ?? '').trim());
  if (filled.length <= 1) {
    return {
      instagram: String(data.instagram ?? '').trim(),
      tiktok: String(data.tiktok ?? '').trim(),
      twitter: String(data.twitter ?? '').trim(),
    } as Pick<T, StoreSocialLinkField>;
  }

  const keep = filled[0];
  return {
    instagram: keep === 'instagram' ? String(data.instagram ?? '').trim() : '',
    tiktok: keep === 'tiktok' ? String(data.tiktok ?? '').trim() : '',
    twitter: keep === 'twitter' ? String(data.twitter ?? '').trim() : '',
  } as Pick<T, StoreSocialLinkField>;
};

type BrandProfileCompletenessSource = {
  type?: string | null;
  brandDescription?: string | null;
  brandTags?: string[] | null;
  brandCountry?: string | null;
  brandState?: string | null;
};

const normalizeUserId = (userId?: string | null): string | null => {
  const candidate = String(userId ?? '').trim();
  return candidate.length > 0 ? candidate : null;
};

const normalizeNextPath = (path?: string | null): string | null => {
  const candidate = String(path ?? '').trim();
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return null;
  }
  return candidate;
};

const resolveScopedKey = (
  prefix: string,
  userId?: string | null,
): string => {
  const normalizedUserId = normalizeUserId(userId);
  return `${prefix}${normalizedUserId ?? ANONYMOUS_SCOPE_KEY}`;
};

export const saveStoreProgressLocally = (
  progress: Record<string, unknown>,
  userId?: string | null,
): void => {
  if (typeof window === 'undefined') return;

  const key = resolveScopedKey(
    LOCAL_PROGRESS_KEY_PREFIX,
    userId,
  );
  try {
    localStorage.setItem(key, JSON.stringify(progress));
    if (normalizeUserId(userId)) {
      localStorage.removeItem(LEGACY_LOCAL_PROGRESS_KEY);
    }
  } catch {
    // Ignore local storage errors.
  }
};

export const readStoreProgressLocally = <
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  userId?: string | null,
): T | null => {
  if (typeof window === 'undefined') return null;

  const key = resolveScopedKey(
    LOCAL_PROGRESS_KEY_PREFIX,
    userId,
  );
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export const clearStoreProgressLocally = (userId?: string | null): void => {
  if (typeof window === 'undefined') return;

  const key = resolveScopedKey(
    LOCAL_PROGRESS_KEY_PREFIX,
    userId,
  );
  try {
    localStorage.removeItem(key);
    if (normalizeUserId(userId)) {
      localStorage.removeItem(LEGACY_LOCAL_PROGRESS_KEY);
    }
  } catch {
    // Ignore local storage errors.
  }
};

export const resolveStoreSetupDestination = (userId?: string | null): string => {
  if (typeof window === 'undefined') return '/studio/store/essentials';

  const parsed = readStoreProgressLocally<{
    essentialsComplete?: boolean;
    setupWizardVersion?: number;
  }>(
    userId,
  );
  if (parsed?.essentialsComplete && parsed.setupWizardVersion === 2) {
    return '/studio/store/setup';
  }

  return '/studio/store/essentials';
};

export const isBrandProfileComplete = (
  profile?: BrandProfileCompletenessSource | null,
): boolean => {
  if (!profile || profile.type !== 'BRAND') return true;

  const description = String(profile.brandDescription ?? '').trim();
  const tags = Array.isArray(profile.brandTags)
    ? profile.brandTags.filter((tag) => String(tag ?? '').trim().length > 0)
    : [];
  const hasLocation =
    Boolean(String(profile.brandCountry ?? '').trim()) ||
    Boolean(String(profile.brandState ?? '').trim());

  return description.length >= 20 && tags.length > 0 && hasLocation;
};

export const resolveBrandProfileSetupDestination = (
  nextPath?: string | null,
): string => {
  const params = new URLSearchParams();
  params.set('modal', 'brand-setup');

  const normalizedNextPath = normalizeNextPath(nextPath);
  if (normalizedNextPath) {
    params.set('next', normalizedNextPath);
  }

  return `/profile?${params.toString()}`;
};

export const markStoreOpenPending = (userId?: string | null): void => {
  if (typeof window === 'undefined') return;

  const key = resolveScopedKey(
    STORE_OPEN_PENDING_KEY_PREFIX,
    userId,
  );
  try {
    localStorage.setItem(key, String(Date.now()));
    if (normalizeUserId(userId)) {
      localStorage.removeItem(LEGACY_STORE_OPEN_PENDING_KEY);
    }
  } catch {
    // Ignore local storage errors.
  }
};

export const clearStoreOpenPending = (userId?: string | null): void => {
  if (typeof window === 'undefined') return;

  const key = resolveScopedKey(
    STORE_OPEN_PENDING_KEY_PREFIX,
    userId,
  );
  try {
    localStorage.removeItem(key);
    if (normalizeUserId(userId)) {
      localStorage.removeItem(LEGACY_STORE_OPEN_PENDING_KEY);
    }
  } catch {
    // Ignore local storage errors.
  }
};

export const isStoreOpenPending = (userId?: string | null): boolean => {
  if (typeof window === 'undefined') return false;

  const key = resolveScopedKey(
    STORE_OPEN_PENDING_KEY_PREFIX,
    userId,
  );

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const openedAt = Number(raw);
    if (!Number.isFinite(openedAt)) return false;
    return Date.now() - openedAt < STORE_OPEN_PENDING_WINDOW_MS;
  } catch {
    return false;
  }
};

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

export const hasSeenBrandSettlementNote = (userId?: string | null): boolean => {
  if (typeof window === 'undefined') return true;
  const key = resolveScopedKey(BRAND_SETTLEMENT_NOTE_KEY_PREFIX, userId);
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return true;
  }
};

export const markBrandSettlementNoteSeen = (userId?: string | null): void => {
  if (typeof window === 'undefined') return;
  const key = resolveScopedKey(BRAND_SETTLEMENT_NOTE_KEY_PREFIX, userId);
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Ignore local storage errors.
  }
};

