import { expect, test, type Page } from '@playwright/test';

test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 393, height: 852 },
});

const CAT_DRESSES = '00000000-0000-4000-8000-000000000001';
const CAT_OUTERWEAR = '00000000-0000-4000-8000-000000000002';
const BRAND_DEOLA = '10000000-0000-4000-8000-000000000001';

const colorfulSvg = (bg: string, fg: string, label: string, w = 400, h = 520, textColor = '#ffffff') =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="${fg}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><text x="24" y="${h - 36}" font-size="24" font-weight="800" fill="${textColor}" font-family="sans-serif">${label}</text></svg>`,
  );

const MARKET_ITEMS = Array.from({ length: 10 }, (_, i) => ({
  id: `p-${i + 1}`,
  sourceId: `p-${i + 1}`,
  sourceType: 'PRODUCT',
  entityType: 'PRODUCT',
  title: `Vibrant Piece ${i + 1}`,
  subtitle: 'Lagos Studio',
  brand: { id: BRAND_DEOLA, name: 'Deola Atelier', logoUrl: null },
  media: {
    fileId: null,
    url: colorfulSvg(i % 2 === 0 ? '#7c3aed' : '#e11d48', i % 2 === 0 ? '#f59e0b' : '#06b6d4', `ITEM ${i + 1}`),
    thumbnailUrl: colorfulSvg(i % 2 === 0 ? '#7c3aed' : '#e11d48', i % 2 === 0 ? '#f59e0b' : '#06b6d4', `ITEM ${i + 1}`),
    type: 'IMAGE',
    alt: `Vibrant Piece ${i + 1}`,
  },
  price: { amount: 65000 + i * 5000, saleAmount: null, effectiveAmount: 65000 + i * 5000, currency: 'NGN' },
  availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
  category: { id: i % 2 === 0 ? CAT_DRESSES : CAT_OUTERWEAR, slug: i % 2 === 0 ? 'dresses' : 'outerwear', name: i % 2 === 0 ? 'Dresses' : 'Outerwear' },
  tags: ['silk'],
  createdAt: '2026-11-25T10:00:00.000Z',
}));

const BASE_FACETS = {
  audience: [
    { value: 'WOMEN', label: 'Womenswear', count: 6, disabled: false, categoryId: null },
    { value: 'MEN', label: 'Menswear', count: 4, disabled: false, categoryId: null },
  ],
  categories: [
    { value: CAT_DRESSES, label: 'Dresses', count: 5, disabled: false, categoryId: null },
    { value: CAT_OUTERWEAR, label: 'Outerwear', count: 5, disabled: false, categoryId: null },
  ],
  categoryTypes: [],
  brands: [{ value: BRAND_DEOLA, label: 'Deola Atelier', count: 10, disabled: false, categoryId: null }],
  tags: [{ value: 'silk', label: 'silk', count: 10, disabled: false, categoryId: null }],
  colors: [{ value: 'indigo', label: 'indigo', count: 5, disabled: false, categoryId: null }],
  sizes: [{ value: 'M', label: 'M', count: 10, disabled: false, categoryId: null }],
  fulfilment: [{ value: 'READY_TO_WEAR', label: 'Ready to wear', count: 10, disabled: false, categoryId: null }],
  onSale: [{ value: 'onSale', label: 'On sale', count: 2, disabled: false, categoryId: null }],
  inStockOnly: [{ value: 'inStockOnly', label: 'In stock', count: 10, disabled: false, categoryId: null }],
  dimensions: {},
  price: { min: 65000, max: 110000, count: 10, bands: [{ min: 60000, max: 115000, count: 10 }] },
};

const RUNWAY_RAW_ITEMS = [
  {
    id: 'media-1',
    collectionId: 'col-1',
    coverMediaId: 'media-1',
    mediaType: 'POST_IMAGE',
    mediaUrl: colorfulSvg('#f9a8d4', '#fde047', 'BRIGHT EDITORIAL LOOK', 390, 844, '#111827'),
    width: 390,
    height: 844,
    aspectRatio: 390 / 844,
    collection: {
      id: 'col-1',
      title: 'Solaris Silk Edit',
      description: 'High-contrast pastel editorial backdrop.',
      tags: ['discover'],
      owner: { id: BRAND_DEOLA, brandName: 'Deola Atelier', username: 'deolaatelier', verificationStatus: 'VERIFIED' },
    },
    threadsCount: 42,
    commentsCount: 7,
  },
];

async function installAppMocks(page: Page, theme: 'light' | 'dark') {
  const userProfile = {
    id: 'user-1',
    email: 'shopper@weaz.me',
    name: 'Shawn',
    username: 'shawn',
    role: 'USER',
    type: 'REGULAR',
    gender: 'MAN',
    themePreference: theme,
  };

  await page.addInitScript(
    ({ selectedTheme, profile }) => {
      window.localStorage.setItem(
        'aru.consent.v1',
        JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
      );
      window.localStorage.setItem(
        'wiez.consent',
        JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
      );
      window.localStorage.setItem('theme', selectedTheme);
      window.localStorage.setItem('wiez.theme', selectedTheme);
      window.localStorage.setItem('ARU_ACCESS_TOKEN', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c2VyLTEifQ.sig');
      window.localStorage.setItem('ARU_USER', JSON.stringify(profile));
      document.documentElement.classList.toggle('dark', selectedTheme === 'dark');
      document.documentElement.classList.toggle('light', selectedTheme !== 'dark');
    },
    { selectedTheme: theme, profile: userProfile },
  );

  await page.route('**/*', async (route) => {
    const req = route.request();
    const rtype = req.resourceType();
    const url = new URL(req.url());
    const { pathname } = url;

    if (
      rtype === 'document' ||
      rtype === 'script' ||
      rtype === 'stylesheet' ||
      rtype === 'font' ||
      rtype === 'image' ||
      url.protocol === 'data:'
    ) {
      return route.continue();
    }

    const ok = (data: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ statusCode: 200, message: 'OK', data }),
      });

    if (pathname.endsWith('/auth/profile') || pathname.endsWith('/auth/refresh')) {
      return ok({ accessToken: 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c2VyLTEifQ.sig', user: userProfile, ...userProfile });
    }
    if (pathname.endsWith('/feed/categories')) {
      return ok({
        categories: [
          { key: 'discover', label: 'Discover' },
          { key: 'explore', label: 'Explore' },
        ],
        defaults: { guest: 'discover', authenticatedReturningUser: 'discover' },
      });
    }
    if (pathname.endsWith('/collections/market')) {
      return ok({ items: RUNWAY_RAW_ITEMS, hasNextPage: false, nextCursor: null });
    }
    if (pathname.endsWith('/market/page')) {
      return ok({
        generatedAt: new Date().toISOString(),
        epoch: 'e-1',
        metadata: { partial: false },
        sections: [
          {
            key: 'fresh-drops',
            title: 'Fresh Drops',
            subtitle: 'Vibrant drops',
            template: 'RAIL',
            layout: 'HORIZONTAL_RAIL',
            items: MARKET_ITEMS.slice(0, 4),
            viewAll: { enabled: true, label: 'View all', availableSorts: ['newest', 'popular'] },
          },
        ],
      });
    }
    if (pathname.endsWith('/market/catalog')) {
      return ok({
        items: MARKET_ITEMS,
        pagination: { hasNextPage: false, nextCursor: null },
        availableSorts: ['popular', 'newest', 'price_asc', 'price_desc'],
        sort: { requested: null, effective: 'popular' },
        meta: { fallbackReason: null, notice: null },
        total: MARKET_ITEMS.length,
        facets: BASE_FACETS,
      });
    }
    if (pathname.endsWith('/market/facets')) {
      return ok(BASE_FACETS);
    }
    return ok({ items: [], lines: [], conversations: [], threads: [], total: 0, count: 0, unreadCount: 0 });
  });
}

async function applyTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => {
    document.documentElement.classList.toggle('dark', t === 'dark');
    document.documentElement.classList.toggle('light', t !== 'dark');
  }, theme);
}

async function dismissPrivacyDialog(page: Page) {
  const accept = page.getByRole('dialog', { name: 'Your privacy, your choice' }).getByRole('button', { name: 'Accept all' });
  if (await accept.isVisible().catch(() => false)) {
    await accept.click();
  }
}

test.describe('Island Bottom Nav Frosted Glass & Layering', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`keeps Island frosted, free of intermediate layers, with active droplet & scrolled clearance (${theme})`, async ({ page }) => {
      await installAppMocks(page, theme);

      await page.goto('/market', { waitUntil: 'domcontentloaded' });
      await page.addStyleTag({ content: '.tsqd-parent-container { display: none !important; }' });
      const nav = page.getByRole('navigation', { name: 'Primary navigation' });
      await expect(nav).toBeVisible({ timeout: 30_000 });
      await dismissPrivacyDialog(page);
      await applyTheme(page, theme);
      await expect(
        page.locator('#market-all-pieces').getByRole('heading', { name: 'Vibrant Piece 1', exact: true }),
      ).toBeVisible({ timeout: 15_000 });

      await page.evaluate(() => window.scrollTo(0, 480));
      await page.waitForTimeout(200);

      const marketProbe = await page.evaluate(() => {
        const navEl = document.querySelector('nav[aria-label="Primary navigation"]');
        const pill = navEl?.querySelector('.island-dock-pill') as HTMLElement | null;
        const glide = pill?.querySelector('.island-glide') as HTMLElement | null;
        if (!pill || !glide) return null;
        const cs = getComputedStyle(pill);
        const glideCS = getComputedStyle(glide);
        const rect = pill.getBoundingClientRect();
        const centerX = Math.round(window.innerWidth / 2);
        const centerY = Math.round(rect.top + rect.height / 2);
        const underPill = document.elementsFromPoint(centerX, centerY);
        const idxPill = underPill.indexOf(pill);
        const beneathPill = idxPill >= 0 ? underPill.slice(idxPill + 1) : [];
        const hasOpaqueIntermediate = beneathPill.some((el) => {
          const elCS = getComputedStyle(el);
          const isRoot = el.id === 'root' || el.tagName === 'BODY' || el.tagName === 'HTML' || el.classList.contains('wiez-shell-bg');
          return !isRoot && elCS.position === 'fixed' && elCS.backgroundColor !== 'rgba(0, 0, 0, 0)';
        });
        return {
          dataLens: pill.getAttribute('data-lg-lens'),
          backdrop: cs.backdropFilter || cs.webkitBackdropFilter,
          bg: cs.backgroundColor,
          rect: { top: rect.top, bottom: rect.bottom, height: rect.height },
          glideOpacity: glideCS.opacity,
          glideBackdrop: glideCS.backdropFilter || glideCS.webkitBackdropFilter,
          hasCardBehind: beneathPill.some((el) => el.closest('ul, #market-all-pieces') !== null),
          hasOpaqueIntermediate,
        };
      });

      expect(marketProbe).not.toBeNull();
      expect(marketProbe!.dataLens).toBe('on');
      expect(marketProbe!.backdrop).toContain('wiez-lens-');
      expect(marketProbe!.glideOpacity).toBe('1');
      expect(marketProbe!.glideBackdrop).toBe('none');
      expect(marketProbe!.hasCardBehind).toBe(true);
      expect(marketProbe!.hasOpaqueIntermediate).toBe(false);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      const bottomCheck = await page.evaluate(() => {
        const pillTop = document.querySelector('nav[aria-label="Primary navigation"] .island-dock-pill')?.getBoundingClientRect().top ?? 0;
        const footer = Array.from(document.querySelectorAll('p')).find((el) =>
          /you have seen all 10 pieces/i.test(el.textContent ?? ''),
        );
        return {
          pillTop,
          footerBottom: footer?.getBoundingClientRect().bottom ?? 9999,
        };
      });
      expect(bottomCheck.footerBottom).toBeLessThanOrEqual(bottomCheck.pillTop);

      const sizeChartsDirect = nav.getByRole('button', { name: 'Size Charts' });
      if (await sizeChartsDirect.isVisible().catch(() => false)) {
        await sizeChartsDirect.click();
      } else {
        await nav.getByRole('button', { name: 'More' }).click();
        const moreSheet = page.locator('#island-more-sheet');
        await expect(moreSheet).toBeVisible();
        await expect(moreSheet).toHaveAttribute('data-lg-lens', 'off');
        await moreSheet.getByRole('button', { name: 'Size Charts' }).click();
      }
      await expect(page).toHaveURL(/\/size-charts/);
      await applyTheme(page, theme);
      await page.evaluate(() => window.scrollTo(0, 260));
      await page.waitForTimeout(150);
      const chartsBackdrop = await page.evaluate(() => {
        const pill = document.querySelector('nav[aria-label="Primary navigation"] .island-dock-pill');
        return pill ? getComputedStyle(pill).backdropFilter : '';
      });
      expect(chartsBackdrop).toContain('wiez-lens-');

      await nav.getByRole('button', { name: 'Subs' }).click();
      await expect(page).toHaveURL(/\/subscriptions/);
      await applyTheme(page, theme);
      const subsOpacity = await page.evaluate(() => {
        const glide = document.querySelector('nav[aria-label="Primary navigation"] .island-glide');
        return glide ? getComputedStyle(glide).opacity : '0';
      });
      expect(subsOpacity).toBe('1');

      await nav.getByRole('button', { name: 'Runway' }).click();
      await expect(page).toHaveURL(/\/runway/);
      await applyTheme(page, theme);
      await expect(page.locator('.runway-reel-stage').first()).toBeVisible({ timeout: 15_000 });
      const runwayProbe = await page.evaluate(() => {
        const pill = document.querySelector('nav[aria-label="Primary navigation"] .island-dock-pill');
        if (!pill) return null;
        const rect = pill.getBoundingClientRect();
        const beneath = document.elementsFromPoint(Math.round(window.innerWidth / 2), Math.round(rect.top + rect.height / 2));
        return {
          backdrop: getComputedStyle(pill).backdropFilter,
          hasMediaStageBehind: beneath.some((el) => el.closest('.runway-reel-stage') !== null),
        };
      });
      expect(runwayProbe?.backdrop).toContain('wiez-lens-');
      expect(runwayProbe?.hasMediaStageBehind).toBe(true);
    });
  }

  test('hides mobile Island on desktop viewports (>= 1024px)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installAppMocks(page, 'light');
    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await dismissPrivacyDialog(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Market' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeHidden();
  });
});

test('aligns the mobile active Island indicator with the selected control across real routes, resizing and scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await installAppMocks(page, 'light');
  await page.goto('/market', { waitUntil: 'domcontentloaded' });
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  await expect(nav).toBeVisible({ timeout: 30_000 });
  await dismissPrivacyDialog(page);
  const align = async (label: string) => {
    await expect(nav.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect.poll(async () => nav.locator('.island-glide').evaluate((glide) => {
      const selected = glide.parentElement?.querySelector('button[aria-current="page"]');
      if (!selected) return { aligned: false, diagnostic: 'no selected dock control' };
      const a = selected.getBoundingClientRect(), b = glide.getBoundingClientRect();
      const values = [b.left - a.left, b.right - a.right, b.top - a.top, b.bottom - a.bottom];
      return { aligned: values.every(value => Math.abs(value) <= 1.5) && Number(getComputedStyle(glide).opacity) >= 0.99,
        diagnostic: values.map(value => Number(value.toFixed(2))) };
    }), { timeout: 5_000, message: `Indicator edges must follow ${label}` }).toMatchObject({ aligned: true });
  };
  const choose = async (label: string) => {
    const direct = nav.getByRole('button', { name: label, exact: true });
    if (!(await direct.isVisible().catch(() => false))) {
      await nav.getByRole('button', { name: /More sections/ }).click();
    }
    await direct.click();
  };
  for (const width of [320, 360, 390, 430, 320]) {
    await page.setViewportSize({ width, height: 760 });
    await align('Market');
    await page.evaluate(() => window.scrollTo(0, 420));
    await align('Market');
    await choose('Size Charts');
    await expect(page).toHaveURL(/\/size-charts/);
    await align('Size Charts');
    await choose('Market');
    await expect(page).toHaveURL(/\/market$/);
    await align('Market');
  }
});
