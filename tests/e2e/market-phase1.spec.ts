import { expect, test, type Locator, type Page } from '@playwright/test';

const CAT_DRESSES = '00000000-0000-4000-8000-000000000001';
const CAT_OUTERWEAR = '00000000-0000-4000-8000-000000000002';
const CAT_ACCESSORIES = '00000000-0000-4000-8000-000000000003';
const BRAND_DEOLA = '10000000-0000-4000-8000-000000000001';

const IMG_FIXTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#1e1b2e"/></svg>');

const ratioFixture = (width: number, height: number) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#514668"/></svg>`);

const ITEMS = [
  {
    id: 'p-1',
    sourceId: 'p-1',
    sourceType: 'PRODUCT',
    entityType: 'PRODUCT',
    title: 'Silk Adire Slip Dress',
    subtitle: 'Hand-dyed in Abeokuta',
    brand: { id: BRAND_DEOLA, name: 'Deola Atelier', logoUrl: null },
    media: { fileId: null, url: IMG_FIXTURE, thumbnailUrl: IMG_FIXTURE, type: 'IMAGE', alt: 'Silk Adire Slip Dress' },
    price: { amount: 85000, saleAmount: null, effectiveAmount: 85000, currency: 'NGN' },
    availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
    category: { id: CAT_DRESSES, slug: 'dresses', name: 'Dresses' },
    tags: ['adire'],
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 'p-2',
    sourceId: 'p-2',
    sourceType: 'PRODUCT',
    entityType: 'PRODUCT',
    title: 'Indigo Trench Coat',
    subtitle: 'Tailored cotton canvas',
    brand: { id: BRAND_DEOLA, name: 'Deola Atelier', logoUrl: null },
    media: { fileId: null, url: IMG_FIXTURE, thumbnailUrl: IMG_FIXTURE, type: 'IMAGE', alt: 'Indigo Trench Coat' },
    price: { amount: 145000, saleAmount: null, effectiveAmount: 145000, currency: 'NGN' },
    availability: { totalStock: 3, customOrderEnabled: true, standardCheckoutEnabled: true, isOnSale: false },
    category: { id: CAT_OUTERWEAR, slug: 'outerwear', name: 'Outerwear' },
    tags: ['indigo'],
    createdAt: '2026-11-21T10:00:00.000Z',
  },
  {
    id: 'p-3',
    sourceId: 'p-3',
    sourceType: 'PRODUCT',
    entityType: 'PRODUCT',
    title: 'Beaded Raffia Tote',
    subtitle: 'Handwoven detail',
    brand: { id: BRAND_DEOLA, name: 'Deola Atelier', logoUrl: null },
    media: { fileId: null, url: IMG_FIXTURE, thumbnailUrl: IMG_FIXTURE, type: 'IMAGE', alt: 'Beaded Raffia Tote' },
    price: { amount: 42000, saleAmount: 35000, effectiveAmount: 35000, currency: 'NGN' },
    availability: { totalStock: 8, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: true },
    category: { id: CAT_ACCESSORIES, slug: 'accessories', name: 'Accessories' },
    tags: ['raffia'],
    createdAt: '2026-11-22T10:00:00.000Z',
  },
];

const BASE_FACETS = {
  audience: [
    { value: 'WOMEN', label: 'Womenswear', count: 2, disabled: false, categoryId: null },
    { value: 'MEN', label: 'Menswear', count: 1, disabled: false, categoryId: null },
  ],
  categories: [
    { value: CAT_DRESSES, label: 'Dresses', count: 1, disabled: false, categoryId: null },
    { value: CAT_OUTERWEAR, label: 'Outerwear', count: 1, disabled: false, categoryId: null },
    { value: CAT_ACCESSORIES, label: 'Accessories', count: 1, disabled: false, categoryId: null },
  ],
  categoryTypes: [],
  brands: [{ value: BRAND_DEOLA, label: 'Deola Atelier', count: 3, disabled: false, categoryId: null }],
  tags: [{ value: 'adire', label: 'adire', count: 1, disabled: false, categoryId: null }],
  colors: [{ value: 'indigo', label: 'indigo', count: 2, disabled: false, categoryId: null }],
  sizes: [{ value: 'M', label: 'M', count: 3, disabled: false, categoryId: null }],
  fulfilment: [{ value: 'READY_TO_WEAR', label: 'Ready to wear', count: 3, disabled: false, categoryId: null }],
  onSale: [{ value: 'onSale', label: 'On sale', count: 1, disabled: false, categoryId: null }],
  inStockOnly: [{ value: 'inStockOnly', label: 'In stock', count: 3, disabled: false, categoryId: null }],
  dimensions: {},
  price: { min: 35000, max: 145000, count: 3, bands: [{ min: 30000, max: 100000, count: 2 }] },
};

async function installMarketMocks(page: Page, options: { catalogErrorOnce?: boolean; localOnly?: boolean; expandedFixture?: boolean; heterogeneousFixture?: boolean; manyFilterChips?: boolean } = {}) {
  const fixtureFacets = options.manyFilterChips
    ? { ...BASE_FACETS, tags: Array.from({ length: 15 }, (_, index) => ({
        value: `tag-${index + 1}`, label: `Fabric detail ${index + 1}`, count: 1, disabled: false, categoryId: null,
      })) }
    : BASE_FACETS;
  let errorNextCatalog = Boolean(options.catalogErrorOnce);
  const catalogRequests: string[] = [];
  const facetsRequests: string[] = [];
  const baseItems = options.heterogeneousFixture ? ITEMS.map((item, index) => {
    const [width, height] = [[400, 500], [640, 420], [620, 620]][index];
    const image = ratioFixture(width, height);
    return {
      ...item,
      media: { ...item.media, url: image, thumbnailUrl: image, ...(index === 1 ? { width, height } : {}) },
      ...(index === 2 ? { brand: { ...item.brand, acceptsOrders: false } } : {}),
      ...(index === 1 ? {
        title: 'Exceptionally Long Handwoven Indigo and Copper Ceremony Tailored Coat with Extended Title',
        brand: { ...item.brand, name: 'Deola Atelier Heritage Design Collective' },
        price: { ...item.price, amount: 180000, saleAmount: 145000, effectiveAmount: 145000 },
        availability: { ...item.availability, isOnSale: true },
      } : {}),
    };
  }) : ITEMS;
  const catalogItems = options.expandedFixture
    ? [...baseItems, ...Array.from({ length: 3 }, (_, index) => ({
        ...ITEMS[0], id: `fixture-extra-${index}`, sourceId: `fixture-extra-${index}`, title: `Fixture extra piece ${index + 1}`,
      }))]
    : baseItems;
  const styles = Array.from({ length: 5 }, (_, index) => ({
    ...ITEMS[index % ITEMS.length], id: `fixture-style-${index}`, sourceId: `fixture-style-${index}`,
    entityType: 'CATEGORY', sourceType: 'MIXED', title: `Fixture style ${index + 1}`,
  }));

  await page.addInitScript(() => {
    window.localStorage.setItem(
      'aru.consent.v1',
      JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
    );
    window.localStorage.setItem(
      'wiez.consent',
      JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00.000Z' }),
    );
  });

  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const { pathname, searchParams } = url;

    if (pathname.endsWith('/auth/profile') || pathname.endsWith('/auth/refresh')) {
      return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
    }
    if (pathname.endsWith('/legal/versions') || pathname.endsWith('/legal/status')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: {} }) });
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
                subtitle: 'Just added',
                template: 'RAIL',
                layout: 'HORIZONTAL_RAIL',
                items: options.heterogeneousFixture ? baseItems : baseItems.slice(0, 2),
                viewAll: { enabled: true, label: 'View all', availableSorts: ['newest', 'price_asc', 'price_desc'] },
              },
              ...(options.expandedFixture ? [{
                key: 'shop-by-style',
                title: 'Shop by Style',
                template: 'RAIL',
                layout: 'CATEGORY_GRID',
                items: styles,
                viewAll: { enabled: false, label: 'View all', availableSorts: [] },
              }] : []),
            ],
          },
        }),
      });
    }
    if (pathname.endsWith('/market/facets')) {
      facetsRequests.push(url.search);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: fixtureFacets }) });
    }
    if (pathname.endsWith('/market/catalog')) {
      catalogRequests.push(url.search);
      if (errorNextCatalog) {
        errorNextCatalog = false;
        return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ statusCode: 503, message: 'Catalog unavailable' }) });
      }
      const categoryFilter = searchParams.get('category');
      const colorFilter = searchParams.get('color');
      const onSale = searchParams.get('onSale') === '1';
      const priceMin = Number(searchParams.get('price.min'));
      const priceMax = Number(searchParams.get('price.max'));
      const sort = searchParams.get('sort');

      let nonCategoryFiltered = [...catalogItems];
      if (colorFilter) {
        nonCategoryFiltered = colorFilter === 'indigo'
          ? nonCategoryFiltered.filter((item) => item.tags.includes('indigo') || item.tags.includes('adire'))
          : [];
      }
      if (onSale) {
        nonCategoryFiltered = nonCategoryFiltered.filter((item) => item.availability.isOnSale);
      }
      if (Number.isFinite(priceMin) && searchParams.has('price.min')) {
        nonCategoryFiltered = nonCategoryFiltered.filter((item) => item.price.effectiveAmount >= priceMin);
      }
      if (Number.isFinite(priceMax) && searchParams.has('price.max')) {
        nonCategoryFiltered = nonCategoryFiltered.filter((item) => item.price.effectiveAmount <= priceMax);
      }

      let filtered = [...nonCategoryFiltered];
      if (categoryFilter) {
        const cats = new Set(categoryFilter.split(','));
        filtered = filtered.filter((item) => cats.has(item.category.id));
      }
      if (sort === 'price_asc') {
        filtered.sort((a, b) => a.price.effectiveAmount - b.price.effectiveAmount);
      } else if (sort === 'price_desc') {
        filtered.sort((a, b) => b.price.effectiveAmount - a.price.effectiveAmount);
      }

      const narrowedCategories =
        filtered.length === 0
          ? []
          : BASE_FACETS.categories.filter(
              (c) => nonCategoryFiltered.some((item) => item.category.id === c.value) || categoryFilter?.includes(c.value),
            );

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 200,
          message: 'OK',
          data: {
            items: options.expandedFixture ? (searchParams.get('cursor') ? filtered.slice(4) : filtered.slice(0, 4)) : filtered,
            pagination: {
              hasNextPage: Boolean(options.expandedFixture && !searchParams.get('cursor') && filtered.length > 4),
              nextCursor: options.expandedFixture && !searchParams.get('cursor') && filtered.length > 4 ? 'fixture-next' : null,
            },
            availableSorts: ['popular', 'newest', 'price_asc', 'price_desc'],
            sort: { requested: sort, effective: sort ?? 'popular' },
            meta: { fallbackReason: null, notice: null },
            total: filtered.length,
            facets: searchParams.get('includeFacets') === '1' ? { ...fixtureFacets, categories: narrowedCategories } : null,
          },
        }),
      });
    }
    if (pathname.endsWith('/v1/search/suggest')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 200,
          message: 'OK',
          data: {
            query: searchParams.get('q') ?? '',
            normalizedQuery: searchParams.get('q') ?? '',
            profiles: { items: [], total: 0 },
            brands: { items: [], total: 0 },
            designs: { items: [], total: 0 },
            storeCollections: { items: [], total: 0 },
            products: {
              items: [
                {
                  id: 'p-1',
                  type: 'product',
                  title: 'Silk Adire Slip Dress',
                  subtitle: 'Deola Atelier',
                  href: '/profile/brand-1',
                  score: 100,
                  price: 85000,
                  currency: 'NGN',
                },
              ],
              total: 1,
            },
            tags: [],
            recent: [],
            trending: [],
          },
        }),
      });
    }
    if (pathname.endsWith('/v1/search')) {
      const q = searchParams.get('q') ?? '';
      const type = searchParams.get('type') ?? 'all';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 200,
          message: 'OK',
          data: {
            query: q,
            normalizedQuery: q,
            types: [type],
            items: [
              {
                id: 'p-1',
                type: 'product',
                title: 'Silk Adire Slip Dress',
                subtitle: 'Deola Atelier',
                description: 'Hand-dyed in Abeokuta',
                href: '/profile/brand-1',
                score: 100,
                price: 85000,
                currency: 'NGN',
              },
            ],
            counts: { profile: 0, product: 1, brand: 0, design: 0, collection: 0, tag: 0 },
            meta: { page: 1, limit: 24, hasNextPage: false, nextCursor: null },
            availableSorts: ['newest', 'price_asc', 'price_desc'],
          },
        }),
      });
    }
    if (options.localOnly && url.hostname !== '127.0.0.1') return route.abort();
    return route.continue();
  });

  return { catalogRequests, facetsRequests };
}

async function captureEvidence(page: Page, filename: string) {
  const dir = process.env.MARKET_EVIDENCE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/${filename}`, fullPage: false });
}

async function dismissCookieBanner(page: Page) {
  const acceptBtn = page.getByRole('dialog', { name: 'Your privacy, your choice' }).getByRole('button', { name: 'Accept all' });
  if (await acceptBtn.isVisible().catch(() => false)) {
    await acceptBtn.click();
  }
}

test.describe('Phase 1: Market Search, Sorting & Filtering', () => {
  for (const width of [320, 360, 390, 430, 1363]) {
    test(`compact Market top controls: stable chip geometry at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 936 });
      await page.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
      await installMarketMocks(page, { localOnly: true, manyFilterChips: true });
      await page.goto('/market', { waitUntil: 'domcontentloaded' });
      await dismissCookieBanner(page);
      await expect(page.getByRole('heading', { name: 'Fresh Drops' })).toBeVisible({ timeout: 30_000 });
      const audience = page.getByRole('group', { name: 'Audience' });
      const filter = page.getByRole('button', { name: /Sort & filter/i });
      const geometry = (group: typeof audience) => group.getByRole('button').evaluateAll((buttons) =>
        buttons.map((button) => {
          // Layout box, not the painted box: a selected chip scales up slightly
          // by design, which must not move or resize any chip in the layout.
          const el = button as HTMLElement;
          const rect = button.getBoundingClientRect();
          const text = button.querySelector('span:not([aria-hidden])')!;
          const textBox = text.getBoundingClientRect();
          return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight,
            textFits: textBox.right <= rect.right + 1 && text.scrollWidth <= text.clientWidth + 1 };
        }));
      const originalAudience = await geometry(audience);
      const filterGeometry = () => filter.evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      });
      const filterBox = await filterGeometry();
      expect(originalAudience.every((rect) => rect.textFits)).toBe(true);
      for (const option of ['Menswear', 'Womenswear', 'All']) {
        const chip = audience.getByRole('button', { name: option, exact: true });
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(() => geometry(audience)).toEqual(originalAudience);
        await expect.poll(filterGeometry).toEqual(filterBox);
      }
      await filter.click();
      const dialog = page.getByRole('dialog', { name: 'Sort & filter' });
      await expect(dialog).toBeVisible();
      await expect.poll(() => dialog.evaluate((element) =>
        element.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running'))).toBe(false);
      const sort = dialog.getByRole('group', { name: 'Sort by' });
      const sortBoxes = await geometry(sort);
      expect(sortBoxes.every((rect) => rect.textFits)).toBe(true);
      for (const option of ['Price: low to high', 'Price: high to low', 'Newest']) {
        const chip = sort.getByRole('button', { name: option, exact: true });
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        expect(await geometry(sort)).toEqual(sortBoxes);
      }
      const category = dialog.getByRole('group', { name: 'Category' });
      const categoryBoxes = await geometry(category);
      for (const label of ['Outerwear', 'Accessories', 'Outerwear', 'Accessories']) {
        await category.getByRole('button', { name: label, exact: true }).click();
        expect(await geometry(category)).toEqual(categoryBoxes);
      }
      const tags = dialog.getByRole('group', { name: 'Tag' });
      await tags.getByRole('button', { name: 'Show all 15' }).click();
      await expect(tags.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
      await expect(tags.getByRole('button', { name: 'Fabric detail 15' })).toBeVisible();
      await tags.getByRole('button', { name: 'Show fewer' }).click();
      await expect(tags.getByRole('button', { name: 'Fabric detail 15' })).toHaveCount(0);
      await expect(tags.getByRole('button', { name: 'Show all 15' })).toHaveAttribute('aria-expanded', 'false');
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await dialog.getByRole('button', { name: 'Close filters' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(filter).toBeFocused();
      expect(await geometry(audience)).toEqual(originalAudience);
    });
  }

  for (const width of [390, 1069, 1440]) {
    test(`compact Market top controls at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await installMarketMocks(page, { localOnly: true });
      await page.goto('/market', { waitUntil: 'domcontentloaded' });
      await dismissCookieBanner(page);
      const title = page.getByRole('heading', { level: 1, name: 'Market' });
      const audience = page.getByRole('group', { name: 'Audience' });
      const filter = page.getByRole('button', { name: /Sort & filter/i });
      const fresh = page.getByRole('heading', { name: 'Fresh Drops' });
      await expect(fresh).toBeVisible({ timeout: 30_000 });
      await expect(title).toHaveCount(1);
      await expect(filter).toHaveCount(1);
      await expect(audience.getByRole('button')).toHaveCount(4);
      const idleAudience = audience.getByRole('button', { name: 'Menswear', exact: true });
      const activeAudience = audience.getByRole('button', { name: 'All', exact: true });
      await expect(idleAudience).toHaveAttribute('aria-pressed', 'false');
      await expect(activeAudience).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => idleAudience.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\((\d+), \1, \1\)$/);
      expect(await activeAudience.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(await idleAudience.evaluate((el) => getComputedStyle(el).backgroundColor));
      const [t, a, f, r] = await Promise.all([title.boundingBox(), audience.boundingBox(), filter.boundingBox(), fresh.boundingBox()]);
      expect(t && a && f && r).toBeTruthy();
      expect(f!.x).toBeGreaterThanOrEqual(a!.x + a!.width - 2);
      expect(f!.y).toBeLessThan(a!.y + a!.height);
      expect(a!.y).toBeLessThan(f!.y + f!.height);
      expect(a!.y - (t!.y + t!.height)).toBeLessThan(65);
      expect(r!.y - Math.max(a!.y + a!.height, f!.y + f!.height)).toBeLessThan(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await captureEvidence(page, `market-compact-${width}.png`);
      await filter.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const idleSort = dialog.getByRole('button', { name: 'Price: low to high' });
      await expect(idleSort).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(() => idleSort.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\((\d+), \1, \1\)$/);
      await idleSort.click();
      await expect(idleSort).toHaveAttribute('aria-pressed', 'true');
      await expect(idleSort).toContainText('✓');
    });
  }

  // Owner decision 26 December: every Market card in a row renders at one height.
  // The whole photograph shows uncropped in one uniform frame, over a faint
  // blurred copy of itself (lightly tinted white in light theme, black in dark),
  // and the metadata area below is a fixed size so the Bag It actions line up.
  const measureMarketCards = (cards: Locator) => cards.evaluateAll((cells) => cells.map((cell) => {
    const article = cell.querySelector('article')!;
    const frame = article.querySelector('[data-market-card-media]')!;
    const image = frame.querySelector<HTMLImageElement>('img:not([alt=""])')!;
    const backdrop = frame.querySelector('[data-market-card-backdrop]');
    const tint = backdrop?.querySelector('[data-market-card-backdrop-tint]');
    const title = article.querySelector('h3')!;
    const button = article.querySelector<HTMLButtonElement>('button[aria-label="Bag It"]')!;
    const card = article.getBoundingClientRect();
    const media = frame.getBoundingClientRect();
    const picture = image.getBoundingClientRect();
    const action = button.getBoundingClientRect();
    const metadata=article.querySelector('[data-public-product-metadata]');
    const footer=article.querySelector('[data-product-tile-footer]')!;
    const track=article.querySelector('[data-product-tile-footer-price]')!;
    const price=track.querySelector('.aru-price-current')!;
    const former=track.querySelector('.aru-price-former');
    const label=button.querySelector('[data-bag-it-label]')!;
    const chip=button.querySelector('.wiez-bag-it-chip')!;
    const stamp=article.querySelector('[data-orders-off-stamp] > span');
    const footerBox=footer.getBoundingClientRect(), priceTrack=track.getBoundingClientRect(), priceBox=price.getBoundingClientRect(), labelBox=label.getBoundingClientRect(), stampBox=stamp?.getBoundingClientRect();
    const metadataGap=metadata?footerBox.top-metadata.getBoundingClientRect().bottom:null;
    const priceStyle=getComputedStyle(price); const canvas=document.createElement('canvas').getContext('2d');
    let systemInk=false,formerInk=false; if(canvas){canvas.fillStyle=priceStyle.getPropertyValue('--aru-price-current').trim();const expected=canvas.fillStyle;canvas.fillStyle=priceStyle.color;systemInk=canvas.fillStyle===expected;
      if(former){const style=getComputedStyle(former);canvas.fillStyle=style.getPropertyValue('--aru-price-former').trim();const expectedFormer=canvas.fillStyle;canvas.fillStyle=style.color;formerInk=canvas.fillStyle===expectedFormer;}}

    const contains=(outer:DOMRect,inner:DOMRect)=>inner.left>=outer.left-1&&inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1;
    const sameRow=priceTrack.left<action.left&&priceTrack.right<=action.left+1&&priceTrack.top<action.bottom&&action.top<priceTrack.bottom;
    return {
      height: card.height, top: card.top, mediaHeight: media.height, mediaRatio: media.height / media.width,
      fill: Math.abs(picture.width - media.width) + Math.abs(picture.height - media.height),
      fit: getComputedStyle(image).objectFit, actionTop: action.top, bottomGap: card.bottom - action.bottom, metadataGap,
      backdropFilter: backdrop ? getComputedStyle(backdrop.querySelector('img')!).filter : 'none',
      tintAlpha: tint ? Number((getComputedStyle(tint).backgroundColor.match(/[\d.]+(?=\))/) ?? ['1'])[0]) : 0,
      tintChannel: tint ? Number((getComputedStyle(tint).backgroundColor.match(/\d+/) ?? ['0'])[0]) : -1,
      photoAbove: backdrop ? (backdrop.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 : false,
      titleClamp: getComputedStyle(title).webkitLineClamp, disabled: button.disabled,
      footerWidth:footerBox.width, priceTrackWidth:priceTrack.width, buttonWidth:action.width, sameRow,
      contained:contains(card,priceTrack)&&contains(card,action)&&contains(priceTrack,priceBox)&&contains(action,labelBox),
      priceWeight:Number(priceStyle.fontWeight),systemInk,formerPresent:!!former,formerInk,formerStruck:!!former&&getComputedStyle(former).textDecorationLine.includes('line-through'),
      labelVisible:getComputedStyle(label).display!=='none'&&labelBox.width>0&&label.textContent==='Bag It',
      reducedPulse:getComputedStyle(chip).animationName==='none', activePulseClass:button.classList.contains('wiez-bag-heartbeat'),
      stampContained:!stampBox||(contains(card,stampBox)&&stampBox.left>=action.left-1&&stampBox.right<=action.right+1),
    };
  }));

  for (const width of [320, 360, 390, 430, 760, 1363]) {
    test(`compact Market top controls: uniform card height with uncropped media at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await installMarketMocks(page, { localOnly: true, heterogeneousFixture: true });
      await page.goto('/market?view=all', { waitUntil: 'domcontentloaded' });
      await dismissCookieBanner(page);
      const cards = page.locator('#market-all-pieces [data-market-cell]');
      await expect(cards).toHaveCount(3);
      await expect(cards.nth(1).getByRole('heading', { name: /Exceptionally Long Handwoven/ })).toBeVisible();
      for (let i = 0; i < 3; i++) {
        const img = cards.nth(i).locator('[data-market-card-media] img:not([alt=""])').first();
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
        expect(await img.evaluate(e => getComputedStyle(e).transform)).toBe('none');
      }
      await expect(cards.nth(0).getByRole('button', { name: 'Bag It' })).toBeEnabled();
      await expect(cards.nth(2).getByRole('button', { name: 'Bag It' })).toBeDisabled();
      const stamp = cards.nth(2).locator('[data-orders-off-stamp]');
      await expect(stamp).toBeVisible();
      const m = await measureMarketCards(cards);
      // Both mixed-media sale fixtures must actually expose their neutral old
      // price. Missing former-price markup must not count as a strike pass.
      expect(m.map(item=>item.formerPresent)).toEqual([false,true,true]);
      for(const sale of m.slice(1)){
        expect(sale.formerInk).toBe(true);
        expect(sale.formerStruck).toBe(true);
      }
      // Cards sharing a grid row share one height and one action baseline.
      const rows = new Map<number, typeof m>();
      for (const item of m) rows.set(Math.round(item.top), [...(rows.get(Math.round(item.top)) ?? []), item]);
      for (const row of rows.values()) {
        for (const item of row) {
          expect(Math.abs(item.height - row[0].height)).toBeLessThanOrEqual(1);
          expect(Math.abs(item.actionTop - row[0].actionTop)).toBeLessThanOrEqual(1);
        }
      }
      for (const item of m) {
        expect(Math.abs(item.mediaHeight - m[0].mediaHeight)).toBeLessThanOrEqual(1);
        expect(item.mediaRatio).toBeCloseTo(1.48, 1);
        expect(item.fit).toBe('contain');
        expect(item.fill).toBeLessThanOrEqual(1);
        expect(item.backdropFilter).toContain('blur');
        expect(item.photoAbove).toBe(true);
        expect(item.bottomGap).toBeLessThanOrEqual(16);
        if(item.metadataGap!==null) expect(item.metadataGap).toBeLessThanOrEqual(9);
        expect(item.sameRow).toBe(true);
        expect(item.contained).toBe(true);
        expect(item.labelVisible).toBe(true);
        expect(item.systemInk).toBe(true);
        expect(item.priceWeight).toBeGreaterThanOrEqual(700);
        expect(item.reducedPulse).toBe(true);
        expect(item.activePulseClass).toBe(!item.disabled);
        expect(item.stampContained).toBe(true);
        expect(item.priceTrackWidth).toBeGreaterThanOrEqual(item.buttonWidth);
        expect(item.titleClamp).toBe('2');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await captureEvidence(page, `market-card-uniform-${width}.png`);
    });
  }

  for (const theme of ['light', 'dark'] as const) for (const [width, height] of [[390, 844], [760, 936], [936, 414], [1363, 936], [1440, 900]] as const) {
    test(`Fresh Drops cards share one height and aligned Bag It with mixed media at ${width}x${height} in ${theme === 'dark' ? 'embedded dark' : 'guest light'}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
      await installMarketMocks(page, { localOnly: true, heterogeneousFixture: true });
      // Ordinary signed-out Web is light; the supported embedded surface accepts explicit dark.
      await page.goto(theme === 'dark' ? '/market?surface=mobile-app&theme=dark' : '/market', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await dismissCookieBanner(page);
      const rail = page.locator('section[aria-labelledby="market-section-fresh-drops"]');
      const cards = rail.locator('[data-market-cell]');
      await expect(cards).toHaveCount(3);
      for (let i = 0; i < 3; i++) {
        const image = cards.nth(i).locator('[data-market-card-media] img:not([alt=""])').first();
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      }
      const m = await measureMarketCards(cards);
      // Both mixed-media sale fixtures must actually expose their neutral old
      // price. Missing former-price markup must not count as a strike pass.
      expect(m.map(item=>item.formerPresent)).toEqual([false,true,true]);
      for(const sale of m.slice(1)){
        expect(sale.formerInk).toBe(true);
        expect(sale.formerStruck).toBe(true);
      }
      for (const item of m) {
        expect(Math.abs(item.height - m[0].height)).toBeLessThanOrEqual(1);
        expect(Math.abs(item.mediaHeight - m[0].mediaHeight)).toBeLessThanOrEqual(1);
        expect(Math.abs(item.actionTop - m[0].actionTop)).toBeLessThanOrEqual(1);
        expect(item.fit).toBe('contain');
        expect(item.fill).toBeLessThanOrEqual(1);
        expect(item.backdropFilter).toContain('blur');
        expect(item.photoAbove).toBe(true);
        // A light tint lets the blurred fill read as the photo's own colours
        // (no empty grey band), while the sharp photo still stands out.
        expect(item.tintAlpha).toBeGreaterThanOrEqual(0.15);
        expect(item.tintAlpha).toBeLessThanOrEqual(0.6);
        expect(item.tintChannel).toBe(theme === 'dark' ? 0 : 255);
        // Compact metadata: no empty band under the action, no stretched gap above it.
        expect(item.bottomGap).toBeLessThanOrEqual(12);
        expect(item.bottomGap).toBeGreaterThanOrEqual(6);
        if(item.metadataGap!==null) expect(item.metadataGap).toBeLessThanOrEqual(9);
        expect(item.sameRow).toBe(true);
        expect(item.contained).toBe(true);
        expect(item.labelVisible).toBe(true);
        expect(item.systemInk).toBe(true);
        expect(item.priceWeight).toBeGreaterThanOrEqual(700);
        expect(item.reducedPulse).toBe(true);
        expect(item.activePulseClass).toBe(!item.disabled);
        expect(item.stampContained).toBe(true);
        expect(item.priceTrackWidth).toBeGreaterThanOrEqual(item.buttonWidth);
        // The photograph takes most of the card; metadata stays compact.
        if (item.mediaHeight / item.height <= 0.6) console.log('SYNTHETIC_MARKET_CARD_GEOMETRY', {
          width, height, theme, cardHeight: item.height, mediaHeight: item.mediaHeight,
          footerWidth: item.footerWidth, priceTrackWidth: item.priceTrackWidth,
          buttonWidth: item.buttonWidth, bottomGap: item.bottomGap, metadataGap: item.metadataGap,
        });
        expect(item.mediaHeight / item.height).toBeGreaterThan(0.6);
      }
      expect(m[0].disabled).toBe(false);
      expect(m[2].disabled).toBe(true);
      await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark');
      await captureEvidence(page, `market-fresh-drops-uniform-${width}x${height}-${theme}.png`);
    });
  }

  test('compact Market top controls: card media cold and warm routes never announce missing usable media', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await installMarketMocks(page, { localOnly: true, expandedFixture: true });
    await page.addInitScript(() => {
      const doc = document as Document & { marketMissingMediaCount?: number };
      doc.marketMissingMediaCount = 0;
      new MutationObserver(() => {
        if ([...document.querySelectorAll('[data-card-branch="product"]')].some((card) =>
          [...card.querySelectorAll('span')].some((span) => span.textContent === 'No image'),
        )) doc.marketMissingMediaCount = (doc.marketMissingMediaCount ?? 0) + 1;
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await dismissCookieBanner(page);
    const catalog = page.locator('#market-all-pieces');
    const firstCard = catalog.locator('[data-market-cell]').first();
    await expect(firstCard.getByRole('heading', { name: 'Silk Adire Slip Dress' })).toBeVisible();
    await expect(firstCard.getByAltText('Silk Adire Slip Dress')).toHaveAttribute('src', IMG_FIXTURE);
    await catalog.getByRole('link', { name: 'View all', exact: true }).click();
    await expect(page).toHaveURL(/view=all/);
    await expect(firstCard.getByAltText('Silk Adire Slip Dress')).toHaveAttribute('src', IMG_FIXTURE);
    await page.goBack();
    await expect(page).not.toHaveURL(/view=all/);
    await expect(firstCard.getByAltText('Silk Adire Slip Dress')).toHaveAttribute('src', IMG_FIXTURE);
    expect(await page.evaluate(() => (document as Document & { marketMissingMediaCount?: number }).marketMissingMediaCount)).toBe(0);
  });


  test('desktop Market finite preview keeps View All reachable through offscreen card hydration', async ({ page }) => {
    await page.setViewportSize({ width: 2008, height: 1221 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installMarketMocks(page, { localOnly: true, expandedFixture: true });
    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await dismissCookieBanner(page);
    const catalog = page.locator('#market-all-pieces');
    const viewAll = catalog.locator('a#market-return-full-catalog');
    await expect(viewAll).toBeVisible();
    const cards = catalog.locator('ul').first().locator(':scope > li');
    await expect(cards).toHaveCount(3);
    // Offscreen containment must not swap the finite preview's intrinsic card
    // height for its larger real height when the user reaches View All.
    expect(await cards.evaluateAll(nodes => nodes.map(n => getComputedStyle(n).contentVisibility))).toEqual(['visible', 'visible', 'visible']);
    const sample = () => viewAll.evaluate(el => {
      const anchor = el.getBoundingClientRect();
      const grid = document.getElementById('market-all-pieces')!.getBoundingClientRect();
      const hit = document.elementFromPoint(anchor.left + anchor.width / 2, anchor.top + anchor.height / 2);
      return { top: anchor.top, bottom: anchor.bottom, docTop: anchor.top + scrollY, gridHeight: grid.height, height: innerHeight, hit: !!hit && el.contains(hit) };
    });
    const before = await sample();
    await viewAll.scrollIntoViewIfNeeded();
    const after = await sample();
    // The reported displacement arrived about 250ms after scroll. Sample the
    // previous failure window with the same laid-out cards, not an immediate click.
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(150);
      const settled = await sample();
      expect(Math.abs(settled.gridHeight - before.gridHeight)).toBeLessThanOrEqual(2);
      expect(Math.abs(settled.docTop - before.docTop)).toBeLessThanOrEqual(2);
      expect(settled.top).toBeGreaterThanOrEqual(0);
      expect(settled.bottom).toBeLessThanOrEqual(settled.height);
      expect(settled.hit).toBeTruthy();
    }
    expect(after.top).toBeGreaterThanOrEqual(0);
    expect(after.bottom).toBeLessThanOrEqual(after.height);
    const openerTop = (await sample()).top;
    await viewAll.click();
    await expect(page).toHaveURL(/view=all/);
    const fullRows = catalog.locator('ul').first().locator(':scope > li');
    await expect.poll(() => fullRows.count()).toBeGreaterThan(0);
    await expect.poll(() => fullRows.first().evaluate(node => getComputedStyle(node).contentVisibility)).toBe('auto');
    await page.goBack();
    await expect(page).not.toHaveURL(/view=all/);
    await expect(viewAll).toBeVisible();
    await expect.poll(async () => Math.abs((await sample()).top - openerTop), { timeout: 6000 }).toBeLessThanOrEqual(5);
  });

  test('compact Market top controls: actual preview, style rail and full route at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { catalogRequests } = await installMarketMocks(page, { localOnly: true, expandedFixture: true });
    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await dismissCookieBanner(page);
    const styleRail = page.getByRole('list', { name: 'Shop by Style' });
    const catalog = page.locator('#market-all-pieces');
    const cards = catalog.locator('[data-market-cell]');
    await expect(styleRail.locator('[data-market-cell]')).toHaveCount(5);
    await expect(cards).toHaveCount(3);
    expect(await styleRail.evaluate((el) => ({
      overflow: el.scrollWidth > el.clientWidth,
      singleRow: getComputedStyle(el).flexWrap === 'nowrap',
    }))).toEqual({ overflow: true, singleRow: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const layoutBefore = await page.getByRole('heading', { name: 'Fresh Drops' }).boundingBox();
    const filter = page.getByRole('button', { name: /Sort & filter/i });
    await filter.click();
    const dialog = page.getByRole('dialog', { name: 'Sort & filter' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close filters' }).click();
    await expect(dialog).toHaveCount(0);
    const layoutAfter = await page.getByRole('heading', { name: 'Fresh Drops' }).boundingBox();
    expect(Math.abs(layoutBefore!.y - layoutAfter!.y)).toBeLessThanOrEqual(2);
    await captureEvidence(page, 'market-preview-390.png');
    const viewAll = catalog.getByRole('link', { name: 'View all', exact: true });
    await viewAll.scrollIntoViewIfNeeded();
    const homeScroll = await page.evaluate(() => window.scrollY);
    expect(homeScroll).toBeGreaterThan(100);
    await viewAll.click();
    await expect(page).toHaveURL(/view=all/);
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(2);
    await expect(page.getByRole('list', { name: 'Shop by Style' })).toHaveCount(0);
    await expect.poll(async () => [4, 6].includes(await cards.count())).toBeTruthy();
    await captureEvidence(page, 'market-full-catalog-390.png');
    const loadMore = catalog.getByRole('button', { name: 'Load more pieces' });
    if (await loadMore.isVisible().catch(() => false)) await loadMore.click();
    await expect(cards).toHaveCount(6);
    expect(catalogRequests.some((query) => new URLSearchParams(query).has('cursor'))).toBeTruthy();
    await page.goBack();
    await expect(page).not.toHaveURL(/view=all/);
    await expect(cards).toHaveCount(3);
    await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-homeScroll)).toBeLessThanOrEqual(5);
  });

  test('desktop Market quick view Back preserves the exact filtered origin, scroll and opener', async ({ page }) => {
    await page.setViewportSize({ width: 1363, height: 650 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installMarketMocks(page, { localOnly: true, expandedFixture: true });
    await page.goto('/runway', { waitUntil: 'domcontentloaded' });
    await page.goto('/market?view=all&sort=price_asc', { waitUntil: 'domcontentloaded' });
    await dismissCookieBanner(page);
    const catalog = page.locator('#market-all-pieces');
    const loadMore = catalog.getByRole('button', { name: 'Load more pieces' });
    if (await loadMore.isVisible().catch(() => false)) await loadMore.click();
    const heading = catalog.getByRole('heading', { name: 'Indigo Trench Coat', exact: true });
    await expect(heading).toBeVisible();
    const cell = catalog.locator('[data-market-cell]').filter({ has: page.getByRole('heading', { name: 'Indigo Trench Coat', exact: true }) });
    const opener = cell.locator('a[data-market-card]');
    await expect(opener).toHaveCount(1);
    await opener.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await opener.focus();
    const origin = page.url();
    const layerUrl = new URL(origin); layerUrl.searchParams.set('productLayer','p-2');
    // The shared public layer fetches the full, scoped ProductDetailsPage.
    // Supply this exact published fixture instead of falling through to any
    // live endpoint or relying on the previous quick-view listing projection.
    const detailReads:string[]=[];
    const item=ITEMS[1];const appOrigin=new URL(origin).origin;
    await page.route(/\/products\/p-2(?:\?|$)/, route=>{
      const method=route.request().method();
      const headers={'access-control-allow-origin':appOrigin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':route.request().headers()['access-control-request-headers']??'authorization,content-type'};
      if(method==='OPTIONS')return route.fulfill({status:204,headers});
      if(method!=='GET')throw new Error('Unexpected write to published detail fixture');
      detailReads.push(new URL(route.request().url()).pathname);
      return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,data:{
        id:item.id,title:item.title,name:item.title,description:item.subtitle,brandId:item.brand.id,brand:{...item.brand,acceptsOrders:true,isVerified:true},
        price:item.price.amount,effectivePrice:item.price.effectiveAmount,currency:item.price.currency,status:'ACTIVE',publicationStatus:'PUBLISHED',isActive:true,
        images:[item.media.url],media:[{id:'fixture-image',url:item.media.url,type:'IMAGE'}],totalStock:item.availability.totalStock,
        variants:[{size:'M',stock:item.availability.totalStock,price:item.price.amount}],standardCheckoutEnabled:true,customOrderEnabled:false,createdAt:item.createdAt,
      }})});
    });
    const scroll = await page.evaluate(() => window.scrollY);
    expect(scroll).toBeGreaterThan(0);
    const historyLength = await page.evaluate(() => history.length);
    const historyIndex = await page.evaluate(() => history.state.idx);
    const dialog = page.getByRole('dialog', { name: 'Product details: Indigo Trench Coat' });
    await opener.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading',{name:item.title,exact:true})).toBeVisible();
    await expect(page).toHaveURL(layerUrl.toString());
    expect(await page.evaluate(()=>history.state.idx)).toBe(historyIndex+1);
    const firstDetailReads=detailReads.length;expect(firstDetailReads).toBeGreaterThan(0);
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(origin);
    expect(await page.evaluate(()=>history.state.idx)).toBe(historyIndex);
    await expect(opener).toBeFocused();
    await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - scroll)).toBeLessThanOrEqual(5);
    await expect(heading).toBeVisible();
    // Reopen and explicitly close; this must consume the same owned entry
    // without introducing another step before the original browser history.
    await opener.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(layerUrl.toString());
    expect(await page.evaluate(()=>history.state.idx)).toBe(historyIndex+1);
    await dialog.getByRole('button',{name:'Collapse product details'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(origin);
    expect(await page.evaluate(()=>history.state.idx)).toBe(historyIndex);
    expect(detailReads.length).toBeGreaterThan(firstDetailReads);
    await expect(opener).toBeFocused();
    await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - scroll)).toBeLessThanOrEqual(5);
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.__wiezOverlayId))).toBe(false);
    await expect.poll(() => page.evaluate(() => history.length)).toBeLessThanOrEqual(historyLength + 1);
    await page.goBack();
    await expect(page).toHaveURL(/\/runway(?:\?.*)?$/);
  });

  test('Desktop: removes inline search & redundant category bar, routes to /search?type=product, keeps icon clear of placeholder, and preserves stable categories on empty results', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { facetsRequests } = await installMarketMocks(page);

    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Market' })).toBeVisible({ timeout: 30_000 });
    await dismissCookieBanner(page);

    await expect(page.getByRole('navigation', { name: 'Shop by category' })).toHaveCount(0);

    const marketHeader = page.locator('main header').first();
    await expect(marketHeader.getByRole('combobox')).toHaveCount(0);
    const searchBtn = marketHeader.getByRole('button', { name: 'Search the Market' });
    await expect(searchBtn).toBeVisible();
    await captureEvidence(page, 'market-header-desktop.png');

    const filterAside = page.getByRole('complementary', { name: 'Filters' });
    await expect(filterAside.getByRole('button', { name: /Dresses/i })).toBeVisible();
    await expect(filterAside.getByRole('button', { name: /Outerwear/i })).toBeVisible();
    await expect(filterAside.getByRole('button', { name: /Accessories/i })).toBeVisible();
    await filterAside.scrollIntoViewIfNeeded();
    await captureEvidence(page, 'market-category-filters-desktop.png');

    await filterAside.getByRole('button', { name: /Dresses/i }).click();
    await filterAside.getByRole('button', { name: /On sale/i }).click();

    await expect(page.getByText('No pieces match these filters')).toBeVisible();
    await expect(filterAside.getByRole('button', { name: /Dresses/i })).toBeEnabled();
    await expect(filterAside.getByRole('button', { name: /Outerwear/i })).toBeVisible();
    await expect(filterAside.getByRole('button', { name: /Accessories/i })).toBeVisible();

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('Indigo Trench Coat').first()).toBeVisible();
    expect(facetsRequests).toHaveLength(0);

    await searchBtn.click();
    await expect(page).toHaveURL(/\/search\?type=product/);

    const searchInput = page.locator('main input[role="combobox"]');
    await expect(searchInput).toBeVisible();
    await captureEvidence(page, 'search-screen-desktop.png');
    const box = await searchInput.boundingBox();
    const paddingLeft = await searchInput.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
    const iconBox = await page.locator('main [role="search"] span[aria-hidden="true"]').first().boundingBox();
    expect(box).not.toBeNull();
    expect(iconBox).not.toBeNull();
    expect(box!.x + paddingLeft).toBeGreaterThanOrEqual(iconBox!.x + iconBox!.width);

    await searchInput.fill('Silk');
    await searchInput.press('Enter');
    await expect(page).toHaveURL(/q=Silk/);
    await expect(page).toHaveURL(/type=product/);
    await expect(page.getByText('Silk Adire Slip Dress').first()).toBeVisible();
  });

  test('Mobile viewport: Sort & filter tray isolates draft Clear all, supports Reset, combined Sort + Filter, and error retry', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    const { catalogRequests } = await installMarketMocks(page, { catalogErrorOnce: true });

    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 30_000 });
    await dismissCookieBanner(page);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Silk Adire Slip Dress').first()).toBeVisible();

    await page.getByRole('button', { name: /Sort & filter/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Sort by')).toBeVisible();
    await captureEvidence(page, 'market-sort-filter-tray-mobile.png');

    await dialog.getByRole('button', { name: 'Price: low to high' }).click();
    await dialog.getByRole('button', { name: /Outerwear/i }).click();
    await dialog.getByRole('button', { name: /Accessories/i }).click();
    await dialog.getByRole('button', { name: 'Show results' }).click();

    await expect(page).toHaveURL(/sort=price_asc/);
    await expect(page).toHaveURL(/category=/);
    await expect.poll(() => catalogRequests.some((q) => q.includes('sort=price_asc') && q.includes('category='))).toBe(true);

    const countBeforeCancel = catalogRequests.length;
    await page.getByRole('button', { name: /Sort & filter/i }).click();
    await dialog.getByRole('button', { name: 'Clear all' }).click();
    await expect(dialog.getByRole('button', { name: /Outerwear/i })).toHaveAttribute('aria-pressed', 'false');
    await dialog.getByRole('button', { name: 'Close filters' }).click();

    await expect(page).toHaveURL(/sort=price_asc/);
    await expect(page).toHaveURL(/category=/);
    expect(catalogRequests.length).toBe(countBeforeCancel);

    await page.getByRole('button', { name: /Sort & filter/i }).click();
    const minInput = dialog.getByLabel(/Min/i);
    await minInput.click();
    await minInput.pressSequentially('25000');
    await expect(minInput).toHaveValue('25000');
    await dialog.getByRole('button', { name: 'Show results' }).click();
    await expect(page).toHaveURL(/price\.min=25000/);

    await page.getByRole('button', { name: /Sort & filter/i }).click();
    await dialog.getByRole('button', { name: 'Clear all' }).click();
    await expect(dialog.getByRole('button', { name: /Outerwear/i })).toHaveAttribute('aria-pressed', 'false');
    await dialog.getByRole('button', { name: 'Reset' }).click();
    await expect(dialog.getByRole('button', { name: /Outerwear/i })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByLabel(/Min/i)).toHaveValue('25000');
    await dialog.getByRole('button', { name: 'Close filters' }).click();
  });

  test('Filtered deep-link fetches baseline catalog facets at most once and reuses cached baseline across filter edits', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { facetsRequests } = await installMarketMocks(page);

    await page.goto(`/market?category=${CAT_DRESSES}&onSale=1`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No pieces match these filters')).toBeVisible({ timeout: 30_000 });
    await dismissCookieBanner(page);

    const filterAside = page.getByRole('complementary', { name: 'Filters' });
    await expect(filterAside.getByRole('button', { name: /Outerwear/i })).toBeVisible();
    await expect(filterAside.getByRole('button', { name: /Accessories/i })).toBeVisible();
    expect(facetsRequests).toHaveLength(1);

    await filterAside.getByRole('button', { name: /On sale/i }).click();
    await expect(page.getByText('Silk Adire Slip Dress').first()).toBeVisible();
    await filterAside.getByRole('button', { name: /Outerwear/i }).click();
    await expect(page.getByText('Indigo Trench Coat').first()).toBeVisible();
    expect(facetsRequests).toHaveLength(1);
  });
});
