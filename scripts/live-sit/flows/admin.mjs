import { contactFields, rowsOf } from '../checks.mjs';
import { pastRightEdge } from '../session.mjs';
import { brandOrders } from './brand.mjs';
import { buyerOrders } from './shopper.mjs';

const PAGES = ['/admin', '/admin/needs-attention', '/admin/custom-orders', '/admin/users', '/admin/content', '/admin/taxonomy', '/admin/tags', '/admin/orders', '/admin/finance', '/admin/finance/settlement-policies', '/admin/payouts', '/admin/disputes', '/admin/messaging', '/admin/moderation', '/admin/reviews', '/admin/audit', '/admin/monitoring', '/admin/market-governance'];

/** What shopper, brand and admin must agree on for one order. */
function sharedFacts(order) {
  const time = (value) => (value ? new Date(value).getTime() : null);
  const [dispute] = [...(order.disputes ?? [])].sort((a, b) => String(b.openedAt ?? '').localeCompare(String(a.openedAt ?? '')));
  return { status: order.status, 'delivered date': time(order.deliveredAt), 'production date': time(order.promisedProductionAt), 'delivery date': time(order.promisedDeliveryAt), 'dispute status': dispute?.status, 'brand reply deadline': dispute ? time(dispute.brandRespondByAt) : undefined };
}

export default [
  {
    id: 'everyone-agrees', role: 'admin', lines: { 'ORDER-01': 'part', 'ORDER-02': 'part', 'DISP-01': 'part' },
    title: 'Shopper, brand and admin see the same order',
    async run(ctx) {
      const { read } = await ctx.session('admin');
      const views = [['shopper', await buyerOrders(ctx)], ['brand', await brandOrders(ctx)]];
      const ids = views[0][1].map((item) => item.order.id).filter((id) => views[1][1].some((item) => item.order.id === id));
      if (!ids.length) return ctx.blocked('The signed-in shopper and brand share no order.');
      for (const id of ids) {
        const { kind, order } = views[0][1].find((item) => item.order.id === id);
        const official = sharedFacts(await read(`/admin/${kind === 'custom' ? 'custom-orders' : 'orders'}/${id}`));
        for (const [who, list] of views) {
          const seen = sharedFacts(list.find((item) => item.order.id === id).order);
          const differs = Object.keys(official).filter((key) => official[key] !== undefined && seen[key] !== undefined && official[key] !== seen[key]);
          ctx.check(`${kind} ${String(order.orderNumber ?? id).slice(0, 11)}: ${who} and admin agree`, differs.length === 0, differs, kind === 'custom' ? ['ORDER-02', 'DISP-01'] : ['ORDER-01']);
        }
      }
    },
  },
  {
    id: 'admin-pages', role: 'admin', lines: { 'OP-01': 'part', 'UI-02': 'part', 'UI-09': 'part' },
    title: 'Every admin page opens, loads its data and fits',
    async run(ctx) {
      const { visit } = await ctx.session('admin');
      await ctx.each(PAGES, (path) => visit(path, async (view) => {
        ctx.check(`${path} opens`, !view.crashed && view.path.startsWith('/admin'), view.crashed ?? `ended on ${view.path}`, ['OP-01']);
        ctx.check(`${path} loads without a server error`, view.failures.length === 0, view.failures.slice(0, 3), ['OP-01']);
        ctx.check(`${path} fits 1280px`, (await view.page.evaluate(pastRightEdge)).length === 0, null, ['UI-02']);
        if (path === '/admin') ctx.check('/admin is titled', view.title.startsWith('Admin |'), view.title, ['UI-09']);
      }));
    },
  },
  {
    id: 'admin-frozen-funds', role: 'admin', lines: { 'DISP-04': 'part' },
    title: 'A disputed order shows what is frozen and offers a release that needs a reason',
    async run(ctx) {
      const { read, visit } = await ctx.session('admin');
      let target = null;
      for (const row of rowsOf(await read('/admin/custom-orders?limit=50&status=DISPUTED')).slice(0, 15)) {
        const order = await read(`/admin/custom-orders/${row.id}`);
        if (Number(order.disputeFunds?.frozenForDispute ?? 0) > 0 && !order.disputeFunds.activeRelease) { target = order; break; }
      }
      if (!target) return ctx.blocked('No disputed order has frozen money right now.');
      await visit(`/admin/custom-orders/${target.id}`, async ({ page }) => {
        const panel = page.getByTestId('dispute-frozen-funds');
        ctx.check('The frozen amount is shown', await panel.filter({ hasText: /frozen while dispute is open/i }).count() === 1);
        const release = panel.getByRole('button', { name: 'Release frozen funds' });
        ctx.check('A release button is offered', await release.count() === 1);
        // Looked at, never pressed: releasing money is for a person.
        ctx.check('It stays off until a reason is given', await release.isDisabled().catch(() => false));
      });
    },
  },
  {
    id: 'admin-risk-card', role: 'admin', lines: { 'FIN-04': 'full' },
    title: 'The highest-risk brands card shows open disputes',
    async run(ctx) {
      const { read, visit } = await ctx.session('admin');
      const risk = (await read('/admin/custom-orders/risk-dashboard')).brandRisk ?? [];
      if (!risk.length) return ctx.blocked('No brand is on the risk list.');
      await visit('/admin/custom-orders', async (view) => {
        const text = view.text.replace(/\s+/g, ' ');
        for (const entry of risk.slice(0, 5)) {
          ctx.check(`${entry.brandName ?? 'Brand'}: ${entry.currentOpenDisputes} open`, text.includes(`Open disputes ${entry.currentOpenDisputes} •`) && text.includes(entry.brandName ?? entry.brandId));
        }
      });
    },
  },
  {
    id: 'admin-full-contact', role: 'admin', lines: { 'PRIV-04': 'part' },
    title: 'Admin still sees the shopper contact in full',
    async run(ctx) {
      const { read } = await ctx.session('admin');
      let seen = 0;
      for (const [name, list] of [['standard', '/admin/orders'], ['custom', '/admin/custom-orders']]) {
        for (const row of rowsOf(await read(`${list}?limit=10`)).slice(0, 5)) {
          const { masked, open } = contactFields(await read(`${list}/${row.id}`));
          if (!masked.length && !open.length) continue;
          seen += 1;
          ctx.check(`${name} ${String(row.orderNumber ?? row.id).slice(0, 11)}: not masked`, masked.length === 0, masked.slice(0, 3));
        }
      }
      if (!seen) ctx.blocked('No admin order carries contact details.');
    },
  },
];
