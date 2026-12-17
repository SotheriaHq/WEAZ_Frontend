import { fetchWithTimeout, resolveApiBaseUrl } from './seo-shared';

export const onRequest: PagesFunction = async (context) => {
  const requestOrigin = new URL(context.request.url).origin;
  const fallbackBody = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /studio/',
    'Disallow: /admin/',
    'Disallow: /checkout/',
    'Disallow: /bag/',
    'Disallow: /orders/',
    'Disallow: /messages/',
    'Disallow: /dashboard/',
    'Disallow: /settings/',
    'Disallow: /notifications/',
    'Disallow: /diagnostics/',
    'Disallow: /account/',
    'Disallow: /custom-orders/',
    'Disallow: /login',
    'Disallow: /signup',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /email/verify',
    'Disallow: /email/sign-in',
    '',
    `Sitemap: ${requestOrigin}/sitemap.xml`,
    '',
  ].join('\n');

  try {
    const apiBase = resolveApiBaseUrl(context.env as Record<string, string>);
    const response = await fetchWithTimeout(`${apiBase}/public/seo/robots.txt`, {
      headers: { Accept: 'text/plain' },
    });

    if (!response.ok) {
      throw new Error(`robots.txt upstream returned ${response.status}`);
    }

    const body = await response.text();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return new Response(fallbackBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }
};
