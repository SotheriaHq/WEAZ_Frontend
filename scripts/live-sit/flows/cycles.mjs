// Open parts of the P0 cycles that need no person: money that must add up, hidden
// records that must stay hidden, and links that must lead somewhere. Reads only.
import { grouped, rowsOf, unwrap } from '../checks.mjs';
import { SITE_ORIGIN, parseSitUrl } from '../guard.mjs';
import { brandIdOf, brandOrders } from './brand.mjs';
import { buyerOrders } from './shopper.mjs';

const kobo = (amount) => Math.round(Number(amount ?? 0) * 100);
const HIDDEN = new Set([401, 403, 404, 410]);
const REFUSED = new Set([403, 404]);
const DEAD_END = /page not found|product not found|storefront not found|profile not found|not available to this account|order not found|design not found/i;
const nameOf = ({ kind, order }) => `${kind} ${String(order.orderNumber ?? order.id).slice(0, 11)}`;

/** Every problem in a shopper's own list of payments. */
export function paymentProblems(payments) {
  const problems = []; const seen = new Set();
  for (const item of payments) {
    const code = `…${String(item.reference).slice(-6)}`;
    if (seen.has(item.reference)) problems.push(`${code} is listed twice`);
    seen.add(item.reference);
    if (item.totalCharged !== undefined && kobo(item.amount) + kobo(item.processingFee) !== kobo(item.totalCharged)) problems.push(`${code}: amount and fee do not make the total`);
    if (item.state === 'ORDER_READY' && !(item.orderCount > 0)) problems.push(`${code}: paid, but no order`);
    if (/^(FAILED|CANCELLED|EXPIRED)$/.test(item.state) && item.orderCount > 0) problems.push(`${code}: ${item.state.toLowerCase()}, but it has an order`);
  }
  return problems;
}

/** Sum of a brand's released money in kobo. Rows that take money back count below zero. */
export function releasedTotal(rows) {
  return rows.reduce((sum, row) => sum + (row.direction === 'DEBIT' || /revers|refund/i.test(`${row.transactionType} ${row.stage}`) ? -Math.abs(kobo(row.netAmount)) : kobo(row.netAmount)), 0);
}

/** What is wrong with when a standard order's money was released, if anything. */
export function releaseProblem(finance, now = Date.now()) {
  const last = finance?.releaseSchedule?.find((stage) => stage.stage === 'DELIVERED_RELEASE');
  if (!last?.eligibleAt) return null;
  const due = new Date(last.eligibleAt).getTime();
  if (last.releasedAt) return new Date(last.releasedAt).getTime() < due ? 'released before it was due' : null;
  // The job runs every 15 minutes. An hour late is late.
  return finance.escrowStatus === 'HELD' || finance.escrowStatus === 'PARTIALLY_RELEASED' ? (now - due > 3_600_000 ? 'due more than an hour ago, and still held' : null) : null;
}

/** Dates of one order that do not follow each other. Missing dates are skipped. */
export function datesOutOfOrder(order) {
  const steps = [['placed', order.createdAt], ['paid', order.paidAt ?? order.financeBreakdown?.paidAt], ['delivered', order.deliveredAt], ['receipt confirmed', order.buyerConfirmedDeliveryAt], ['completed', order.completedAt]].filter(([, at]) => at).map(([name, at]) => [name, new Date(at).getTime()]);
  const wrong = steps.slice(1).filter(([, at], i) => at < steps[i][1] - 60_000).map(([name], i) => `${name} before ${steps[steps.findIndex((step) => step[0] === name) - 1][0]}`);
  if (order.promisedProductionAt && order.promisedDeliveryAt && new Date(order.promisedDeliveryAt) < new Date(order.promisedProductionAt)) wrong.push('delivery promised before production');
  return wrong;
}

/** Places in a brand's queue must be different and lie inside the queue. */
export function queueProblems(orders) {
  const waiting = orders.filter((order) => order.queue?.position);
  const places = waiting.map((order) => order.queue.position);
  const wrong = places.filter((place, i) => places.indexOf(place) !== i).map((place) => `two orders at place ${place}`);
  for (const { queue } of waiting) if (queue.position > queue.waitingCount) wrong.push(`place ${queue.position} of ${queue.waitingCount}`);
  for (const { queue, status } of orders) if (queue?.position && /^(COMPLETED|CLOSED|DISPUTED|REFUND_IN_PROGRESS|CANCELLED\w*)$/.test(status)) wrong.push(`${status.toLowerCase()} order still has a place`);
  return wrong;
}

/** The page a notice opens, or null when the notice names none. */
export function noticeTarget(notice) {
  const raw = notice.payload?.targetUrl ?? notice.targetUrl;
  if (typeof raw !== 'string' || !raw) return null;
  const url = parseSitUrl(raw.startsWith('/') ? `${SITE_ORIGIN}${raw}` : raw);
  if (!url || url.origin !== SITE_ORIGIN) return null;
  // The payment status page asks the payment company again, so it stays closed.
  return /^\/(bag\/payment-return|checkout)/.test(url.pathname) || /token|code=/i.test(url.search) ? null : url.pathname + url.search;
}

const noticeFlow = (role, lines) => ({
  id: `${role}-notices-lead-somewhere`, role, lines,
  title: `Every kind of notice the ${role} has opens a real page`,
  async run(ctx) {
    const { read, visit } = await ctx.session(role);
    const kinds = new Map();
    for (const notice of rowsOf(await read('/notifications?limit=50'))) {
      const target = noticeTarget(notice);
      if (target && !kinds.has(notice.type)) kinds.set(notice.type, target);
    }
    if (!kinds.size) return ctx.blocked('No notice names a page to open.');
    await ctx.each([...kinds].slice(0, 10), ([type, target]) => visit(target, async (view) => {
      const lost = view.crashed ?? (DEAD_END.test(view.text) ? view.text.match(DEAD_END)[0] : view.path === '/' && target !== '/' ? 'sent to the home page' : null);
      ctx.check(`${type} opens its page`, !lost, lost && `${target.split('?')[0].replace(/[0-9a-f-]{36}/g, ':id')}: ${lost}`);
    }));
  },
});

async function buyerPayments(ctx) {
  return ctx.once('buyer-payments', async () => {
    const { read } = await ctx.session('shopper');
    const rows = []; let cursor = '';
    for (let page = 0; page < 4; page += 1) {
      const answer = await read(`/payment/attempts?limit=50${cursor && `&cursor=${cursor}`}`);
      rows.push(...rowsOf(answer)); cursor = answer.nextCursor;
      if (!cursor) return { rows, whole: true };
    }
    return { rows, whole: false };
  });
}

export default [
  {
    id: 'shopper-payments-add-up', role: 'shopper', lines: { 'PAY-01': 'part', 'ORDER-01': 'part' },
    title: 'Payments, orders and receipts show the same money, once each',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const { rows, whole } = await buyerPayments(ctx);
      if (!rows.length) return ctx.blocked('This shopper has no payments.');
      const problems = paymentProblems(rows);
      ctx.check(`${rows.length} payments: listed once, fee and total add up, an order only when paid`, problems.length === 0, problems.slice(0, 5), ['PAY-01']);
      for (const { order } of (await buyerOrders(ctx)).filter((item) => item.kind === 'standard' && item.order.paymentStatus === 'PAID')) {
        const code = `order ${order.id.slice(0, 8)}`; const money = order.financeBreakdown;
        if (money) ctx.check(`${code}: items, shipping and discount make the total`, kobo(money.itemSubtotal) + kobo(money.shippingAmount) - kobo(money.discountAmount) === kobo(money.grossAmount) && kobo(money.grossAmount) === kobo(order.totalAmount));
        if (order.buyerReceipt) ctx.check(`${code}: the receipt has the order's total`, kobo(order.buyerReceipt.grossAmount) === kobo(order.totalAmount));
        else ctx.check(`${code}: a paid order has a receipt`, false);
        const paid = rows.filter((row) => row.reference === (money?.paymentReference ?? order.paymentReference));
        if (paid.length || whole) ctx.check(`${code}: paid by exactly one payment`, paid.length === 1, `${paid.length} found`);
        if (paid.length === 1 && paid[0].orderCount === 1) ctx.check(`${code}: that payment is for the order's total`, kobo(paid[0].amount) === kobo(order.totalAmount));
      }
      const newest = rows.find((row) => row.totalCharged !== undefined);
      if (newest) await visit('/bag/payment-history', async (view) => ctx.check('Payment History shows the newest total', !view.crashed && view.text.includes(grouped(newest.totalCharged)), view.crashed, ['PAY-01']));
    },
  },
  {
    id: 'shopper-release-on-time', role: 'shopper', lines: { 'ORDER-01': 'part', 'FIN-02': 'part' },
    title: 'A delivered order\'s money moves on its date, not before and not much later',
    async run(ctx) {
      const orders = (await buyerOrders(ctx)).filter((item) => item.kind === 'standard' && item.order.financeBreakdown?.releaseSchedule?.some((stage) => stage.eligibleAt));
      if (!orders.length) return ctx.blocked('No delivered order here has a release date yet.');
      for (const { order } of orders) { const wrong = releaseProblem(order.financeBreakdown); ctx.check(`order ${order.id.slice(0, 8)}: released on its date`, !wrong, wrong); }
    },
  },
  {
    id: 'shopper-other-orders-refused', role: 'shopper', lines: { 'SHOP-01': 'part', 'PRIV-01': 'part' },
    title: 'A shopper cannot open another shopper\'s real order',
    async run(ctx) {
      const { read, get, visit, state } = await ctx.session('shopper');
      const mine = new Set([...rowsOf(await read('/store/orders?limit=50')), ...rowsOf(await read('/custom-orders?limit=50'))].map((row) => row.id));
      const others = (await brandOrders(ctx)).filter(({ order }) => !mine.has(order.id) && (order.buyerId ?? order.buyer?.id) !== state.profile.id);
      if (!others.length) return ctx.blocked('The signed-in brand has no order from another shopper.');
      for (const { kind, order } of others.slice(0, 4)) {
        const { status } = await get(`${kind === 'custom' ? '/custom-orders' : '/store/orders'}/${order.id}`, { expectDenied: true });
        ctx.check(`${kind} order of another shopper is refused`, REFUSED.has(status), `answered ${status}`);
      }
      const [{ kind, order }] = others;
      await visit(kind === 'custom' ? `/profile?tab=orders&kind=custom&orderId=${order.id}` : `/orders/${order.id}`, async (view) => {
        const total = Number(order.totalAmount ?? order.buyerPriceSummary?.grandTotal);
        ctx.check('Its page shows none of it', !view.crashed && !view.text.includes(String(order.orderNumber ?? order.id)) && (!total || kind === 'custom' || !view.text.includes(grouped(total))), view.crashed);
      });
    },
  },
  {
    id: 'shopper-order-dates', role: 'shopper', lines: { 'ORDER-01': 'part', 'ORDER-02': 'part' },
    title: 'The dates of every order follow each other',
    async run(ctx) {
      const orders = await buyerOrders(ctx);
      if (!orders.length) return ctx.blocked('This shopper has no orders.');
      for (const item of orders) { const wrong = datesOutOfOrder(item.order); ctx.check(`${nameOf(item)}: dates follow each other`, wrong.length === 0, wrong, [item.kind === 'custom' ? 'ORDER-02' : 'ORDER-01']); }
    },
  },
  {
    id: 'brand-queue-in-order', role: 'brand', lines: { 'ORDER-02': 'part' },
    title: 'The custom order queue gives each order its own place',
    async run(ctx) {
      const orders = (await brandOrders(ctx)).filter((item) => item.kind === 'custom').map((item) => item.order);
      if (!orders.some((order) => order.queue)) return ctx.blocked('No custom order here carries queue details.');
      const wrong = queueProblems(orders);
      ctx.check('Places are different, inside the queue, and gone when an order has ended', wrong.length === 0, wrong.slice(0, 5));
      if (!orders.some((order) => order.queue?.position)) ctx.note('No order is waiting right now, so only ended orders were judged.');
    },
  },
  noticeFlow('shopper', { 'SHOP-01': 'part' }),
  noticeFlow('brand', { 'BRAND-01': 'part', 'AUTH-01': 'part' }),
  {
    id: 'brand-hidden-records', role: 'brand', lines: { 'CAT-01': 'part', 'SHOP-01': 'part', 'PRIV-01': 'part' },
    title: 'Drafts, items in review and archived items stay hidden from everyone else',
    async run(ctx) {
      const { read, state } = await ctx.session('brand');
      const guest = await ctx.session('guest');
      const others = [['guest', guest]];
      const shopper = await ctx.session('shopper').catch(() => null);
      if (shopper) others.push(['shopper', shopper]); else ctx.note('No shopper sign-in here, so only a guest was tried.');
      const brand = brandIdOf(state.profile);
      const found = [];
      for (const status of ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'ARCHIVED']) for (const row of rowsOf(await read(`/brands/${brand}/products?limit=20&publicationStatus=${status}`)).filter((item) => item.publicationStatus === status).slice(0, 2)) found.push({ kind: 'product', status, id: row.id, name: row.name, api: '/products', page: '/products' });
      for (const [kind, api, page] of [['design', '/designs', '/designs'], ['collection', '/store-collections', '/collections']]) {
        const hidden = rowsOf(await read(`${api}/user/${state.profile.id}?limit=50&visibility=all`)).filter((row) => row.status && (row.status !== 'PUBLISHED' || row.visibility === 'PRIVATE'));
        for (const status of new Set(hidden.map((row) => row.status))) for (const row of hidden.filter((item) => item.status === status).slice(0, 2)) found.push({ kind, status, id: row.id, name: row.title ?? row.name, api, page });
      }
      if (!found.length) return ctx.blocked('This brand has no hidden product, design or collection.');
      for (const item of found) for (const [who, session] of others) {
        const { status } = await session.get(`${item.api}/${item.id}`, { expectDenied: true });
        ctx.check(`${item.status} ${item.kind} ${item.id.slice(0, 8)} is hidden from a ${who}`, HIDDEN.has(status), `answered ${status}`);
      }
      const listed = new Set();
      for (const path of ['/market/catalog?limit=48', '/collections/market?limit=48', '/store-collections?limit=48', `/brands/${brand}/products?limit=50`]) for (const row of rowsOf((await guest.get(path)).body)) for (const id of [row.id, row.sourceId]) listed.add(id);
      const leaked = found.filter((item) => listed.has(item.id));
      ctx.check('No public list has one of them', leaked.length === 0, leaked.map((item) => `${item.status} ${item.kind} ${item.id.slice(0, 8)}`));
      const pages = ['product', 'design', 'collection'].flatMap((kind) => found.filter((item) => item.kind === kind && item.name).slice(0, 1));
      await ctx.each(pages, (item) => guest.visit(`${item.page}/${item.id}`, async (view) => ctx.check(`The ${item.kind} page tells a guest nothing`, !view.text.includes(item.name))));
    },
  },
  {
    id: 'brand-ledger-adds-up', role: 'brand', lines: { 'FIN-02': 'part', 'DISP-01': 'part' },
    title: 'The brand\'s money adds up, and a dispute releases nothing',
    async run(ctx) {
      const { read, state } = await ctx.session('brand');
      const base = `/brands/${brandIdOf(state.profile)}/payouts`;
      const overview = await read(`${base}/overview`);
      const rows = []; let pages = 1;
      for (let page = 1; page <= pages && page <= 6; page += 1) { const answer = await read(`${base}/incoming?limit=50&page=${page}`); rows.push(...rowsOf(answer)); pages = answer.totalPages ?? 1; }
      const own = rows.filter((row) => row.currency === overview.currency);
      if (own.length && pages <= 6) ctx.check('The rows add up to the released amount', releasedTotal(own) === kobo(overview.releasedBalance), `${Math.abs(releasedTotal(own) - kobo(overview.releasedBalance)) / 100} apart over ${own.length} rows`, ['FIN-02']);
      else ctx.note('No released money to add up.');
      ctx.check('Available is released, less paid out, on its way and held', kobo(overview.availableBalance) === kobo(overview.releasedBalance) - kobo(overview.reservedPayoutBalance) - kobo(overview.paidOutBalance) - kobo(overview.frozenForDispute), 'only a correction made by staff would explain a difference', ['FIN-02']);
      for (const { order } of (await brandOrders(ctx)).filter((item) => item.order.status === 'DISPUTED')) {
        const opened = Math.min(...(order.disputes ?? []).filter((dispute) => !dispute.resolvedAt && dispute.openedAt).map((dispute) => new Date(dispute.openedAt).getTime()));
        if (!Number.isFinite(opened)) continue;
        const late = rows.filter((row) => row.referenceId === order.id && row.transactionType === 'ESCROW_RELEASE' && new Date(row.createdAt).getTime() > opened);
        ctx.check(`${order.orderNumber ?? order.id.slice(0, 8)}: nothing released since the dispute opened`, late.length === 0, `${late.length} releases`, ['DISP-01', 'FIN-02']);
      }
    },
  },
  {
    id: 'brand-location-refused', role: 'brand', lines: { 'BRAND-04': 'full', 'BRAND-01': 'part' },
    title: 'A city outside its state is refused, with nothing sent',
    async run(ctx) {
      const { visit, state } = await ctx.session('brand');
      await visit('/profile', async ({ page }) => {
        await page.getByRole('button', { name: 'Quick edit profile' }).first().click({ timeout: 8000 }).catch(() => {});
        const city = page.getByPlaceholder('City').first();
        if (!await city.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) return ctx.blocked('The quick edit box did not open.');
        const form = city.locator('xpath=ancestor::form');
        for (const [field, value] of [['Country', 'Nigeria'], ['State', 'Bayelsa State'], ['City', 'Ikeja']]) await form.getByPlaceholder(field).first().fill(value, { timeout: 5000 });
        // The guard refuses every save here, so even a broken check cannot change the brand.
        const before = state.blocked.length;
        await form.locator('button[type=submit]').first().click({ timeout: 5000 });
        await page.waitForTimeout(2000);
        ctx.check('It says that Ikeja is not in Bayelsa State', /ikeja isn.t an area of bayelsa/i.test(await form.innerText()));
        ctx.check('Nothing was sent', state.blocked.length === before, `${state.blocked.length - before} requests`);
      });
    },
  },
  {
    id: 'guest-market-order', role: 'guest', lines: { 'SHOP-01': 'part' },
    title: 'Market sorts and filters give what they promise',
    async run(ctx) {
      const { get, visit } = await ctx.session('guest');
      const list = async (query) => rowsOf((await get(`/market/catalog?limit=24&${query}`)).body);
      const priceOf = (row) => Number(row.price?.effectiveAmount ?? row.price?.amount);
      const [up, down] = [await list('sort=price_asc'), await list('sort=price_desc')];
      if (up.length < 3 || up.some((row) => !Number.isFinite(priceOf(row)))) return ctx.blocked('Market has too few priced pieces to compare.');
      ctx.check('Low to high goes up', up.every((row, i) => !i || priceOf(row) >= priceOf(up[i - 1])));
      ctx.check('High to low goes down', down.every((row, i) => !i || priceOf(row) <= priceOf(down[i - 1])));
      const [low, high] = [priceOf(up[1]), priceOf(up[Math.floor(up.length / 2)])];
      const band = await list(`price.min=${low}&price.max=${high}`);
      ctx.check(`₦${grouped(low)} to ₦${grouped(high)} gives only pieces in that range`, band.length > 0 && band.every((row) => priceOf(row) >= low && priceOf(row) <= high), `${band.length} pieces`);
      const stocked = await list('inStockOnly=1');
      ctx.check('"In stock" gives nothing that is sold out', stocked.every((row) => !row.availability || row.availability.totalStock > 0));
      await visit('/market?view=all&sort=price_asc', async (view) => {
        const names = up.slice(0, 3).map((row) => row.title ?? row.name);
        const main = await view.page.evaluate(() => document.querySelector('main')?.innerText ?? document.body.innerText);
        const missing = names.filter((name) => !main.toLowerCase().includes(String(name).toLowerCase()));
        ctx.check('The page shows the three cheapest pieces', !view.crashed && missing.length === 0, view.crashed ?? missing);
      });
    },
  },
  {
    id: 'guest-closed-store', role: 'guest', lines: { 'BRAND-01': 'part', 'SHOP-01': 'part' },
    title: 'A store that takes no orders says so, and its pieces cannot be bagged',
    async run(ctx) {
      const { get, visit } = await ctx.session('guest');
      const closed = rowsOf((await get('/market/catalog?limit=48')).body).filter((row) => row.brand?.acceptsOrders === false);
      const picks = [...new Map(closed.map((row) => [row.brand.id, row])).values()].slice(0, 2);
      if (!picks.length) return ctx.blocked('No brand in Market has its orders off.');
      await ctx.each(picks, (row) => visit(`/products/${row.sourceId ?? row.id}`, async ({ page, text, crashed }) => {
        const label = `piece ${String(row.id).slice(0, 8)}`;
        ctx.check(`${label}: says orders are off`, !crashed && /orders (?:are )?off|not (?:taking|accepting) orders|isn.t (?:taking|accepting) orders/i.test(text), crashed);
        const open = await page.locator('main').getByRole('button', { name: /^(add to bag|bag it|start custom order|customi[sz]e)/i }).filter({ visible: true }).evaluateAll((items) => items.filter((item) => !item.disabled && item.getAttribute('aria-disabled') !== 'true').length);
        ctx.check(`${label}: no button to order it`, open === 0, `${open} still on`);
      }, { width: 1440 }));
    },
  },
  {
    id: 'everyone-agrees-on-refunds', role: 'admin', lines: { 'FIN-01': 'part', 'DISP-01': 'part' },
    title: 'Shopper, brand and admin see the same refund, never above what was paid',
    async run(ctx) {
      const { read } = await ctx.session('admin');
      const refundOf = (order) => order.queue?.refundSummary ?? order.refundSummary ?? null;
      const mine = (await buyerOrders(ctx)).filter((item) => item.kind === 'custom' && refundOf(item.order));
      if (!mine.length) return ctx.blocked('This shopper has no custom order with a refund.');
      const brand = await brandOrders(ctx);
      for (const item of mine) {
        const refund = refundOf(item.order); const paid = kobo(item.order.buyerPriceSummary?.grandTotal);
        ctx.check(`${nameOf(item)}: the refund is not above what was paid`, kobo(refund.amount) > 0 && (!paid || kobo(refund.amount) <= paid));
        const views = [['admin', unwrap(await read(`/admin/custom-orders/${item.order.id}`))], ['brand', brand.find(({ order }) => order.id === item.order.id)?.order]];
        for (const [who, order] of views) {
          const other = order && refundOf(order);
          if (!other) { ctx.note(`${nameOf(item)}: the ${who} view carries no refund to compare.`); continue; }
          ctx.check(`${nameOf(item)}: ${who} and shopper agree on the refund`, kobo(other.amount) === kobo(refund.amount) && (!other.status || !refund.status || other.status === refund.status));
        }
      }
    },
  },
];
