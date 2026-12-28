// The last open parts of a few checklist lines that only need a look. Reads only.
// Where the live data has no such case, the page is given a pretend answer or a
// pretend saved entry inside the browser. Nothing of it reaches SIT.
import { STAFF_ID_KEYS, filledKeys, rowsOf, unwrap } from '../checks.mjs';
import { brandIdOf, brandOrders } from './brand.mjs';
import { publicSample } from './guest.mjs';
import { buyerOrders } from './shopper.mjs';

const nameOf = ({ kind, order }) => `${kind} ${String(order.orderNumber ?? order.id).slice(0, 11)}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Records that do not exist, so even a request that got out would change nothing.
const LIKED = '00000000-0000-4000-8000-00000000a001';
const COMMENTED = '00000000-0000-4000-8000-00000000a002';

/** Work saved offline in this browser by one account, the way the app stores it. */
export const savedOffline = (ownerId) => ({
  offline_thread_queue_v1: [{ queueId: `live-check-like-${ownerId.slice(0, 8)}`, ownerId, kind: 'COLLECTION_TOGGLE', id: LIKED }],
  offline_comment_queue_v1: [{ queueId: `live-check-comment-${ownerId.slice(0, 8)}`, ownerId, targetType: 'COLLECTION', targetId: COMMENTED, parentId: null, content: 'live check, never sent' }],
});

/** The name the app gives the signed-in account and session, read from its own token. */
export function identityOf(token) {
  try {
    const { sub, sid, authVersion, role } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return sub && sid ? `${sub}:${sid}:${authVersion}:${role}` : null;
  } catch { return null; }
}

/** Orders with a step made by ARU staff and one made in the brand's workshop. */
export const staffMade = (orders) => orders.filter(({ order }) => order.timelineEvents?.some((event) => event.actorType === 'ADMIN') && order.progressEvents?.length);

const staffFlow = (role, load) => ({
  id: `${role}-staff-steps`, role, lines: { 'PRIV-05': 'part' },
  title: `An order that ARU staff worked on shows the ${role} no staff id`,
  async run(ctx) {
    const orders = staffMade(await load(ctx));
    if (!orders.length) return ctx.blocked('No order here has both a step by ARU staff and a production step.');
    for (const item of orders) {
      const ids = filledKeys(item.order, STAFF_ID_KEYS);
      ctx.check(`${nameOf(item)}: staff steps are there, staff ids are not`, ids.length === 0, ids.slice(0, 4));
    }
  },
});

const SETTLED = /^(PAID|PAID_REVIEW|FAILED|CANCELLED|EXPIRED|REFUNDED|VOID)$/;
/** Plan payments that were started and neither paid nor closed. */
export const unfinishedPlanPayments = (invoices) => (invoices ?? []).filter((invoice) => Number(invoice.amountNgn) > 0 && !SETTLED.test(invoice.status));

/** What is wrong with how a public brand answer states its store, if anything. */
export function storeTruth({ verificationStatus, isStoreOpen, storeAvailability }) {
  if (!storeAvailability) return 'the answer has no storeAvailability';
  const right = !isStoreOpen ? 'CLOSED' : verificationStatus === 'APPROVED' ? 'OPEN' : 'LIMITED';
  return storeAvailability === right ? null : `says ${storeAvailability}, should be ${right}`;
}

export default [
  {
    id: 'shopper-offline-stays-owners', role: 'shopper', lines: { 'AUTH-03': 'full' },
    title: 'Likes and comments another account saved offline are never sent',
    async run(ctx) {
      const { visit, state } = await ctx.session('shopper');
      const mine = identityOf(state.token);
      if (!mine) return ctx.blocked('The sign-in does not name its session, so ownership could not be judged.');
      const sentFor = async (ownerId) => {
        const before = state.blocked.length;
        await visit('/runway', async (view) => {
          await view.page.evaluate(() => window.dispatchEvent(new Event('online')));
          await wait(2500);
        }, { plant: savedOffline(ownerId) });
        const paths = state.blocked.slice(before).map((item) => item.path);
        return { like: paths.some((path) => path.includes(LIKED)), comment: paths.some((path) => path.includes(COMMENTED)) };
      };
      const [, ...session] = mine.split(':');
      // First our own entries: the page must try to send them, or the check proves nothing.
      const own = await sentFor(mine);
      if (!own.like || !own.comment) return ctx.blocked(`The page did not try to send this account's own saved ${own.like ? 'comment' : 'like'}, so nothing was proven.`);
      const other = await sentFor(['00000000-0000-4000-8000-00000000a0ff', ...session].join(':'));
      ctx.check('Another account\'s saved like is not sent', !other.like);
      ctx.check('Another account\'s saved comment is not sent', !other.comment);
    },
  },
  staffFlow('shopper', buyerOrders),
  staffFlow('brand', brandOrders),
  {
    id: 'brand-late-order-words', role: 'brand', lines: { 'ORDER-06': 'part' },
    title: 'A late order says since when, shown on a real order with a pretend date',
    async run(ctx) {
      const { get, visit, state } = await ctx.session('brand');
      const item = (await brandOrders(ctx)).find((row) => row.kind === 'custom');
      if (!item) return ctx.blocked('This brand has no custom orders.');
      const path = `/brands/${brandIdOf(state.profile)}/custom-orders/${item.order.id}`;
      const { body } = await get(path);
      const shown = (days) => {
        const answer = structuredClone(body);
        Object.assign(unwrap(answer), { status: 'IN_PRODUCTION', promisedProductionAt: new Date(Date.now() + days * 86_400_000).toISOString() });
        return visit(`/studio/custom-orders/${item.order.id}`, (view) => ({ crashed: view.crashed, note: view.text.match(/Overdue since [^\n·]{6,20}/)?.[0] ?? null }), { pretend: { [path]: answer } });
      };
      const late = await shown(-2);
      ctx.check('Two days late: the page says since when', !late.crashed && /^Overdue since (\d{1,2} \w{3,} \d{4}|\w{3,} \d{1,2}, \d{4})/.test(late.note ?? ''), late.crashed ?? late.note);
      const early = await shown(2);
      ctx.check('Two days to go: it does not', !early.crashed && !early.note, early.crashed ?? early.note);
    },
  },
  {
    id: 'guest-store-truth', role: 'guest', lines: { 'BRAND-05': 'full' },
    title: 'A store that is not approved is not called open, in the data or on its page',
    async run(ctx) {
      const { get, visit } = await ctx.session('guest');
      const { owners, profiles } = await publicSample(ctx);
      const ids = [...new Set([...owners, ...profiles.map((profile) => profile?.owner?.id).filter(Boolean)])];
      const brands = [];
      for (const id of ids) { const answer = await get(`/brands/${id}`); if (answer.status === 200) brands.push({ ...unwrap(answer.body), id }); }
      if (!brands.length) return ctx.blocked('No public brand could be read.');
      for (const brand of brands) { const wrong = storeTruth(brand); ctx.check(`${brand.brandFullName ?? brand.id.slice(0, 8)}: the service states its store rightly`, !wrong, wrong); }
      const waiting = brands.filter((brand) => brand.verificationStatus !== 'APPROVED' && brand.isStoreOpen);
      if (!waiting.length) return ctx.blocked('Every open store in the public lists is approved, so the case itself was not seen.');
      await ctx.each(waiting.slice(0, 2), (brand) => visit(`/profile/${brand.id}`, async (view) => {
        const shown = await view.page.evaluate(() => [...document.querySelectorAll('[data-store-status]')].map((badge) => badge.dataset.storeStatus));
        ctx.check(`${brand.brandFullName ?? brand.id.slice(0, 8)}: its page shows a badge, and not Open`, !view.crashed && shown.length > 0 && !shown.includes('OPEN'), view.crashed ?? (shown.join(', ') || 'no badge'));
      }));
    },
  },
  {
    id: 'brand-no-plan-payment-waiting', role: 'brand', lines: { 'BILL-01': 'part' },
    title: 'A refused plan payment leaves nothing waiting to be paid',
    async run(ctx) {
      const { read, state } = await ctx.session('brand');
      const { invoices } = await read(`/brands/${brandIdOf(state.profile)}/subscription`);
      if (!Array.isArray(invoices)) return ctx.blocked('The plan answer lists no payments.');
      const waiting = unfinishedPlanPayments(invoices);
      ctx.check('No plan payment is waiting', waiting.length === 0, waiting.slice(0, 4).map((invoice) => `${invoice.status}, ${String(invoice.createdAt).slice(0, 10)}`));
    },
  },
];
