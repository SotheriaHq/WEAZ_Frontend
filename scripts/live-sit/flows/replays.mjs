// One replay per bug found in a live demo, named after the bug. Each goes back
// to the place where the bug showed and says whether it is still there:
//   node scripts/live-sit/run.mjs --line=D2-01
import { rowsOf } from '../checks.mjs';
import { buyerOrders } from './shopper.mjs';
import { brandIdOf } from './brand.mjs';

export const STORE = '/brand/the02liners?tab=Store';
export const SIZED_PIECE = '/p/sit-launch-qa-lagos-teal-aso-oke-tailored-set';
export const DESKTOP = { width: 1440, height: 900 };
const REVIEW = new Set(['DISPUTED', 'DELIVERY_ISSUE_REPORTED']);
const ACTIVE_CHIP = /🧵\s*Active\b/;
const SIZE = /^(\d?X{0,3}S|S|M|L|\d?X{1,3}L|\d{1,2}|one size)$/i;

export const seen = (locator) => locator.filter({ visible: true }).first();
export const appears = (locator, timeout = 10_000) => locator.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
export const goes = (locator, timeout = 3000) => locator.waitFor({ state: 'hidden', timeout }).then(() => true, () => false);
const naira = (text) => { const digits = String(text ?? '').replace(/[^\d.]/g, ''); return digits ? Number(digits) : null; };

/** "Q1 2025" and the like, when that quarter is already over. */
export function pastQuarters(text, now = new Date()) {
  return [...text.matchAll(/\bQ([1-4])\s+(20\d\d)\b/g)].filter(([, quarter, year]) => new Date(Date.UTC(Number(year), Number(quarter) * 3, 1)) <= now).map(([label]) => label);
}

/** The checklist line that each bug was found under, so a result names both. */
export const BUG_LINES = {
  'D2-07': 'SHOP-01', 'D2-170': 'ORDER-02', 'D2-172': 'ORDER-02', 'D2-174': 'UI-09', 'D2-175': 'ORDER-02', 'D2-176': 'SHOP-01', 'D2-177': 'UI-04', 'D2-178': 'FIN-01', 'D2-186': 'UI-09', 'D2-187': 'SHOP-01', 'D2-188': 'DISP-01', 'D2-191': 'ORDER-02', 'D2-192': 'UI-04', 'D2-193': 'UI-09', 'D2-194': 'SHOP-01', 'D2-196': 'ORDER-01', 'D2-197': 'ORDER-01', 'D2-199': 'ORDER-02', 'D2-201': 'OPS-01', 'E11': 'UI-04',
  'D2-140': 'DISP-01', 'D2-143': 'DISP-01', 'D2-154': 'ORDER-02', 'D2-164': 'OPS-01', 'PC-E10': 'DISP-01', 'D2-79': 'UI-02', 'D2-92': 'ORDER-01', 'D2-103': 'PAY-01', 'D2-105': 'SHOP-01', 'D2-110': 'UI-04', 'D2-112': 'UI-04', 'D2-114': 'UI-01', 'D2-118': 'ORDER-01', 'D2-120': 'UI-01', 'D2-121': 'UI-01', 'D2-128': 'SHOP-01', 'D2-130': 'SHOP-01', 'D2-132': 'SHOP-01', 'D2-133': 'PAY-01', 'D2-134': 'SHOP-01', 'D2-135': 'SHOP-01', 'D2-138': 'SHOP-01', 'PC-D17': 'DISP-01', 'PC-D16': 'ORDER-02', 'PC-D13': 'ORDER-01', 'PC-D15': 'SHOP-01', 'PC-E7': 'UI-01',
  'D2-01': 'SHOP-01', 'D2-03': 'SHOP-01', 'D2-04': 'SHOP-01', 'D2-06': 'UI-04', 'D2-09': 'UI-09', 'D2-13': 'SHOP-01', 'D2-14': 'SHOP-01', 'D2-15': 'SHOP-01', 'D2-19': 'UI-02', 'D2-21': 'UI-02', 'D2-22': 'UI-02', 'D2-25': 'UI-09',
  'V1-1': 'UI-01', 'V1-2': 'UI-17', 'V1-4': 'UI-01', 'V1-5': 'UI-01', 'V1-8': 'UI-01', 'V1-10': 'UI-02', 'V1-12': 'UI-17', 'V1-13': 'UI-02',
  'D2-39': 'UI-17', 'D2-36': 'UI-17', 'D2-42': 'AUTH-01', 'D2-43': 'AUTH-01', 'D2-46': 'UI-04', 'D2-53': 'UI-17', 'D2-56': 'UI-02', 'D2-58': 'UI-02', 'D2-55': 'UI-09', 'D2-75': 'UI-02', 'D2-48': 'PRIV-01', 'D2-50': 'UI-02',
  'LC-03': 'SHOP-01', 'LC-04': 'ORDER-04', 'LC-06': 'OP-01', 'LC-09': 'ORDER-06', 'LC-11': 'AUTH-01', 'LC-12': 'AUTH-01', 'LC-13': 'ORDER-03', 'LC-14': 'FIN-04', 'LC-16': 'OP-01', 'LC-17': 'UI-09', 'LC-19': 'DISP-01',
};
export const replay = (bug, role, title, run, { reach = 'full', id = `replay-${bug.toLowerCase()}` } = {}) => ({ id, role, title, run, bug, closes: BUG_LINES[bug] ?? null, lines: { [bug]: reach } });

async function openStoreFilters(ctx, view) {
  if (view.crashed || !await appears(seen(view.page.locator('aside')))) { ctx.blocked('The store page did not show its filters.'); return false; }
  const expand = seen(view.page.getByRole('button', { name: 'Expand filters' }));
  if (await expand.isVisible().catch(() => false)) await expand.click();
  return true;
}

/** List rows that read "Active" while the same row says the order is in dispute. */
const contradictoryRows = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('button, tr, li, article, a')].filter((row) => row.offsetParent && /🧵/.test(row.innerText) && /issue under review|in dispute/i.test(row.innerText));
  return { inDispute: rows.length, wrong: rows.filter((row) => /🧵\s*Active\b/.test(row.innerText)).length };
});

async function disputedChips(ctx, session, { orders, list, detail }) {
  const disputed = orders.filter((order) => REVIEW.has(order.status)).slice(0, 3);
  if (!disputed.length) return ctx.blocked('No order on this account is in dispute.');
  await ctx.each(disputed, (order) => session.visit(detail(order), async (view) => {
    const code = `CO-${order.id.slice(0, 8).toUpperCase()}`;
    ctx.check(`${code}: the page does not say Active`, !view.crashed && !ACTIVE_CHIP.test(view.text), view.crashed);
    // Studio and Admin call the same state "Disputed", which is as clear. Only silence is wrong.
    ctx.check(`${code}: the page says that it is in dispute or under review`, /issue under review|\bdisputed\b|in dispute/i.test(view.text));
  }, DESKTOP));
  if (list) await session.visit(list, async (view) => {
    const { inDispute, wrong } = await contradictoryRows(view.page);
    if (!inDispute) return ctx.note('The list showed no disputed order with a queue chip.');
    ctx.check('The list shows no disputed order as Active', wrong === 0, `${wrong} of ${inDispute}`);
  }, DESKTOP);
}

export default [
  replay('D2-01', 'guest', 'Market price bands say what they filter', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market', async ({ page }) => {
      const open = seen(page.getByRole('button', { name: /sort & filter/i }));
      if (!await appears(open)) return ctx.blocked('Market showed no "Sort & filter" button.');
      await open.click();
      const sheet = seen(page.getByRole('dialog'));
      const bands = sheet.getByRole('button', { name: /^\W*₦[\d,]+ – ₦[\d,]+$/, disabled: false });
      if (!await appears(bands.first())) return ctx.blocked('No price band could be chosen.');
      const low = sheet.getByLabel(/^Min/);
      let last = null;
      for (let i = 0; i < Math.min(await bands.count(), 6); i += 1) {
        const label = (await bands.nth(i).innerText()).replace(/[^\d₦,– ]/g, '').trim();
        await bands.nth(i).click();
        const from = naira(await low.inputValue());
        last = { label, says: naira(label.split('–')[0]) };
        ctx.check(`"${label}" starts where its filter starts`, from !== null && Math.ceil(from) === last.says, `the filter starts at ${from}`);
      }
      await sheet.getByRole('button', { name: 'Show results' }).click();
      await page.waitForURL(/price\.min=/, { timeout: 10_000 }).catch(() => {});
      const used = Number(new URL(page.url()).searchParams.get('price.min') ?? NaN);
      ctx.check(`The results use the "${last.label}" band`, Math.ceil(used) === last.says, `price.min is ${used}`);
    }, DESKTOP);
  }),

  replay('D2-14', 'guest', 'A product page leaves the size to the shopper', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(SIZED_PIECE, async ({ page }) => {
      const chips = await page.locator('button[aria-pressed]').filter({ visible: true }).evaluateAll((buttons) => buttons.map((button) => ({ text: button.innerText.trim(), pressed: button.getAttribute('aria-pressed') === 'true' })));
      const sizes = chips.filter((chip) => SIZE.test(chip.text));
      if (sizes.length < 2) return ctx.blocked('The test piece no longer offers two or more sizes.');
      ctx.check('No size is chosen on arrival', !sizes.some((size) => size.pressed), sizes.filter((size) => size.pressed).map((size) => size.text));
    }, DESKTOP);
  }),

  replay('LC-04', 'shopper', 'Disputed orders are not called Active (shopper)', async (ctx) => {
    const orders = (await buyerOrders(ctx)).filter((item) => item.kind === 'custom').map((item) => item.order);
    await disputedChips(ctx, await ctx.session('shopper'), { orders, list: '/profile?tab=orders&kind=custom', detail: (order) => `/profile?tab=orders&kind=custom&orderId=${order.id}` });
  }, { reach: 'part', id: 'replay-lc-04-shopper' }),
  replay('LC-04', 'brand', 'Disputed orders are not called Active (Studio)', async (ctx) => {
    const session = await ctx.session('brand');
    const orders = rowsOf(await session.read(`/brands/${brandIdOf(session.state.profile)}/custom-orders?limit=50`));
    await disputedChips(ctx, session, { orders, list: null, detail: (order) => `/studio/custom-orders/${order.id}` });
  }, { reach: 'part', id: 'replay-lc-04-brand' }),
  replay('LC-04', 'admin', 'Disputed orders are not called Active (admin)', async (ctx) => {
    const session = await ctx.session('admin');
    const orders = rowsOf(await session.read('/admin/custom-orders?limit=50'));
    await disputedChips(ctx, session, { orders, list: '/admin/custom-orders', detail: (order) => `/admin/custom-orders/${order.id}` });
  }, { reach: 'part', id: 'replay-lc-04-admin' }),

  replay('D2-04', 'guest', 'The store sort menu closes after a choice', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async ({ page }) => {
      const sort = seen(page.getByRole('button', { name: /^newest/i }));
      if (!await appears(sort)) return ctx.blocked('The store page showed no sort menu.');
      await sort.click();
      const choice = seen(page.getByRole('menuitem', { name: /price: low to high/i }));
      if (!await appears(choice, 4000)) return ctx.blocked('The sort menu did not open.');
      await choice.click();
      ctx.check('The menu closes by itself', await goes(choice, 2000));
      ctx.check('The choice is kept', await appears(seen(page.getByRole('button', { name: /^price: low to high/i })), 4000));
    }, DESKTOP);
  }),

  replay('D2-09', 'guest', 'Search, sign-in and Trending tabs have their own titles', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each([['/search', 'Search'], ['/login', 'Sign In'], ['/signup', 'Sign Up'], ['/forgot-password', 'Forgot Password'], ['/trending', 'Trending']], ([path, name]) => visit(path, async (view) => {
      ctx.check(`${path} is titled "${name}"`, view.title.startsWith(`${name} |`), view.title);
    }, DESKTOP));
  }),

  replay('D2-25', 'guest', 'Legal and missing pages have their own titles', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each(['/legal', '/live-check/no-such-page'], (path) => visit(path, async (view) => {
      ctx.check(`${path} has its own title`, view.title !== 'ARU' && view.title.length > 5, view.title);
    }, DESKTOP));
  }),

  replay('D2-17', 'guest', 'The bag sign-in box links its terms', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market', async ({ page }) => {
      const bag = seen(page.getByRole('button', { name: 'My Bag' }));
      if (!await appears(bag)) return ctx.blocked('A signed-out visitor sees no My Bag button.');
      await bag.click();
      if (!await appears(seen(page.getByText(/sign in to view your bag/i)))) return ctx.blocked('The sign-in box did not open.');
      for (const [name, path] of [['Terms of Service', '/terms'], ['Privacy Policy', '/privacy']]) {
        const href = await seen(page.getByRole('dialog').getByRole('link', { name })).getAttribute('href', { timeout: 2000 }).catch(() => null);
        ctx.check(`${name} opens ${path}`, href === path, href ?? 'plain text');
      }
    }, DESKTOP);
  }),

  replay('D2-20', 'guest', 'Not-found pages lead back to Market', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each(['/p/live-check-no-such-piece', '/brand/live-check-no-such-brand', '/u/live-check-no-such-brand'], (path) => visit(path, async ({ page }) => {
      if (!await appears(seen(page.getByText(/not found/i)))) { ctx.check(`${path} says it was not found`, false); return; }
      const href = await seen(page.getByRole('link', { name: 'Go to Market' })).getAttribute('href', { timeout: 2000 }).catch(() => null);
      ctx.check(`${path} offers Go to Market`, href === '/market', href ?? 'no way on');
    }, DESKTOP));
  }),

  replay('D2-12', 'guest', 'Trending promises no date that has passed', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/trending', async (view) => {
      const late = pastQuarters(view.text);
      ctx.check('No past quarter is shown', !view.crashed && late.length === 0, view.crashed ?? late);
    }, DESKTOP);
  }),

  replay('D2-18', 'guest', 'Size Charts claims no certificate', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/size-charts', async (view) => {
      ctx.check('The page opened', !view.crashed && /size chart/i.test(view.text), view.crashed);
      ctx.check('The word "certified" is gone', !/certifi/i.test(view.text));
    }, DESKTOP);
  }),

  replay('D2-03', 'guest', 'Store colours can be told apart', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async (view) => {
      if (!await openStoreFilters(ctx, view)) return;
      const group = seen(view.page.locator('aside').getByText(/^colou?rs?$/i)).locator('xpath=..');
      const buttons = group.getByRole('button');
      if (!await appears(buttons.first()) || await buttons.count() < 2) return ctx.blocked('The store shows fewer than two colours.');
      const choices = await buttons.evaluateAll((items) => items.map((item) => ({ words: item.innerText.trim(), paint: getComputedStyle(item).backgroundImage + getComputedStyle(item).backgroundColor })));
      const named = choices.every((choice) => choice.words);
      const painted = new Set(choices.map((choice) => choice.paint)).size === choices.length;
      ctx.check('Every colour has a visible name or its own swatch', named || painted, `${choices.length} colours, ${new Set(choices.map((choice) => choice.paint)).size} different looks`);
      await buttons.first().click();
      ctx.check('The chosen colour reports that it is chosen', await buttons.first().evaluate((item) => item.getAttribute('aria-pressed') === 'true' || item.getAttribute('aria-checked') === 'true'));
    }, DESKTOP);
  }),

  replay('D2-06', 'guest', 'Store price boxes have names', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async (view) => {
      if (!await openStoreFilters(ctx, view)) return;
      const boxes = await view.page.locator('aside input[type=number], aside input[inputmode]').filter({ visible: true }).evaluateAll((items) => items.map((item) => Boolean(item.labels?.length || item.getAttribute('aria-label') || item.getAttribute('aria-labelledby'))));
      if (boxes.length < 2) return ctx.blocked('The store shows no Min and Max price boxes.');
      ctx.check('Min and Max are both named', boxes.every(Boolean), `${boxes.filter((named) => !named).length} without a name`);
    }, DESKTOP);
  }),

  replay('D2-13', 'guest', 'Back from a store product returns to the store', async (ctx) => {
    const { visit } = await ctx.session('guest');
    const store = new URL(STORE, 'https://weaz.me');
    await visit('/market', async ({ page }) => {
      await page.goto(store.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      const box = seen(page.locator('[data-testid=catalog-store-typeahead] input'));
      const folded = seen(page.getByRole('button', { name: 'Open search' }));
      await appears(box.or(folded).first(), 20_000);
      if (await folded.isVisible().catch(() => false)) await folded.click();
      if (!await appears(box, 3000)) return ctx.blocked('The store page showed no search box.');
      await box.fill('lagos');
      const suggestion = seen(page.locator('[data-testid=catalog-store-suggestions] [role=option]'));
      if (!await appears(suggestion)) return ctx.blocked('The store search suggested nothing for "lagos".');
      // The search box stays on screen above an opened product, so go by the product's own heading.
      const product = seen(page.getByRole('heading', { level: 1, name: (await suggestion.innerText()).trim() }));
      await suggestion.click();
      if (!await appears(product, 15_000)) return ctx.blocked('The suggested product did not open.');
      const inStore = new URL(page.url()).pathname;
      await page.goBack({ waitUntil: 'domcontentloaded' });
      const back = await goes(product, 10_000) && await appears(box, 10_000);
      const now = new URL(page.url()).pathname;
      ctx.check('Back shows the store list again', back && now.startsWith('/brand/'), `opened at ${inStore}, Back went to ${now}`);
      ctx.check('The search is kept', back && await box.inputValue() === 'lagos');
    }, DESKTOP);
  }),

  replay('LC-03', 'guest', 'Back from a collection returns to All Collections', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async ({ page }) => {
      const all = seen(page.getByRole('main').getByRole('button', { name: /^(view all|all collections)/i }));
      if (!await appears(all)) return ctx.blocked('The store offers no list of all collections.');
      await all.click();
      const heading = seen(page.getByRole('heading', { name: 'All Collections' }));
      if (!await appears(heading)) return ctx.blocked('The list of all collections did not open.');
      await seen(heading.locator('xpath=following-sibling::*[1]').locator('[role=button]')).click({ position: { x: 20, y: 20 } });
      if (!await goes(heading, 8000)) return ctx.blocked('The collection did not open.');
      await page.goBack({ waitUntil: 'domcontentloaded' });
      ctx.check('Back shows All Collections again', await appears(heading, 8000), `ended on ${page.url().replace(/^https:\/\/[^/]+/, '')}`);
    }, DESKTOP);
  }),

  replay('LC-12', 'guest', 'Sign In remembers the page it was pressed on', async (ctx) => {
    const { visit } = await ctx.session('guest');
    const from = STORE.split('?')[0];
    await visit(from, async ({ page }) => {
      const signIn = seen(page.getByRole('button', { name: 'Sign In', exact: true }).or(page.getByRole('link', { name: 'Sign In', exact: true })));
      if (!await appears(signIn)) return ctx.blocked('The page showed no Sign In button.');
      await signIn.click();
      await page.waitForURL(/\/login/, { timeout: 10_000 }).catch(() => {});
      const kept = await page.evaluate(() => decodeURIComponent(location.href) + JSON.stringify(history.state));
      ctx.check('The sign-in page knows where to go back to', kept.includes('/login') && kept.includes(from), 'no return page is kept');
    }, DESKTOP);
  }, { reach: 'part' }),

  replay('LC-13', 'shopper', 'An order link opened fresh shows the order', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = (await buyerOrders(ctx)).find((item) => item.kind === 'standard')?.order;
    if (!order) return ctx.blocked('This shopper has no standard order.');
    const headings = (path) => visit(path, ({ page }) => page.locator('h1, h2, h3, h4').filter({ visible: true }).evaluateAll((items) => items.map((item) => item.innerText.trim()).filter(Boolean)), DESKTOP);
    const profile = await headings('/profile');
    const own = (await headings(`/profile?tab=orders&kind=standard&orderId=${order.id}`)).filter((text) => !profile.includes(text));
    if (!own.length) return ctx.blocked('The order page has no heading of its own to look for.');
    const fresh = await headings(`/profile?kind=standard&orderId=${order.id}`);
    ctx.check('The link without its tab still opens the order', own.some((text) => fresh.includes(text)), 'it opened the profile instead');
  }),

  replay('LC-16', 'admin', 'Admin finance uses words, not codes', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit('/admin/finance', async (view) => {
      if (view.crashed || !/refund/i.test(view.text)) return ctx.blocked('The finance page did not show its figures.');
      const codes = [...new Set(view.text.match(/\b[A-Z]{2,}(?:_[A-Z]+)+\b/g) ?? [])];
      ctx.check('No raw code is on the page', codes.length === 0, codes.slice(0, 5));
    }, DESKTOP);
  }),

  replay('LC-17', 'admin', 'Admin pages have their own titles', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await ctx.each(['/admin/disputes', '/admin/finance'], (path) => visit(path, async (view) => {
      ctx.check(`${path} has its own title`, view.title !== 'ARU' && view.title.length > 5, view.title);
    }, DESKTOP));
  }),

  // Not a bug: a check that a person cannot force. The failure is pretended in the browser.
  replay('WEB-557', 'shopper', 'The Market opt-out stays usable when the saved choice cannot load', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/settings?tab=market-preferences', async ({ page }) => {
      const button = (name) => seen(page.getByRole('button', { name }));
      ctx.check('The page says that the choice could not load, and offers a retry', await appears(button('Retry Market preferences')) && await appears(seen(page.getByRole('alert')), 1000));
      const off = button('Turn off Market personalisation');
      ctx.check('Turning personalisation off is still offered', await appears(off, 3000) && await off.isEnabled());
    }, { ...DESKTOP, breakReads: /^\/user\/preferences\/market$/ });
  }),

  replay('LC-10', 'brand', 'The verified badge page has no two buttons for one place', async (ctx) => {
    const { visit } = await ctx.session('brand');
    await visit('/help/verified-badge', async ({ page, crashed }) => {
      const links = await page.locator('main a, [role=main] a').filter({ visible: true }).evaluateAll((items) => items.map((item) => item.getAttribute('href')));
      const studio = links.filter((href) => href?.startsWith('/studio'));
      if (crashed || !studio.length) return ctx.blocked('The page showed no Studio links.');
      const twice = studio.filter((href, index) => studio.indexOf(href) !== index);
      ctx.check('Each button goes somewhere different', twice.length === 0, twice);
    }, DESKTOP);
  }),
];
