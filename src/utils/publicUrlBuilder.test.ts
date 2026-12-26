import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCollectionUrl, buildDesignUrl, buildOrderUrl, buildProductUrl, buildProfileUrl, buildStorefrontUrl, getAppBaseUrl, resolvePublicAppOrigin } from './publicUrlBuilder';

const config = vi.hoisted(() => ({ appUrl: 'https://wiez.pages.dev' }));
vi.mock('@/config/env', () => ({ env: config }));

afterEach(() => {
  config.appUrl = 'https://wiez.pages.dev';
  vi.unstubAllGlobals();
});

describe('canonical public links', () => {
  it('reconciles the exact retired Pages hostname only on the actual canonical SIT host', () => {
    expect(resolvePublicAppOrigin('https://wiez.pages.dev/', 'https://weaz.me')).toBe('https://weaz.me');
    expect(resolvePublicAppOrigin('https://wiez.pages.dev', 'https://weaz.me.example.invalid')).toBe('https://wiez.pages.dev');
    expect(resolvePublicAppOrigin('https://wiez.pages.dev', 'https://preview.example.invalid')).toBe('https://wiez.pages.dev');
  });

  it('preserves validated HTTPS deployment origins instead of overriding them from runtime', () => {
    expect(resolvePublicAppOrigin('https://aru.example.invalid/', 'https://weaz.me')).toBe('https://aru.example.invalid');
    expect(resolvePublicAppOrigin('https://preview.example.invalid:8443', 'https://weaz.me')).toBe('https://preview.example.invalid:8443');
    expect(resolvePublicAppOrigin('https://weaz.me', 'https://wiez.pages.dev')).toBe('https://weaz.me');
  });

  it.each(['javascript:alert(1)', 'data:text/plain,test', 'http://untrusted.example.invalid', 'https://user:secret@example.invalid', 'https://weaz.me?redirect=bad', 'not a URL'])('rejects invalid or unsafe configured origin %s', input => {
    expect(resolvePublicAppOrigin(input, 'https://weaz.me')).toBe('https://weaz.me');
  });

  it('keeps explicit loopback development and browser fallback available', () => {
    expect(resolvePublicAppOrigin('http://localhost:3000/', 'https://weaz.me')).toBe('http://localhost:3000');
    expect(resolvePublicAppOrigin(undefined, 'http://127.0.0.1:4181')).toBe('http://127.0.0.1:4181');
    expect(resolvePublicAppOrigin(undefined, undefined)).toBe('http://localhost:5173');
  });

  it('generates the same canonical destination for profile share and QR, preserving every public deep-link path', () => {
    vi.stubGlobal('window', { location: { origin: 'https://weaz.me' } });
    expect(getAppBaseUrl()).toBe('https://weaz.me');
    expect(buildProfileUrl({ id: 'fixture-01', username: 'synthetic-qa' })).toBe('https://weaz.me/u/synthetic-qa');
    expect(buildProfileUrl({ id: 'fixture-01' })).toBe('https://weaz.me/profile/fixture-01');
    expect(buildStorefrontUrl({ username: 'fixture atelier' })).toBe('https://weaz.me/brand/fixture%20atelier');
    expect(buildProductUrl({ slug: 'fixture-product' })).toBe('https://weaz.me/p/fixture-product');
    expect(buildDesignUrl({ id: 'design-01', legacyCollectionId: 'collection-01' })).toBe('https://weaz.me/designs/design-01?legacyCollectionId=collection-01');
    expect(buildCollectionUrl('collection-01')).toBe('https://weaz.me/collections/collection-01');
    expect(buildOrderUrl('order-01')).toBe('https://weaz.me/orders/order-01');
  });
});
