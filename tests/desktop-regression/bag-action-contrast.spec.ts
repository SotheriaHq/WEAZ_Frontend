import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const image = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#1e1b2e"/></svg>',
);
const item = {
  id: 'fixture-bag-contrast', sourceId: 'fixture-bag-contrast', sourceType: 'PRODUCT', entityType: 'PRODUCT',
  title: 'Synthetic garment for bag contrast', brand: { id: 'fixture-brand', name: 'Fixture Brand', logoUrl: null },
  media: { fileId: null, url: image, thumbnailUrl: image, type: 'IMAGE', alt: 'Synthetic garment' },
  price: { amount: 85000, saleAmount: null, effectiveAmount: 85000, currency: 'NGN' },
  availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
  category: { id: 'fixture-category', slug: 'fixture', name: 'Fixture' }, tags: [], createdAt: '2026-11-20T10:00:00.000Z',
};
const facets = { audience: [], categories: [], categoryTypes: [], brands: [], tags: [], colors: [],
  sizes: [], fulfilment: [], onSale: [], inStockOnly: [], dimensions: [], price: null };
async function setup(page: Page, dark: boolean) {
  await page.addInitScript(dark => {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
    localStorage.setItem('wiez.theme', dark ? 'dark' : 'light');
    localStorage.setItem('aru.consent.v1', JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false }));
  }, dark);
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(request.resourceType()))) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json',
      body: JSON.stringify({ statusCode: 200, message: 'OK', data }) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.endsWith('/auth/profile') || path.endsWith('/auth/refresh')) return route.fulfill({ status: 401, headers, contentType: 'application/json', body: '{"message":"Unauthorized"}' });
    if (request.method() !== 'GET') return route.abort();
    if (path.endsWith('/market/page')) return ok({ generatedAt: new Date().toISOString(), epoch: 'fixture', metadata: { partial: false },
      sections: [{ key: 'fresh-drops', title: 'Fresh Drops', template: 'RAIL', layout: 'HORIZONTAL_RAIL', items: [item],
        viewAll: { enabled: true, label: 'View all', availableSorts: ['newest'] } }] });
    if (path.endsWith('/market/catalog')) return ok({ items: [item], pagination: { hasNextPage: false, nextCursor: null },
      availableSorts: ['newest'], sort: { requested: null, effective: 'newest' }, meta: { fallbackReason: null, notice: null }, total: 1, facets });
    if (path.endsWith('/market/facets')) return ok(facets);
    if (['image','font','media'].includes(request.resourceType())) return route.abort();
    return ok({});
  });
  await page.goto('/market');
  const consent = page.getByRole('button', { name: 'Reject optional' });
  if (await consent.isVisible().catch(() => false)) await consent.click();
}

for (const width of [390, 1363]) {
  test(`active Bag It glyph retains gold silhouette and pulse at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 936 });
    await page.emulateMedia({ reducedMotion: 'no-preference', colorScheme: width === 390 ? 'light' : 'dark' });
    await setup(page, width !== 390);
    const button = page.getByRole('button', { name: 'Bag It', exact: true }).first();
    await expect(button).toBeVisible({ timeout: 30_000 });
    const glyph = button.locator('svg[data-aru-icon="bag"]');
    await expect(glyph).toHaveAttribute('data-aru-active', 'true');
    const front = glyph.locator('path[d="M20 36H90L86 115L12 105Z"]');
    await expect(front).toHaveAttribute('fill', /url\(#aru-icon-bag-g-/);
    await expect(front).toHaveAttribute('stroke', '#fff3c6');
    // The purple/neutral side retains the existing state accent rather than
    // recolouring the entire bag to the action background.
    const side = glyph.locator('path[d="M20 36H90L108 48L102 108L86 115L12 105Z"]');
    await expect(side).toHaveAttribute('fill', /url\(#aru-icon-bag-s-/);
    const animated = () => button.evaluate(el => [el, ...el.querySelectorAll('*')].some(node =>
      /bag|heartbeat/i.test(getComputedStyle(node).animationName) && getComputedStyle(node).animationName !== 'none'));
    await expect.poll(animated).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(animated).toBe(false);
  });
}
