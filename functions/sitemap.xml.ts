import { fetchWithTimeout, resolveApiBaseUrl } from './seo-shared';

export const onRequest: PagesFunction = async (context) => {
  try {
    const apiBase = resolveApiBaseUrl(context.env as Record<string, string>);
    const response = await fetchWithTimeout(
      `${apiBase}/public/seo/sitemap.xml`,
      { headers: { Accept: 'application/xml' } },
      10_000,
    );

    if (!response.ok) {
      throw new Error(`sitemap upstream returned ${response.status}`);
    }

    const body = await response.text();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=900',
      },
    });
  } catch {
    return new Response('Sitemap temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '300',
      },
    });
  }
};
