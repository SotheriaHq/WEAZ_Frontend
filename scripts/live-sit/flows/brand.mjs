import { STAFF_ID_KEYS, contactFaults, filledKeys, grouped, haveHistory, isDispatched, isReadyToShip, readyContactProof, rowsOf } from '../checks.mjs';
import { pastRightEdge } from '../session.mjs';
import { publicSample } from './guest.mjs';

export const brandIdOf = (profile) => profile.activeBrandId ?? profile.storeId;

export async function brandOrders(ctx) {
  return ctx.once('brand-orders', async () => {
    const { read, state } = await ctx.session('brand');
    const brand = brandIdOf(state.profile);
    const details = [];
    for (const kind of ['orders', 'custom-orders']) {
      for (const row of rowsOf(await read(`/brands/${brand}/${kind}?limit=20`)).slice(0, 10)) {
        details.push({ kind: kind === 'orders' ? 'standard' : 'custom', order: await read(`/brands/${brand}/${kind}/${row.id}`) });
      }
    }
    return details;
  });
}
const nameOf = ({ kind, order }) => `${kind} ${String(order.orderNumber ?? order.id).slice(0, 11)}`;
const NOTE = /shown once (you dispatch|the order is ready)|email stays? hidden/i;

export default [
  {
    id: 'brand-contact-mask', role: 'brand', lines: { 'PRIV-04': 'part', 'PRIV-07': 'part' },
    title: 'The shopper\'s phone shows from ready to ship, the email from dispatch',
    async run(ctx) {
      const { visit } = await ctx.session('brand');
      const orders = await brandOrders(ctx);
      if (!orders.length) return ctx.blocked('This brand has no orders.');
      for (const item of orders) {
        const wrong = contactFaults(item.order, item.kind);
        const due = isDispatched(item.order, item.kind) ? 'contact in full' : isReadyToShip(item.order, item.kind) ? 'phone in full, email masked' : 'contact masked';
        ctx.check(`${nameOf(item)} (${item.order.status}): ${due}`, wrong.length === 0, wrong.slice(0, 4));
      }
      const ready = orders.find((item) => isReadyToShip(item.order, item.kind));
      if (ready) await visit(`/studio/custom-orders/${ready.order.id}`, async (view) => ctx.check(`${nameOf(ready)}: phone visible, email masked, server note displayed`, !view.crashed && readyContactProof(ready.order, view.text), view.crashed ? 'page did not load' : undefined));
      else ctx.note('No custom order here is ready to ship, so that step was not seen.');
      const waiting = orders.find((item) => item.kind === 'custom' && !isDispatched(item.order, item.kind) && !isReadyToShip(item.order, item.kind));
      if (waiting) await visit(`/studio/custom-orders/${waiting.order.id}`, async (view) => ctx.check(`${nameOf(waiting)}: the page explains the mask`, NOTE.test(view.text)));
      const standard = orders.find((item) => item.kind === 'standard');
      if (standard) {
        const sent = isDispatched(standard.order, 'standard');
        await visit(`/studio?tab=orders&orderId=${standard.order.id}`, async (view) => ctx.check(`${nameOf(standard)}: the customer card ${sent ? 'has no mask' : 'explains the mask'}`, !view.crashed && NOTE.test(view.text) === !sent, view.crashed));
      }
      if (!orders.some((item) => item.kind === 'standard' && !isDispatched(item.order, 'standard'))) ctx.note('No undispatched standard order on this brand, so that case was not seen.');
    },
  },
  {
    id: 'brand-order-staff-ids', role: 'brand', lines: { 'PRIV-05': 'part' },
    title: 'Brand order data carries no staff ids',
    async run(ctx) {
      const orders = await brandOrders(ctx);
      if (!orders.length) return ctx.blocked('This brand has no orders.');
      if (!haveHistory(orders)) ctx.blocked('No order carries any history, so staff ids could not be judged.');
      for (const item of orders) {
        const staff = filledKeys(item.order, STAFF_ID_KEYS);
        ctx.check(`${nameOf(item)}: no staff id`, staff.length === 0, staff.slice(0, 4));
      }
    },
  },
  {
    id: 'brand-order-display', role: 'brand', lines: { 'ORDER-06': 'part' },
    title: 'Custom orders open at the top in plain words, with amounts on one line',
    async run(ctx) {
      const { visit } = await ctx.session('brand');
      const custom = (await brandOrders(ctx)).filter((item) => item.kind === 'custom').slice(0, 3);
      if (!custom.length) return ctx.blocked('This brand has no custom orders.');
      await ctx.each(custom, (item) => visit(`/studio/custom-orders/${item.order.id}`, async (view) => {
        ctx.check(`${nameOf(item)}: opens at the top`, await view.page.evaluate(() => window.scrollY) < 5);
        const raw = view.text.match(/\b[A-Z]{3,}(?:_[A-Z]{2,})+\b/g) ?? [];
        ctx.check(`${nameOf(item)}: no raw system words`, !view.crashed && raw.length === 0, view.crashed ?? [...new Set(raw)].slice(0, 4));
      }));
      await visit('/studio?tab=finance', async (view) => {
        const amounts = await view.page.evaluate(() => [...document.querySelectorAll('body *')].filter((element) => !element.children.length && /^₦[\d,.]+$/.test(element.textContent.trim())).length);
        if (!amounts) return ctx.blocked('Finance showed no amount to measure.');
        const broken = await view.page.evaluate(() => [...document.querySelectorAll('body *')].filter((element) => {
          if (element.children.length || !/^₦[\d,.]+$/.test(element.textContent.trim())) return false;
          const range = document.createRange(); range.selectNodeContents(element);
          return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size > 1;
        }).length);
        ctx.check('Finance amounts stay on one line at phone width', broken === 0, `${broken} amounts wrap`);
      }, { width: 390 });
    },
  },
  {
    id: 'brand-finance-figures', role: 'brand', lines: { 'FIN-02': 'part', 'DISP-04': 'part' },
    title: 'Studio Finance shows the same money as the service, and what a dispute holds',
    async run(ctx) {
      const { read, visit, state } = await ctx.session('brand');
      const overview = await read(`/brands/${brandIdOf(state.profile)}/payouts/overview`);
      await visit('/studio?tab=finance', async (view) => {
        const shows = (amount) => view.text.includes(grouped(amount));
        ctx.check('Available balance matches', !view.crashed && shows(overview.availableBalance), view.crashed, ['FIN-02']);
        ctx.check('Available is not below zero', Number(overview.availableBalance) >= 0, null, ['FIN-02']);
        const held = Number(overview.frozenForDispute ?? 0);
        if (held > 0) ctx.check('The amount held for a dispute is shown', /held while a dispute is open/i.test(view.text) && shows(held), null, ['DISP-04']);
        else ctx.note('Nothing is held for a dispute right now.');
      });
    },
  },
  {
    id: 'brand-stays-in-lane', role: 'brand', lines: { 'PRIV-01': 'part', 'AUTH-02': 'part' },
    title: 'A brand cannot read another brand or admin records',
    async run(ctx) {
      const { get, state } = await ctx.session('brand');
      const mine = brandIdOf(state.profile);
      const other = (await publicSample(ctx)).brandIds.find((id) => id !== mine);
      const paths = ['/admin/users', '/admin/orders', '/admin/finance/overview', '/admin/payouts', '/admin/dispute-queue'];
      if (other) paths.push(...['orders', 'custom-orders', 'payouts/overview', 'payouts/held-funds', 'customers', 'staff'].map((end) => `/brands/${other}/${end}`));
      else ctx.note('No second brand was listed, so only admin records were tried.');
      for (const path of paths) {
        const { status } = await get(path, { expectDenied: true });
        ctx.check(`GET ${other ? path.replace(other, ':other') : path} is refused`, status === 403 || status === 404, `answered ${status}`);
      }
    },
  },
  {
    id: 'brand-store-settings', role: 'brand', lines: { 'BRAND-03': 'full' },
    title: 'Store settings hold no made-up figure and no dead link',
    async run(ctx) {
      const { visit } = await ctx.session('brand');
      const links = await visit('/settings?tab=store-general', async (view) => {
        ctx.check('Store settings open', !view.crashed && /store/i.test(view.text), view.crashed);
        ctx.check('No made-up performance figure', !/(average|avg\.?) response time|\b\d{1,3}% (response|performance)/i.test(view.text));
        const found = await view.page.evaluate(() => [...document.querySelectorAll('main a, section a')].map((link) => ({ href: link.getAttribute('href'), url: link.href })));
        ctx.check('No link without a destination', found.every((link) => link.href && link.href !== '#'), found.filter((link) => !link.href || link.href === '#').length);
        return [...new Set(found.map((link) => link.url).filter((url) => url.startsWith('https://weaz.me/')).map((url) => url.slice('https://weaz.me'.length)))].slice(0, 12);
      });
      await ctx.each(links ?? [], (path) => visit(path, async (view) => ctx.check(`link ${path} opens a page`, !view.crashed && !/page not found|profile not found|not found\b/i.test(view.text.slice(0, 1500)), view.crashed ?? view.path)));
    },
  },
  {
    id: 'brand-store-open-truth', role: 'brand', lines: { 'BRAND-05': 'full' },
    title: 'An unapproved store is not reported as open',
    async run(ctx) {
      const { read, state } = await ctx.session('brand');
      if (/^(APPROVED|VERIFIED)$/.test(state.profile.verificationStatus ?? '')) return ctx.blocked('This brand is approved. The check needs a test brand that is not.');
      const status = await read('/store/status');
      ctx.check('The service does not say open', status.isStoreOpen !== true, `verification ${state.profile.verificationStatus ?? 'none'}`);
    },
  },
  {
    id: 'brand-studio-layout', role: 'brand', lines: { 'UI-02': 'part', 'UI-09': 'part' },
    title: 'Studio sections open and fit three widths',
    async run(ctx) {
      const { visit } = await ctx.session('brand');
      const views = ['overview', 'store', 'orders', 'messages', 'reviews', 'customers', 'analytics', 'finance'].flatMap((tab) => [390, 760, 1280].map((width) => ({ tab, width })));
      await ctx.each(views, ({ tab, width }) => visit(`/studio?tab=${tab}`, async (view) => {
        const wide = await view.page.evaluate(pastRightEdge);
        ctx.check(`Studio ${tab} fits ${width}px`, !view.crashed && wide.length === 0, view.crashed ?? wide, ['UI-02']);
        if (width === 1280) {
          ctx.check(`Studio ${tab} loads without a server error`, view.failures.length === 0, view.failures.slice(0, 3), ['UI-02']);
          ctx.check(`Studio ${tab} is titled`, view.title.startsWith('Studio |'), view.title, ['UI-09']);
        }
      }, { width }));
    },
  },
];
