import { STAFF_ID_KEYS, emailsIn, filledKeys, haveHistory, nairaCodes, pathsWithEmail, rowsOf } from '../checks.mjs';
import { pastRightEdge } from '../session.mjs';
import { publicSample } from './guest.mjs';

const ENDED = { DISPUTED: /issue under review/i, DELIVERY_ISSUE_REPORTED: /issue under review/i, COMPLETED: /completed/i, CLOSED: /closed/i, REFUND_IN_PROGRESS: /refund in progress/i };

export async function buyerOrders(ctx) {
  return ctx.once('buyer-orders', async () => {
    const { read } = await ctx.session('shopper');
    const standard = rowsOf(await read('/store/orders?limit=10'));
    const custom = rowsOf(await read('/custom-orders?limit=20'));
    const details = [];
    for (const row of standard.slice(0, 5)) details.push({ kind: 'standard', order: await read(`/store/orders/${row.id}`) });
    for (const row of custom.slice(0, 10)) details.push({ kind: 'custom', order: await read(`/custom-orders/${row.id}`) });
    return details;
  });
}

const pageOf = ({ kind, order }) => (kind === 'custom' ? `/profile?tab=orders&kind=custom&orderId=${order.id}` : `/orders/${order.id}`);

const TITLES = [
  ['/profile', 'Profile'], ['/profile?tab=orders', 'Orders'], ['/bag', 'Bag'], ['/bag/payment-history', 'Payment History'],
  ['/notifications', 'Notifications'], ['/messages', 'Messages'], ['/account/reviews', 'My Reviews'], ['/settings', 'Settings'],
  ['/settings?tab=account-security', 'Account Security'],
];

export default [
  {
    id: 'shopper-titles', role: 'shopper', lines: { 'UI-09': 'part' },
    title: 'Every signed-in shopper page has its own title',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      await ctx.each(TITLES, ([path, name]) => visit(path, async (view) => {
        ctx.check(`${path} is titled "${name}"`, view.title.startsWith(`${name} |`), `${view.title} (on ${view.path})`);
      }));
    },
  },
  {
    id: 'shopper-profile-layout', role: 'shopper', lines: { 'UI-07': 'full', 'UI-08': 'part', 'UI-02': 'part' },
    title: 'Profile fits every width and shows ₦',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const views = ['/profile', '/profile?tab=orders'].flatMap((path) => [390, 760, 1280].map((width) => ({ path, width })));
      await ctx.each(views, ({ path, width }) => visit(path, async (view) => {
        const wide = await view.page.evaluate(pastRightEdge);
        ctx.check(`${path} fits ${width}px`, !view.crashed && wide.length === 0, view.crashed ?? wide, ['UI-07', 'UI-02']);
        if (width === 1280) ctx.check(`${path} shows ₦, not NGN`, nairaCodes(view.text).length === 0, nairaCodes(view.text).slice(0, 3), ['UI-08']);
      }, { width }));
    },
  },
  {
    id: 'shopper-order-privacy', role: 'shopper', lines: { 'PRIV-02': 'full', 'PRIV-05': 'part', 'UI-08': 'part' },
    title: 'Order pages hide the brand email and staff ids',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const orders = await buyerOrders(ctx);
      if (!orders.length) return ctx.blocked('This shopper has no orders.');
      if (!haveHistory(orders)) ctx.blocked('No order carries any history, so staff ids could not be judged.');
      for (const { kind, order } of orders) {
        const label = `${kind} order ${String(order.orderNumber ?? order.id).slice(0, 11)}`;
        const brandMail = [...new Set([...filledKeys(order, /email/i), ...pathsWithEmail(order)])].filter((path) => /brand|source|seller|store/i.test(path));
        ctx.check(`${label}: no brand email in the data`, brandMail.length === 0, brandMail, ['PRIV-02']);
        const staff = filledKeys(order, STAFF_ID_KEYS);
        ctx.check(`${label}: no staff id in the data`, staff.length === 0, staff.slice(0, 4), ['PRIV-05']);
      }
      const own = (await ctx.session('shopper')).state.profile.email?.toLowerCase();
      await ctx.each([...orders.filter((item) => item.kind === 'standard').slice(0, 2), ...orders.filter((item) => item.kind === 'custom').slice(0, 2)], (item) => visit(pageOf(item), async (view) => {
        const others = emailsIn(view.text).filter((mail) => mail.toLowerCase() !== own);
        ctx.check(`${item.kind} order page shows no brand email`, !view.crashed && others.length === 0, view.crashed ?? `${others.length} other address on the page`, ['PRIV-02']);
        ctx.check(`${item.kind} order page shows ₦, not NGN`, nairaCodes(view.text).length === 0, nairaCodes(view.text).slice(0, 3), ['UI-08']);
      }));
    },
  },
  {
    id: 'shopper-order-reviews', role: 'shopper', lines: { 'ORDER-03': 'full' },
    title: 'An order never says reviews are off while asking for one',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const delivered = (await buyerOrders(ctx)).filter((item) => item.kind === 'standard' && item.order.status === 'DELIVERED');
      if (!delivered.length) return ctx.blocked('No delivered standard order on this account.');
      await ctx.each(delivered.slice(0, 3), (item) => visit(pageOf(item), async (view) => {
        const off = /reviews are temporarily unavailable/i.test(view.text);
        const asks = await view.page.getByRole('button', { name: /(write|leave|add).*review|rate /i }).count();
        ctx.check(`order ${item.order.id.slice(0, 8)}: no contradiction`, !view.crashed && view.path === `/orders/${item.order.id}` && !(off && asks > 0), view.crashed ?? `${asks} review buttons beside "temporarily unavailable"`);
      }));
    },
  },
  {
    id: 'shopper-ended-orders', role: 'shopper', lines: { 'ORDER-04': 'full' },
    title: 'Ended and disputed custom orders show no live production clock',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const ended = (await buyerOrders(ctx)).filter((item) => item.kind === 'custom' && ENDED[item.order.status]);
      if (!ended.length) return ctx.blocked('No completed, disputed or refunding custom order on this account.');
      await ctx.each(ended.slice(0, 5), (item) => visit(pageOf(item), async (view) => {
        const code = item.order.orderNumber ?? item.order.id.slice(0, 8);
        ctx.check(`${code}: says how it ended`, !view.crashed && ENDED[item.order.status].test(view.text), view.crashed ?? item.order.status);
        if (/DISPUTED|DELIVERY_ISSUE/.test(item.order.status)) ctx.check(`${code}: not labelled Active`, !/🧵\s*Active\b/.test(view.text));
        ctx.check(`${code}: no running countdown`, !/\b\d+\s*(d|days?|h|hrs?|hours?)\b[^.\n]{0,20}\b(left|remaining|to go)\b(?! to answer)/i.test(view.text));
      }));
    },
  },
  {
    id: 'shopper-settlement-panel', role: 'shopper', lines: { 'DISP-05': 'part' },
    title: 'A proposed settlement reaches the shopper',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      const waiting = (await buyerOrders(ctx)).find((item) => (item.order.disputes ?? []).some((dispute) => dispute.status === 'AWAITING_PARTY_CONSENT' && dispute.proposal && !dispute.buyerConsentAt && !dispute.buyerDeclinedAt));
      if (!waiting) return ctx.blocked('No dispute is waiting for this shopper. An admin has to propose a settlement on a test dispute first.');
      await visit(pageOf(waiting), async (view) => {
        ctx.check('The proposal is on the page', /a way to settle this/i.test(view.text));
        ctx.check('Yes and No are both offered', await view.page.getByRole('button', { name: /yes, that works/i }).count() === 1 && await view.page.getByRole('button', { name: /keep looking at it/i }).count() === 1);
      });
    },
  },
  {
    id: 'shopper-stays-out', role: 'shopper', lines: { 'PRIV-01': 'part', 'AUTH-02': 'part' },
    title: 'A shopper cannot read admin or brand records',
    async run(ctx) {
      const { get } = await ctx.session('shopper');
      const paths = ['/admin/users', '/admin/orders', '/admin/custom-orders', '/admin/dispute-queue', '/admin/finance/overview', '/admin/payouts', '/admin/audit-logs', '/admin/system-config'];
      const [brand] = (await publicSample(ctx)).brandIds;
      if (brand) paths.push(`/brands/${brand}/orders`, `/brands/${brand}/custom-orders`, `/brands/${brand}/payouts/overview`, `/brands/${brand}/customers`);
      for (const path of paths) {
        const { status } = await get(path, { expectDenied: true });
        ctx.check(`GET ${brand ? path.replace(brand, ':brand') : path} is refused`, status === 403 || status === 404, `answered ${status}`);
      }
    },
  },
  {
    id: 'shopper-survives-outage', role: 'shopper', last: true, lines: { 'AUTH-12': 'full' },
    title: 'A service error at page load does not sign anyone out',
    async run(ctx) {
      const { visit, state } = await ctx.session('shopper');
      const before = state.blocked.length;
      await visit('/notifications', async (view) => {
        ctx.check('The page keeps the account while the service fails', !view.path.startsWith('/login'), `ended on ${view.path}`);
      }, { breakReads: /^\/auth\/(refresh|profile)$/, mayEndAtSignIn: true });
      state.renewals.forget(); // The next page must renew for real.
      ctx.check('No sign-out was sent', !state.blocked.slice(before).some((item) => /logout/.test(item.path)));
      await visit('/notifications', async (view) => ctx.check('The next page load is still signed in', !view.path.startsWith('/login') && !view.crashed, view.crashed ?? view.path), { mayEndAtSignIn: true });
    },
  },
  {
    id: 'shopper-dialogs', role: 'shopper', lines: { 'UI-04': 'part' },
    title: 'Profile dialogs close with Escape and hand focus back',
    async run(ctx) {
      const { visit } = await ctx.session('shopper');
      await visit('/profile', async ({ page }) => {
        const dialogs = page.getByRole('dialog').filter({ visible: true });
        if (await dialogs.count()) return ctx.blocked('A notice already covers the profile. Close it by hand once, then run again.');
        let opened = 0;
        for (const name of [/qr/i, /^share/i, /fits|fittings/i, /edit profile|quick edit/i]) {
          const trigger = page.getByRole('button', { name }).first();
          if (!await trigger.isVisible().catch(() => false)) continue;
          await trigger.click({ timeout: 5000 }).catch(() => {});
          const dialog = dialogs.first();
          if (!await dialog.waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)) continue;
          opened += 1;
          const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]')));
          await page.keyboard.press('Escape');
          const closed = await dialog.waitFor({ state: 'hidden', timeout: 4000 }).then(() => true, () => false);
          const back = await trigger.evaluate((element) => document.activeElement === element).catch(() => false);
          ctx.check(`dialog ${name.source}: focus goes in, Escape closes, focus comes back`, inside && closed && back, { inside, closed, back });
          if (!closed) break;
        }
        if (!opened) ctx.blocked('None of the known profile dialogs could be opened.');
      });
    },
  },
];

