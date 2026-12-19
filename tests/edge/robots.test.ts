import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/robots.txt';

const serve = async (fetcher: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal('fetch', fetcher);
  return onRequest({
    request: new Request('https://shop.example.test/robots.txt'),
    env: { VITE_API_BASE_URL: 'https://api.example.test' },
  } as Parameters<typeof onRequest>[0]);
};

afterEach(() => vi.unstubAllGlobals());

describe('robots upstream fallback', () => {
  it.each([
    'User-agent: *\nAllow: /\n\nSitemap: https://shop.example.test/sitemap.xml\n',
    'User-agent: *\nDisallow: /\n',
  ])('preserves healthy directives verbatim', async (body) => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }),
    );

    const response = await serve(fetcher);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(body);
    expect(fetcher).toHaveBeenCalledWith('https://api.example.test/public/seo/robots.txt', expect.objectContaining({
      headers: { Accept: 'text/plain' },
      redirect: 'error',
    }));
  });

  const failedUpstreams = [
    ['network failure', () => Promise.reject(new Error('Unavailable'))],
    ['upstream error', async () => new Response('Unavailable', { status: 503 })],
    ['unexpected HTML', async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })],
    ['empty directives', async () => new Response('  ', { headers: { 'Content-Type': 'text/plain' } })],
  ] as const;

  it.each(failedUpstreams)('returns a retryable unavailable response for %s', async (_kind, fetcher) => {
    const response = await serve(vi.fn(fetcher));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Retry-After')).toBe('300');
    expect(await response.text()).not.toMatch(/allow:|sitemap:/i);
  });
});
