// Bug replays from the third round of live demos (D2-79 to D2-138, PC-D13 to PC-D20).
// Same rules as replays.mjs: they read, press what only opens or closes, and send nothing.
import { rowsOf, unwrap } from '../checks.mjs';
import { brandIdOf, brandOrders } from './brand.mjs';
import { buyerOrders } from './shopper.mjs';
import { DESKTOP, SIZED_PIECE, STORE, appears, replay, seen } from './replays.mjs';

const PHONE = { width: 500, height: 900 };
const SMALL = { width: 1024, height: 900 };
const DESIGN_LINK = '/designs/c3bbb7a8-c19c-4f56-b4a2-c5f3a9662aef';
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL'];

/** True when the known letter sizes run from small to large. */
export function sizesInOrder(sizes) {
  const places = sizes.map((size) => SIZE_ORDER.indexOf(size.trim().toUpperCase())).filter((place) => place >= 0);
  return places.every((place, i) => !i || place >= places[i - 1]);
}

/** The Terms give 72 hours after delivery to report a fault in a custom order. */
export function reportWindowOver(order, now = Date.now()) {
  const from = order.deliveredAt ?? order.completedAt;
  return /^(COMPLETED|CLOSED)$/.test(order.status) && Boolean(from) && now - new Date(from).getTime() > 72 * 3_600_000;
}

/** Reads "In progress\n2" style boxes: {'In progress': 2, ...}. */
export function countBoxes(text, labels) {
  return Object.fromEntries(labels.map((label) => [label, text.match(new RegExp(`(?:^|\\n)${label}\\s*\\n\\s*(\\d+)`, 'i'))]).filter(([, hit]) => hit).map(([label, hit]) => [label, Number(hit[1])]));
}

/** A side panel must take the focus, keep it, close with Escape and give it back. */
async function panelBehaves(ctx, page, trigger, panel) {
  if (!await appears(trigger)) return ctx.blocked('The header shows no such button.');
  const button = await trigger.elementHandle();
  await button.click();
  if (!await appears(panel, 6000)) return ctx.blocked('The panel did not open.');
  await page.waitForTimeout(700);
  const inside = () => panel.evaluate((item) => item.contains(document.activeElement));
  const strayed = [];
  for (let i = 0; i < 4; i += 1) { await page.keyboard.press('Tab'); if (!await inside()) strayed.push(i + 1); }
  ctx.check('Tab stays inside the panel', strayed.length === 0, strayed.length ? `left on press ${strayed[0]}` : null);
  await page.keyboard.press('Escape');
  ctx.check('Escape closes the panel', await panel.waitFor({ state: 'hidden', timeout: 4000 }).then(() => true, () => false));
  ctx.check('Focus goes back to the button', await button.evaluate((item) => item === document.activeElement).catch(() => false));
}

const activeDesign = (page) => page.locator('[data-active-design]').first().getAttribute('data-active-design', { timeout: 8000 }).catch(() => null);
const settings = (bug, role, title, tab, look, viewport = DESKTOP) => replay(bug, role, title, async (ctx) => {
  const { visit } = await ctx.session(role);
  await visit(`/settings?tab=${tab}`, async (view) => (view.crashed || view.text.length < 80 ? ctx.blocked('The settings page did not open.') : look(ctx, view)), viewport);
});

export default [
  replay('D2-79', 'guest', 'The store\'s Sort control is in view on a small laptop', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each([1024, 1280], (width) => visit(STORE, async ({ page }) => {
      const sort = seen(page.getByRole('button', { name: /^(newest|price:|sort)/i }));
      if (!await appears(sort)) return ctx.blocked(`No sort control at ${width}px.`);
      const box = await sort.boundingBox();
      ctx.check(`${width}px: Sort is fully in view`, box.x >= 0 && box.x + box.width <= width, `ends at ${Math.round(box.x + box.width)}px`);
    }, { width, height: 768 }));
  }),
  replay('D2-92', 'shopper', 'An order has one number everywhere', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = (await buyerOrders(ctx)).find((item) => item.kind === 'standard')?.order;
    if (!order) return ctx.blocked('This shopper has no standard order.');
    const code = `#${order.id.slice(0, 8).toUpperCase()}`;
    await ctx.each(['/profile?tab=orders', '/orders', `/orders/${order.id}`], (path) => visit(path, async (view) => {
      ctx.check(`${path.replace(order.id, ':id')} uses the full number`, !view.crashed && view.text.toUpperCase().includes(code) && !/#ORD-/i.test(view.text), view.crashed ?? 'another number is shown');
    }, DESKTOP));
  }),
  replay('D2-103', 'shopper', 'Checkout with an empty bag shows the empty bag', async (ctx) => {
    const { read, visit } = await ctx.session('shopper');
    const bag = unwrap(await read('/store/cart')); const custom = rowsOf(await read('/custom-orders/checkout-bag'));
    if ((bag?.items ?? rowsOf(bag)).length || custom.length) return ctx.blocked('The bag is not empty, and this check leaves it alone.');
    await visit('/checkout', async (view) => ctx.check('It opens the bag page and says that it is empty', view.path === '/bag' && /empty/i.test(view.text), `ended on ${view.path}`), DESKTOP);
  }),
  settings('D2-105', 'shopper', 'Email Preferences lists only a shopper\'s own events', 'email-preferences', (ctx, { text }) => {
    if (!/email notifications/i.test(text)) return ctx.blocked('Email Preferences did not open.');
    const wrong = text.split('\n').filter((line) => /\bsla\b|stale claim|admin email|payout|settlement|brand patch|contribution|verification (?:sla|visit|reminder)/i.test(line));
    ctx.check('No staff or brand event is listed', wrong.length === 0, wrong.slice(0, 4));
    ctx.check('No machine-made sentence', !/sent when .* happens in aru/i.test(text));
  }),
  settings('D2-108', 'shopper', 'Settings offers no unfinished page', 'account-security', async (ctx, { page }) => {
    const links = await page.locator('a, button').filter({ visible: true }).allInnerTexts();
    const dead = links.map((item) => item.trim()).filter((item) => /^\W*(upload preferences|accounts)$/i.test(item));
    ctx.check('No Upload Preferences or Accounts', dead.length === 0, dead);
  }),
  replay('D2-113', 'guest', 'The side menu leads to no unfinished page', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market', async ({ page }) => {
      const links = await page.locator('nav a, aside a, nav button, aside button').evaluateAll((items) => items.map((item) => (item.innerText || item.getAttribute('aria-label') || '').trim()));
      if (links.length < 3) return ctx.blocked('The side menu was not found.');
      const dead = links.filter((item) => /^\W*(history|watch later|trending)$/i.test(item));
      ctx.check('No History, Watch Later or Trending', dead.length === 0, dead);
    }, DESKTOP);
  }),
  replay('D2-110', 'shopper', 'The wishlist panel keeps focus and closes with Escape', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/market', ({ page }) => panelBehaves(ctx, page, seen(page.getByRole('button', { name: 'Wishlist', exact: true })), page.getByRole('dialog', { name: 'Wishlist' }).first()), SMALL);
  }),
  replay('D2-112', 'shopper', 'The bag panel keeps focus and closes with Escape', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/market', ({ page }) => panelBehaves(ctx, page, seen(page.getByRole('button', { name: 'My Bag' })), page.getByRole('dialog', { name: 'My Bag' }).first()), SMALL);
  }),
  replay('D2-114', 'guest', 'Arrow keys move Runway as soon as it opens', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const first = await activeDesign(page);
      if (!first || await seen(page.getByRole('button', { name: 'Next design' })).getAttribute('aria-disabled').catch(() => 'true') === 'true') return ctx.blocked('Runway shows no second design.');
      if (await page.locator('.desktop-runway-guide').isVisible().catch(() => false)) { await page.locator('.desktop-runway-guide').getByRole('button', { name: /skip|close/i }).first().click({ timeout: 3000 }).catch(() => {}); await page.evaluate(() => document.activeElement?.blur?.()); }
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1500);
      ctx.check('Arrow Down shows the next design', await activeDesign(page) !== first);
    }, DESKTOP);
  }),
  replay('PC-E7', 'guest', 'Arrow keys keep working on Runway after the first move', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const stage = seen(page.getByRole('region', { name: 'Scroll through designs' }));
      const first = await activeDesign(page);
      if (!first || !await appears(stage)) return ctx.blocked('Runway did not show its stage.');
      await stage.locator('button, img, a').first().focus({ timeout: 3000 }).catch(() => {});
      if (!await stage.evaluate((item) => item.contains(document.activeElement))) await stage.focus();
      await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1500);
      if (await activeDesign(page) === first) return ctx.blocked('Arrow Down did not move to a second design.');
      await page.keyboard.press('ArrowUp'); await page.waitForTimeout(1500);
      ctx.check('Arrow Up goes back to the first design', await activeDesign(page) === first);
    }, DESKTOP);
  }),
  replay('D2-118', 'shopper', 'Every order is counted in one box', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/orders', async (view) => {
      const gone = (order) => /^(CANCELLED|RETURNED|REJECTED)/.test(order.status);
      for (const [kind, total] of [['standard', 'Total orders'], ['custom', 'Custom orders']]) {
        if (kind === 'custom') { await seen(view.page.getByRole('button', { name: /custom orders/i }).or(view.page.getByRole('tab', { name: /custom orders/i }))).click({ timeout: 5000 }).catch(() => {}); await view.page.waitForTimeout(1500); }
        const boxes = countBoxes(await view.page.evaluate(() => document.body.innerText), [total, 'In progress', 'Action needed', 'Completed', 'Awaiting payment', 'Needs attention']);
        if (boxes[total] === undefined) { ctx.note(`The ${kind} boxes were not shown.`); continue; }
        const orders = rowsOf(await (await ctx.session('shopper')).read(kind === 'custom' ? '/custom-orders?limit=50' : '/store/orders?limit=50'));
        const counted = Object.entries(boxes).filter(([label]) => label !== total).reduce((sum, [, count]) => sum + count, 0);
        // A shipped order may stand in two boxes, so more is fine and fewer is not.
        ctx.check(`${kind}: no order is missing from the boxes`, counted >= Math.min(boxes[total], orders.length) - orders.filter(gone).length, `${counted} counted of ${boxes[total]}`);
      }
    }, DESKTOP);
  }),
  replay('D2-120', 'guest', 'A price range stays on one row on Runway', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await ctx.each([800, 1024], (width) => visit(DESIGN_LINK, async ({ page }) => {
      const rows = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((item) => item.offsetParent && /^₦[\d,.]+\s*[–-]\s*₦[\d,.]+$/.test(item.innerText?.trim() ?? '') && ![...item.children].some((child) => /₦.*₦/s.test(child.innerText ?? ''))).map((item) => { const range = document.createRange(); range.selectNodeContents(item); return new Set([...range.getClientRects()].filter((box) => box.width > 1).map((box) => Math.round(box.top / 6))).size; }));
      if (!rows.length) return ctx.blocked(`No price range at ${width}px.`);
      ctx.check(`${width}px: both prices are on one row`, rows.every((count) => count === 1), `${Math.max(...rows)} rows`);
    }, { width, height: 900 }));
  }),
  replay('D2-121', 'guest', 'A design opened from its link shows its name once', async (ctx) => {
    const { get, visit } = await ctx.session('guest');
    const title = unwrap((await get(DESIGN_LINK)).body)?.title;
    if (!title) return ctx.blocked('The design is not public any more.');
    await visit(DESIGN_LINK, async ({ page }) => {
      const shown = await page.evaluate((name) => [...document.querySelectorAll('main h1, main h2, main h3, main p, main span')].filter((item) => { const box = item.getBoundingClientRect(); return item.offsetParent && box.width > 4 && box.height > 4 && item.childElementCount === 0 && item.innerText.trim().toLowerCase() === name.trim().toLowerCase() && !item.closest('aside[aria-label^="Discover"]'); }).length, title);
      if (!shown) return ctx.blocked('The name was not found on the page.');
      ctx.check('The name shows once', shown === 1, `${shown} times`);
    }, SMALL);
  }),
  replay('D2-123', 'shopper', 'A shopper is offered a shopper\'s quick replies', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/messages', async ({ page }) => {
      const reply = seen(page.getByRole('button', { name: /thank you/i }));
      if (!await appears(reply, 2500)) await seen(page.locator('main').getByRole('button', { name: /the 02 liners/i }).or(page.locator('main').getByRole('link', { name: /the 02 liners/i }))).click({ timeout: 5000 }).catch(() => {});
      if (!await appears(reply, 8000)) return ctx.blocked('No conversation with quick replies opened.');
      const wrong = (await page.getByRole('button', { name: /^\W*(on it|done)$/i }).filter({ visible: true }).allInnerTexts());
      ctx.check('No "On it" or "Done"', wrong.length === 0, wrong);
    }, DESKTOP);
  }),
  replay('D2-125', 'shopper', 'Payment notices can be read to their end on a phone', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/notifications', async ({ page }) => {
      const found = await page.evaluate(() => [...document.querySelectorAll('main p, main span, main div')].filter((item) => item.offsetParent && item.childElementCount === 0 && /do not pay again|refund|payment/i.test(item.textContent) && item.textContent.length > 60).map((item) => item.scrollHeight > item.clientHeight + 2 && getComputedStyle(item).overflow !== 'visible'));
      if (!found.length) return ctx.blocked('No long payment notice in the list.');
      ctx.check('None is cut off', !found.includes(true), `${found.filter(Boolean).length} of ${found.length} cut`);
    }, PHONE);
  }),
  replay('D2-128', 'guest', 'Collections in search show their picture', async (ctx) => {
    const { get } = await ctx.session('guest');
    const found = unwrap((await get('/v1/search?q=ceremony&limit=20')).body);
    const collections = Object.entries(found ?? {}).filter(([key, value]) => /collection/i.test(key) && !/design/i.test(key)).flatMap(([, value]) => rowsOf(value));
    const list = collections.length ? collections : rowsOf(found).filter((row) => /collection/i.test(row.type ?? row.entityType ?? ''));
    if (!list.length) return ctx.blocked('The search gave no collection.');
    const bare = list.filter((row) => !(row.imageUrl ?? row.image ?? row.thumbnail ?? row.thumbnailUrl ?? row.coverImage ?? row.coverUrl ?? row.media));
    ctx.check('Every collection found has a picture', bare.length === 0, `${bare.length} of ${list.length} without`);
  }),
  replay('D2-130', 'shopper', 'Bag options lists sizes from small to large', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit(SIZED_PIECE, async ({ page }) => {
      const bag = seen(page.locator('main').getByRole('button', { name: /^(bag it|add to bag)/i }));
      if (!await appears(bag) || await bag.isDisabled()) return ctx.blocked('The piece cannot be bagged right now.');
      if (await page.locator('main [aria-pressed=true]').filter({ hasText: /^(xxs|xs|s|m|l|xl|xxl)$/i }).count()) return ctx.blocked('A size is already chosen, so Bag It would add the piece.');
      await bag.click(); // Without a size this only opens the box. The guard refuses any add.
      const box = page.getByRole('dialog', { name: /select options/i }).first();
      if (!await appears(box, 6000)) return ctx.blocked('The Bag options box did not open.');
      const sizes = (await box.locator('button[aria-pressed]').allInnerTexts()).filter((text) => /^\d?x{0,3}[sml]$/i.test(text.trim()));
      if (sizes.length < 3) return ctx.blocked('Too few letter sizes to judge.');
      ctx.check('Sizes run from small to large', sizesInOrder(sizes), sizes.join(', '));
      await page.keyboard.press('Escape');
    }, DESKTOP);
  }),
  replay('D2-132', 'shopper', 'A page for staff or brands says why it sent a shopper home', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await ctx.each(['/admin', '/studio'], (path) => visit(path, async (view) => ctx.check(`${path} says who it is for`, !view.crashed && /that page is for/i.test(view.text), view.crashed ?? `ended on ${view.path} without a word`), DESKTOP));
  }),
  replay('D2-133', 'shopper', 'A paid order is not called ready', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/bag/payment-history', async (view) => {
      if (view.crashed || !/payment confirmed/i.test(view.text)) return ctx.blocked('No confirmed payment in the list.');
      ctx.check('It does not say "order ready"', !/order ready/i.test(view.text));
    }, DESKTOP);
  }),
  settings('D2-134', 'shopper', 'Size settings open the measurements box', 'size-fits', async (ctx, { page }) => {
    const open = seen(page.getByRole('button', { name: /edit my measurements|open full size/i }));
    if (!await appears(open)) return ctx.blocked('The button was not found.');
    await open.click();
    await page.waitForURL(/\/profile/, { timeout: 8000 }).catch(() => {});
    ctx.check('The box opens on the profile', await appears(seen(page.getByRole('dialog')), 8000));
  }),
  replay('D2-135', 'shopper', 'Quick Share writes a username with one @', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/profile', async ({ page }) => {
      await seen(page.getByRole('button', { name: /quick share/i })).click({ timeout: 6000 }).catch(() => {});
      const field = seen(page.getByRole('dialog').getByRole('textbox'));
      if (!await appears(field, 6000)) return ctx.blocked('Quick Share did not open.');
      await field.pressSequentially('the02', { delay: 60 });
      const hit = seen(page.getByRole('dialog').getByText(/@+the02/i));
      if (!await appears(hit, 8000)) return ctx.blocked('No suggestion came up.');
      ctx.check('One @ before the username', !/@@/.test(await page.getByRole('dialog').first().innerText()));
    }, DESKTOP);
  }),
  settings('D2-137', 'shopper', 'An unknown settings page says one thing, with a way back', 'live-check-no-such-section', async (ctx, { page, text }) => {
    ctx.check('It does not say "Coming Soon"', !/coming soon|building this section/i.test(text));
    ctx.check('It offers a way back', await page.locator('main a[href*="/settings"], a[href*="account-security"]').filter({ visible: true }).count() > 0);
  }),
  settings('D2-138', 'shopper', 'Notification settings show a shopper no brand switches', 'notifications', async (ctx, { page, text }) => {
    if (!/orders and brand/i.test(text)) return ctx.blocked('The notification sections were not found.');
    await seen(page.getByRole('button', { name: /orders and brand/i }).or(page.getByRole('link', { name: /orders and brand/i }))).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const now = await page.evaluate(() => document.body.innerText);
    if (!/order placed/i.test(now)) return ctx.blocked('The section did not open.');
    const wrong = ['Contributions', 'Brand patch requests', 'Verification reminders', 'Collection updates'].filter((name) => new RegExp(`(^|\\n)\\W*${name}`, 'i').test(now));
    ctx.check('No switch that only a brand can use', wrong.length === 0, wrong);
  }),
  replay('D2-140', 'shopper', 'A fault report can carry a photo', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const orders = (await buyerOrders(ctx)).filter((item) => item.kind === 'custom' && /DELIVERED|COMPLETED/.test(item.order.status));
    let judged = false;
    for (const { order } of orders.slice(0, 3)) await visit(`/profile?tab=orders&kind=custom&orderId=${order.id}`, async ({ page }) => {
      const form = page.locator('details').filter({ has: page.locator('summary', { hasText: /^report issue$/i }) }).first();
      if (judged || !await form.locator('summary').isVisible().catch(() => false)) return;
      judged = true;
      await form.locator('summary').click(); await page.waitForTimeout(500);
      ctx.check('The form takes a photo', await form.locator('input[type=file]').count() > 0);
      ctx.check('The text box says what to write', await form.locator('textarea').first().evaluate((box) => Boolean(box.labels?.length || box.getAttribute('aria-label') || box.getAttribute('aria-labelledby'))));
    }, DESKTOP);
    if (!judged) ctx.blocked('No order here can still be reported.');
  }),
  replay('D2-143', 'shopper', 'An issue can be reported only while there is still time', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const late = (await buyerOrders(ctx)).find((item) => item.kind === 'custom' && reportWindowOver(item.order))?.order;
    if (!late) return ctx.blocked('No completed custom order is past its 72 hours.');
    await visit(`/profile?tab=orders&kind=custom&orderId=${late.id}`, async (view) => {
      if (view.crashed || ![late.orderNumber, late.id.slice(0, 8)].some((code) => code && view.text.toUpperCase().includes(code.toUpperCase()))) return ctx.blocked('The order did not open.');
      ctx.check('Report issue is not offered any more', !await view.page.locator('summary', { hasText: /^report issue$/i }).first().isVisible().catch(() => false));
    }, DESKTOP);
  }),
  replay('D2-154', 'shopper', 'The measurement confirmation starts unticked', async (ctx) => {
    const { get, visit } = await ctx.session('shopper');
    const id = unwrap((await get(`${DESIGN_LINK}/custom-order-configuration`)).body)?.id;
    if (!id) return ctx.blocked('The design takes no custom orders right now.');
    await visit(`/custom-orders/new?configurationId=${id}`, async ({ page }) => {
      const box = page.getByRole('checkbox', { name: /exact snapshot|confirm these measurement/i }).first();
      if (!await appears(box)) return ctx.blocked('The confirmation box was not found.');
      ctx.check('A shopper has to tick it', !await box.isChecked());
    }, DESKTOP);
  }),
  replay('D2-164', 'guest', 'The payment policy has no broken words', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/payment-policy', async (view) => {
      if (view.crashed || view.text.length < 500) return ctx.blocked('The payment policy did not open.');
      const broken = view.text.match(/\bthrouge\b|\bPaystacke\b|DEFAULT_[A-Z_]+/g) ?? [];
      ctx.check('No broken word or code setting', broken.length === 0, [...new Set(broken)]);
    }, DESKTOP);
  }),
  replay('PC-E10', 'admin', 'Escrow shows a disputed order as frozen, with no Release', async (ctx) => {
    const { read, visit } = await ctx.session('admin');
    const disputed = new Set(rowsOf(await read('/admin/custom-orders?limit=50&status=DISPUTED')).filter((order) => order.status === 'DISPUTED').map((order) => order.id));
    const holds = rowsOf(await read('/admin/finance/escrow-holds?limit=50'));
    const mine = holds.filter((hold) => disputed.has(hold.referenceId));
    if (!mine.length) return ctx.blocked('No disputed custom order is in the escrow list.');
    for (const hold of mine) ctx.check(`CO-${hold.referenceId.slice(0, 8).toUpperCase()} is frozen and cannot be released`, hold.status === 'FROZEN' && !hold.canManualRelease, `${hold.status}${hold.canManualRelease ? ', Release offered' : ''}`);
    await visit('/admin/finance', async ({ page }) => {
      await seen(page.getByRole('button', { name: /escrow$/i }).or(page.getByRole('tab', { name: /escrow$/i }))).click({ timeout: 6000 }).catch(() => {});
      const rows = page.locator('table tbody tr').filter({ hasText: /disput|frozen/i });
      if (!await appears(rows.first(), 8000)) return ctx.note('The Escrow table was not reached, so only the data was judged.');
      ctx.check('No frozen row has a Release button', await rows.getByRole('button', { name: 'Release', exact: true }).count() === 0);
    }, DESKTOP);
  }),

  replay('PC-D13', 'brand', 'Leaving Orders closes the open order', async (ctx) => {
    const { visit } = await ctx.session('brand');
    const order = (await brandOrders(ctx)).find((item) => item.kind === 'standard')?.order;
    if (!order) return ctx.blocked('This brand has no standard order.');
    await visit(`/studio?tab=orders&orderId=${order.id}`, async ({ page }) => {
      const panel = seen(page.getByText(new RegExp(order.id.slice(0, 8), 'i')));
      if (!await appears(panel)) return ctx.blocked('The order did not open.');
      const reviews = seen(page.locator('nav, aside').getByRole('button', { name: /reviews/i }).or(page.locator('nav, aside').getByRole('link', { name: /reviews/i })));
      if (!await appears(reviews)) return ctx.blocked('The menu has no Reviews.');
      // The open panel may cover the menu, as a person on a wide screen can still press it.
      await reviews.evaluate((item) => item.click()); await page.waitForTimeout(2000);
      ctx.check('The order is closed', !page.url().includes(order.id) && !await panel.isVisible().catch(() => false));
    }, DESKTOP);
  }),
  replay('PC-D15', 'guest', 'A sort alone is counted and leads to the sorted list', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market?sort=price_asc', async (view) => {
      const button = seen(view.page.getByRole('button', { name: /sort & filter/i }));
      if (!await appears(button)) return ctx.blocked('No "Sort & filter" button.');
      ctx.check('The button counts the sort', /\b1\b/.test(await button.innerText()), await button.innerText());
      ctx.check('A link leads to the sorted pieces', await view.page.getByRole('link', { name: /sorted pieces/i }).or(view.page.getByRole('button', { name: /sorted pieces/i })).filter({ visible: true }).count() > 0);
    }, DESKTOP);
  }),
  replay('PC-D16', 'brand', 'A finished order says that only its production is locked', async (ctx) => {
    const { visit } = await ctx.session('brand');
    const order = (await brandOrders(ctx)).find((item) => item.kind === 'custom' && ['COMPLETED', 'CLOSED', 'DISPUTED'].includes(item.order.status))?.order;
    if (!order) return ctx.blocked('No finished or disputed custom order here.');
    await visit(`/studio/custom-orders/${order.id}`, async (view) => {
      if (view.crashed || view.text.length < 60) return ctx.blocked('The order did not open.');
      ctx.check('It does not lock every update while offering one', !/(?<!production )updates are locked/i.test(view.text));
    }, DESKTOP);
  }),
  replay('PC-D17', 'shopper', 'A disputed order does not say that work goes on', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const disputed = (await buyerOrders(ctx)).find((item) => item.kind === 'custom' && item.order.status === 'DISPUTED')?.order;
    if (!disputed) return ctx.blocked('No order here is in dispute.');
    await visit(`/profile?tab=orders&kind=custom&orderId=${disputed.id}`, async (view) => {
      if (view.crashed || !/report|dispute|review/i.test(view.text)) return ctx.blocked('The order did not open.');
      ctx.check('It does not say that the maker keeps working', !/told to keep working|your order is still live/i.test(view.text));
    }, DESKTOP);
  }),
  replay('PC-D20', 'brand', 'Brand settings load without a refused request', async (ctx) => {
    const { visit, state } = await ctx.session('brand');
    await visit('/settings', async (view) => {
      if (view.crashed || !brandIdOf(state.profile)) return ctx.blocked('Settings did not open.');
      ctx.check('No request is answered "bad request"', view.refused.length === 0, view.refused.slice(0, 3));
    }, DESKTOP);
  }),
];
