// Look-only checks for the items in the live demo table that had none, so that a demo
// can be replayed up to its last step after a fix. They read, open, close and filter.
// Where SIT has no such case, the page gets a pretend answer inside this browser only.
import { rowsOf, unwrap } from '../checks.mjs';
import { pastRightEdge } from '../session.mjs';
import { brandIdOf } from './brand.mjs';
import { buyerOrders } from './shopper.mjs';
import { DESKTOP, SIZED_PIECE, STORE, appears, goes, seen } from './replays.mjs';

/** The checklist line with the Bag It pulse, the seal, Message Brand and the guide has no code of its own. */
export const GUIDE_LINE = 'RUNWAY-GUIDE';
const HOUR = 3_600_000;

/** Rows of the dispute list whose overdue mark does not follow from their own dates. */
export function wrongDeadlines(rows, now = Date.now()) {
  const wrong = [];
  for (const row of rows) {
    const closed = /^(RESOLVED|CLOSED)$/.test(row.status);
    const claimed = Boolean(row.claimedByAdminId);
    const due = claimed ? row.decisionDueAt : row.claimDueAt;
    const said = claimed ? row.decisionOverdue === true : row.claimOverdue === true;
    const late = !closed && Boolean(due) && new Date(due).getTime() < now;
    if (claimed && !closed && !due) wrong.push(`${row.id.slice(0, 8)}: claimed, no decision date`);
    // A minute either way is the time between the answer and this check.
    else if (said !== late && Math.abs(new Date(due ?? 0).getTime() - now) > 60_000) wrong.push(`${row.id.slice(0, 8)}: ${late ? 'late but not marked' : 'marked late too early'}`);
  }
  return wrong;
}

/** Money on the page: current prices are bold system purple, old prices are neither purple nor bold purple. */
export function moneyLooks() {
  const canvas = document.createElement('canvas'); canvas.width = 1; canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const purple = (colour) => {
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((part) => part / 255);
    const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (top - low < 0.2) return false;
    const hue = (60 * (top === r ? (g - b) / (top - low) : top === g ? 2 + (b - r) / (top - low) : 4 + (r - g) / (top - low)) + 360) % 360;
    return hue > 245 && hue < 310;
  };
  const found = { current: 0, old: 0, wrong: [] };
  for (const item of document.querySelectorAll('main *')) {
    const words = item.innerText?.trim() ?? '';
    if (!item.offsetParent || !/^₦\s?[\d,.]+(\s*[–-]\s*₦\s?[\d,.]+)?$/.test(words)) continue;
    if ([...item.children].some((child) => child.innerText?.trim() === words)) continue;
    // Price bands and other choices are controls, not prices.
    if (item.closest('label, option, [role=option], [role=menuitem], [role=radio], [aria-pressed], input, select')) continue;
    const style = getComputedStyle(item);
    let struck = false;
    for (let node = item; node && node.tagName !== 'MAIN'; node = node.parentElement) if (node.tagName === 'DEL' || node.tagName === 'S' || getComputedStyle(node).textDecorationLine.includes('line-through')) struck = true;
    if (struck) { found.old += 1; if (purple(style.color)) found.wrong.push(`${words} is an old price in purple`); continue; }
    found.current += 1;
    if (!purple(style.color)) found.wrong.push(`${words} is not purple (${style.color})`);
    else if (Number(style.fontWeight) < 600) found.wrong.push(`${words} is not bold (${style.fontWeight})`);
  }
  found.wrong = [...new Set(found.wrong)];
  return found;
}

/** The edge of a field, to compare before and after it is chosen. */
const edgeOf = (field) => field.evaluate((item) => { const style = getComputedStyle(item); return { edge: [style.borderColor, style.borderWidth, style.boxShadow, style.outlineStyle === 'none' ? 'none' : `${style.outlineWidth} ${style.outlineColor}`].join(' | '), round: parseFloat(style.borderTopLeftRadius) || 0 }; });
const activeDesign = (page) => page.locator('[data-active-design]').first().getAttribute('data-active-design', { timeout: 8000 }).catch(() => null);
const press = (page, name) => seen(page.getByRole('button', { name, exact: true })).click({ timeout: 6000 });

export default [
  {
    id: 'shopper-notification-choices', role: 'shopper', lines: { 'UI-03': 'part' },
    title: 'Notification switches show what the service has saved, also after a reload',
    async run(ctx) {
      const { read, visit } = await ctx.session('shopper');
      const saved = await read('/notifications/settings');
      const names = [['Order placed', saved.orders?.placed], ['Order updates', saved.orders?.statusChanges]].filter(([, value]) => typeof value === 'boolean');
      if (!names.length) return ctx.blocked('The service gave no order choices.');
      for (const round of ['opened', 'reloaded']) {
        await visit('/settings?tab=notifications&notificationSection=commerce', async ({ page }) => {
          if (round === 'reloaded') await page.reload({ waitUntil: 'domcontentloaded' });
          for (const [name, value] of names) {
            const choice = seen(page.getByRole('switch', { name, exact: true }));
            if (!await appears(choice)) { ctx.blocked(`No "${name}" switch.`); continue; }
            ctx.check(`${round}: "${name}" is ${value ? 'on' : 'off'}`, await choice.getAttribute('aria-checked') === String(value));
          }
        }, DESKTOP);
      }
    },
  },
  {
    id: 'brand-payout-screens', role: 'brand', lines: { 'FIN-03': 'part' },
    title: 'The payout amount and review screens, on a pretend ready account, up to the step that asks for money',
    async run(ctx) {
      const { get, visit, state } = await ctx.session('brand');
      if (!brandIdOf(state.profile)) return ctx.blocked('This sign-in has no brand.');
      const { body, status } = await get('/store/wallet');
      if (status !== 200) return ctx.blocked(`The wallet answered ${status}.`);
      const answer = structuredClone(body); const wallet = unwrap(answer);
      wallet.currency = 'NGN';
      wallet.summary = { ...wallet.summary, availableForPayout: 60_000 };
      wallet.paymentAccount = { ...wallet.paymentAccount, status: 'ACTIVE', transferRecipientCode: 'live-check', transferRecipientActive: true, bankName: 'Pretend Bank', maskedAccountNumber: '•••• 0000' };
      await visit('/studio?tab=finance', async ({ page }) => {
        const start = seen(page.getByRole('button', { name: /^request payout/i }));
        if (!await appears(start)) return ctx.blocked('Finance shows no Request payout button.');
        if (await start.isDisabled()) return ctx.blocked('Request payout is off, because less than ₦5,000 is available.');
        await start.click();
        const box = page.getByRole('dialog').filter({ hasText: 'Request payout' }).last();
        const amount = box.getByRole('textbox', { name: 'Payout amount' });
        if (!await appears(amount)) return ctx.check('The amount screen opens', false, (await box.innerText().catch(() => 'no box')).slice(0, 90));
        const review = box.getByRole('button', { name: 'Review payout' });
        ctx.check('It says what is available', /₦60,000\.00/.test(await box.innerText()));
        ctx.check('Review is off with no amount', await review.isDisabled());
        for (const [typed, says] of [['4999', /minimum payout is ₦5,000/i], ['60001', /up to ₦60,000/i]]) {
          await amount.fill(typed);
          ctx.check(`₦${typed} is refused in words`, says.test(await box.getByRole('alert').innerText({ timeout: 3000 }).catch(() => '')) && await review.isDisabled());
        }
        await amount.fill('5000'); await review.click();
        const shown = async (label) => (await box.locator('dl > div').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').innerText({ timeout: 3000 }).catch(() => '')).trim();
        ctx.check('Review shows the amount, the fee and what arrives', await shown('Amount') === '₦5,000.00' && await shown('Fee') === '₦0.00' && await shown('You receive') === '₦5,000.00');
        ctx.check('Review names the bank account', /Pretend Bank • •••• 0000/.test(await shown('To')));
        await box.getByRole('button', { name: 'Change amount' }).click();
        ctx.check('Change amount keeps the amount', await amount.inputValue() === '5000');
        // Stops here. The next button asks ARU for a real payout, and the guard refuses that request as well.
        await box.getByRole('button', { name: 'Cancel' }).click();
        ctx.check('Cancel closes it', await goes(amount));
      }, { ...DESKTOP, pretend: { '/store/wallet': answer } });
    },
  },
  {
    id: 'shopper-cancel-window', role: 'shopper', lines: { 'ORDER-01': 'part', 'DISP-01': 'part' },
    title: 'Cancel order shows only inside the brand\'s own window, on a real order with a pretend time',
    async run(ctx) {
      const { get, visit } = await ctx.session('shopper');
      const orders = (await buyerOrders(ctx)).filter((item) => item.kind === 'standard').map((item) => item.order);
      if (!orders.length) return ctx.blocked('This shopper has no standard order.');
      const open = orders.filter((order) => order.cancellableUntil);
      ctx.check('No order offers a cancel after its time, or after it was sent', open.every((order) => new Date(order.cancellableUntil).getTime() > Date.now() - 60_000 && !order.shippedAt && !order.deliveredAt), open.map((order) => order.id.slice(0, 8)));
      const path = `/store/orders/${orders[0].id}`;
      const { body } = await get(path);
      const offered = (until) => {
        const answer = structuredClone(body);
        Object.assign(unwrap(answer), { status: 'PROCESSING', shippedAt: null, deliveredAt: null, cancellableUntil: until });
        // Looked at, never pressed: a cancel is for a person.
        return visit(`/orders/${orders[0].id}`, async ({ page }) => ({ button: await page.getByRole('button', { name: 'Cancel order', exact: true }).filter({ visible: true }).count(), words: await page.getByRole('region', { name: 'Cancel this order' }).innerText({ timeout: 3000 }).catch(() => '') }), { ...DESKTOP, pretend: { [path]: answer } });
      };
      const inside = await offered(new Date(Date.now() + 2 * HOUR).toISOString());
      ctx.check('Two hours to go: the button and the time left are there', inside.button === 1 && /(1 hour \d+ minutes?|2 hours) left/.test(inside.words), inside.words.slice(0, 120) || 'nothing shown');
      const after = await offered(new Date(Date.now() - HOUR).toISOString());
      ctx.check('An hour too late: no button', after.button === 0);
    },
  },
  {
    id: 'admin-dispute-deadlines', role: 'admin', lines: { 'DISP-01': 'part', 'OP-01': 'part' },
    title: 'The dispute list marks what is late by its own dates, and its tabs count the same',
    async run(ctx) {
      const { get, read, visit } = await ctx.session('admin');
      const all = await read('/admin/dispute-queue?limit=50');
      const rows = rowsOf(all);
      if (!rows.length) return ctx.blocked('There is no dispute to look at.');
      const wrong = wrongDeadlines(rows);
      ctx.check(`${rows.length} disputes, each late mark follows from its date`, wrong.length === 0, wrong.slice(0, 5));
      const lists = {};
      for (const kind of ['overdue', 'unclaimed']) {
        const answer = await get(`/admin/dispute-queue?limit=50&ownership=${kind}`);
        if (answer.status !== 200) { ctx.check(`The ${kind} list loads`, false, `it answered ${answer.status}`); continue; }
        lists[kind] = rowsOf(unwrap(answer.body));
        if (lists[kind].length < 50 && all.counts) ctx.check(`${kind}: the count is the list`, all.counts[kind] === lists[kind].length, `${all.counts[kind]} counted, ${lists[kind].length} listed`);
      }
      await visit('/admin/disputes', async ({ page }) => {
        const tab = page.getByRole('tab', { name: /overdue/i });
        if (!await appears(tab)) return ctx.check('The list has its tabs', false, 'no Overdue tab');
        ctx.check('The Overdue tab carries its count', !lists.overdue?.length || (await tab.innerText()).includes(String(all.counts?.overdue)));
        await tab.click(); await page.waitForTimeout(2500);
        const shown = await page.locator('table tbody tr').filter({ hasText: /overdue/i }).filter({ visible: true }).count();
        ctx.check('Overdue lists only what is late', lists.overdue !== undefined && shown === lists.overdue.length, `${shown} shown, ${lists.overdue?.length} from the service`);
      }, DESKTOP);
    },
  },
  {
    id: 'admin-phone-pages', role: 'admin', lines: { 'UI-02': 'part' },
    title: 'The admin pages that staff open most fit a phone',
    async run(ctx) {
      const { visit } = await ctx.session('admin');
      await ctx.each(['/admin', '/admin/needs-attention', '/admin/disputes', '/admin/orders', '/admin/custom-orders', '/admin/finance'], (path) => visit(path, async (view) => {
        const past = await view.page.evaluate(pastRightEdge);
        ctx.check(`${path} fits 390px`, !view.crashed && past.length === 0, view.crashed ?? past.slice(0, 3));
      }, { width: 390, height: 844 }));
    },
  },
  {
    id: 'guest-runway-stage', role: 'guest', lines: { 'UI-01': 'part' },
    title: 'Runway moves one look at a time, keeps its place through Gallery view and shows whole pictures',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      await visit('/runway', async ({ page }) => {
        const first = await activeDesign(page);
        if (!first) return ctx.blocked('No design came on the stage.');
        await press(page, 'Next design'); await page.waitForTimeout(1200);
        const second = await activeDesign(page);
        ctx.check('Next shows another look', Boolean(second) && second !== first);
        const squashed = await page.locator('[data-active-design] img').evaluateAll((items) => items.filter((item) => item.offsetParent && item.naturalWidth > 1 && getComputedStyle(item).objectFit === 'fill' && Math.abs(item.clientWidth / item.clientHeight - item.naturalWidth / item.naturalHeight) > 0.03).length);
        ctx.check('No picture is squashed', squashed === 0);
        const gallery = seen(page.getByRole('button', { name: 'Gallery view', exact: true }));
        if (await appears(gallery, 4000)) {
          await gallery.click(); await page.waitForTimeout(1200);
          await press(page, 'Stage view'); await page.waitForTimeout(1500);
          ctx.check('Back from Gallery view, the same look is on the stage', await activeDesign(page) === second);
        } else ctx.check('Gallery view is offered', false);
        await press(page, 'Previous design').catch(() => {}); await page.waitForTimeout(1200);
        ctx.check('Previous goes back to the first look', await activeDesign(page) === first);
      }, DESKTOP);
    },
  },
  {
    id: 'guest-runway-guide', role: 'guest', lines: { [GUIDE_LINE]: 'part' },
    title: 'The Runway guide has three steps, can be skipped and opened again, and Message Brand is there',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      await visit('/runway', async ({ page }) => {
        const help = seen(page.getByRole('button', { name: 'Runway help', exact: true }));
        const guide = page.getByRole('region', { name: 'Runway guide' });
        if (!await appears(help)) return ctx.blocked('Runway shows no help button.');
        if (await guide.isVisible().catch(() => false)) { await guide.getByRole('button', { name: /skip tour|done/i }).click(); await goes(guide); }
        ctx.check('Message Brand is on the stage', await page.getByRole('button', { name: 'Message Brand', exact: true }).filter({ visible: true }).count() > 0);
        await help.click();
        if (!await appears(guide, 4000)) return ctx.check('The guide opens again from the help button', false);
        const steps = [];
        for (let i = 0; i < 3; i += 1) {
          steps.push((await guide.innerText()).match(/([123])\s*\/\s*3/)?.[1] ?? '?');
          if (i < 2) { await guide.getByRole('button', { name: 'Next', exact: true }).click(); await page.waitForTimeout(400); }
        }
        ctx.check('It has steps 1, 2 and 3', steps.join('') === '123', steps.join(', '));
        await guide.getByRole('button', { name: 'Done', exact: true }).click();
        ctx.check('Done closes it', await goes(guide));
        await help.click(); await appears(guide, 4000);
        const skipped = await guide.getByRole('button', { name: 'Skip tour', exact: true }).click({ timeout: 3000 }).then(() => true, () => false);
        ctx.check('Skip tour closes it', skipped && await goes(guide));
      }, DESKTOP);
    },
  },
  {
    id: 'guest-price-colour', role: 'guest', lines: { 'UI-18': 'part' },
    title: 'Current prices are bold system purple and old prices are not',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      let current = 0;
      await ctx.each([['Market', '/market'], ['Store', STORE], ['Product', SIZED_PIECE], ['Runway', '/runway']], ([name, path]) => visit(path, async ({ page }) => {
        const looks = await page.evaluate(moneyLooks);
        if (!looks.current && !looks.old) return ctx.note(`${name} showed no price.`);
        current += looks.current;
        ctx.check(`${name}: ${looks.current} current and ${looks.old} old prices look right`, looks.wrong.length === 0, looks.wrong.slice(0, 4));
      }, DESKTOP));
      if (!current) ctx.blocked('No price was shown on any page.');
    },
  },
  {
    id: 'guest-quiet-fields', role: 'guest', lines: { 'UI-17': 'part' },
    title: 'A chosen field keeps rounded corners and gets no coloured edge',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      await ctx.each([['/login', 'input[type=email], input[name=email]'], ['/signup', 'input:not([type=checkbox]):not([type=radio]):not([type=hidden])'], [STORE, '[data-testid=catalog-store-typeahead] input']], ([path, where]) => visit(path, async ({ page }) => {
        const field = seen(page.locator(where));
        if (!await appears(field, 6000)) return ctx.note(`${path} shows no such field.`);
        const before = await edgeOf(field);
        await field.click(); await page.waitForTimeout(500);
        const after = await edgeOf(field);
        ctx.check(`${path}: the edge stays as it was`, before.edge === after.edge, before.edge === after.edge ? null : `${before.edge} became ${after.edge}`);
        ctx.check(`${path}: the corners are round`, after.round > 0);
      }, DESKTOP));
    },
  },
];
