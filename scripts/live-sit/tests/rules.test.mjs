import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FORBIDDEN_WRITES, assertSitUrl, createPermits, decide } from '../guard.mjs';
import { NAME_PREFIX, UnknownOutcomeError, createLedger, outcomeOf } from '../ledger.mjs';
import { redact } from '../redact.mjs';
import { STAFF_ID_KEYS, contactFaults, contactFields, readyContactProof, filledKeys, isDispatched, locationMismatch, nairaCodes, pathsWithEmail, robotsConflict, rowsOf } from '../checks.mjs';
import { pastQuarters } from '../flows/replays.mjs';
import { datesOutOfOrder, noticeTarget, paymentProblems, releaseProblem, queueProblems, releasedTotal } from '../flows/cycles.mjs';
import { countBoxes, reportWindowOver, sizesInOrder } from '../flows/replays-third.mjs';
import { disputeWording, refundAmounts } from '../flows/replays-fourth.mjs';
import { identityOf, savedOffline, staffMade, storeTruth, unfinishedPlanPayments } from '../flows/gaps.mjs';
import { takeTurn } from '../turn.mjs';
import { codeNames, sizeGaps } from '../flows/replays-later.mjs';
import { followSit, replayNewBuild } from '../new-build.mjs';
import { createAllowance, createPacer, createRenewals, pageGapMs, tokenEnds } from '../session.mjs';
import { FLOWS, lineResults, selectFlows } from '../run.mjs';
import { wrongDeadlines } from '../flows/demos.mjs';

const API = 'https://api.weaz.me';
const act = (method, url, permits, resourceType) => decide({ method, url, resourceType }, permits).action;

test('only the SIT site and its API are reachable', () => {
  for (const url of ['https://weaz.me/market', `${API}/ready`]) assert.equal(act('GET', url), 'allow');
  for (const url of ['https://weaz.me.evil.test/', 'https://evil-weaz.me/', 'http://weaz.me/', 'https://weaz.me:8443/', 'https://user:pw@weaz.me/', 'https://aru.example/', 'https://checkout.paystack.com/x', 'http://localhost:3040/']) {
    assert.equal(act('GET', url), 'block', url);
    assert.throws(() => assertSitUrl(url), url);
  }
});

test('other hosts may only supply pictures and fonts', () => {
  assert.equal(act('GET', 'https://media.example/a.webp', null, 'image'), 'allow');
  for (const type of ['script', 'xhr', 'fetch', 'document', 'stylesheet']) assert.equal(act('GET', 'https://media.example/a', null, type), 'block');
  assert.equal(act('POST', 'https://media.example/a.webp', null, 'image'), 'block');
});

test('money, settings, roles and orders can never be written, even with a permit', () => {
  const paths = ['/payment/verify', '/brands/b/payouts/request', '/admin/finance/escrow-holds/1/release', '/admin/custom-orders/1/refund', '/admin/users/1/role', '/admin/users/1/permissions',
    '/store/policies', '/store/close', '/store/cart', '/orders/1/confirm-delivery', '/custom-orders/1/disputes/2/proposal/respond', '/brands/b/custom-orders/1/status', '/brands/b/subscription/checkout',
    '/auth/logout', '/auth/change-password', '/users/me/profile', '/products/1/permanent', '/products/1/submit', '/products/bulk/delete', '/bag/collections/1/bag-all', '/legal/accept', '/uploads/profile-image'];
  for (const path of paths) {
    assert.equal(act('POST', API + path, { take: () => true }), 'block', path);
    assert.throws(() => createPermits().grant('POST', path), path);
  }
  assert.ok(FORBIDDEN_WRITES.length > 5);
});

test('writes need an exact permit, and a permit works once', () => {
  const permits = createPermits();
  assert.equal(act('PATCH', `${API}/products/a`, permits), 'block');
  permits.grant('PATCH', '/products/a');
  assert.equal(act('PATCH', `${API}/products/b`, permits), 'block');
  assert.equal(act('DELETE', `${API}/products/a`, permits), 'block');
  assert.equal(act('PATCH', `${API}/products/a`, permits), 'allow');
  assert.equal(act('PATCH', `${API}/products/a`, permits), 'block');
});

test('reads that act are refused, background writes are answered locally', () => {
  assert.equal(act('GET', `${API}/auth/verify-email?token=x`), 'block');
  assert.equal(act('GET', `${API}/admin/users/1/data-export`), 'block');
  assert.equal(act('POST', `${API}/market/signals/batch`), 'stub');
  assert.equal(act('POST', `${API}/auth/refresh`), 'allow');
  assert.equal(act('POST', `${API}/orders/messages/summaries`), 'allow');
});

test('the ledger only writes to its own records and never repeats an unknown write', () => {
  const folder = mkdtempSync(join(tmpdir(), 'live-sit-'));
  try {
    const file = join(folder, 'ledger.json');
    const ledger = createLedger(file);
    assert.throws(() => ledger.begin({ method: 'PATCH', path: '/products/real', id: 'real' }), /not made by the runner/);
    assert.throws(() => ledger.begin({ method: 'POST', path: '/products', create: { kind: 'product', name: 'Kaftan' } }), /runner name/);
    assert.throws(() => ledger.adopt('real', 'product', 'Kaftan'), /named by this runner/);
    ledger.adopt('mine', 'product', `${NAME_PREFIX} product 1`);
    assert.throws(() => ledger.begin({ method: 'PATCH', path: '/products/other', id: 'mine' }), /does not address/);
    const n = ledger.begin({ method: 'PATCH', path: '/products/mine', id: 'mine' });
    // A crash here must still block a repeat after a restart.
    const again = createLedger(file);
    assert.throws(() => again.begin({ method: 'PATCH', path: '/products/mine', id: 'mine' }), UnknownOutcomeError);
    again.finish(n, 'unknown', 504);
    assert.throws(() => again.begin({ method: 'PATCH', path: '/products/mine', id: 'mine' }), UnknownOutcomeError);
    again.settle('mine', 'applied');
    assert.ok(again.begin({ method: 'DELETE', path: '/products/mine', id: 'mine' }));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('an unclear answer is never read as success or refusal', () => {
  assert.deepEqual([200, 201, 400, 404, 429].map(outcomeOf), ['applied', 'applied', 'refused', 'refused', 'refused']);
  for (const status of [0, 408, 409, 500, 502, 504]) assert.equal(outcomeOf(status), 'unknown');
});

test('results carry no address, phone, token or full id', () => {
  const text = redact('ada@example.com +234 801 234 5678 Bearer abc.def eyJhbGciOi.eyJzdWIi.sig /x?token=s3cret 123e4567-e89b-12d3-a456-426614174000');
  for (const secret of ['ada@', '801 234', 'abc.def', 'eyJ', 's3cret', '426614174000']) assert.ok(!text.includes(secret), secret);
  assert.equal(redact('₦383,620.00 on CO-35C62839'), '₦383,620.00 on CO-35C62839');
});

test('data checks find what they should and leave clean data alone', () => {
  assert.deepEqual(filledKeys({ a: [{ actorId: 'x' }, { actorId: null }] }, STAFF_ID_KEYS), ['a[0].actorId']);
  assert.deepEqual(pathsWithEmail({ note: 'write to a@b.co', ok: 'no' }), ['note']);
  assert.deepEqual(contactFields({ contactInfo: { email: 'd•••@gmail.com', phone: '•••• 0000' }, brand: { contactEmail: 'x@y.z' } }), { masked: ['contactInfo.email', 'contactInfo.phone'], open: [] });
  assert.deepEqual(contactFields({ contactInfo: { email: 'dami@gmail.com' } }).open, ['contactInfo.email']);
  assert.equal(isDispatched({ status: 'DISPUTED', lane: 'IN_DELIVERY' }, 'custom'), true);
  assert.equal(isDispatched({ status: 'PROCESSING' }, 'standard'), false);
  assert.equal(robotsConflict('User-agent: *\nAllow: /\n\nUser-agent: *\nDisallow: /'), true);
  assert.equal(robotsConflict('User-agent: GPTBot\nAllow: /\n\nUser-agent: *\nDisallow: /'), false);
  assert.equal(locationMismatch({ country: 'American Samoa', state: 'Lagos State' }), true);
  assert.equal(locationMismatch({ country: 'Nigeria', state: 'Lagos State' }), false);
  assert.deepEqual(nairaCodes('Total NGN 5,000 and ₦2,000'), ['NGN 5,000']);
  assert.equal(rowsOf({ statusCode: 200, data: { items: [{ id: 1 }] } }).length, 1);
});

test('a line passes only when everything that covers it ran and passed', () => {
  const flow = (id, state, oks, reach = 'full') => ({ id, state, reason: 'why', lines: { X: reach }, checks: oks.map((ok, i) => ({ name: `c${i}`, ok })) });
  const result = (...flows) => lineResults(flows)[0].result;
  assert.equal(result(flow('a', 'DONE', [true])), 'PASS');
  assert.equal(result(flow('a', 'DONE', [true], 'part')), 'PASS (part)');
  assert.equal(result(flow('a', 'DONE', [true]), flow('b', 'BLOCKED', [])), 'BLOCKED');
  assert.equal(result(flow('a', 'DONE', [true]), flow('b', 'ERROR', [false])), 'FAIL');
  assert.equal(result(flow('a', 'BLOCKED', [])), 'BLOCKED');
});

test('writing flows stay out unless asked for, and share one lock', () => {
  assert.ok(selectFlows({}).every((flow) => !flow.writes));
  const writers = selectFlows({ writes: true }).filter((flow) => flow.writes);
  assert.ok(writers.length && writers.every((flow) => flow.lock && flow.role === 'brand'));
  assert.equal(new Set(FLOWS.map((flow) => flow.id)).size, FLOWS.length);
  assert.deepEqual(selectFlows({ line: 'priv-05' }).map((flow) => flow.id), ['shopper-order-privacy', 'brand-order-staff-ids', 'shopper-staff-steps', 'brand-staff-steps']);
});

test('one page renews the session and the others share the answer', async () => {
  let time = 0; let sent = 0; const answers = [];
  const renewals = createRenewals({ now: () => time, lastsMs: 1000 });
  const ask = () => renewals.share(async () => { sent += 1; return answers.shift(); });
  answers.push({ status: 200, body: '{}' });
  const together = await Promise.all([ask(), ask(), ask()]);
  assert.deepEqual([sent, together.filter((item) => item.first).length], [1, 1]);
  time = 1001; answers.push(null, { status: 401, body: '{}' });
  const lost = await Promise.all([ask(), ask()]); // The first page closed early, so the second asks.
  assert.deepEqual([sent, lost[0].answer, lost[1].answer.status], [3, null, 401]);
  time = 3000; answers.push({ status: 429, body: '{}' }, { status: 200, body: '{}' });
  assert.equal((await ask()).answer.status, 429);
  assert.equal((await ask()).answer.status, 200); // A refusal is never kept.
  renewals.forget(); answers.push({ status: 200, body: '{}' });
  assert.equal((await ask()).first, true);
  const token = `h.${Buffer.from('{"exp":100}').toString('base64url')}.s`;
  assert.equal(tokenEnds(JSON.stringify({ data: { accessToken: token } })), 100_000);
  assert.equal(tokenEnds('not json'), null);
});

test('the wait between pages can be made longer, never shorter than a second', async () => {
  assert.deepEqual([undefined, '', 'x', '-5', '0', '0.2', '1', '12', '12000', '999999'].map((value) => pageGapMs(value ?? '')), [1000, 1000, 1000, 1000, 1000, 1000, 1000, 12_000, 12_000, 60_000]);
  const at = []; const pace = createPacer({ atOnce: 3, gapMs: 60 });
  await Promise.all([1, 2, 3].map(() => pace(async () => { at.push(Date.now()); })));
  assert.ok(at[1] - at[0] >= 50 && at[2] - at[1] >= 50, String(at.map((time) => time - at[0])));
});

test('renewals are counted across runners and stop short of the site limit', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'live-sit-'));
  try {
    let time = 1_000_000; const waits = [];
    const make = () => createAllowance(join(folder, 'renewals.json'), { perMinute: 2, now: () => time, wait: async (ms) => { waits.push(ms); time += ms; } });
    const [one, two] = [make(), make()];
    await one.take(); await two.take();
    assert.equal(waits.length, 0);
    await one.take();
    assert.equal(waits.length, 1);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('replays start by themselves on a new build, a few at a time, and name the bug', async () => {
  const home = mkdtempSync(join(tmpdir(), 'live-sit-'));
  try {
    const flows = [['D2-01', 'SHOP-01'], ['D2-04', 'SHOP-01'], ['LC-10', null]].map(([bug, closes]) => ({ id: `replay-${bug.toLowerCase()}`, bug, closes, role: 'guest', title: bug, lines: {} }));
    let live = 'b1'; let good = new Set(['D2-04']); const ran = []; let said = []; let followed = 0;
    const call = (over = {}) => { said = []; return replayNewBuild({
      home, roles: ['guest'], flows: [...flows, { id: 'plain', role: 'guest', lines: {} }, { ...flows[0], id: 'other', role: 'admin' }], atATime: 2, say: (line) => said.push(line), readBuild: async () => live, follow: () => { followed += 1; return 'current'; },
      run: async (batch) => { ran.push(batch.map((flow) => flow.bug)); return { build: live, flows: batch.map((flow) => ({ id: flow.id, state: 'DONE', reason: null, checks: [{ name: 'it works', ok: good.has(flow.bug) }] })) }; }, ...over }); };
    assert.equal(await call(), 'replayed'); assert.match(said.join('\n'), /FAIL STILL THERE D2-01 \(SHOP-01\) on build b1/); assert.match(said.join('\n'), /1 replays are left/);
    assert.equal(await call(), 'replayed'); assert.equal(await call(), 'nothing new');
    assert.deepEqual([ran, followed], [[['D2-01', 'D2-04'], ['LC-10']], 1]);
    live = 'b2'; good = new Set(['D2-01']);
    await call(); // Bugs that were still there go first.
    assert.deepEqual(ran.at(-1), ['D2-01', 'LC-10']); assert.match(said.join('\n'), /PASS FIXED D2-01/);
    await call(); assert.match(said.join('\n'), /FAIL CAME BACK D2-04/);
    assert.match(readFileSync(join(home, 'results', 'bugs.md'), 'utf8'), /\| D2-01 \| SHOP-01 \| FIXED \| b2 \|/);
    live = 'b3';
    assert.equal(await call({ run: async () => ({ build: 'b3', buildChangedDuringRun: true, flows: [] }) }), 'changed');
    assert.equal(await call({ run: async (batch) => ({ build: 'b3', flows: batch.map((flow) => ({ id: flow.id, state: 'BLOCKED', reason: 'Fewer requests (429).', checks: [] })) }) }), 'replayed');
    assert.match(said.join(), /\(429\)/);
    assert.equal(await call(), 'replayed'); // Neither try above counted.
    live = 'b4'; assert.equal(await call({ follow: () => 'moved' }), 'moved');
    assert.equal(await call({ readBuild: async () => { throw new Error('offline'); } }), 'unknown');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('the runner only updates a separate, untouched worktree', () => {
  const git = (over = {}) => { const did = []; const answers = { '--absolute-git-dir': '/p/.git/worktrees/x', '--path-format=absolute': '/p/.git', '--abbrev-ref': 'HEAD', status: '', fetch: '', HEAD: 'old', FETCH_HEAD: 'new', checkout: '', ...over }; return [did, (...args) => { did.push(args[0]); return answers[args[0] === 'rev-parse' ? args[1] : args[0]]; }]; };
  const attempt = (over) => { const [did, call] = git(over); return [followSit('/x', call), did.includes('checkout')]; };
  assert.deepEqual(attempt(), ['moved', true]);
  assert.deepEqual(attempt({ HEAD: 'new' }), ['current', false]);
  for (const over of [{ '--absolute-git-dir': '/p/.git' }, { '--abbrev-ref': 'my-branch' }, { status: ' M a.mjs' }]) { const [said, moved] = attempt(over); assert.match(said, /^kept/); assert.equal(moved, false); }
});

test('policy and size chart checks see what a reader would', () => {
  assert.deepEqual(codeNames('DEFAULT_SEED_AUTO_RELEASE_DAYS = 7 and deleteOwnAccount()'), ['DEFAULT_SEED_AUTO_RELEASE_DAYS', 'deleteOwnAccount()']);
  assert.deepEqual(codeNames('ARU and Soteria Genesis Limited (NDPR), Customer Service, get in touch.'), []);
  assert.deepEqual(sizeGaps(['84', '89-94', '99-104']), ['84 to 89', '94 to 99']);
  assert.deepEqual(sizeGaps(['84-91', '91-96', '97-102']), []);
});

test('the phone shows from ready to ship, the email only from dispatch', () => {
  const full = { email: 'dami@gmail.com', phone: '+2348012345678' }; const hidden = { email: 'd•••@gmail.com', phone: '•••• 5678' };
  const early = { status: 'IN_PRODUCTION', contactMasked: true, emailVisibleFrom: 'DISPATCH', phoneVisibleFrom: 'READY_FOR_DISPATCH' };
  const ready = { status: 'READY_FOR_DISPATCH', contactMasked: true, emailVisibleFrom: 'DISPATCH' };
  assert.deepEqual(contactFaults({ ...early, contactInfo: hidden }, 'custom'), []);
  assert.deepEqual(contactFaults({ ...early, contactInfo: full }, 'custom'), ['contactInfo.email', 'contactInfo.phone']);
  assert.deepEqual(contactFaults({ ...ready, contactInfo: { ...hidden, phone: full.phone } }, 'custom'), []);
  assert.deepEqual(contactFaults({ ...ready, contactInfo: hidden }, 'custom'), ['contactInfo.phone']);
  assert.deepEqual(contactFaults({ ...ready, contactInfo: full }, 'custom'), ['contactInfo.email']);
  assert.deepEqual(contactFaults({ status: 'DISPUTED', currentProgressStage: 'READY_FOR_DELIVERY', contactMasked: true, contactInfo: { ...hidden, phone: full.phone } }, 'custom'), []);
  assert.deepEqual(contactFaults({ status: 'IN_TRANSIT', contactMasked: false, contactInfo: full }, 'custom'), []);
  assert.deepEqual(contactFaults({ status: 'PROCESSING', contactMasked: true, contactInfo: hidden }, 'standard'), []);
});

test('ready-to-dispatch proof requires both contacts and the exact server note on the page', () => {
  const phone = '+2348000000000'; const email = 's•••@fixture.invalid';
  const note = 'Email shown once you dispatch the order.';
  const order = { status: 'READY_FOR_DISPATCH', contactInfo: { phone, email }, contactVisibilityNote: note };
  const page = phone + ' ' + email + ' ' + note;
  assert.equal(readyContactProof(order, page), true);
  assert.equal(readyContactProof({ ...order, contactInfo: {} }, page), false);
  assert.equal(readyContactProof({ ...order, contactInfo: { phone: '•••• 0000', email } }, page), false);
  assert.equal(readyContactProof({ ...order, contactInfo: { phone, email: 'shopper@fixture.invalid' } }, page), false);
  assert.equal(readyContactProof({ ...order, contactVisibilityNote: null }, page), false);
  for (const value of [phone, email, note]) assert.equal(readyContactProof(order, page.replace(value, '')), false);
  assert.equal(readyContactProof(order, page + ' Full email and phone shown once you dispatch the order'), false);
});

test('dispute words and refund amounts are read as a shopper reads them', () => {
  assert.deepEqual(disputeWording('ARU is reviewing this order. ARU is reviewing it.'), []);
  assert.equal(disputeWording('ARU is looking into this delay\nARU is reviewing this order\nStatus: Admin Review').length, 2);
  assert.deepEqual(refundAmounts([{ refunds: [{ currency: 'NGN', amount: 107500 }] }, {}]), ['₦107,500.00']);
});

test('every bug replay can be run alone by its bug number', () => {
  const replays = FLOWS.filter((flow) => flow.bug);
  assert.ok(replays.length >= 15 && replays.every((flow) => !flow.writes && flow.id.startsWith(`replay-${flow.bug.toLowerCase()}`)));
  assert.deepEqual(selectFlows({ line: 'd2-01' }).map((flow) => flow.id), ['replay-d2-01']);
  assert.equal(selectFlows({ line: 'LC-04' }).length, 3);
  assert.deepEqual(selectFlows({ bugs: true }), replays);
  const now = new Date('2026-12-28T00:00:00Z');
  assert.deepEqual(pastQuarters('Expected: Q1 2025', now), ['Q1 2025']);
  assert.deepEqual(pastQuarters('Expected: Q4 2026 or Q1 2027', now), []);
});

test('a dispute is late only by the date that counts for it', () => {
  const now = Date.parse('2026-12-29T00:00:00Z'); const row = { id: '12345678-0', status: 'OPEN' };
  const early = '2026-12-20T00:00:00Z'; const later = '2027-01-05T00:00:00Z';
  assert.deepEqual(wrongDeadlines([{ ...row, claimDueAt: early, claimOverdue: true }, { ...row, status: 'RESOLVED', claimDueAt: early, claimOverdue: false }], now), []);
  assert.deepEqual(wrongDeadlines([{ ...row, claimedByAdminId: 'a', claimDueAt: early, claimOverdue: false, decisionDueAt: later, decisionOverdue: false }], now), []);
  assert.equal(wrongDeadlines([{ ...row, claimDueAt: early, claimOverdue: false }], now).length, 1);
  assert.equal(wrongDeadlines([{ ...row, claimedByAdminId: 'a', decisionDueAt: later, decisionOverdue: true }], now).length, 1);
  assert.equal(wrongDeadlines([{ ...row, claimedByAdminId: 'a', decisionDueAt: null }], now).length, 1);
});

test('the words the flows look for are still in the app', () => {
  const words = {
    'components/payouts/PayoutRequestFlow.tsx': 'Review payout',
    'components/runway/RunwayGuide.tsx': 'aria-label="Runway help"',
    'components/orders/CancelOrderPanel.tsx': 'aria-label="Cancel this order"',
    'notifications/notificationSections.ts': "label: 'Order placed'",
    'pages/admin/disputes/disputeDeadline.ts': 'Unclaimed — overdue',
    'components/orders/BuyerContactMaskedNote.tsx': 'Full email and phone shown once you dispatch the order',
    'pages/dashboard/FinancePage.tsx': 'Held while a dispute is open',
    'components/custom-orders/CustomOrderWindow.tsx': 'aria-label="Custom order"',
    'pages/orders/MyOrders.tsx': 'Find a design to order',
    'pages/checkout/PaymentRefunds.tsx': 'Refunds from this payment',
    'components/settings/tabs/PrivacySettings.tsx': 'Change cookie settings',
    'components/privacy/CookieConsent.tsx': 'Choose your cookies',
    'components/custom-orders/DisputeProposalPanel.tsx': 'A way to settle this',
    'components/custom-orders/DisputeFrozenFundsPanel.tsx': 'data-testid="dispute-frozen-funds"',
    'pages/orders/OrderDetail.tsx': 'Reviews are temporarily unavailable',
    'pages/admin/AdminCustomOrdersPage.tsx': 'Open disputes {entry.currentOpenDisputes',
    'features/orders/customOrderLifecyclePresentation.ts': "label: 'Issue under review'",
    'components/market/composed/MarketListToolbar.tsx': 'Sort &amp; filter',
    'components/market/composed/MarketFilterSheet.tsx': 'Show results',
    'components/auth/AuthRequiredPrompt.tsx': "title: 'Sign in to view your bag'",
    'components/settings/MarketPersonalisationSection.tsx': 'Retry Market preferences',
    'constants/bagging.ts': "MY_BAG_LABEL = 'My Bag'",
    'components/catalog/CatalogStoreSearchInput.tsx': 'data-testid="catalog-store-typeahead"',
    'components/catalog/CatalogShopTab.tsx': "'Price: Low to High'",
    'components/seo/SeoHead.tsx': "'/account/reviews': `My Reviews | ${PRODUCT_NAME}`",
  };
  for (const [file, text] of Object.entries(words)) assert.ok(readFileSync(new URL(`../../../src/${file}`, import.meta.url), 'utf8').includes(text), `${file}: ${text}`);
  const app = readFileSync(new URL('../../../src/App.tsx', import.meta.url), 'utf8');
  for (const path of ['/change-email/confirm', '/reset-password', '/bag/payment-history', '/account/reviews', '/studio/custom-orders/:orderId', '/p/:slug']) assert.ok(app.includes(`'${path}'`), path);
});

test('one replay per role at a time, and a run that was stopped does not block the next', () => {
  const home = mkdtempSync(join(tmpdir(), 'live-sit-'));
  try {
    const first = takeTurn(home, ['brand', 'shopper'], { pid: 1, isAlive: () => true });
    assert.equal(takeTurn(home, ['shopper'], { pid: 2, isAlive: () => true }).busy, 'shopper');
    assert.equal(takeTurn(home, ['admin', 'shopper'], { pid: 2, isAlive: () => true }).busy, 'shopper');
    takeTurn(home, ['admin'], { pid: 3, isAlive: () => true }).release(); // A refused run holds nothing.
    first.release();
    const stopped = takeTurn(home, ['shopper'], { pid: 2, isAlive: () => true });
    assert.ok(stopped.release);
    assert.ok(takeTurn(home, ['shopper'], { pid: 4, isAlive: () => false }).release);
    stopped.release(); // Its turn went to another run, so it must not end that one.
    assert.equal(takeTurn(home, ['shopper'], { pid: 5, isAlive: () => true }).busy, 'shopper');
    assert.ok(takeTurn(home, ['shopper'], { pid: 5, isAlive: () => true, now: () => Date.now() + 31 * 60_000 }).release);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('money checks see a wrong total, a double payment, a missing reversal and a late release', () => {
  const paid = { reference: 'A', state: 'ORDER_READY', amount: 97500, processingFee: 1586.3, totalCharged: 99086.3, orderCount: 1 };
  assert.deepEqual(paymentProblems([paid, { reference: 'B', state: 'FAILED', amount: 5, orderCount: 0 }]), []);
  assert.equal(paymentProblems([paid, paid, { ...paid, reference: 'C', totalCharged: 99086 }, { ...paid, reference: 'D', orderCount: 0 }, { reference: 'E', state: 'EXPIRED', orderCount: 1 }]).length, 4);
  assert.equal(releasedTotal([{ netAmount: 100.1 }, { netAmount: 50, transactionType: 'REVERSAL' }, { netAmount: -20, stage: 'REFUND' }]), 3010);
  const stage = (eligibleAt, releasedAt = null, escrowStatus = 'HELD') => releaseProblem({ escrowStatus, releaseSchedule: [{ stage: 'DELIVERED_RELEASE', eligibleAt, releasedAt }] }, Date.parse('2026-12-10T12:00:00Z'));
  assert.equal(stage('2026-12-10T11:30:00Z'), null);
  assert.match(stage('2026-12-10T10:00:00Z'), /still held/);
  assert.equal(stage('2026-12-10T10:00:00Z', null, 'FROZEN'), null);
  assert.match(stage('2026-12-10T10:00:00Z', '2026-12-10T09:00:00Z'), /before/);
});

test('order dates and queue places that cannot be right are named', () => {
  assert.deepEqual(datesOutOfOrder({ createdAt: '2026-12-01', paidAt: '2026-12-01', deliveredAt: '2026-12-05' }), []);
  assert.deepEqual(datesOutOfOrder({ createdAt: '2026-12-02', paidAt: '2026-12-03', deliveredAt: '2026-12-01', promisedProductionAt: '2026-12-09', promisedDeliveryAt: '2026-12-08' }), ['delivered before paid', 'delivery promised before production']);
  const at = (position, waitingCount, status = 'IN_PRODUCTION') => ({ status, queue: { position, waitingCount } });
  assert.deepEqual(queueProblems([at(1, 2), at(2, 2), at(null, 0, 'COMPLETED')]), []);
  assert.equal(queueProblems([at(1, 2), at(1, 2), at(3, 2), at(2, 2, 'DISPUTED')]).length, 3);
});

test('a notice only leads to a page of the site, and never to one that asks the payment company', () => {
  assert.equal(noticeTarget({ payload: { targetUrl: 'https://weaz.me/orders/1?x=2' } }), '/orders/1?x=2');
  for (const targetUrl of ['https://example.com/a', '/bag/payment-return?reference=1', '/verify-email?token=1', '', null]) assert.equal(noticeTarget({ targetUrl }), null);
});

test('the time to report a fault ends 72 hours after delivery', () => {
  const now = Date.parse('2026-12-28T00:00:00Z');
  assert.ok(reportWindowOver({ status: 'COMPLETED', deliveredAt: '2026-12-24T00:00:00Z' }, now));
  assert.ok(!reportWindowOver({ status: 'COMPLETED', deliveredAt: '2026-12-26T00:00:00Z' }, now));
  assert.ok(!reportWindowOver({ status: 'DISPUTED', deliveredAt: '2026-12-01T00:00:00Z' }, now) && !reportWindowOver({ status: 'COMPLETED' }, now));
});

test('sizes and order boxes are read the way a person reads them', () => {
  assert.ok(sizesInOrder(['XS', 'S', 'M', 'L', 'XL']) && sizesInOrder(['One size', 'M']));
  assert.ok(!sizesInOrder(['XS', 'XL', 'L', 'S', 'M']));
  assert.deepEqual(countBoxes('Orders\nTotal orders\n5\nIn progress\n0\nCompleted 3', ['Total orders', 'In progress', 'Completed']), { 'Total orders': 5, 'In progress': 0 });
});

test('a store is open only when it is approved and open', () => {
  assert.equal(storeTruth({ verificationStatus: 'APPROVED', isStoreOpen: true, storeAvailability: 'OPEN' }), null);
  assert.equal(storeTruth({ verificationStatus: 'NOT_SUBMITTED', isStoreOpen: true, storeAvailability: 'LIMITED' }), null);
  assert.equal(storeTruth({ verificationStatus: 'APPROVED', isStoreOpen: false, storeAvailability: 'CLOSED' }), null);
  assert.match(storeTruth({ verificationStatus: 'REJECTED', isStoreOpen: true, storeAvailability: 'OPEN' }), /should be LIMITED/);
  assert.match(storeTruth({ verificationStatus: 'REJECTED', isStoreOpen: true }), /no storeAvailability/);
});

test('only a plan payment that was started and never closed counts as waiting', () => {
  const rows = ['PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'PENDING', 'HOSTED_INITIALIZING'].map((status) => ({ status, amountNgn: 5000 }));
  assert.deepEqual(unfinishedPlanPayments([...rows, { status: 'PENDING', amountNgn: 0 }]).map((row) => row.status), ['PENDING', 'HOSTED_INITIALIZING']);
  assert.deepEqual(unfinishedPlanPayments(undefined), []);
});

test('staff ids are judged only on an order that staff worked on', () => {
  const order = (timelineEvents, progressEvents) => ({ kind: 'custom', order: { timelineEvents, progressEvents } });
  assert.equal(staffMade([order([{ actorType: 'BUYER' }], [{}]), order([{ actorType: 'ADMIN' }], []), order(undefined, undefined)]).length, 0);
  assert.equal(staffMade([order([{ actorType: 'ADMIN' }], [{ stage: 'CUTTING' }])]).length, 1);
});

test('planted offline entries name their owner, are easy to take out, and could never be sent by the runner', () => {
  const token = `x.${Buffer.from(JSON.stringify({ sub: 'a', sid: 'b', authVersion: 2, role: 'User' })).toString('base64url')}.y`;
  assert.equal(identityOf(token), 'a:b:2:User');
  assert.equal(identityOf('nonsense'), null);
  const rows = Object.values(savedOffline('a:b:2:User')).flat();
  assert.ok(rows.length === 2 && rows.every((row) => row.ownerId === 'a:b:2:User' && row.queueId.startsWith('live-check')));
  for (const path of [`/collections/${rows[0].id}/reactions/thread`, `/api/v1/collections/${rows[1].targetId}/comments`]) assert.equal(act('POST', `${API}${path}`), 'block');
});
