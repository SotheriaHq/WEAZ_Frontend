import { useEffect, useSyncExternalStore } from 'react';
import { isAxiosError } from 'axios';
import { useAuth } from '@/context/AuthContext';
import { getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { useLocation } from 'react-router-dom';
import { SeoApi } from '@/api/SeoApi';
import {
  BRAND_ASSETS,
  PRODUCT_CATEGORY,
  PRODUCT_NAME,
} from '@/brand/identity';
import { trackPageView } from '@/observability/analytics';
import { isSeoNoindexClientPath } from '@/utils/seoPaths';
import { getAppBaseUrl } from '@/utils/publicUrlBuilder';

const DEFAULT_TITLE = PRODUCT_NAME;
const DEFAULT_DESCRIPTION = PRODUCT_CATEGORY;
const DEFAULT_IMAGE = BRAND_ASSETS.openGraph;

const upsertMeta = (
  attribute: 'name' | 'property',
  key: string,
  content?: string,
) => {
  if (!content) return;
  const selector = `meta[${attribute}="${key}"]`;
  let element = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
};

const upsertLink = (rel: string, href?: string) => {
  if (!href) return;
  let element = document.head.querySelector(
    `link[rel="${rel}"]`,
  ) as HTMLLinkElement | null;
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
};

const upsertJsonLd = (payload?: Record<string, unknown>) => {
  const id = 'wiez-seo-jsonld';
  const existing = document.getElementById(id);
  if (existing) {
    existing.remove();
  }
  if (!payload) return;
  const script = document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(payload);
  document.head.appendChild(script);
};

// A page that knows better than the address what it is showing (a list that
// has moved, a page that was not found) sets its own title here. SeoHead
// re-applies it after any server title so the two never disagree.
const pageTitleOverrides = new Map<string, string>();
export const usePageTitleOverride = (title: string | null) => {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!title) return undefined;
    pageTitleOverrides.set(pathname, title);
    document.title = title;
    return () => {
      if (pageTitleOverrides.get(pathname) === title) pageTitleOverrides.delete(pathname);
    };
  }, [pathname, title]);
};
const reapplyTitleOverride = (pathname: string) => {
  const title = pageTitleOverrides.get(pathname);
  if (title) document.title = title;
};

const STATIC_PAGE_TITLES: Record<string, string> = {
  '/market': `Market | ${PRODUCT_NAME}`,
  '/runway': `Runway | ${PRODUCT_NAME}`,
  '/size-charts': `Size Charts | ${PRODUCT_NAME}`,
};

const PRIVATE_PAGE_TITLES: Record<string, string> = {
  '/profile': `Profile | ${PRODUCT_NAME}`,
  '/bag': `Bag | ${PRODUCT_NAME}`,
  '/checkout': `Checkout | ${PRODUCT_NAME}`,
  '/bag/payment-history': `Payment History | ${PRODUCT_NAME}`,
  '/bag/payment-return': `Payment Status | ${PRODUCT_NAME}`,
  '/bag/confirmation': `Order Confirmation | ${PRODUCT_NAME}`,
  '/orders': `Orders | ${PRODUCT_NAME}`,
  '/notifications': `Notifications | ${PRODUCT_NAME}`,
  '/messages': `Messages | ${PRODUCT_NAME}`,
  '/account/reviews': `My Reviews | ${PRODUCT_NAME}`,
  '/settings': `Settings | ${PRODUCT_NAME}`,
  '/settings/collections': `Collection Settings | ${PRODUCT_NAME}`,
  '/studio': `Studio | ${PRODUCT_NAME}`,
  '/admin': `Admin | ${PRODUCT_NAME}`,
  '/dashboard': `Dashboard | ${PRODUCT_NAME}`,
  '/search': `Search | ${PRODUCT_NAME}`,
  '/login': `Sign In | ${PRODUCT_NAME}`,
  '/signup': `Sign Up | ${PRODUCT_NAME}`,
  '/forgot-password': `Forgot Password | ${PRODUCT_NAME}`,
  '/reset-password': `Reset Password | ${PRODUCT_NAME}`,
  '/trending': `Trending | ${PRODUCT_NAME}`,
};

/** Admin page names, matching the admin menu. Detail pages use a fixed name, never a record's own. */
const ADMIN_PAGE_NAMES: Record<string, string> = {
  'needs-attention': 'Needs Attention',
  'custom-orders': 'Custom Orders',
  users: 'Users',
  'security/mfa-recovery': 'Sign-in Recovery',
  content: 'Content Management',
  taxonomy: 'Taxonomy',
  tags: 'Hashtag Moderation',
  'verification/visits': 'Verification Visits',
  orders: 'Orders',
  finance: 'Finance',
  'finance/payments': 'Finance',
  'finance/settlement-policies': 'Settlement Policies',
  payouts: 'Payouts',
  disputes: 'Disputes',
  messaging: 'Chat Management',
  moderation: 'Moderation',
  reviews: 'Reviews',
  audit: 'Audit Log',
  monitoring: 'Monitoring',
  'sponsored-placements': 'Sponsored Placements',
  'market-governance': 'Market Governance',
  settings: 'Settings',
  'settings/sla': 'Settings',
};

const ADMIN_DETAIL_NAMES: Array<[RegExp, string]> = [
  [/^custom-orders\/[^/]+$/, 'Custom Order'],
  [/^orders\/[^/]+$/, 'Order'],
  [/^finance\/payments\/[^/]+$/, 'Payment'],
  [/^verification\/visits\/[^/]+$/, 'Verification Visit'],
  [/^brands\/[^/]+\/verification-review$/, 'Brand Verification'],
];

const adminPageTitle = (pathname: string): string | undefined => {
  if (!pathname.startsWith('/admin/')) return undefined;
  const page = pathname.slice('/admin/'.length).replace(/\/+$/, '');
  const name = ADMIN_PAGE_NAMES[page] ?? ADMIN_DETAIL_NAMES.find(([pattern]) => pattern.test(page))?.[1];
  return name ? `${name} | Admin | ${PRODUCT_NAME}` : undefined;
};

const privatePageTitle = (pathname: string, search: string): string | undefined => {
  const tab = new URLSearchParams(search).get('tab');
  if (pathname === '/profile' && tab === 'orders') return `Orders | ${PRODUCT_NAME}`;
  if (pathname === '/settings' && tab === 'account-security') return `Account Security | ${PRODUCT_NAME}`;
  if (/^\/orders\/[^/]+\/?$/.test(pathname)) return `Order | ${PRODUCT_NAME}`;
  return PRIVATE_PAGE_TITLES[pathname] ?? adminPageTitle(pathname);
};

const applyFallbackMeta = (
  pathname: string,
  robots: 'index,follow' | 'noindex,nofollow' = 'index,follow',
  title: string = PRIVATE_PAGE_TITLES[pathname] ?? STATIC_PAGE_TITLES[pathname] ?? DEFAULT_TITLE,
) => {
  const origin = getAppBaseUrl();
  const canonical = `${origin}${pathname === '/' ? '' : pathname}`;

  document.title = title;
  reapplyTitleOverride(pathname);
  upsertMeta('name', 'description', DEFAULT_DESCRIPTION);
  upsertMeta('name', 'robots', robots);
  upsertLink('canonical', canonical);
  upsertMeta('property', 'og:site_name', DEFAULT_TITLE);
  upsertMeta('property', 'og:locale', 'en_US');
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', DEFAULT_DESCRIPTION);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:image', `${origin}${DEFAULT_IMAGE}`);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', DEFAULT_DESCRIPTION);
  upsertMeta('name', 'twitter:image', `${origin}${DEFAULT_IMAGE}`);
  upsertJsonLd(undefined);
};

const applyResolvedMeta = (meta: Awaited<ReturnType<typeof SeoApi.resolvePageMeta>>) => {
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertLink('canonical', meta.canonicalUrl);
  upsertMeta('property', 'og:site_name', PRODUCT_NAME);
  upsertMeta('property', 'og:locale', 'en_US');
  upsertMeta('property', 'og:title', meta.og.title);
  upsertMeta('property', 'og:description', meta.og.description);
  upsertMeta('property', 'og:type', meta.og.type);
  upsertMeta('property', 'og:url', meta.og.url);
  upsertMeta('property', 'og:image', meta.og.image);
  upsertMeta('name', 'twitter:card', meta.twitter.card);
  upsertMeta('name', 'twitter:title', meta.twitter.title);
  upsertMeta('name', 'twitter:description', meta.twitter.description);
  upsertMeta('name', 'twitter:image', meta.twitter.image);

  for (const tag of meta.extraMeta ?? []) {
    upsertMeta(tag.attribute, tag.key, tag.content);
  }

  upsertJsonLd(meta.jsonLd);
};

const SeoHead: React.FC = () => {
  const location = useLocation();
  const { loading, restoring, sessionUnconfirmed } = useAuth();
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const collectionPath = /^\/collections\/[^/]+\/?$/.test(location.pathname) && !isSeoNoindexClientPath(location.pathname);
  const collectionReady = !collectionPath || (!loading && !restoring && !sessionUnconfirmed);
  const collectionScope = collectionPath ? scope : null;

  useEffect(() => {
    const path = `${location.pathname}${location.search}`;
    let active = true;

    const privateTitle = privatePageTitle(location.pathname, location.search);
    if (privateTitle || isSeoNoindexClientPath(location.pathname)) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow', privateTitle);
      trackPageView(path);
      return () => {
        active = false;
      };
    }

    if (STATIC_PAGE_TITLES[location.pathname]) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
    }
    if (collectionPath) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
      if (!collectionReady) return;
    }
    void (async () => {
      try {
        const meta = await SeoApi.resolvePageMeta(path);
        if (!active) return;
        if (location.pathname === '/runway' && meta.title === DEFAULT_TITLE) {
          applyResolvedMeta({ ...meta, title: STATIC_PAGE_TITLES['/runway'] });
        } else if (collectionPath && meta.httpStatus === 404) {
          applyFallbackMeta(location.pathname, 'noindex,nofollow', `Not Found | ${PRODUCT_NAME}`);
        } else {
          applyResolvedMeta(collectionPath ? { ...meta, robots: 'noindex,nofollow' } : meta);
        }
      } catch (error) {
        if (!active) return;
        if (collectionPath) {
          const notFound = isAxiosError(error) && error.response?.status === 404;
          applyFallbackMeta(location.pathname, 'noindex,nofollow', notFound ? `Not Found | ${PRODUCT_NAME}` : DEFAULT_TITLE);
        } else {
          const robots = isSeoNoindexClientPath(location.pathname) || location.pathname === '/size-charts'
            ? 'noindex,nofollow'
            : 'index,follow';
          applyFallbackMeta(location.pathname, robots);
        }
      } finally {
        if (active) {
          reapplyTitleOverride(location.pathname);
          trackPageView(path);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [location.pathname, location.search, collectionPath, collectionReady, collectionScope]);

  return null;
};

export default SeoHead;