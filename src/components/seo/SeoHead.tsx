import { useEffect } from 'react';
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

const STATIC_PAGE_TITLES: Record<string, string> = {
  '/market': `Market | ${PRODUCT_NAME}`,
  '/size-charts': `Size Charts | ${PRODUCT_NAME}`,
};

// Fixed route labels only: never derive private titles from account state,
// query parameters, order references, or dynamic path segments.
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
};

const applyFallbackMeta = (
  pathname: string,
  robots: 'index,follow' | 'noindex,nofollow' = 'index,follow',
) => {
  const origin = getAppBaseUrl();
  const canonical = `${origin}${pathname === '/' ? '' : pathname}`;

  const title = PRIVATE_PAGE_TITLES[pathname] ?? STATIC_PAGE_TITLES[pathname] ?? DEFAULT_TITLE;
  document.title = title;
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

  useEffect(() => {
    const path = `${location.pathname}${location.search}`;
    let active = true;

    if (PRIVATE_PAGE_TITLES[location.pathname] || isSeoNoindexClientPath(location.pathname)) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
      trackPageView(path);
      return () => {
        active = false;
      };
    }

    // Set known public titles before slow metadata loads, without indexing pending pages.
    if (STATIC_PAGE_TITLES[location.pathname]) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
    }

    void (async () => {
      try {
        const meta = await SeoApi.resolvePageMeta(path);
        if (!active) return;
        applyResolvedMeta(meta);
      } catch {
        if (!active) return;
        const robots = isSeoNoindexClientPath(location.pathname) || location.pathname === '/size-charts'
          ? 'noindex,nofollow'
          : 'index,follow';
        applyFallbackMeta(location.pathname, robots);
      } finally {
        if (active) {
          trackPageView(path);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [location.pathname, location.search]);

  return null;
};

export default SeoHead;