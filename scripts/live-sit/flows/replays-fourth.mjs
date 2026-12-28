// Bug replays from the fourth round of live demos (D2-07, D2-170 to D2-201, E11).
// Same rules as replays.mjs: they read, press what only opens or closes, and send nothing.
import { rowsOf, unwrap } from '../checks.mjs';
import { buyerOrders } from './shopper.mjs';
import { DESKTOP, SIZED_PIECE, STORE, appears, goes, replay, seen } from './replays.mjs';

const DESIGN = 'c3bbb7a8-c19c-4f56-b4a2-c5f3a9662aef';
const codeOf = (order) => order.id.slice(0, 8).toUpperCase();
const naira = (amount) => `₦${Number(amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
const pressed = async (locator) => (await locator.getAttribute('aria-pressed', { timeout: 6000 }).catch(() => null)) === 'true';
const words = (page) => page.evaluate(() => document.body.innerText);
const customPage = (order) => `/profile?tab=orders&kind=custom&orderId=${order.id}`;

/** Lines a shopper should never read about their own order: codes, and two answers for one state. */
export function disputeWording(text) {
  const wrong = ['Admin Review', 'Reason: extension rejected', 'In dispute with ARU admin'].filter((phrase) => text.toLowerCase().includes(phrase.toLowerCase()));
  if (/ARU is looking into this delay/i.test(text) && /ARU is reviewing this order/i.test(text)) wrong.push('two boxes say the same thing');
  return wrong;
}

/** Refunds that the server lists with a payment, as the page should print their amounts. */
export const refundAmounts = (payments) => payments.flatMap((payment) => (payment.refunds ?? []).filter((refund) => refund.currency === 'NGN').map((refund) => naira(refund.amount)));

async function orderOf(ctx, kind, fits = () => true) {
  return (await buyerOrders(ctx)).find((item) => item.kind === kind && fits(item.order))?.order;
}

const list = (page, name) => seen(page.getByRole('button', { name, exact: true }));
const cards = (page) => page.getByRole('link', { name: /^open (custom )?order/i }).filter({ visible: true });

/** Opens the first order of a list, goes Back, and says whether that list is still the chosen one. */
async function listIsKept(ctx, name, prepare = null) {
  const { visit } = await ctx.session('shopper');
  await visit('/orders', async ({ page }) => {
    if (!await appears(list(page, name))) return ctx.blocked(`My Orders shows no "${name}" list.`);
    if (prepare) await prepare(page);
    await list(page, name).click(); await page.waitForTimeout(1200);
    if (!await appears(cards(page).first(), 5000)) return ctx.blocked(`"${name}" holds no order that can be opened.`);
    const from = page.url();
    await cards(page).first().click();
    if (!await page.waitForFunction((was) => location.pathname !== new URL(was).pathname, from, { timeout: 8000 }).then(() => true, () => false)) return ctx.blocked('The order did not open.');
    await page.waitForTimeout(1500); await page.goBack({ waitUntil: 'domcontentloaded' });
    if (!await appears(list(page, name))) return ctx.check('Back returns to My Orders', false, new URL(page.url()).pathname);
    ctx.check(`Back returns to "${name}"`, await pressed(list(page, name)));
  }, DESKTOP);
}

export default [
  replay('D2-07', 'guest', 'A store lists only categories that have a piece in them', async (ctx) => {
    const { read, visit } = await ctx.session('guest');
    const brand = await visit(STORE, ({ page }) => page.evaluate(() => performance.getEntriesByType('resource').map((entry) => new URL(entry.name)).find((url) => url.pathname === '/products/categories')?.searchParams.get('brandId') ?? null), DESKTOP);
    if (!brand) return ctx.check('The store asks for its own categories', false, 'it asked for every category on ARU');
    const offered = rowsOf(await read(`/products/categories?brandId=${encodeURIComponent(brand)}`));
    if (!offered.length) return ctx.blocked('The store has no category.');
    const empty = [];
    for (const { slug, name } of offered.slice(0, 8)) if (!rowsOf(await read(`/brands/${brand}/products?limit=1&publicationStatus=PUBLISHED&category=${encodeURIComponent(slug)}`)).length) empty.push(name);
    ctx.check(`${offered.length} categories, none of them empty`, empty.length === 0, empty);
  }),
  replay('D2-170', 'shopper', 'A waiting review names what is reviewed', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await ctx.each(['/account/reviews', '/orders'], (path) => visit(path, async (view) => {
      const bare = view.text.match(/Review this (product|collection|brand|design) from order[^\n]*/gi) ?? [];
      ctx.check(`${path}: no nameless review`, !view.crashed && bare.length === 0, view.crashed ?? bare.slice(0, 2));
    }, DESKTOP));
  }),
  replay('D2-172', 'shopper', 'My Orders remembers Custom Orders after Back', (ctx) => listIsKept(ctx, 'Custom Orders')),
  replay('D2-174', 'shopper', 'An order page and a missing page have their own tab title', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'standard');
    if (order) await visit(`/orders/${order.id}`, async (view) => ctx.check('The order page is titled as an order', /order/i.test(view.title), view.title), DESKTOP);
    else ctx.note('This shopper has no standard order.');
    await visit('/live-check-no-such-page', async (view) => ctx.check('The missing page is titled as one', /not found/i.test(view.title), view.title), DESKTOP);
  }),
  replay('D2-175', 'shopper', 'A cancelled order says nothing about reporting it after delivery', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'custom', (item) => !item.deliveredAt && /REFUND_IN_PROGRESS|CANCELLED|REJECTED/.test(item.status));
    if (!order) return ctx.blocked('No custom order here was cancelled or is being refunded.');
    await visit(customPage(order), async (view) => {
      if (view.crashed || !view.text.toUpperCase().includes(codeOf(order))) return ctx.blocked('The order did not open.');
      ctx.check(`CO-${codeOf(order)}: no 72 hours after delivery`, !/72 hours after this order is delivered/i.test(view.text));
    }, DESKTOP);
  }),
  replay('D2-176', 'shopper', 'The Size Guide, opened before a size is chosen, does not stop the bagging', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit(SIZED_PIECE, async ({ page }) => {
      const guide = seen(page.getByRole('button', { name: /size guide/i })); const bag = seen(page.getByRole('button', { name: /^bag it/i }));
      if (!await appears(guide) || !await appears(bag)) return ctx.blocked('The page shows no Size Guide or no Bag It.');
      if (!await bag.isEnabled()) return ctx.blocked('Bag It is off before the Size Guide is opened.');
      await guide.click();
      if (!await page.waitForURL(/size-charts/, { timeout: 8000 }).then(() => true, () => false)) return ctx.blocked('The Size Guide did not open.');
      await page.waitForTimeout(1200); await page.goBack({ waitUntil: 'domcontentloaded' });
      if (!await appears(bag)) return ctx.check('Back returns to the piece', false);
      await page.waitForTimeout(1500);
      ctx.check('It does not say that the selection is gone', !/previous selection is no longer available/i.test(await words(page)));
      ctx.check('Bag It still works', await bag.isEnabled());
    }, DESKTOP);
  }),
  replay('D2-177', 'shopper', 'The custom order window has a name and gives the focus back', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit(`/runway?runwayDesign=${DESIGN}`, async ({ page }) => {
      const bag = seen(page.getByRole('button', { name: 'Bag It' }));
      if (!await appears(bag) || !await bag.isEnabled()) return ctx.blocked('Runway shows no Bag It that can be pressed.');
      await bag.focus(); await page.keyboard.press('Enter');
      const box = seen(page.getByRole('dialog', { name: 'Custom order' }));
      if (!await appears(box)) {
        if (!/measurement/i.test(await words(page))) return ctx.blocked('The custom order window did not open.');
        return ctx.check('The window has the name "Custom order"', false, 'it is open without one');
      }
      await page.waitForTimeout(700);
      ctx.check('The focus moves into it', await box.evaluate((item) => item.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      ctx.check('Escape closes it', await goes(box, 4000));
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText?.trim().slice(0, 40) || document.activeElement?.tagName);
      ctx.check('The focus is back on Bag It', /^bag it/i.test(at ?? ''), at);
    }, DESKTOP);
  }),
  replay('D2-178', 'shopper', 'A payment that is being refunded says so', async (ctx) => {
    const { read, visit } = await ctx.session('shopper');
    const amounts = [...new Set(refundAmounts(rowsOf(await read('/payment/attempts?limit=10'))))];
    if (!amounts.length) return ctx.blocked('The server lists no refund with the newest payments.');
    await visit('/bag/payment-history', async (view) => {
      if (view.crashed) return ctx.check('The payment history opens', false, view.crashed);
      const refunds = await view.page.getByRole('list', { name: 'Refunds from this payment' }).allInnerTexts();
      const missing = amounts.filter((amount) => !refunds.some((text) => text.includes(amount)));
      ctx.check('Every refund shows its amount', missing.length === 0, missing);
      ctx.check('Every refund leads to its order', refunds.length > 0 && refunds.every((text) => /open order #/i.test(text)));
    }, DESKTOP);
  }),
  replay('D2-186', 'guest', 'A brand\'s page is titled with its name', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/brand/the02liners', async (view) => ctx.check('The tab names the brand', /the 02 liners/i.test(view.title), view.title), DESKTOP);
  }),
  replay('D2-187', 'guest', 'The full Market has no link to pieces that are right below it', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/market?view=all&sort=price_desc', async (view) => {
      if (view.crashed || !/₦/.test(view.text)) return ctx.blocked('The Market did not show its pieces.');
      ctx.check('No "Go to sorted pieces"', !/go to sorted pieces/i.test(view.text));
    }, DESKTOP);
  }),
  replay('D2-188', 'shopper', 'An order in dispute says it once, in plain words', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'custom', (item) => item.status === 'DISPUTED');
    if (!order) return ctx.blocked('No custom order here is in dispute.');
    await visit(customPage(order), async (view) => {
      if (view.crashed || !view.text.toUpperCase().includes(codeOf(order))) return ctx.blocked('The order did not open.');
      const wrong = disputeWording(view.text);
      ctx.check(`CO-${codeOf(order)}: one box, no code words`, wrong.length === 0, wrong);
    }, DESKTOP);
  }),
  replay('D2-191', 'shopper', 'Custom Orders leads to designs, not to an empty form', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/orders?view=custom', async ({ page }) => {
      if (!await appears(list(page, 'Custom Orders'))) return ctx.blocked('My Orders did not open.');
      ctx.check('No "Start custom order"', await page.getByRole('button', { name: /start custom order/i }).filter({ visible: true }).count() === 0);
      const find = seen(page.getByRole('button', { name: /find a design/i }));
      if (!await appears(find, 5000)) return ctx.check('A button leads to designs', false);
      await find.click();
      ctx.check('A button leads to designs', await page.waitForURL(/\/runway/, { timeout: 8000 }).then(() => true, () => false), new URL(page.url()).pathname);
    }, DESKTOP);
  }),
  replay('D2-192', 'shopper', 'Orders open from the keyboard', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await ctx.each(['/orders', '/orders?view=custom'], (path) => visit(path, async ({ page }) => {
      const card = cards(page).first();
      if (!await appears(card, 6000)) return ctx.check(`${path}: an order can take the focus`, false, 'no order is a link');
      await card.focus();
      ctx.check(`${path}: an order can take the focus`, await card.evaluate((item) => item === document.activeElement));
      await page.keyboard.press('Enter');
      ctx.check(`${path}: Enter opens it`, await page.waitForFunction(() => location.pathname !== '/orders', null, { timeout: 8000 }).then(() => true, () => false));
    }, DESKTOP));
  }),
  replay('D2-193', 'shopper', 'My Orders remembers the progress tab after Back', (ctx) => listIsKept(ctx, 'Completed')),
  replay('D2-194', 'shopper', 'Message Brand on Runway opens the chat that is already there', async (ctx) => {
    const { get, visit } = await ctx.session('shopper');
    const design = unwrap((await get(`/designs/${DESIGN}`)).body);
    const owner = design?.ownerId ?? design?.owner?.id ?? design?.brandId ?? design?.brand?.id;
    if (!owner) return ctx.blocked('The design does not say whose it is.');
    const route = await get(`/messaging/conversations/resolve?brandId=${encodeURIComponent(owner)}`);
    if (route.status !== 200) return ctx.blocked('This shopper has no chat with that brand yet.');
    await visit(`/runway?runwayDesign=${DESIGN}`, async ({ page }) => {
      const message = seen(page.getByRole('button', { name: 'Message Brand' }));
      if (!await appears(message)) return ctx.blocked('Runway shows no Message Brand button.');
      await message.click();
      const opened = await page.waitForURL(/\/messages\?threadId=/, { timeout: 8000 }).then(() => true, () => false);
      ctx.check('The chat opens', opened, opened ? null : (await words(page)).match(/Could not open this brand.s conversation[^\n]*/i)?.[0] ?? 'nothing opened');
    }, DESKTOP);
  }),
  replay('D2-196', 'shopper', 'A standard order leads to its brand and to the chat', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'standard');
    if (!order) return ctx.blocked('This shopper has no standard order.');
    await visit(`/orders/${order.id}`, async ({ page, crashed }) => {
      if (crashed) return ctx.check('The order opens', false, crashed);
      ctx.check('A button opens the chat', await appears(seen(page.getByRole('button', { name: /^(go to|open) conversation/i })), 6000));
      const name = order.brand?.name ?? order.brand?.brandFullName;
      if (name) ctx.check('The brand\'s name opens its page', await page.getByRole('link', { name, exact: true }).filter({ visible: true }).count() > 0);
    }, DESKTOP);
  }),
  replay('D2-197', 'shopper', 'A standard order explains its total and writes its number one way', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'standard', (item) => Number(item.shippingCost ?? item.financeBreakdown?.shippingAmount) > 0);
    if (!order) return ctx.blocked('No standard order here has a delivery fee.');
    await visit(`/orders/${order.id}`, async (view) => {
      if (view.crashed || !view.text.toUpperCase().includes(codeOf(order))) return ctx.blocked('The order did not open.');
      ctx.check('The delivery fee stands with the total', /includes ₦[\d,.]+ delivery/i.test(view.text));
      ctx.check('The number is in capitals everywhere', !/[a-f]/.test(codeOf(order).toLowerCase()) || !view.text.includes(`#${codeOf(order).toLowerCase()}`));
    }, DESKTOP);
  }),
  replay('D2-199', 'shopper', 'The activity of a custom order says what happened', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    const order = await orderOf(ctx, 'custom', (item) => item.timelineEvents?.filter((event) => event.eventType === 'QUEUE_UPDATED').length > 1);
    if (!order) return ctx.blocked('No custom order here moved through the queue.');
    await visit(customPage(order), async ({ page }) => {
      const activity = page.locator('details').filter({ has: page.locator('summary', { hasText: /^order activity$/i }) }).first();
      if (!await appears(activity.locator('summary'))) return ctx.blocked('The page shows no Order activity.');
      await activity.locator('summary').click(); await page.waitForTimeout(500);
      const same = (await activity.innerText()).match(/queue updated/gi)?.length ?? 0;
      ctx.check(`CO-${codeOf(order)}: every queue step has its own words`, same < 2, `"Queue updated" ${same} times`);
    }, DESKTOP);
  }),
  replay('D2-201', 'shopper', 'The old address for deleting an account opens Account Security', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    // Only the address is opened. Nothing on that page is pressed.
    await visit('/settings/delete-account', async (view) => ctx.check('It opens Account Security', view.path === '/settings' && /tab=account-security/.test(view.location) && !/page not found/i.test(view.text), view.path), DESKTOP);
  }, { reach: 'part' }),
  replay('E11', 'shopper', 'Closing the cookie choices gives the focus back', async (ctx) => {
    const { visit } = await ctx.session('shopper');
    await visit('/settings?tab=privacy', async ({ page }) => {
      const change = seen(page.getByRole('button', { name: 'Change cookie settings' }));
      if (!await appears(change)) return ctx.blocked('The page shows no "Change cookie settings".');
      await change.focus(); await page.keyboard.press('Enter');
      const box = seen(page.getByRole('dialog', { name: /choose your cookies/i }));
      if (!await appears(box, 5000)) return ctx.blocked('The cookie choices did not open.');
      await page.keyboard.press('Escape');
      ctx.check('Escape closes them', await goes(box, 4000));
      await page.waitForTimeout(400);
      ctx.check('The focus is back on the button', await change.evaluate((item) => item === document.activeElement));
    }, DESKTOP);
  }),
];
