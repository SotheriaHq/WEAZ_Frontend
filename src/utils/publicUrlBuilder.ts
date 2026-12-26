import { env } from '@/config/env';

const LOCAL_PUBLIC_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);

const normalizePublicOrigin = (value?: string): string | null => {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || url.search || url.hash) return null;
    const isLoopbackHttp = url.protocol === 'http:' && LOCAL_PUBLIC_HOSTS.has(url.hostname);
    if (url.protocol !== 'https:' && !isLoopbackHttp) return null;
    return url.origin;
  } catch {
    return null;
  }
};

export const resolvePublicAppOrigin = (configuredUrl?: string, browserOrigin?: string): string => {
  const configured = normalizePublicOrigin(configuredUrl);
  const current = normalizePublicOrigin(browserOrigin);

  // The old Pages project hostname can remain in an older SIT bundle even
  // after the canonical custom domain is serving the same application.
  // Reconcile only this exact known pair, never an arbitrary runtime origin;
  // a distinct, validated HTTPS deployment configuration remains authoritative.
  if (configured === 'https://wiez.pages.dev' && current === 'https://weaz.me') {
    return current;
  }

  return configured ?? current ?? 'http://localhost:5173';
};

export type PublicUrlTarget =
  | {
      entityType: 'profile';
      id?: string | null;
      username?: string | null;
    }
  | {
      entityType: 'storefront';
      ownerId?: string | null;
      slug?: string | null;
      username?: string | null;
    }
  | {
      entityType: 'design';
      id: string;
      legacyCollectionId?: string | null;
    }
  | {
      entityType: 'product';
      id?: string | null;
      slug?: string | null;
    }
  | {
      entityType: 'collection';
      id: string;
    }
  | {
      entityType: 'order';
      orderId: string;
    };

export const getAppBaseUrl = (): string => resolvePublicAppOrigin(
  env.appUrl,
  typeof window === 'undefined' ? undefined : window.location.origin,
);

const toAbsoluteUrl = (path: string): string => {
  return new URL(path, `${getAppBaseUrl()}/`).toString();
};

export const buildProfileUrl = (profile: {
  id?: string | null;
  username?: string | null;
}): string => {
  const username = profile.username?.trim();
  if (username) {
    return toAbsoluteUrl(`/u/${encodeURIComponent(username)}`);
  }

  return toAbsoluteUrl(`/profile/${encodeURIComponent(profile.id?.trim() || '')}`);
};

export const buildStorefrontUrl = (store: {
  ownerId?: string | null;
  slug?: string | null;
  username?: string | null;
}): string => {
  const slug = store.slug?.trim() || store.username?.trim();
  if (slug) {
    return toAbsoluteUrl(`/brand/${encodeURIComponent(slug)}`);
  }

  const ownerId = store.ownerId?.trim();
  if (ownerId) {
    return toAbsoluteUrl(`/profile/${encodeURIComponent(ownerId)}`);
  }

  return toAbsoluteUrl('/profile');
};

export const buildProductUrl = (product: {
  id?: string | null;
  slug?: string | null;
}): string => {
  const slug = product.slug?.trim();
  if (slug) {
    return toAbsoluteUrl(`/p/${encodeURIComponent(slug)}`);
  }

  return toAbsoluteUrl(`/products/${encodeURIComponent(product.id?.trim() || '')}`);
};

export const buildDesignUrl = (design: {
  id?: string | null;
  legacyCollectionId?: string | null;
}): string => {
  const designId = design.id?.trim() || design.legacyCollectionId?.trim() || '';
  const params = new URLSearchParams();
  const legacyCollectionId = design.legacyCollectionId?.trim();
  if (legacyCollectionId && legacyCollectionId !== designId) {
    params.set('legacyCollectionId', legacyCollectionId);
  }

  const query = params.toString();
  return toAbsoluteUrl(`/designs/${encodeURIComponent(designId)}${query ? `?${query}` : ''}`);
};

export const buildCollectionUrl = (collectionId: string): string => {
  return toAbsoluteUrl(`/collections/${encodeURIComponent(collectionId)}`);
};

export const buildOrderUrl = (orderId: string): string => {
  return toAbsoluteUrl(`/orders/${encodeURIComponent(orderId)}`);
};

export const buildPublicUrl = (target: PublicUrlTarget): string => {
  switch (target.entityType) {
    case 'profile':
      return buildProfileUrl(target);
    case 'storefront':
      return buildStorefrontUrl(target);
    case 'design':
      return buildDesignUrl(target);
    case 'product':
      return buildProductUrl(target);
    case 'collection':
      return buildCollectionUrl(target.id);
    case 'order':
      return buildOrderUrl(target.orderId);
    default:
      return toAbsoluteUrl('/');
  }
};
