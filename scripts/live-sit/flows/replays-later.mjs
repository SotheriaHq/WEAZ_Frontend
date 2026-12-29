// More bug replays, from the second round of live demos. Same rules as replays.mjs.
import { rowsOf } from '../checks.mjs';
import { unreadableText } from '../session.mjs';
import { buyerOrders } from './shopper.mjs';
import { DESKTOP, SIZED_PIECE, STORE, appears, replay, seen } from './replays.mjs';

const TABLET = { width: 760, height: 960 };
const PHONE = { width: 500, height: 900 };
const POLICIES = ['/terms', '/privacy', '/cookies', '/seller-terms', '/buyer-policy', '/payment-policy', '/community-guidelines', '/copyright', '/account-deletion'];
const MISSING = /page not found/i;

/** Names that belong in source code: DEFAULT_DAYS, deleteAccount(), SyncService, GET /brands, isOpen: false. */
export function codeNames(text) {
  const shapes = [/\b[A-Z]{3,}(?:_[A-Z0-9]+)+\b/g, /\b[a-z]+[A-Z]\w*\(\)/g, /\b(?:[A-Z][a-z]+){2,}Service\b/g, /\b(?:GET|POST|PATCH|DELETE) \/\S+/g, /\bis[A-Z]\w+: (?:true|false)\b/g, /\{[a-z]+\}/g, /\bexpo-[a-z-]+\b/g];
  return [...new Set(shapes.flatMap((shape) => text.match(shape) ?? []))];
}

/** Sizes that no row covers: "84" then "89-94" leaves out 85 to 88. */
export function sizeGaps(cells) {
  const ranges = cells.map((cell) => (cell.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)).filter((range) => range.length);
  const step = Math.max(...ranges.flat()) > 70 ? 1.5 : 0.6; // centimetres, or inches
  return ranges.slice(1).map((range, i) => [Math.max(...ranges[i]), Math.min(...range)]).filter(([end, start]) => start - end > step).map(([end, start]) => `${end} to ${start}`);
}

/** Every policy's text and the weaz.me addresses it links to. Read once per run. */
const policies = (ctx) => ctx.once('policies', async () => {
  const { visit } = await ctx.session('guest');
  const read = [];
  await ctx.each(POLICIES, (path) => visit(path, async (view) => {
    const links = await view.page.locator('main a[href]').evaluateAll((items) => items.map((item) => item.href));
    read.push({ path, text: view.text, crashed: view.crashed, links: links.filter((href) => href.startsWith('https://weaz.me/')).map((href) => new URL(href).pathname), faint: await view.page.evaluate(unreadableText, 'main') });
  }, DESKTOP));
  return read;
});

async function linkedPagesExist(ctx, pattern, otherwise) {
  const { visit } = await ctx.session('guest');
  const read = await policies(ctx);
  if (read.some((policy) => policy.crashed || policy.text.length < 500)) return ctx.blocked('A policy page did not open.');
  const paths = [...new Set(read.flatMap((policy) => policy.links).filter((path) => pattern.test(path)))];
  if (!paths.length) return ctx.check(otherwise, true);
  await ctx.each(paths, (path) => visit(path, async (view) => {
    ctx.check(`${path}, which a policy links to, opens`, !view.crashed && !MISSING.test(view.text), view.crashed ?? 'Page Not Found');
  }, DESKTOP));
}

export default [
  // Opens the page only. Nothing here starts, asks for or confirms an account deletion.
  replay('D2-48', 'guest', 'The account deletion page that the policy names exists', (ctx) => linkedPagesExist(ctx, /\/delete/, 'No policy names a missing deletion page')),
  replay('D2-49', 'guest', 'The archive of old policies exists', (ctx) => linkedPagesExist(ctx, /\/archive/, 'No policy names a missing archive')),
  replay('D2-37', 'guest', 'Help links in the policies open', (ctx) => linkedPagesExist(ctx, /^\/help/, 'No policy links to a missing help page')),

  replay('D2-46', 'guest', 'The side menu keeps focus and closes with Escape', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market', async ({ page }) => {
      const trigger = seen(page.getByRole('button', { name: /^(toggle|open) (sidebar|menu)|^menu$/i }));
      if (!await appears(trigger)) return ctx.blocked('No menu button at 760px.');
      const button = await trigger.elementHandle(); // The menu has a button with the same name.
      const beside = () => page.evaluate(() => document.elementFromPoint(700, 480)?.className?.toString() ?? '');
      const closed = await beside();
      await button.click(); await page.waitForTimeout(600);
      const open = await beside();
      if (open === closed) return ctx.blocked('The menu did not open.');
      const hidden = [];
      for (let i = 0; i < 4; i += 1) {
        await page.keyboard.press('Tab');
        const behind = await page.evaluate(() => { const item = document.activeElement; if (!item || item === document.body) return 'nothing'; const box = item.getBoundingClientRect(); const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return top && (item.contains(top) || top.contains(item)) ? null : (item.getAttribute('aria-label') || item.innerText || item.tagName).slice(0, 30); });
        if (behind) hidden.push(behind);
      }
      ctx.check('Tab stays inside the menu', hidden.length === 0, hidden);
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
      ctx.check('Escape closes the menu', await beside() !== open);
      ctx.check('Focus goes back to the menu button', await button.evaluate((item) => item === document.activeElement).catch(() => false));
    }, TABLET);
  }),

  replay('D2-36', 'guest', 'Every word of the policies can be read', async (ctx) => {
    for (const { path, crashed, text, faint } of await policies(ctx)) ctx.check(`${path} has no hidden words`, !crashed && text.length > 500 && faint.length === 0, crashed ?? faint.slice(0, 5));
  }),
  replay('D2-41', 'guest', 'The Buyer Policy prints no code names', async (ctx) => {
    const policy = (await policies(ctx)).find(({ path }) => path === '/buyer-policy');
    if (policy.crashed || policy.text.length < 500) return ctx.blocked('The Buyer Policy did not open.');
    ctx.check('No code name is printed', codeNames(policy.text).length === 0, codeNames(policy.text).slice(0, 5));
  }),
  replay('D2-44', 'guest', 'The other policies print no code names or other companies', async (ctx) => {
    for (const { path, text } of (await policies(ctx)).filter((policy) => policy.path !== '/buyer-policy')) ctx.check(`${path} prints no code name`, text.length > 500 && codeNames(text).length === 0, codeNames(text).slice(0, 5));
    ctx.check('No heading borrows Amazon\'s name', !(await policies(ctx)).some(({ text }) => /amazon-grade/i.test(text)));
  }),

  replay('D2-39', 'guest', 'The Runway message hint can be read', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway?runwayView=gallery', async ({ page }) => {
      if (!await appears(seen(page.getByPlaceholder(/message brand/i)))) return ctx.blocked('No message box in the gallery view.');
      const faint = (await page.evaluate(unreadableText, 'main')).filter((words) => /message brand/i.test(words));
      ctx.check('The hint stands out from its box', faint.length === 0, faint);
    }, DESKTOP);
  }),
  replay('D2-38', 'guest', 'Discover leaves out only the design on stage', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway?runwayDesign=3c2f0a18-9a75-419d-9c2a-88c63330cda7', async ({ page }) => {
      const back = seen(page.getByRole('button', { name: 'Previous design' }));
      if (!await appears(back) || await back.getAttribute('aria-disabled') === 'true') return ctx.blocked('There is no earlier design to step to.');
      await back.click(); await page.waitForTimeout(1500);
      await seen(page.getByRole('button', { name: 'Filter by tag' })).click();
      await seen(page.getByRole('textbox', { name: 'Filter discovery by tag' })).fill('cultural-fashion');
      await seen(page.getByRole('button', { name: 'Apply filters' })).click();
      await page.waitForTimeout(3000);
      const rail = page.getByRole('complementary', { name: 'Discover more designs' });
      ctx.check('The first design is offered again', !/no other designs to show/i.test(await rail.innerText()));
      ctx.check('The design on stage is not offered', await rail.locator('[aria-current=true]').count() === 0);
    }, DESKTOP);
  }),
  replay('D2-40', 'guest', 'Message Brand offers a guest a way to sign in', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const message = seen(page.getByRole('button', { name: 'Message Brand' }));
      if (!await appears(message)) return ctx.blocked('Runway shows no Message Brand button.');
      await message.click();
      const offered = await appears(seen(page.getByRole('dialog').getByRole('button', { name: /sign in|log in/i })), 5000);
      ctx.check('A sign-in box opens', offered || new URL(page.url()).pathname.startsWith('/login'));
    }, DESKTOP);
  }),
  replay('D2-42', 'guest', 'My Bag opens on the first press on Runway', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const bag = seen(page.getByRole('button', { name: 'My Bag' }));
      if (!await appears(bag)) return ctx.blocked('Runway shows no My Bag button.');
      await page.evaluate(() => { window.liveCheckSamePage = true; });
      await bag.click();
      ctx.check('The bag box opens', await appears(seen(page.getByText(/sign in to view your bag/i)), 6000));
      ctx.check('The page is not reloaded', await page.evaluate(() => window.liveCheckSamePage === true));
    }, DESKTOP);
  }),
  replay('D2-11', 'guest', 'The Runway tour card is solid', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const card = seen(page.getByRole('region', { name: 'Runway guide' }));
      if (!await appears(card, 3000)) await seen(page.getByRole('button', { name: 'Runway help' })).click({ timeout: 3000 }).catch(() => {});
      if (!await appears(card, 3000)) return ctx.blocked('The tour did not open.');
      const paint = await card.evaluate((item) => getComputedStyle(item).backgroundColor);
      const solid = !/transparent/.test(paint) && !/(?:,|\/)\s*0(?:\.\d+)?\)$/.test(paint.replace(/^rgb\(.*/, ''));
      ctx.check('Nothing shows through the card', solid, paint);
    }, DESKTOP);
  }),

  replay('D2-50', 'guest', 'The women\'s size chart leaves no one out', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/size-charts', async ({ page }) => {
      const tables = await page.locator('table').filter({ visible: true }).evaluateAll((items) => items.map((table) => ({
        women: /women/i.test(table.closest('section, article, div:has(h2), div:has(h3)')?.innerText.split('\n').slice(0, 3).join(' ') ?? ''),
        heads: [...table.querySelectorAll('th')].map((cell) => cell.innerText.trim().toLowerCase()), rows: [...table.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.innerText.trim())),
      })));
      const chart = tables.find((table) => table.women && table.heads.some((head) => /bust/.test(head))) ?? tables.find((table) => table.heads.some((head) => /bust/.test(head)));
      if (!chart || chart.rows.length < 3) return ctx.blocked('The women\'s chart was not found.');
      for (const name of ['bust', 'waist', 'hip']) {
        const column = chart.heads.findIndex((head) => head.includes(name));
        if (column < 0) continue;
        const gaps = sizeGaps(chart.rows.map((row) => row[column] ?? ''));
        ctx.check(`${name}: every measurement has a size`, gaps.length === 0, gaps);
      }
    }, DESKTOP);
  }),

  replay('D2-15', 'guest', 'The store has every filter on a tablet and a phone', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each([TABLET, PHONE], (size) => visit(STORE, async ({ page }) => {
      const summary = seen(page.getByText(/filter and sort/i));
      if (!await appears(summary)) return ctx.blocked('The store showed no filter panel.');
      await summary.click(); await page.waitForTimeout(500);
      const text = await page.evaluate(() => document.body.innerText);
      for (const [name, words] of [['price', /minimum price|\bmin\b/i], ['sale', /on sale/i], ['stock', /in stock/i], ['colour', /colou?rs?\b/i], ['size', /\bsizes?\b/i]]) ctx.check(`${size.width}px: can filter by ${name}`, words.test(text));
    }, size));
  }),
  replay('D2-21', 'guest', 'The verified seal sits beside the brand name', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async ({ page }) => {
      const gap = await page.evaluate(() => {
        const seal = [...document.querySelectorAll('main a[href*="verified-badge"], main [aria-label*="erified"]')].find((item) => item.offsetParent);
        if (!seal) return null;
        const at = seal.getBoundingClientRect(); const walker = document.createTreeWalker(document.querySelector('main'), 4); let best = null;
        while (walker.nextNode()) {
          const node = walker.currentNode; if (!node.textContent.trim() || seal.contains(node) || parseFloat(getComputedStyle(node.parentElement).fontSize) < 18) continue;
          const range = document.createRange(); range.selectNodeContents(node); const box = range.getBoundingClientRect();
          if (box.width && box.right <= at.left + 2 && box.top < at.bottom && box.bottom > at.top) best = Math.min(best ?? Infinity, at.left - box.right);
        }
        return best;
      });
      if (gap === null) return ctx.blocked('No brand name with a verified seal beside it was found.');
      ctx.check('The seal is next to the name', gap <= 48, `${Math.round(gap)}px away`);
    }, DESKTOP);
  }),
  replay('D2-22', 'guest', 'Scroll buttons do not cover a wishlist heart', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE, async ({ page }) => {
      const heart = seen(page.getByRole('button', { name: 'Add to wishlist' }));
      if (!await appears(heart)) return ctx.blocked('No product card with a heart.');
      const covered = await page.evaluate(() => [...document.querySelectorAll('button[aria-label="Add to wishlist"]')].filter((item) => {
        const box = item.getBoundingClientRect(); if (!box.width || box.top < 0 || box.bottom > innerHeight) return false;
        return Boolean(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('[aria-label^="Scroll to"]'));
      }).length);
      ctx.check('Every heart in view can be pressed', covered === 0, `${covered} covered`);
    }, PHONE);
  }),
  replay('D2-24', 'guest', 'Product and search pages use a shopper\'s words', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(SIZED_PIECE, async (view) => ctx.check('The product page says no "Descriptive color"', !view.crashed && !/descriptive colou?r/i.test(view.text), view.crashed), DESKTOP);
    await visit('/search?q=zzqxnomatch', async (view) => ctx.check('An empty search says no "entity type"', !view.crashed && !/entity type/i.test(view.text), view.crashed), DESKTOP);
  }),
  replay('D2-26', 'guest', 'The verified badge page shows a guest no seller buttons', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/help/verified-badge', async ({ page, text, crashed }) => {
      if (crashed || !/verified badge/i.test(text)) return ctx.blocked('The badge page did not open.');
      const studio = await page.locator('main a[href^="/studio"]').filter({ visible: true }).allInnerTexts();
      ctx.check('No Studio button is shown', studio.length === 0, studio);
    }, DESKTOP);
  }),
  replay('D2-29', 'guest', 'A Market section shows one sort control on a phone', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market?view=all', async ({ page }) => {
      if (!await appears(seen(page.getByRole('button', { name: /sort & filter/i })))) return ctx.blocked('No "Sort & filter" button.');
      ctx.check('No second sort box stands beside it', await page.getByRole('main').getByRole('combobox').filter({ visible: true }).count() === 0 && !await seen(page.locator('[data-toolbar-sort]')).isVisible().catch(() => false));
    }, PHONE);
  }),
  replay('D2-35', 'guest', 'A chosen sort is named beside Clear all', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market?view=all&sort=price_desc', async ({ page }) => {
      const clear = seen(page.getByRole('button', { name: 'Clear all' }));
      if (!await appears(clear, 4000)) return ctx.check('Nothing offers to clear an unnamed sort', true);
      ctx.check('The sort is named', await seen(page.getByRole('button', { name: /high to low/i })).isVisible().catch(() => false));
    }, DESKTOP);
  }),
  replay('D2-31', 'guest', 'A suggested product opens at its top', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(SIZED_PIECE, async ({ page }) => {
      const heading = seen(page.getByRole('heading', { name: /complete the look/i }));
      await page.evaluate(async () => { for (let i = 0; i < 12; i += 1) { window.scrollBy(0, 700); await new Promise((next) => { setTimeout(next, 250); }); } });
      if (!await appears(heading, 4000)) return ctx.blocked('The product shows no "Complete the Look".');
      const before = new URL(page.url()).pathname;
      await seen(heading.locator('xpath=ancestor::*[self::section or self::div][.//a[contains(@href,"/p/") or contains(@href,"/products/")]][1]').locator('a[href*="/p/"], a[href*="/products/"]')).click({ timeout: 4000 });
      await page.waitForURL((url) => url.pathname !== before, { timeout: 10_000 }).catch(() => {});
      if (new URL(page.url()).pathname === before) return ctx.blocked('No suggested product opened.');
      await page.waitForTimeout(2500);
      const name = await seen(page.getByRole('heading', { level: 1 })).boundingBox();
      ctx.check('Its name is in view', Boolean(name) && name.y >= 0 && name.y < DESKTOP.height, name ? `${Math.round(name.y)}px from the top` : 'no name found');
    }, DESKTOP);
  }),

  replay('D2-43', 'admin', 'A signed-in admin never sees Sign In while the page loads', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await ctx.each(['/legal', '/cookies'], (path) => visit(path, async (view) => ctx.check(`${path} never shows Sign In`, !view.crashed && view.saw === false, view.crashed), { ...DESKTOP, watchFor: 'Sign In', slowRenewalMs: 2500 }));
  }),
  replay('LC-11', 'shopper', 'A signed-in shopper never sees Sign In while the page loads', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await ctx.each(['/market', '/size-charts'], (path) => visit(path, async (view) => ctx.check(`${path} never shows Sign In`, !view.crashed && view.saw === false, view.crashed), { ...DESKTOP, watchFor: 'Sign In', slowRenewalMs: 2500 }));
  }),
  replay('D2-52', 'admin', 'Staff can open a public brand page', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit(STORE.split('?')[0], async (view) => ctx.check('The brand page opens', !view.crashed && !view.path.startsWith('/admin'), view.crashed ?? `ended on ${view.path}`), DESKTOP);
  }),
  replay('D2-53', 'admin', 'Every word on the admin home can be read', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit('/admin', async (view) => {
      if (view.crashed || view.text.length < 200) return ctx.blocked('The admin home did not load.');
      const faint = await view.page.evaluate(unreadableText, 'body');
      ctx.check('No word blends into its background', faint.length === 0, faint.slice(0, 5));
    }, DESKTOP);
  }),
  replay('D2-55', 'guest', 'An unknown Market list does not put its address in the tab title', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market/sections/live-check-no-such-list', async (view) => ctx.check('The title does not repeat the address', !view.crashed && !/live.check.no.such/i.test(view.title), view.title), DESKTOP);
  }),
  replay('D2-58', 'admin', 'The row buttons of admin tables are in view', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await ctx.each([['/admin/disputes', 1280, /^open/i], ['/admin/reviews', 760, /view detail|approve/i]], ([path, width, name]) => visit(path, async ({ page }) => {
      const button = page.locator('table').getByRole('button', { name }).or(page.locator('table').getByRole('link', { name })).filter({ visible: true }).first();
      if (!await button.count()) return ctx.note(`${path} at ${width}px has no table row to act on.`);
      const box = await button.boundingBox();
      const cut = await button.evaluate((item) => { const own = item.getBoundingClientRect(); for (let node = item.parentElement; node; node = node.parentElement) { if (/(auto|scroll|hidden)/.test(getComputedStyle(node).overflowX) && own.right > node.getBoundingClientRect().right + 1) return true; } return false; });
      ctx.check(`${path} at ${width}px shows its row button`, Boolean(box) && !cut && box.x + box.width <= width + 1, box ? `ends at ${Math.round(box.x + box.width)}px` : 'not drawn');
    }, { width, height: 900 }));
  }),
  replay('D2-59', 'admin', 'The audit log names people, not codes', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit('/admin/audit', async (view) => {
      // People and orders keep a short reference on purpose. Staff, designs, products and brands have a name to show.
      const codes = [...new Set(view.text.match(/\b[0-9a-f]{8}\.{3}|Staff member [0-9a-f]{8}|(?:Design(?: \/ Collection)?|Product|Brand)\s*\([0-9a-f]{8}\)/g) ?? [])];
      if (view.crashed || !/audit/i.test(view.text)) return ctx.blocked('The audit page did not open.');
      ctx.check('No row shows a code for a person or item', codes.length === 0, codes.slice(0, 4));
    }, DESKTOP);
  }),
  replay('D2-65', 'guest', 'Size Charts talks about sizes, not prices', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/size-charts', async (view) => ctx.check('No "Hybrid pricing"', !view.crashed && /size chart/i.test(view.text) && !/hybrid pricing/i.test(view.text), view.crashed), DESKTOP);
  }),
  replay('D2-71', 'guest', 'A brand page has one main heading', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE.replace('Store', 'Us'), async ({ page, crashed }) => {
      const headings = await page.getByRole('heading', { level: 1 }).filter({ visible: true }).count();
      if (crashed || !headings) return ctx.blocked('The Us tab did not open.');
      ctx.check('Only one level 1 heading', headings === 1, `${headings} found`);
    }, DESKTOP);
  }),
  replay('D2-75', 'guest', 'Links on the sign-in pages are easy to read', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each(['/login', '/signup'], (path) => visit(path, async (view) => {
      const faint = (await view.page.evaluate(unreadableText, ['body', 4.5])).filter((words) => /sign (up|in)|terms|privacy|forgot/i.test(words));
      ctx.check(`${path}: every link stands out`, !view.crashed && faint.length === 0, view.crashed ?? faint.slice(0, 4));
    }, DESKTOP));
  }),
  replay('LC-20', 'admin', 'Admin orders shows no broken icons', async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit('/admin/orders', async (view) => {
      if (view.crashed || !/order/i.test(view.text)) return ctx.blocked('The orders page did not open.');
      const broken = view.text.match(/\?\? ?\w+|\bchevron_\w+/g) ?? [];
      ctx.check('No "??" and no icon name in the text', broken.length === 0, broken.slice(0, 4));
    }, DESKTOP);
  }),
  replay('LC-05', 'shopper', 'Refund lines read as words, not columns', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const refunding = (await buyerOrders(ctx)).filter(({ kind, order }) => kind === 'custom' && order.queue?.refundSummary);
    if (!refunding.length) return ctx.blocked('No order on this account has a refund line.');
    await ctx.each(refunding.slice(0, 3), ({ order }) => visit(`/profile?tab=orders&kind=custom&orderId=${order.id}`, async (view) => ctx.check(`CO-${order.id.slice(0, 8).toUpperCase()}: no "| ₦"`, !view.crashed && !/\|\s*₦/.test(view.text), view.crashed), DESKTOP));
  }),
  replay('LC-07', 'admin', 'Admin orders use the receipt\'s fee words', async (ctx) => {
    const { read, visit } = await ctx.session('admin');
    const [order] = rowsOf(await read('/admin/custom-orders?limit=5'));
    if (!order) return ctx.blocked('No custom order to open.');
    await visit(`/admin/custom-orders/${order.id}`, async (view) => ctx.check('No old fee words', !view.crashed && !/payment processing fee|whole payment/i.test(view.text), view.crashed), DESKTOP);
  }),
  replay('LC-09', 'brand', 'The Studio order timeline uses plain words', async (ctx) => {
    const session = await ctx.session('brand');
    const orders = rowsOf(await session.read(`/brands/${session.state.profile.activeBrandId ?? session.state.profile.storeId}/custom-orders?limit=20`));
    const order = orders.find((item) => item.status === 'DISPUTED') ?? orders[0];
    if (!order) return ctx.blocked('This brand has no custom order.');
    await session.visit(`/studio/custom-orders/${order.id}`, async ({ page }) => {
      await seen(page.getByRole('button', { name: /timeline/i }).or(page.getByRole('tab', { name: /timeline/i }))).click({ timeout: 5000 });
      await page.waitForTimeout(1500);
      const text = await page.evaluate(() => document.body.innerText);
      const raw = text.match(/Target Type|Respond By At|Requested Extra Days|\b(?:PRODUCTION|FITTING|DELIVERY)\b|\b[A-Z]{2,}(?:_[A-Z]+)+\b/g) ?? [];
      ctx.check('No field name or code is shown', raw.length === 0, [...new Set(raw)].slice(0, 5));
    }, DESKTOP);
  }),
  replay('LC-14', 'admin', 'Admin finance gives one refund figure', async (ctx) => {
    const { read, visit } = await ctx.session('admin');
    const overview = await read('/admin/finance/overview');
    const [top, settled] = [Number(overview.totalRefunds), Number(overview.settlementState?.refundedFunds)];
    if (!Number.isFinite(top) || !Number.isFinite(settled)) return ctx.blocked('The overview gives no refund figures.');
    await visit('/admin/finance', async (view) => {
      if (!/refunded funds/i.test(view.text)) return ctx.blocked('The page shows no settlement figures.');
      ctx.check('Both refund figures agree, or the card says what it leaves out', top === settled || !/money returned out/i.test(view.text), `₦${top} beside ₦${settled}`);
    }, DESKTOP);
  }),
  ...[['LC-06', 'password reset', 'Audit search finds an action by its label'], ['LC-19', 'dispute', 'Audit search finds dispute actions']].map(([bug, words, title]) => replay(bug, 'admin', title, async (ctx) => {
    const { visit } = await ctx.session('admin');
    await visit('/admin/audit', async ({ page }) => {
      const box = seen(page.getByRole('textbox', { name: 'Search audit logs' }).or(page.getByRole('searchbox', { name: 'Search audit logs' })));
      if (!await appears(box)) return ctx.blocked('The audit page showed no search box.');
      await box.fill(words); await box.press('Enter'); await page.waitForTimeout(3500);
      // Each log line is a button that ends in its time. The admin menu has a Disputes link too, which must not count.
      const rows = await page.getByRole('button').filter({ hasText: new RegExp(words.replace(' ', '.*'), 'i') }).filter({ hasText: /\bago\b|just now|\b\d{4}\b/i }).filter({ visible: true }).count();
      if (!rows && bug === 'LC-19' && await appears(seen(page.getByText('No audit logs found')), 1000)) return ctx.blocked('No dispute action has been logged since the fix, so there is no row to find.');
      ctx.check(`"${words}" finds at least one row that says so`, rows > 0);
    }, DESKTOP);
  })),
];
