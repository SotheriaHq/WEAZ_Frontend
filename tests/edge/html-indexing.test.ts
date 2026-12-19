import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/_middleware';

type Env = Parameters<typeof onRequest>[0]['env'];
const launchEnv: Env = { VITE_APP_ENV: 'production', SEO_PUBLIC_ORIGIN: 'https://public.example.test' };

const request = (url: string, env: Env = {}, userAgent = 'ExampleBrowser') => onRequest({
  request: new Request(url, { headers: { 'User-Agent': userAgent } }),
  env,
  next: async () => new Response('<html><head><meta name="robots" content="noindex,nofollow"></head></html>', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  }),
} as Parameters<typeof onRequest>[0]);

afterEach(() => { vi.unstubAllGlobals(); });

describe('HTML indexing boundary', () => {
  it('does not emit an indexable or host-canonical static shell', () => {
    const shell = readFileSync('index.html', 'utf8');
    expect(shell).toContain('<meta name="robots" content="noindex,nofollow" />');
    expect(shell).not.toMatch(/rel="canonical"/i);
  });

  it.each(['ExampleBrowser', 'Googlebot', 'OAI-SearchBot'])('keeps an unknown host noindex for %s', async (agent) => {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const response = await request('https://preview.example.test/', launchEnv, agent);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('keeps SIT discovery closed even when its origin is mistakenly configured', async () => {
    const env = { ...launchEnv, VITE_APP_ENV: 'sit' };
    const robots = await request('https://public.example.test/robots.txt', env);
    const sitemap = await request('https://public.example.test/sitemap.xml', env);
    expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
    expect(sitemap.status).toBe(404);
  });

  it('keeps sensitive pages private regardless of the public site configuration', async () => {
    const response = await request('https://public.example.test/admin', launchEnv, 'Googlebot');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('returns healthy SEO HTML for a crawler on the approved production origin', async () => {
    const upstream = vi.fn(async () => new Response('<html><head><title>Public</title></head></html>', {
      headers: { 'Content-Type': 'text/html' },
    }));
    vi.stubGlobal('fetch', upstream);
    const response = await request('https://public.example.test/', launchEnv, 'Googlebot');
    expect(response.headers.has('X-Robots-Tag')).toBe(false);
    expect(await response.text()).toContain('<title>Public</title>');
    expect(upstream).toHaveBeenCalledOnce();
  });

  it('does not index the fallback when the approved host has an SEO backend error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Unavailable', { status: 503 })));
    const response = await request('https://public.example.test/', launchEnv, 'Googlebot');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(await response.text()).toContain('noindex,nofollow');
  });
});
