import { expect, test, type Page } from '@playwright/test';

// Standalone collection route: one published product resembling a real
// catalog acceptance shape, entirely synthetic data and local interception.
const origin = 'http://127.0.0.1:4189';
const shopperId = '11111111-1111-4111-8111-111111111111';
const brandId = '22222222-2222-4222-8222-222222222222';
const collectionId = '33333333-3333-4333-8333-333333333333';
const productId = '44444444-4444-4444-8444-444444444444';
const collectionTitle = 'Fixture Navy Silver Capsule';
const productTitle = 'Fixture Navy Silver Kaftan';
const images = ['#172554', '#1e3a8a', '#334155', '#475569'].map(fill =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="' + fill + '"/></svg>',
  ),
);
const viewer = {
  id: shopperId, type: 'REGULAR', role: 'USER', firstName: 'Fixture',
  lastName: 'Shopper', username: 'fixturefocusshopper', isEmailVerified: true,
  gender: 'MAN', email: 'fixture-focus@example.invalid',
};
const brand = {
  id: brandId, brandFullName: 'Fixture Atelier', brandName: 'Fixture Atelier',
  username: 'fixtureatelier', acceptsOrders: true, isStoreOpen: true,
  storeStatus: 'OPEN', verified: true, verificationBadgeVisible: true,
};
const product = {
  id: productId, entityType: 'PRODUCT', name: productTitle, brandId,
  brand: { id: brandId, name: 'Fixture Atelier', currency: 'NGN', acceptsOrders: true },
  thumbnail: images[0], images, price: 82000, effectivePrice: 82000,
  totalStock: 5, isActive: true, isOutOfStock: false, isLowStock: false,
  publicationStatus: 'PUBLISHED', sizes: ['XS', 'S', 'M', 'L', 'XL'], colors: ['Navy Silver'],
  variants: ['XS', 'S', 'M', 'L', 'XL'].map(size => ({ size, color: 'Navy Silver', stock: 1 })),
};
const collection = {
  id: collectionId, entityType: 'COLLECTION', title: collectionTitle,
  description: 'Synthetic collection for focus restoration', status: 'PUBLISHED',
  publicationStatus: 'PUBLISHED', visibility: 'PUBLIC', isAvailableInStore: true,
  ownerId: brandId, owner: brand, coverImage: images[0], itemCount: 1,
  minPrice: 82000, maxPrice: 82000, products: [{ product, orderIndex: 0 }],
};

type StoreDetailFault = { kind: 'timeout' | 503 | 403 | 404 | 410; reads: number; recover?: boolean; failOnRead?: number; recoveredCollection?: typeof collection };

async function installFixture(page: Page, detailFault?: StoreDetailFault) {
  // This unsigned token exists only in the isolated browser and never reaches
  // the network. All API requests are intercepted before navigation.
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({
    sub: shopperId, sid: '55555555-5555-4555-8555-555555555555', authVersion: 1, role: 'USER',
  })).toString('base64url') + '.sig';
  await page.addInitScript(({ profile, fixtureToken }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', fixtureToken);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', 'light');
    localStorage.setItem('wiez.theme', 'light');
  }, { profile: viewer, fixtureToken: token });
  const writes: string[] = [];
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (url.protocol === 'data:' || (
      url.origin === origin &&
      ['document', 'script', 'stylesheet', 'font', 'image', 'media'].includes(request.resourceType())
    )) return route.continue();
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,content-type',
    };
    const ok = (data: unknown) => route.fulfill({
      status: 200, headers, contentType: 'application/json',
      body: JSON.stringify({ statusCode: 200, message: 'OK', data }),
    });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (/\/(bag|cart|orders|payments|checkout)(\/|$)/.test(path) && !['GET', 'HEAD'].includes(request.method())) {
      writes.push(request.method());
      return route.abort();
    }
    if (/\/auth\/(profile|refresh|me)$/.test(path))
      return ok({ accessToken: token, user: viewer, ...viewer });
    if (path.endsWith('/store-collections/' + collectionId)) {
      if (detailFault) {
        detailFault.reads++;
        const failOnRead = detailFault.failOnRead ?? 1;
        if (detailFault.reads >= failOnRead && (detailFault.reads === failOnRead || !detailFault.recover)) {
          if (detailFault.kind === 'timeout') return route.abort('timedout');
          return route.fulfill({
            status: detailFault.kind, headers, contentType: 'application/json',
            body: JSON.stringify({ statusCode: detailFault.kind, message: 'Synthetic private transport details' }),
          });
        }
        if (detailFault.recover && detailFault.reads > failOnRead && detailFault.recoveredCollection) {
          return ok(detailFault.recoveredCollection);
        }
      }
      return ok(collection);
    }
    if (path.endsWith('/collections/' + collectionId)) return ok(collection);
    if (path.endsWith('/products/' + productId)) return ok(product);
    if (path.endsWith('/brands/' + brandId)) return ok(brand);
    if (path.includes('/notification')) return ok({ items: [], unreadCount: 0, total: 0 });
    if (path.includes('/reviews')) return ok({ items: [], reviews: [], total: 0, averageRating: 0 });
    if (['image', 'font', 'media'].includes(request.resourceType())) return route.abort();
    return ok({}); // Never forward a fixture/API request to a live service.
  });
  return writes;
}

for (const width of [390, 1280]) {
  test(`standalone collection product Back restores the exact opener at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const writes = await installFixture(page);
    const route = '/collections/' + collectionId;
    await page.goto(route);
    const reject = page.getByRole('button', { name: 'Reject optional' });
    if (await reject.isVisible()) await reject.click();
    const main = page.locator('main');
    await expect(main.getByRole('heading', { name: collectionTitle })).toBeVisible({ timeout: 20000 });
    const card = main.locator('[data-card-branch="product"]').filter({
      has: page.getByRole('heading', { name: productTitle, exact: true }),
    });
    await expect(card).toHaveCount(1);
    // Open the linked primary product by its actual card title, not the
    // recommendation rail, Bag It or wishlist.
    const opener = card.getByRole('button', { name: productTitle, exact: true });
    await opener.focus();
    const originalScroll = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('Enter');
    const layer = page.locator('[data-product-layer]');
    await expect(layer.getByRole('heading', { name: productTitle, exact: true, level: 1 })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(originalScroll);
    await expect.poll(() => layer.locator('[data-product-layer-scroll]').evaluate(el => el.scrollTop)).toBe(0);
    await expect(page).toHaveURL(origin + route + '?productLayer=' + productId + '&productLayerCollection=' + collectionId);
    const back = layer.getByRole('button', { name: 'Previous product or listing' });
    await expect(back).toBeVisible();
    await back.click();
    await expect(layer).not.toBeVisible();
    await expect(main.getByRole('heading', { name: collectionTitle })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(originalScroll);
    await expect(card).toHaveCount(1);
    await expect(page).toHaveURL(origin + route);
    expect(writes).toEqual([]);

    // A remounted card may implement the primary opener as the card itself
    // or a titled child. Do not accept focus on unrelated or nested bag/save
    // controls, on BODY, or merely visual scroll restoration.
    await expect.poll(() => card.evaluate((element, title) => {
      const active = document.activeElement;
      if (!active) return false;
      if (active === element) return true;
      if (!element.contains(active)) return false;
      return [active.getAttribute('aria-label'), active.textContent?.trim()]
        .some(label => label === title || label === 'View product: ' + title);
    }, productTitle), {
      message: 'Back must focus the exact restored primary product opener, not BODY',
      timeout: 3000,
    }).toBe(true);
  });
}

for (const kind of ['timeout', 503] as const) {
  test(`Store collection ${kind} shows a temporary error and retries in place only on request`, async ({ page }) => {
    const fault: StoreDetailFault = { kind, reads: 0, recover: true };
    const writes = await installFixture(page, fault);
    const route = '/collections/' + collectionId;
    await page.goto(route);
    const reject = page.getByRole('button', { name: 'Reject optional' });
    if (await reject.isVisible()) await reject.click();
    const main = page.locator('main');
    await expect(main.getByRole('alert')).toContainText('Could not load this collection right now.');
    await expect(main.getByText('Collection not found', { exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: productTitle, exact: true })).toHaveCount(0);
    await expect(main.getByText('Synthetic private transport details')).toHaveCount(0);
    await expect(page).toHaveURL(origin + route);
    expect(fault.reads).toBe(1);
    await main.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toBeVisible();
    await expect(main.locator('[data-card-branch="product"]')).toHaveCount(1);
    await expect(main.locator('[data-card-branch="product"]').getByRole('heading', { name: productTitle, exact: true })).toBeVisible();
    await expect(page).toHaveURL(origin + route);
    expect(fault.reads).toBe(2);
    expect(writes).toEqual([]);
  });
}

for (const kind of [403, 404, 410] as const) {
  test(`Store collection ${kind} stays unavailable without exposing product or response details`, async ({ page }) => {
    const fault: StoreDetailFault = { kind, reads: 0 };
    const writes = await installFixture(page, fault);
    const route = '/collections/' + collectionId;
    await page.goto(route);
    const reject = page.getByRole('button', { name: 'Reject optional' });
    if (await reject.isVisible()) await reject.click();
    const main = page.locator('main');
    await expect(main.getByText('Collection not found', { exact: true })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: productTitle, exact: true })).toHaveCount(0);
    await expect(main.getByText('Synthetic private transport details')).toHaveCount(0);
    await expect(page).toHaveURL(origin + route);
    expect(fault.reads).toBe(1);
    expect(writes).toEqual([]);
  });
}


// Exercise the real query client's normal stale-on-reconnect revalidation
// without waiting three real minutes or exposing a test-only app hook.
async function revalidateStaleStoreDetail(page: Page) {
  const currentTime = await page.evaluate(() => Date.now());
  await page.clock.setFixedTime(new Date(currentTime + 4 * 60 * 1000));
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
}

for (const kind of [403, 404, 410] as const) {
  test(`previously loaded collection is hidden when stale revalidation returns ${kind}`, async ({ page }) => {
    const fault: StoreDetailFault = { kind, reads: 0, failOnRead: 2 };
    const writes = await installFixture(page, fault);
    const route = '/collections/' + collectionId;
    await page.goto(route);
    const reject = page.getByRole('button', { name: 'Reject optional' });
    if (await reject.isVisible()) await reject.click();
    const main = page.locator('main');
    const card = main.locator('[data-card-branch="product"]');
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toBeVisible();
    await expect(card.getByRole('heading', { name: productTitle, exact: true })).toBeVisible();
    expect(fault.reads).toBe(1);

    await revalidateStaleStoreDetail(page);
    await expect(main.getByText('Collection not found', { exact: true })).toBeVisible();
    expect(fault.reads).toBe(2);
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: productTitle, exact: true })).toHaveCount(0);
    await expect(main.getByText(collection.description, { exact: true })).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await expect(main.locator('img[alt="' + productTitle + '"]')).toHaveCount(0);
    await expect(main.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
    await expect(main.getByText('Synthetic private transport details')).toHaveCount(0);
    await expect(page).toHaveURL(origin + route);
    expect(writes).toEqual([]);
  });
}

for (const kind of ['timeout', 503] as const) {
  test(`previously loaded collection hides stale data on ${kind} and Retry restores only fresh detail`, async ({ page }) => {
    const refreshedTitle = 'Fixture refreshed Navy Silver Capsule';
    const refreshedProductTitle = 'Fixture refreshed Navy Silver Kaftan';
    const recoveredCollection = {
      ...collection,
      title: refreshedTitle,
      description: 'Refreshed synthetic collection for stale data rejection',
      products: [{ product: { ...product, name: refreshedProductTitle }, orderIndex: 0 }],
    };
    const fault: StoreDetailFault = { kind, reads: 0, failOnRead: 2, recover: true, recoveredCollection };
    const writes = await installFixture(page, fault);
    const route = '/collections/' + collectionId;
    await page.goto(route);
    const reject = page.getByRole('button', { name: 'Reject optional' });
    if (await reject.isVisible()) await reject.click();
    const main = page.locator('main');
    const card = main.locator('[data-card-branch="product"]');
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toBeVisible();
    await expect(card.getByRole('heading', { name: productTitle, exact: true })).toBeVisible();
    expect(fault.reads).toBe(1);

    await revalidateStaleStoreDetail(page);
    await expect(main.getByRole('alert')).toContainText('Could not load this collection right now.');
    expect(fault.reads).toBe(2);
    await expect(main.getByText('Collection not found', { exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: productTitle, exact: true })).toHaveCount(0);
    await expect(main.getByText(collection.description, { exact: true })).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await expect(main.locator('img[alt="' + productTitle + '"]')).toHaveCount(0);
    await expect(main.getByText('Synthetic private transport details')).toHaveCount(0);
    await expect(page).toHaveURL(origin + route);

    await main.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(main.getByRole('heading', { name: refreshedTitle, exact: true })).toBeVisible();
    await expect(card.getByRole('heading', { name: refreshedProductTitle, exact: true })).toBeVisible();
    await expect(main.getByText(recoveredCollection.description, { exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: collectionTitle, exact: true })).toHaveCount(0);
    await expect(main.getByRole('heading', { name: productTitle, exact: true })).toHaveCount(0);
    await expect(card).toHaveCount(1);
    await expect(page).toHaveURL(origin + route);
    expect(fault.reads).toBe(3);
    expect(writes).toEqual([]);
  });
}
