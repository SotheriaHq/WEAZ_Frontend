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
  PUBLIC_WEB_URL,
} from '@/brand/identity';
import { trackPageView } from '@/observability/analytics';
import { isSeoNoindexClientPath } from '@/utils/seoPaths';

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

const resolveOrigin = () =>
  PUBLIC_WEB_URL.startsWith('http')
    ? PUBLIC_WEB_URL.replace(/\/+$/, '')
    : window.location.origin;

const applyFallbackMeta = (
  pathname: string,
  robots: 'index,follow' | 'noindex,nofollow' = 'index,follow',
  title = DEFAULT_TITLE,
) => {
  const origin = resolveOrigin();
  const canonical = `${origin}${pathname === '/' ? '' : pathname}`;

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
  const { loading, restoring, sessionUnconfirmed } = useAuth();
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const collectionPath = /^\/collections\/[^/]+\/?$/.test(location.pathname) && !isSeoNoindexClientPath(location.pathname);
  const collectionReady = !collectionPath || (!loading && !restoring && !sessionUnconfirmed);
  const collectionScope = collectionPath ? scope : null;

  useEffect(() => {
    const path = `${location.pathname}${location.search}`;
    let active = true;

    if (isSeoNoindexClientPath(location.pathname)) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
      trackPageView(path);
      return () => {
        active = false;
      };
    }

    // Clear prior entity title and metadata immediately. Collection metadata is
    // never indexable while its current public visibility is being resolved.
    if (collectionPath) {
      applyFallbackMeta(location.pathname, 'noindex,nofollow');
      if (!collectionReady) return;
    }
    void (async () => {
      try {
        const meta = await SeoApi.resolvePageMeta(path);
        if (!active) return;
        if (collectionPath && meta.httpStatus === 404) {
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
          const robots = isSeoNoindexClientPath(location.pathname)
            ? 'noindex,nofollow'
            : 'index,follow';
          applyFallbackMeta(location.pathname, robots);
        }
      } finally {
        if (active) {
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