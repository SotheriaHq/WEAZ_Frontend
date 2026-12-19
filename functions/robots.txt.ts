import { fetchWithTimeout, resolveApiBaseUrl } from './seo-shared';

const unavailable = () =>
  new Response('Robots directives temporarily unavailable', {
    status: 503,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '300',
    },
  });

export const onRequest: PagesFunction = async (context) => {
  try {
    const apiBase = resolveApiBaseUrl(context.env as Record<string, string>);
    const response = await fetchWithTimeout(`${apiBase}/public/seo/robots.txt`, {
      headers: { Accept: 'text/plain' },
      redirect: 'error',
    });

    const contentType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (response.status !== 200 || contentType !== 'text/plain') {
      return unavailable();
    }

    const body = await response.text();
    if (!body.trim()) {
      return unavailable();
    }

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return unavailable();
  }
};
