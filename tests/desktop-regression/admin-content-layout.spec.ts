import { expect, test, type Page } from '@playwright/test';
import { expectSecondaryTone } from '../helpers/secondaryTone';

const origin = 'http://127.0.0.1:4199';
const adminId = '11111111-1111-4111-8111-111111111111';
const profile = { id: adminId, type: 'REGULAR', role: 'SuperAdmin', firstName: 'Synthetic', lastName: 'Admin', username: 'fixture-admin', email: 'admin@example.test', isEmailVerified: true };
const submission = { id: "fixture-review", entityType:"PRODUCT", status:"IN_REVIEW", previousStatus:"DRAFT", targetStatus:"PUBLISHED", submittedAt:"2026-01-01T10:00:00Z", target:{id:"fixture-product",type:"PRODUCT",title:"Synthetic review",brandId:"fixture-brand"}, brand:{id:"fixture-brand",name:"Fixture Atelier",trustTier:"NEW",reviewMode:"PRE_REVIEW_REQUIRED"}, media:[], requiredSlotChecklist:[], slotCompleteness:{required:0,present:0,missing:[]}, reviewHistory:[], reports:[] };
const product = { id: 'fixture-product', name: 'Synthetic product', publicationStatus: 'PUBLISHED', isActive: true, price: 10000, brand: { name: 'Fixture Atelier' }, orderCount: 0 };

async function installMocks(page: Page) {
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: adminId })).toString('base64url') + '.sig';
  await page.addInitScript(({ profile, token }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', 'light');
    localStorage.setItem('wiez.theme', 'light');
    localStorage.setItem('aru.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), analytics: false, thirdPartySignIn: false }));
  }, { profile, token });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === origin && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, message: 'OK', data }) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.includes('/auth/refresh')) return ok({ accessToken: token, user: profile });
    if (!['GET', 'HEAD'].includes(req.method())) return route.abort();
    if (path.includes('/auth/profile') || path.endsWith('/users/me')) return ok({ user: profile, ...profile });
    if (path.endsWith('/admin/products')) return ok({ items: !url.searchParams.get('q') || product.name.toLowerCase().includes(url.searchParams.get('q')!.toLowerCase()) ? [product] : [] });
    if (path.endsWith('/admin/content-review/submissions')) return ok({items:[submission], summary:{pending:7,changesRequested:3,rejected:2,approvedPublished:9}});
    if (path.endsWith('/admin/content-review/reports')) return ok({items:[], summary:{open:4,reviewed:2,resolved:6,dismissed:1}});
    if (path.includes('/content-review/') && path.endsWith('reason-codes')) return ok([]);
    if (path.endsWith('/admin/designs') || path.endsWith('/admin/collections')) return ok({ items: [] });
    if (path.endsWith('/notifications/unread-count')) return ok({ count: 0 });
    if (path.endsWith('/notifications')) return ok({ items: [], hasNextPage: false });
    return ok({});
  });
}

for (const width of [320, 360, 390, 430, 1363, 1440]) {
  test(`Admin content controls fit and product table starts promptly at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 936 });
    await installMocks(page);
    await page.goto('/admin/content');
    const consent = page.getByRole('button', { name: 'Reject optional' });
    if (await consent.isVisible()) await consent.click();
    await expect(page.getByRole('table').getByText(product.name)).toBeVisible({ timeout: 20000 });
    const table = page.getByRole('table');
    const title = page.getByRole('heading', { name: 'Content Management', exact: true });
    const assertSingleHeader = async () => {
      await expect(title).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.getByText('Review products, designs and media.', { exact: true })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Content Review', exact: true })).toHaveCount(0);
      await expect(page.getByText(/Product and design submissions that need media integrity review|Moderate and review products/)).toHaveCount(0);
    };
    await assertSingleHeader();
    const search = page.getByPlaceholder('Search products...');
    const tabs = ['📦 Products', '🧵 Designs', '🗂️ Collections', 'CR Reviews / Pending Review'].map(name => page.getByRole('button', { name, exact: true }));
    const titleBox = (await title.boundingBox())!;
    const tableBox = (await table.boundingBox())!;
    expect(tableBox.y - titleBox.y).toBeLessThanOrEqual(width >= 1280 ? 165 : 310);
    if (width >= 1280) expect(tableBox.y).toBeLessThanOrEqual(275);
    for (const control of [...tabs, search]) {
      await expect(control).toBeVisible();
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.height).toBeGreaterThanOrEqual(36);
      expect(await control.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    await search.fill('not found');
    await expect(table.getByText(product.name)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(table.getByText(product.name)).toBeVisible();
    await tabs[1].focus();
    await page.keyboard.press('Enter');
    await expect(tabs[1]).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByPlaceholder('Search designs...')).toBeVisible();
    await assertSingleHeader();
    for (const filter of ['Design visibility', 'Design status', 'Design sort order']) {
      await expect(page.getByRole('button', {name:filter,exact:true})).toBeVisible();
    }
    await tabs[2].click();
    await expect(tabs[2]).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByPlaceholder('Search collections...')).toBeVisible();
    await assertSingleHeader();
    await tabs[3].click();
    const reviewTable = page.getByRole('table');
    await expect(reviewTable.getByText('Synthetic review')).toBeVisible({timeout:20000});
    await assertSingleHeader();
    const categoryNote = page.getByRole('note', { name: 'Category approval rule' });
    await expect(categoryNote).toBeVisible();
    await expect(categoryNote).toHaveText('Content approval does not approve a proposed category. Pending categories stay out of public category search and filters.');
    const reviewBox = (await reviewTable.boundingBox())!;
    const reviewTitleBox = (await categoryNote.boundingBox())!;
    expect(reviewBox.y-reviewTitleBox.y).toBeLessThanOrEqual(width>=1280?275:710);
    if(width>=1280) expect(reviewBox.y).toBeLessThanOrEqual(500);
    for (const filter of [page.getByPlaceholder('Search title or brand'),page.getByPlaceholder('Brand ID'),page.getByLabel('Submitted after'),page.getByLabel('Submitted before'),page.getByRole('button',{name:'Refresh',exact:true}), page.getByRole('button',{name:'Clear filters',exact:true}),...['Submission status','Content type','Trust tier','Review mode'].map(name=>page.getByRole('button',{name,exact:true}))]) {
      await expect(filter).toBeVisible();
      const b=(await filter.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x+b.width).toBeLessThanOrEqual(width+1);
    }
    await expect(page.getByText('Changes Requested',{exact:true}).first()).toBeVisible();
    await expect(page.getByText('Approved/Published',{exact:true}).first()).toBeVisible();
    await expect(page.getByText('Open 4 · Reviewed 2 · Resolved 6 · Dismissed 1')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    await page.getByPlaceholder('Search title or brand').fill('Synthetic');
    await page.getByRole('button',{name:'Clear filters',exact:true}).click();
    await expect(page.getByPlaceholder('Search title or brand')).toHaveValue('');
    console.log(`Content table y=${tableBox.y}; review delta=${reviewBox.y-reviewTitleBox.y}; viewport=${width}`);
  });
}

 test('Admin settings and team view selectors stay neutral when active while secondary navigation uses lagoon text',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  await installMocks(page);
  await page.goto('/admin/settings');
  const consent=page.getByRole('button',{name:'Reject optional'});
  if(await consent.isVisible()) await consent.click();
  const settings=page.getByRole('group',{name:'Settings areas'});
  const sla=settings.getByRole('button',{name:'SLA Config'});
  const flags=settings.getByRole('button',{name:'Feature Flags'});
  await expect(sla).toHaveAttribute('aria-pressed','true');
  await expect(sla).toHaveClass(/aru-selected/);
  await expectSecondaryTone(flags);
  await flags.click();
  await expect(flags).toHaveAttribute('aria-pressed','true');
  await expect(flags).toHaveClass(/aru-selected/);
  await expect(sla).toHaveAttribute('aria-pressed','false');
  await page.goto('/admin/users?tab=team');
  const views=page.getByRole('group',{name:'Account view'});
  const list=views.getByRole('button',{name:'List view'});
  const cards=views.getByRole('button',{name:'Card view'});
  await expect(list).toHaveAttribute('aria-pressed','true',{timeout:20000});
  await expect(list).toHaveClass(/aru-selected/);
  await expectSecondaryTone(cards);
  await cards.focus();await page.keyboard.press('Enter');
  await expect(cards).toHaveAttribute('aria-pressed','true');
  await expect(list).toHaveAttribute('aria-pressed','false');
  await expect(cards).toHaveClass(/aru-selected/);
});
