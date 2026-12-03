import { test, expect, type Page } from '@playwright/test';

test.use({
  storageState: { cookies: [], origins: [] },
});

async function dismissOverlays(page: Page) {
  await page.addStyleTag({ content: '.tsqd-parent-container { display: none !important; }' });
  const acceptBtn = page.getByRole('button', { name: 'Accept all' });
  if (await acceptBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await acceptBtn.click();
  }
}

const CANONICAL_40_NAMES = [
  'runway',
  'market',
  'bag',
  'charts',
  'inbox',
  'me',
  'search',
  'menu',
  'sort-filter',
  'more-options',
  'settings',
  'threads',
  'clip',
  'comments-chat',
  'custom-made',
  'dashboard',
  'orders',
  'customers-staff',
  'reviews',
  'analytics',
  'finance',
  'subscriptions',
  'released-funds',
  'held-funds',
  'reserved-funds',
  'bank-payout',
  'incoming-credits',
  'frozen-funds',
  'calendar',
  'business-identity',
  'protection',
  'location',
  'verification-seal',
  'store-open',
  'store-closed',
  'store-limited',
  'creative-free',
  'aso-oke',
  'aru',
  'igwe',
] as const;

test.describe('Phase 3 ARU 40-Icon Preview Gallery (P3-06 / P3-07)', () => {
  test('renders all 40 canonical icons across themes with reuse mappings and collection filters', async ({ page }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      localStorage.setItem('wiez-theme', 'light');
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/__preview/aru-icons', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('svg[data-aru-icon="runway"]').first()).toBeVisible({ timeout: 25000 });
    await dismissOverlays(page);

    const shotDir = process.env.CAPTURE_ARU_SCREENSHOTS_DIR;
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-gallery-top-light.png` });
    }

    for (const name of CANONICAL_40_NAMES) {
      const neutralSvg = page.locator(`svg[data-aru-icon="${name}"][data-aru-active="false"]`).first();
      const activeSvg = page.locator(`svg[data-aru-icon="${name}"][data-aru-active="true"]`).first();
      await expect(neutralSvg).toBeVisible();
      await expect(activeSvg).toBeVisible();
      const box = await activeSvg.boundingBox();
      expect(box && box.width >= 18 && box.height >= 18).toBeTruthy();
    }

    // Verify 40-icon handover banner, reuse mappings section, & utility context cards
    await expect(page.getByTestId('handover-reconciliation-banner')).toBeVisible();
    await expect(page.getByText('160/160 Parity Verified')).toBeVisible();
    await expect(page.getByText('2. Mandatory Reuse Mappings (`reuse.json`)')).toBeVisible();
    await expect(page.getByText('Studio Store').first()).toBeVisible();
    await expect(page.getByText('Partial Release').first()).toBeVisible();
    await expect(page.getByText('3. Utility Controls, Runway Chrome, Market Cards & Studio Context')).toBeVisible();

    // Filter collection chips (Finance = 10 icons, All 40 = 40 icons)
    await page.getByRole('button', { name: 'Finance (10)' }).click();
    await expect(page.locator('[data-testid^="icon-card-"]')).toHaveCount(10);
    await page.getByRole('button', { name: 'All 40' }).click();
    await expect(page.locator('[data-testid^="icon-card-"]')).toHaveCount(40);

    // Verify reduced-motion compatibility and light/dark theme toggle
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('gallery-theme-dark').click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-gallery-top-dark.png` });
      await page.getByText('2. Mandatory Reuse Mappings').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shotDir}/p3-40-gallery-reuse-utilities-dark.png` });
    }
  });

  test('verifies Phase 4 interactive engagement icons, motion states, reduced-motion & rapid-tap idempotency', async ({ page }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      localStorage.setItem('wiez-theme', 'light');
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/__preview/aru-icons', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('phase4-engagement-showcase')).toBeVisible({ timeout: 25000 });
    await dismissOverlays(page);

    const threadsDemo = page.getByTestId('p4-threads-demo');
    await expect(threadsDemo).toContainText('Thread · 18');
    await threadsDemo.click();
    await expect(threadsDemo).toContainText('Threaded · 19');
    await expect(threadsDemo.locator('svg[data-aru-icon="threads"][data-aru-active="true"]')).toBeVisible();
    await expect(threadsDemo.locator('[data-thread-state="adding"]')).toBeVisible();
    await threadsDemo.click();
    await expect(threadsDemo).toContainText('Thread · 18');

    const clipDemo = page.getByTestId('p4-clip-demo');
    const clipBeforeBox = await clipDemo.boundingBox();
    await clipDemo.click();
    await expect(clipDemo).toContainText('Clipped');
    await expect(clipDemo.locator('svg[data-aru-icon="clip"][data-aru-active="true"]')).toBeVisible();
    const clipAfterBox = await clipDemo.boundingBox();
    expect(Math.abs((clipAfterBox?.height ?? 0) - (clipBeforeBox?.height ?? 0))).toBeLessThanOrEqual(2);

    const commentsDemo = page.getByTestId('p4-comments-demo');
    await commentsDemo.click();
    await expect(commentsDemo).toContainText('Sheet Open · 14');
    await expect(commentsDemo.locator('svg[data-aru-icon="comments-chat"][data-aru-active="true"]')).toBeVisible();

    const bagDemo = page.getByTestId('p4-bag-demo');
    await expect(bagDemo.locator('.bag-pulse-core svg[data-aru-icon="bag"]')).toBeVisible();
    await bagDemo.click();
    await expect(bagDemo).toContainText('Bagging…');
    await expect(bagDemo.locator('.bag-pulse-bagging')).toBeVisible();
    await bagDemo.click();
    await expect(bagDemo).toContainText('In Bag');
    await expect(bagDemo.locator('.bag-pulse-core svg[data-aru-icon="bag"][data-aru-active="true"]')).toBeVisible();

    const customDemo = page.getByTestId('p4-custom-demo');
    await expect(customDemo.locator('svg[data-aru-icon="custom-made"][data-aru-active="true"]')).toBeVisible();
    await expect(customDemo).toContainText('6');

    const shotDir = process.env.CAPTURE_ARU_SCREENSHOTS_DIR;
    if (shotDir) {
      await page.getByTestId('phase4-engagement-showcase').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shotDir}/p4-gallery-engagement-light.png` });
      await page.getByTestId('gallery-theme-dark').click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await page.screenshot({ path: `${shotDir}/p4-gallery-engagement-dark.png` });
      await page.getByTestId('gallery-theme-light').click();
    }

    // Reduced motion still toggles states crisply without breakage
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await threadsDemo.click();
    await expect(threadsDemo).toContainText('Threaded · 19');
  });

  test('verifies Phase 5 verification seal, store open/closed/limited & tier badges showcase across light/dark', async ({ page }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      localStorage.setItem('wiez-theme', 'light');
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/__preview/aru-icons', { waitUntil: 'domcontentloaded' });
    const showcase = page.getByTestId('phase5-badges-showcase');
    await expect(showcase).toBeVisible({ timeout: 25000 });
    await dismissOverlays(page);

    // Explicitly marked simulated state & default Verified + Open + ARU state
    await expect(showcase.getByText('Simulated Preview State', { exact: true })).toBeVisible();
    const simHeader = page.getByTestId('p5-brand-sim-header');
    await expect(simHeader.locator('svg[data-aru-icon="verification-seal"]')).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="store-open"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="store-closed"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="store-limited"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="creative-free"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="aso-oke"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="aru"]').first()).toBeVisible();
    await expect(showcase.locator('svg[data-aru-icon="igwe"]').first()).toBeVisible();

    // Interactive state switches: Unverified hides verification seal in simulation header; store switches OPEN -> CLOSED -> LIMITED
    await page.getByTestId('p5-toggle-verified').click();
    await expect(simHeader.locator('svg[data-aru-icon="verification-seal"]')).toHaveCount(0);
    await page.getByTestId('p5-toggle-verified').click();
    await expect(simHeader.locator('svg[data-aru-icon="verification-seal"]')).toHaveCount(1);

    await page.getByTestId('p5-store-closed').click();
    await expect(simHeader.locator('[data-store-status="CLOSED"] svg[data-aru-icon="store-closed"]')).toBeVisible();
    await page.getByTestId('p5-store-pending_verification').click();
    await expect(simHeader.locator('[data-store-status="LIMITED"] svg[data-aru-icon="store-limited"]')).toBeVisible();
    await page.getByTestId('p5-store-open').click();

    await page.getByTestId('p5-tier-igwe').click();
    await expect(simHeader.locator('[data-tier-key="IGWE"] svg[data-aru-icon="igwe"]')).toBeVisible();
    await page.getByTestId('p5-tier-unknown').click();
    await expect(simHeader.locator('svg[data-aru-icon="igwe"]')).toHaveCount(0);

    const shotDir = process.env.CAPTURE_ARU_SCREENSHOTS_DIR;
    if (shotDir) {
      await showcase.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shotDir}/p5-gallery-badges-light.png` });
      await page.getByTestId('gallery-theme-dark').click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await page.screenshot({ path: `${shotDir}/p5-gallery-badges-dark.png` });
      await page.getByTestId('gallery-theme-light').click();
    }
  });

  test('renders real IslandBottomNav over scrolling content and opens More sheet in Studio preset on mobile', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('wiez-theme', 'light');
    });

    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/__preview/aru-icons', { waitUntil: 'domcontentloaded' });

    const nav = page.locator('nav[aria-label="Phase 3 Icon Preview Navigation"]');
    await expect(nav).toBeVisible({ timeout: 25000 });
    await dismissOverlays(page);

    const shotDir = process.env.CAPTURE_ARU_SCREENSHOTS_DIR;

    // Tapping a visible chip switches active state inside real IslandBottomNav
    const chartsChip = nav.getByRole('button', { name: /Charts/i });
    await chartsChip.click();
    await expect(chartsChip.locator('svg[data-aru-icon="charts"][data-aru-active="true"]')).toBeVisible();

    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-island-shopper-light.png` });
    }

    // Switch to Studio preset & inspect More overflow sheet (reusing customers-staff)
    await page.getByRole('button', { name: 'Studio Dock + More' }).click();
    const moreBtn = nav.locator('button[aria-label^="More sections"]');
    await expect(moreBtn).toBeVisible();
    await moreBtn.click();
    await expect(page.locator('#island-more-sheet')).toBeVisible();

    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-island-studio-more-light.png` });
    }

    await page.locator('#island-more-sheet').getByRole('button', { name: /Customers/i }).click();
    await expect(nav.getByRole('button', { name: /Customers/i }).locator('svg[data-aru-icon="customers-staff"][data-aru-active="true"]')).toBeVisible();
  });

  test('verifies Web P3-07 Market & Runway custom ARU vector icons on mobile viewport', async ({ page }) => {
    const shotDir = process.env.CAPTURE_ARU_SCREENSHOTS_DIR;
    const svgImg =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6015e2"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><rect width="400" height="520" fill="url(#m)"/></svg>');

    await page.addInitScript(() => {
      localStorage.setItem('wiez-theme', 'light');
      localStorage.setItem(
        'aru.consent.v1',
        JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
      );
      localStorage.setItem(
        'wiez.consent',
        JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
      );
    });
    await page.setViewportSize({ width: 393, height: 852 });

    await page.route('**/*', async (route) => {
      const reqUrl = new URL(route.request().url());
      if ((reqUrl.hostname === '127.0.0.1' || reqUrl.hostname === 'localhost') && ['5173', '5174', '5175'].includes(reqUrl.port)) {
        return route.continue();
      }
      const { pathname } = reqUrl;
      if (pathname.endsWith('/auth/profile') || pathname.endsWith('/auth/refresh')) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      }
      if (pathname.endsWith('/market/page')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 200,
            message: 'OK',
            data: {
              generatedAt: new Date().toISOString(),
              epoch: 'e-1',
              metadata: { partial: false },
              sections: [
                {
                  key: 'fresh-drops',
                  title: 'Fresh Drops',
                  subtitle: 'Curated pieces',
                  template: 'RAIL',
                  layout: 'HORIZONTAL_RAIL',
                  items: [
                    {
                      id: 'p-1',
                      sourceId: 'p-1',
                      sourceType: 'PRODUCT',
                      entityType: 'PRODUCT',
                      title: 'Silk Adire Slip Dress',
                      subtitle: 'Deola Atelier',
                      brand: { id: 'b-1', name: 'Deola Atelier', logoUrl: null },
                      media: { fileId: null, url: svgImg, thumbnailUrl: svgImg, type: 'IMAGE', alt: 'Silk Adire Slip Dress' },
                      price: { amount: 85000, saleAmount: null, effectiveAmount: 85000, currency: 'NGN' },
                      availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
                      category: { id: 'c-1', slug: 'dresses', name: 'Dresses' },
                      tags: [],
                      createdAt: '2026-11-20T10:00:00.000Z',
                    },
                  ],
                  viewAll: { enabled: true, label: 'View all', availableSorts: ['newest'] },
                },
              ],
            },
          }),
        });
      }
      if (pathname.endsWith('/market/facets')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 200,
            message: 'OK',
            data: {
              audience: [{ value: 'WOMEN', label: 'Womenswear', count: 1, disabled: false, categoryId: null }],
              categories: [{ value: 'c-1', label: 'Dresses', count: 1, disabled: false, categoryId: null }],
              categoryTypes: [],
              brands: [],
              tags: [],
              colors: [],
              sizes: [],
              fulfilment: [],
              onSale: [],
              inStockOnly: [],
              dimensions: {},
              price: { min: 85000, max: 85000, count: 1, bands: [] },
            },
          }),
        });
      }
      if (pathname.endsWith('/market/catalog')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 200,
            message: 'OK',
            data: {
              items: [],
              nextCursor: null,
              hasMore: false,
            },
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: {} }) });
    });

    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main svg[data-aru-icon="search"]').first()).toBeVisible({ timeout: 25000 });
    await expect(page.locator('main svg[data-aru-icon="sort-filter"]').first()).toBeVisible();
    await dismissOverlays(page);

    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-market-mobile-light.png` });
    }

    await page.evaluate(() => {
      localStorage.setItem('wiez-theme', 'dark');
    });
    await page.goto('/runway', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('svg[data-aru-icon="menu"]:visible').first()).toBeVisible({ timeout: 25000 });
    await expect(page.locator('svg[data-aru-icon="search"]:visible').first()).toBeVisible();
    await dismissOverlays(page);

    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/p3-40-runway-mobile-dark.png` });
    }
  });
});
