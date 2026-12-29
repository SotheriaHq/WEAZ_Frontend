import { expect, test, type Page } from '@playwright/test';

const CAT_DRESSES = '00000000-0000-4000-8000-000000000001';
const CAT_OUTERWEAR = '00000000-0000-4000-8000-000000000002';
const CAT_ACCESSORIES = '00000000-0000-4000-8000-000000000003';
const BRAND_DEOLA = '10000000-0000-4000-8000-000000000001';

const IMG_FIXTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#1e1b2e"/></svg>');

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

async function installMarketMocks(page: Page, options: { catalogErrorOnce?: boolean; localOnly?: boolean } = {}) {
  let errorNextCatalog = Boolean(options.catalogErrorOnce);
  const catalogRequests: string[] = [];
  const facetsRequests: string[] = [];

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
    const headers={'access-control-allow-origin':'http://127.0.0.1:4199','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':route.request().headers()['access-control-request-headers']??'authorization,content-type'};
    if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers});

    if (pathname.endsWith('/auth/profile') || pathname.endsWith('/auth/refresh')) {
      return route.fulfill({headers, status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
    }
    if (pathname.endsWith('/legal/versions') || pathname.endsWith('/legal/status')) {
      return route.fulfill({headers, status: 200, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: {} }) });
    }
    if (pathname.endsWith('/market/page')) {
      return route.fulfill({headers,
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
                items: ITEMS.slice(0, 2),
                viewAll: { enabled: true, label: 'View all', availableSorts: ['newest', 'price_asc', 'price_desc'] },
              },
            ],
          },
        }),
      });
    }
    if (pathname.endsWith('/market/facets')) {
      facetsRequests.push(url.search);
      return route.fulfill({headers, status: 200, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: BASE_FACETS }) });
    }
    if (pathname.endsWith('/market/catalog')) {
      catalogRequests.push(url.search);
      if (errorNextCatalog) {
        errorNextCatalog = false;
        return route.fulfill({headers, status: 503, contentType: 'application/json', body: JSON.stringify({ statusCode: 503, message: 'Catalog unavailable' }) });
      }
      const categoryFilter = searchParams.get('category');
      const colorFilter = searchParams.get('color');
      const onSale = searchParams.get('onSale') === '1';
      const priceMin = Number(searchParams.get('price.min'));
      const priceMax = Number(searchParams.get('price.max'));
      const sort = searchParams.get('sort');

      let nonCategoryFiltered = [...ITEMS];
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

      return route.fulfill({headers,
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 200,
          message: 'OK',
          data: {
            items: filtered,
            pagination: { hasNextPage: false, nextCursor: null },
            availableSorts: ['popular', 'newest', 'price_asc', 'price_desc'],
            sort: { requested: sort, effective: sort ?? 'popular' },
            meta: { fallbackReason: null, notice: null },
            total: filtered.length,
            facets: searchParams.get('includeFacets') === '1' ? { ...BASE_FACETS, categories: narrowedCategories } : null,
          },
        }),
      });
    }
    if (pathname.endsWith('/v1/search/suggest')) {
      return route.fulfill({headers,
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
      return route.fulfill({headers,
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


import {sizes,inspect,fenceExternal} from './audit-helper';
for(const viewport of sizes) test('desktop audit Market '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMarketMocks(page,{localOnly:true}); await inspect(page,info,'Market','/market',()=>page.getByText('Silk Adire Slip Dress',{exact:true}).first().waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Search-result '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMarketMocks(page,{localOnly:true}); await inspect(page,info,'Search-result','/search?type=product&q=adire',()=>page.getByText('Silk Adire Slip Dress',{exact:true}).first().waitFor({state:'visible',timeout:15000})); });
