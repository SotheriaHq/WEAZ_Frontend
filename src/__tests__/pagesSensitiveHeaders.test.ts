import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/_middleware';
import { onRequestGet } from '../../functions/api/location';

describe('Pages sensitive response headers', () => {
  it.each(['/email/verify', '/email/sign-in', '/email/reset', '/change-email/confirm', '/studio/store', '/admin', '/orders/one'])(
    'protects the response on %s without changing its status, body or CSP',
    async (path) => {
      const next = vi.fn().mockResolvedValue(new Response('fixture', {
        status: 401,
        headers: {
          'Cloudflare-CDN-Cache-Control': 'public, max-age=90',
          'Content-Security-Policy': "default-src 'self'",
        },
      }));
      const response = await onRequest({ request: new Request('https://example.invalid' + path), next } as never);
      expect(response.status).toBe(401);
      expect(await response.text()).toBe('fixture');
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBeNull();
      expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'self'");
    },
  );
  it('does not change ordinary public caching', async () => {
    const result = new Response('fixture', { headers: { 'Cache-Control': 'public, max-age=60' } });
    expect(await onRequest({ request: new Request('https://example.invalid/market'), next: async () => result } as never)).toBe(result);
  });
  it('sets privacy headers on the Functions-generated location response', async () => {
    const response = await onRequestGet({ request: new Request('https://example.invalid/api/location') } as never);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
  });
});
