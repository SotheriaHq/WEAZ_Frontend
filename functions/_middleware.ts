import {
  BOT_HTML_SECURITY_HEADERS,
  fetchWithTimeout,
  isCrawlerRequest,
  isPublicSeoOrigin,
  resolveApiBaseUrl,
  shouldCanonicalRedirect,
  shouldServeBotHtml,
} from './seo-shared';

const HASHED_ASSET_PATH =
  /^\/assets\/.+\.(?:js|mjs|css|map|woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif)$/i;

const rejectSpaFallbackForAsset = async (
  context: EventContext<unknown, string, unknown>,
): Promise<Response> => {
  const response = await context.next();
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('text/html')) {
    return response;
  }
  return new Response('Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

const noindexHtml = (response: Response): Response => {
  if (!response.headers.get('Content-Type')?.toLowerCase().startsWith('text/html')) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

const unavailableDiscovery = (pathname: string): Response | null => {
  if (pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  if (pathname === '/sitemap.xml') {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }
  return null;
};

export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const userAgent = context.request.headers.get('user-agent') ?? '';
  const path = `${url.pathname}${url.search}`;

  const sensitive = /^\/(?:email\/verify|verify-email|change-email|forgot-password|reset-password|login|signup|studio|admin|account|settings|checkout|orders|messages|custom-orders)(?:\/|$)/.test(url.pathname);

  if (sensitive) {
    const response = await context.next();
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.delete('CDN-Cache-Control');
    headers.delete('Cloudflare-CDN-Cache-Control');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  if (HASHED_ASSET_PATH.test(url.pathname)) {
    return rejectSpaFallbackForAsset(context);
  }

  const publicSeoOrigin = isPublicSeoOrigin(url.origin, context.env);
  if (!publicSeoOrigin) {
    const restrictedDiscovery = unavailableDiscovery(url.pathname);
    if (restrictedDiscovery) return restrictedDiscovery;
  }

  if (shouldCanonicalRedirect(url.pathname)) {
    try {
      const apiBase = resolveApiBaseUrl(context.env as Record<string, string>);
      const redirectResponse = await fetchWithTimeout(
        `${apiBase}/public/seo/canonical-redirect?path=${encodeURIComponent(path)}`,
        { redirect: 'manual' },
      );

      if (redirectResponse.status >= 300 && redirectResponse.status < 400) {
        const location = redirectResponse.headers.get('location');
        if (location && (publicSeoOrigin || new URL(location, url).origin === url.origin)) {
          return new Response(null, {
            status: 301,
            headers: {
              Location: location,
              'Cache-Control': publicSeoOrigin ? 'public, max-age=300' : 'no-store',
              ...(publicSeoOrigin ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }),
            },
          });
        }
      }
    } catch {
      // Fail-open to SPA routing.
    }
  }

  if (!publicSeoOrigin || !isCrawlerRequest(userAgent) || !shouldServeBotHtml(url.pathname)) {
    return noindexHtml(await context.next());
  }

  try {
    const apiBase = resolveApiBaseUrl(context.env as Record<string, string>);
    const response = await fetchWithTimeout(
      `${apiBase}/public/seo/bot-html?path=${encodeURIComponent(path)}`,
      { headers: { Accept: 'text/html' }, redirect: 'error' },
    );

    if (response.status >= 500 || !response.headers.get('Content-Type')?.toLowerCase().startsWith('text/html')) {
      return noindexHtml(await context.next());
    }

    const html = await response.text();
    if (!html.trim()) return noindexHtml(await context.next());

    const cacheControl =
      response.status === 200
        ? 'public, max-age=300'
        : 'public, max-age=60';

    return new Response(html, {
      status: response.status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': cacheControl,
        Vary: 'User-Agent',
        ...BOT_HTML_SECURITY_HEADERS,
        ...(response.status === 200 ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }),
      },
    });
  } catch {
    return noindexHtml(await context.next());
  }
};
