import { expect, test, type Locator, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const adminId = '11111111-1111-4111-8111-111111111111';
const brandId = '22222222-2222-4222-8222-222222222222';
const ownerId = '33333333-3333-4333-8333-333333333333';

async function installMocks(page: Page, theme: 'light' | 'dark') {
  const profile = { id: adminId, type: 'REGULAR', role: 'SuperAdmin', firstName: 'Synthetic', lastName: 'Admin', username: 'fixture-admin', email: 'admin@example.test', isEmailVerified: true, themePreference: theme };
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: adminId })).toString('base64url') + '.sig';
  const writes: string[] = [];
  await page.addInitScript(({ profile, token, theme }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', theme);
    localStorage.setItem('wiez.theme', theme);
    localStorage.setItem('aru.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), analytics: false, thirdPartySignIn: false }));
  }, { profile, token, theme });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === origin && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, message: 'OK', data }) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.endsWith('/auth/refresh')) return ok({ accessToken: token, user: profile });
    if (!['GET','HEAD'].includes(req.method())) { writes.push(req.method() + ' ' + path); return route.abort(); }
    if (path.includes('/auth/profile') || path.endsWith('/users/me')) return ok({ user: profile, ...profile });
    const owner = { id: ownerId, firstName: 'Fixture', lastName: 'Owner', username: 'fixture-owner', email: 'owner@example.test', status: 'ACTIVE' };
    if (path.endsWith('/admin/brands/verification-queue')) return ok({ items: [{ id: brandId, name: 'Fixture Review Brand', owner, verificationStatus: 'IN_REVIEW', verificationAttemptNumber: 1, verificationSubmittedAt: '2026-01-01T00:00:00Z' }], totalPending: 1 });
    if (path.endsWith('/admin/brands')) return ok({ items: [{ id: brandId, name: 'Fixture Brand', owner, isStoreOpen: true, verificationStatus: 'APPROVED', createdAt: '2026-01-01T00:00:00Z' }] });
    if (['/admin/products','/admin/designs','/admin/collections'].some(endpoint => path.endsWith(endpoint))) return ok({ items: [] });
    const review={id:'review-fixture-focus',reviewerId:'synthetic-reviewer',brandId,productId:'product-fixture',targetType:'PRODUCT',rating:5,satisfaction:'HAPPY',reviewText:'Synthetic focus-only review',verifiedPurchase:true,status:'APPROVED',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',reviewer:{id:'synthetic-reviewer',displayName:'Fixture Shopper'},brand:{id:brandId,name:'Fixture Brand'},target:{type:'PRODUCT',id:'product-fixture',name:'Fixture Garment'}};
    const otherReview={...review,id:'review-fixture-other',reviewText:'Other synthetic focus review'};
    if (path.endsWith('/admin/reviews/lifecycle/'+review.id)) return ok(review);
    if (path.endsWith('/admin/reviews/lifecycle/'+otherReview.id)) return ok(otherReview);
    if (path.endsWith('/admin/reviews/lifecycle')) return ok({items:[review],nextCursor:null});
    if (path.endsWith('/admin/reviews/analytics')) return ok({
      totalReviews:1, averageRating:5, activeReviewCount:1,
      statusCounts:{APPROVED:1,PENDING_MODERATION:0,HIDDEN:0,FLAGGED:0,DELETED:0},
      targetTypeCounts:{PRODUCT:1,COLLECTION:0,DESIGN:0,CUSTOM_ORDER:0,BRAND:0},
      satisfactionDistribution:{HAPPY:1}, flaggedCount:0,hiddenCount:0,deletedCount:0,pendingModerationCount:0,
      reviewsCreatedOverTime:{'2026-01-01':1},topReviewedBrands:[],topReviewedProducts:[],
    });
    if (path.endsWith('/admin/alerts/summary')) return ok({open:0,critical:0,paymentWebhook:0,ranking:0,uploadSecurity:0});
    if (path.endsWith('/admin/alerts')) return ok({ items: [], nextCursor: null });
    if (path.endsWith('/notifications/unread-count')) return ok({ count: 0 });
    if (path.endsWith('/notifications') || path.endsWith('/admin/users/reactivation-requests')) return ok({ items: [], hasNextPage: false });
    return ok({});
  });
  return writes;
}


const geometry = (group: Locator) => group.getByRole('button').evaluateAll(nodes => nodes.map(n => {
  const e = n as HTMLElement;
  return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
}));
async function checkGroup(group: Locator, chosen: Locator, initial: number[][]) {
  await expect(chosen).toHaveAttribute('aria-pressed', 'true');
  await expect(group.locator('button[aria-pressed=true]')).toHaveCount(1);
  for (const button of await group.getByRole('button').all()) {
    await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(button).toHaveCSS('box-shadow', 'none');
    const pressed = await button.getAttribute('aria-pressed') === 'true';
    if (pressed) await expect.poll(() => button.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBeGreaterThan(0);
    else await expect.poll(() => button.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBe(0);
  }
  await expect(chosen).toHaveCSS('scale', '1.04');
  expect(await geometry(group)).toEqual(initial);
}

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1363]) {
    test(`Content area navigation is neutral and keeps exact routing (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 936 });
      const writes = await installMocks(page, theme);
      await page.goto('/admin/content?tab=products&source=fixture');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const group = page.getByRole('group', { name: 'Content areas', exact: true });
      const products = group.getByRole('button', { name: /Products/ });
      const designs = group.getByRole('button', { name: /Designs/ });
      await expect(page.getByPlaceholder('Search products...')).toBeVisible();
      const initial = await geometry(group);
      await checkGroup(group, products, initial);
      await designs.focus();
      await expect(designs).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByPlaceholder('Search designs...')).toBeVisible();
      await expect(page).toHaveURL(/tab=designs/);
      expect(new URL(page.url()).searchParams.get('source')).toBe('fixture');
      await designs.evaluate(el => (el as HTMLElement).blur());
      await checkGroup(group, designs, initial);
      await page.goBack();
      await expect(page.getByPlaceholder('Search products...')).toBeVisible();
      await checkGroup(group, products, initial);
      expect(writes).toEqual([]);
    });
    for (const fixture of [
      { tab: 'brands', group: 'Brand view', title: 'Fixture Brand' },
      { tab: 'in-review', group: 'Verification queue view', title: 'Fixture Review Brand' },
    ]) {
      test(`${fixture.group} selection is neutral and preserves rows/cards (${width}, ${theme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 936 });
        const writes = await installMocks(page, theme);
        await page.goto('/admin/users?tab=' + fixture.tab);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const group = page.getByRole('group', { name: fixture.group, exact: true });
        const table = group.getByRole('button', { name: 'Table view', exact: true });
        const cards = group.getByRole('button', { name: 'Card view', exact: true });
        const row = page.getByRole('table').getByText(fixture.title, { exact: true });
        const card = page.locator('article').getByText(fixture.title, { exact: true });
        await expect(row).toBeVisible();
        const initial = await geometry(group);
        await checkGroup(group, table, initial);
        await cards.focus();
        await expect(cards).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(card).toBeVisible();
        await expect(row).toHaveCount(0);
        await cards.evaluate(el => (el as HTMLElement).blur());
        await checkGroup(group, cards, initial);
        await table.focus();
        await page.keyboard.press('Space');
        await expect(row).toBeVisible();
        await expect(card).toHaveCount(0);
        await table.evaluate(el => (el as HTMLElement).blur());
        await checkGroup(group, table, initial);
        expect(new URL(page.url()).searchParams.get('tab')).toBe(fixture.tab);
        expect(writes).toEqual([]);
      });
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`Monitoring date and search keyboard focus is visible (${theme})`, async ({page}) => {
    await page.setViewportSize({ width: 1020, height: 416 });
    const writes = await installMocks(page, theme);
    await page.goto('/admin/monitoring');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const from = page.getByLabel('From', {exact:true});
    const to = page.getByLabel('To', {exact:true});
    const search = page.getByRole('searchbox', {name:'Search',exact:true});
    await expect(search).toBeVisible();
    let outlineColor = theme==='light'?'rgb(51, 65, 85)':'rgb(226, 232, 240)';
    const assertVisibleFocus = async (control: Locator) => {
      await expect(control).toBeFocused();
      // Native segments can retarget activeElement to the date host even
      // when :focus and :focus-visible are false. Require the actual host
      // and exact computed visual cue, not Chromium's host pseudo state.
      if (await control.getAttribute('type') === 'search') {
        await expect.poll(() => control.evaluate(el => el.matches(':focus-visible'))).toBe(true);
      } else {
        await expect(control).toHaveAttribute('type', 'date');
        await expect.poll(() => control.evaluate(el => el === document.activeElement)).toBe(true);
      }
      await expect(control).toHaveCSS('outline-style','solid');
      await expect(control).toHaveCSS('outline-width','2px');
      await expect(control).toHaveCSS('outline-offset','2px');
      await expect(control).toHaveCSS('outline-color',outlineColor);
    };
    const traverseTo = async (control: Locator, key: 'Tab' | 'Shift+Tab', target: string, limit: number) => {
      const visited: string[] = [];
      for (let i = 0; i < limit; i++) {
        await page.keyboard.press(key);
        visited.push(await page.evaluate(() => {
          const el = document.activeElement;
          return el ? [el.tagName.toLowerCase(), el.getAttribute('type'), el.getAttribute('aria-label'), el.id || null, el.getAttribute('name'), el.matches(':focus-visible') ? 'focus-visible' : 'not-focus-visible', el.matches(':focus') ? 'focus' : 'not-focus', el.matches(':focus-within') ? 'focus-within' : 'not-focus-within', el.parentElement?.matches(':focus-within') ? 'parent-focus-within' : 'no-parent-focus-within'].filter(Boolean).join(':') : '<none>';
        }));
        if (await control.evaluate(el => el === document.activeElement)) break;
      }
      await test.info().attach(`Monitoring ${key} to ${target}`, {
        body: JSON.stringify(visited),
        contentType: 'application/json',
      });
      expect(await control.evaluate(el => el === document.activeElement), `${key} to ${target}; visited: ${visited.join(' → ')}`).toBe(true);
      await assertVisibleFocus(control);
    };
    // Native date fields have multiple keyboard-focusable segments in Chromium.
    // Tab from the actual page rather than simulating a focused date segment.
    await traverseTo(from, 'Tab', 'From', 100);
    await traverseTo(to, 'Tab', 'To', 12);
    await traverseTo(search, 'Tab', 'Search', 12);
    await traverseTo(to, 'Shift+Tab', 'To', 12);
    await traverseTo(from, 'Shift+Tab', 'From', 12);

    // Keep genuine keyboard navigation and the same solid/width/offset
    // assertions in forced colours, resolving the browser system Highlight.
    await page.emulateMedia({ forcedColors: 'active' });
    outlineColor = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.cssText = 'position:fixed;visibility:hidden;outline:2px solid Highlight;forced-color-adjust:none';
      document.body.appendChild(probe);
      try { return getComputedStyle(probe).outlineColor; }
      finally { probe.remove(); }
    });
    await traverseTo(to, 'Tab', 'To (forced colours)', 12);
    await traverseTo(search, 'Tab', 'Search (forced colours)', 12);
    await traverseTo(to, 'Shift+Tab', 'To (forced colours)', 12);
    await traverseTo(from, 'Shift+Tab', 'From (forced colours)', 12);
    expect(writes).toEqual([]);
  });
}

for (const theme of ['light','dark'] as const) {
  test(`Admin review detail Close restores exact keyboard opener (${theme})`, async ({page}) => {
    await page.setViewportSize({width:1020,height:416});
    const writes=await installMocks(page,theme);
    await page.goto('/admin/reviews');
    const opener=page.getByRole('button',{name:'View detail',exact:true});
    await expect(opener).toBeVisible({timeout:20000});
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Review detail'});
    await expect(dialog.getByText('Synthetic focus-only review')).toBeVisible({timeout:20000});
    const close=dialog.getByRole('button',{name:'Close',exact:true});
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(new URL(page.url()).searchParams.has('reviewId')).toBe(false);
    expect(writes).toEqual([]);
  });
}

test('Admin review detail Close discards stale opener on mounted route switch and deep link', async ({page}) => {
  const writes=await installMocks(page,'light');
  await page.goto('/admin/reviews');
  const opener=page.getByRole('button',{name:'View detail',exact:true});
  await expect(opener).toBeVisible({timeout:20000});
  const dialog=page.getByRole('dialog',{name:'Review detail'});
  const close=dialog.getByRole('button',{name:'Close',exact:true});
  const switchReview=async(id:string)=>page.evaluate(id=>{
    const next=new URL(location.href);
    next.searchParams.set('reviewId',id);
    history.replaceState(history.state,'',next);
    dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
  },id);
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Synthetic focus-only review')).toBeVisible({timeout:20000});
  await switchReview('review-fixture-other');
  await expect(dialog.getByText('Other synthetic focus review')).toBeVisible({timeout:20000});
  await switchReview('review-fixture-focus');
  await expect(dialog.getByText('Synthetic focus-only review')).toBeVisible({timeout:20000});
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(opener).not.toBeFocused();
  await switchReview('review-fixture-focus');
  await expect(dialog.getByText('Synthetic focus-only review')).toBeVisible({timeout:20000});
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(opener).not.toBeFocused();
  expect(writes).toEqual([]);
});

test('Admin review detail Close preserves competing deliberate focus', async ({page}) => {
  const writes=await installMocks(page,'light');
  await page.goto('/admin/reviews');
  const opener=page.getByRole('button',{name:'View detail',exact:true});
  await expect(opener).toBeVisible({timeout:20000});
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Review detail'});
  await expect(dialog.getByText('Synthetic focus-only review')).toBeVisible({timeout:20000});
  const competitor=page.getByRole('button',{name:'Clear filters',exact:true});
  await competitor.focus();
  await expect(competitor).toBeFocused();
  // Simulate an assistive/programmatic Close activation that does not move focus itself.
  await dialog.getByRole('button',{name:'Close',exact:true}).evaluate(el=>(el as HTMLButtonElement).click());
  await expect(dialog).toHaveCount(0);
  await expect(competitor).toBeFocused();
  await expect(opener).not.toBeFocused();
  expect(writes).toEqual([]);
});
