import { expect, test, type Page } from '@playwright/test';

const image = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#1e1b2e"/></svg>',
);
const item = (index: number) => ({
  id: `fixture-${index}`, sourceId: `fixture-${index}`, sourceType: 'PRODUCT', entityType: 'PRODUCT',
  title: `Fixture garment ${index}`, subtitle: 'Fixture',
  brand: { id: 'fixture-brand', name: 'Fixture Brand', logoUrl: null },
  media: { fileId: null, url: image, thumbnailUrl: image, type: 'IMAGE', alt: `Fixture garment ${index}` },
  price: { amount: 85000, saleAmount: null, effectiveAmount: 85000, currency: 'NGN' },
  availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
  category: { id: 'fixture-category', slug: 'fixture', name: 'Fixture' },
  tags: [], createdAt: '2026-11-20T10:00:00.000Z',
});
const items = Array.from({ length: 4 }, (_, index) => item(index));
const section = (key: string, title: string) => ({
  key, title, template: 'RAIL', layout: 'HORIZONTAL_RAIL', items,
  viewAll: { enabled: true, label: 'View all', availableSorts: ['newest'] },
});
const sections = [
  section('fresh-drops', 'Fresh Drops'), section('fixture-middle', 'Fixture middle'),
  section('fixture-return', 'Fixture return'), section('fixture-after', 'Fixture after'),
];
const facets = { audience: [], categories: [], categoryTypes: [], brands: [], tags: [], colors: [],
  sizes: [], fulfilment: [], onSale: [], inStockOnly: [], dimensions: [], price: null };
const list = { items, pagination: { hasNextPage: false, nextCursor: null },
  availableSorts: ['newest'], sort: { requested: null, effective: 'newest' },
  meta: { fallbackReason: null, notice: null }, total: items.length, facets };

async function setup(page: Page, rapidSection = false) {
  await page.addInitScript(() => {
    localStorage.setItem('aru.consent.v1', JSON.stringify({
      version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z',
    }));
    const calls: unknown[] = [];
    const original = window.scrollTo.bind(window);
    window.scrollTo = ((first: number | ScrollToOptions, second?: number) => {
      calls.push({ type: 'scrollTo', ms: Math.round(performance.now()), route: location.pathname + location.search, before: scrollY, target: typeof first === 'number' ? second : first.top });
      if (calls.length > 30) calls.shift();
      if (typeof first === 'number') original(first, second ?? 0);
      else original(first);
    }) as typeof window.scrollTo;
    for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown', 'popstate', 'pageshow']) {
      window.addEventListener(type, event => {
        calls.push({ type: event.type, ms: Math.round(performance.now()), route: location.pathname + location.search,
          y: scrollY, ...(event instanceof PageTransitionEvent ? { persisted: event.persisted } : {}) });
        if (calls.length > 30) calls.shift();
      }, { capture: true, passive: true });
    }
    Object.defineProperty(window, '__fixtureReturnScrollCalls', { value: calls });
  });
  let releaseImage: () => void = () => {};
  const delayedImage = new Promise<void>(resolve => { releaseImage = resolve; });
  let releaseSection: () => void = () => {};
  const delayedSection = new Promise<void>(resolve => { releaseSection = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (rapidSection && /\/assets\/MarketSectionComposedPage-[^/]+\.js$/.test(path)) await delayedSection;
    const reply = (data: unknown) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ statusCode: 200, message: 'OK', data }) });
    if (path.endsWith('/auth/profile') || path.endsWith('/auth/refresh')) return route.fulfill({ status: 401,
      contentType: 'application/json', body: '{"message":"Unauthorized"}' });
    if (path.endsWith('/market/page')) return reply({ generatedAt: new Date().toISOString(), epoch: 'fixture',
      metadata: { partial: false }, sections });
    if (path.endsWith('/market/catalog')) return reply(list);
    if (path.endsWith('/market/facets')) return reply(facets);
    const selected = sections.find(value => path.endsWith(`/market/sections/${value.key}`));
    if (selected && route.request().resourceType() !== 'document') return reply({
      ...list, section: { ...selected, pagination: list.pagination },
    });
    if (path.endsWith('/fixture-return-delayed.svg')) {
      await delayedImage;
      return route.fulfill({ status: 200, contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="330" height="220"><rect width="330" height="220" fill="purple"/></svg>' });
    }
    if (path.endsWith('/legal/versions') || path.endsWith('/legal/status')) return reply({});
    if (url.hostname !== '127.0.0.1') return route.abort();
    return route.continue();
  });
  await page.goto('/market', { waitUntil: 'domcontentloaded' });
  const consent = page.getByRole('button', { name: 'Accept all' });
  if (await consent.isVisible().catch(() => false)) await consent.click();
  return { releaseImage, releaseSection };
}

for (const width of [390, 1363]) {
  for (const destination of ['section', 'section-rapid', 'full-catalog'] as const) {
  test(`compact Market top controls: View All ${destination} returns to exact click anchor after delayed layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 936 });
    await page.emulateMedia({ reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
    const { releaseImage, releaseSection } = await setup(page, destination === 'section-rapid');
    const link = destination !== 'full-catalog'
      ? page.getByRole('link', { name: 'View all: Fixture return', exact: true })
      : page.locator('#market-all-pieces').getByRole('link', { name: 'View all', exact: true });
    await expect(link).toBeVisible({ timeout: 30_000 });
    // Place the actual link partway down the viewport; record the click-time
    // coordinates, not the scroll position before Playwright's auto-scroll.
    await link.evaluate(element => {
      window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top - window.innerHeight * 0.62, behavior: 'instant' });
      element.addEventListener('click', () => sessionStorage.setItem('fixture-return-sample', JSON.stringify({
        top: element.getBoundingClientRect().top, y: window.scrollY,
      })), { once: true });
    });
    await link.click();
    if (destination !== 'full-catalog') {
      await expect(page).toHaveURL(/\/market\/sections\/fixture-return/);
      if (destination === 'section') {
        // The home rail has the same title at level 2. Require the actual
        // destination heading and Back control, not the retained home.
        await expect(page.getByRole('heading', { level: 1, name: 'Fixture return', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Back to Market', exact: true })).toBeVisible();
      } else {
        expect(await page.getByRole('heading', { level: 1, name: 'Fixture return', exact: true }).count()).toBe(0);
      }
    } else {
      await expect(page).toHaveURL(/view=all/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
    }
    const back = page.goBack();
    await expect(page).not.toHaveURL(/view=all|\/market\/sections\//);
    releaseSection();
    await back;
    await expect(link).toBeVisible();
    const before = await page.evaluate(() => JSON.parse(sessionStorage.getItem('fixture-return-sample')!) as { top: number; y: number });
    const early = await link.evaluate(el => ({ top: el.getBoundingClientRect().top, y: window.scrollY, max: document.documentElement.scrollHeight - innerHeight }));
    // An image without dimensions in a preceding rail simulates the layout
    // change from late-decoded intrinsic media, without touching app data.
    await page.evaluate(() => {
      const prior = document.getElementById('market-section-fixture-middle')?.closest('section');
      if (!prior) throw new Error('Fixture preceding rail missing');
      const img = document.createElement('img');
      img.alt = 'Synthetic delayed media expansion';
      img.style.cssText = 'display:block;width:100%;height:auto;max-height:220px';
      img.src = '/fixture-return-delayed.svg';
      prior.append(img);
    });
    // Decode after the existing raw-scroll retry window, but within the
    // proposed bounded anchor recovery window.
    await page.waitForTimeout(1050);
    releaseImage();
    await page.waitForFunction(() => Array.from(document.images).some(img =>
      img.alt === 'Synthetic delayed media expansion' && img.complete && img.naturalHeight > 0));
    try {
      await expect.poll(() => link.evaluate((el, top) => Math.abs(el.getBoundingClientRect().top - top), before.top),
        { timeout: 2500 }).toBeLessThanOrEqual(2);
    } catch (error) {
      const late = await link.evaluate(el => ({ top: el.getBoundingClientRect().top, y: window.scrollY,
        max: document.documentElement.scrollHeight - innerHeight,
        calls: (window as Window & { __fixtureReturnScrollCalls?: unknown[] }).__fixtureReturnScrollCalls }));
      console.info('Return anchor fixture geometry', JSON.stringify({ before, early, late }));
      throw error;
    }
  });
  }
}
