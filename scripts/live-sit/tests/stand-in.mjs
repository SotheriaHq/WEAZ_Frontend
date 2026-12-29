// A tiny stand-in for the SIT site and API, answered inside the browser's own
// request handler. Nothing leaves the computer. `faults` plants defects so the
// tests can show that a flow fails when the site is wrong.
import { API_ORIGIN, SITE_ORIGIN } from '../guard.mjs';
import { FINISHED, thirdApi, thirdPages } from './stand-in-third.mjs';
import { REFUNDING, fourthApi, fourthPages, fourthTitle } from './stand-in-fourth.mjs';
import { demoApi, demoTablePages } from './stand-in-demos.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BRAND = uuid(1); const OTHER = uuid(2); const OWNER = uuid(3);
const accounts = {
  shopper: { id: uuid(10), type: 'REGULAR', role: 'User', email: 'shopper@fixture.invalid' },
  brand: { id: OWNER, type: 'BRAND', role: 'User', username: 'standin-brand', activeBrandId: BRAND, verificationStatus: 'PENDING', email: 'brand@fixture.invalid' },
  admin: { id: uuid(12), type: 'REGULAR', role: 'SuperAdmin', email: 'admin@fixture.invalid' },
};

/** A sign-in that names its account and session, as the real one does. */
export const bearer = (role) => (accounts[role] ? `x.${Buffer.from(JSON.stringify({ sub: accounts[role].id, sid: uuid(900), authVersion: 1, role: accounts[role].role })).toString('base64url')}.${role}` : role);

/** The places where live demos found bugs, in their repaired state unless a fault is planted. */
function demoPages({ pathname, searchParams }, faults, role) {
  const parts = [];
  const chip = `🧵 ${faults.stillActive ? 'Active' : 'Issue under review'}`;
  if ((pathname === '/profile' && searchParams.get('kind') === 'custom') || pathname.startsWith('/studio/custom-orders/') || pathname.startsWith('/admin/custom-orders')) parts.push(`<button>CO-00000000 ${chip} In dispute</button><p>${chip}</p>`);
  if (pathname === '/market') {
    parts.push(`<button onclick="sheet.hidden=false">Sort &amp; filter${searchParams.has('sort') && !faults.quietSort ? ' 1' : ''}</button><div role="dialog" id="sheet" hidden><button aria-pressed="false" onclick="min.value='85,000.01'"> ✓ ₦${faults.oldBandLabel ? '85,000' : '85,001'} – ₦100,000</button><label>Min ₦<input id="min"></label><button onclick="location.href='/market?price.min=85000.01&price.max=100000'">Show results</button></div>`);
    const terms = faults.plainTerms ? 'Terms of Service and Privacy Policy' : '<a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>';
    if (role === 'guest') parts.push(`<button aria-label="My Bag" onclick="bag.hidden=false">B</button><div role="dialog" id="bag" hidden><h2>Sign in to view your bag</h2><p>${terms}</p></div>`);
  }
  if (pathname.endsWith('-aso-oke-tailored-set')) parts.push(`<button aria-pressed="${Boolean(faults.sizePicked)}">XS</button><button aria-pressed="false">M</button>`);
  if (/live-check-no-such/.test(pathname)) parts.push(`<p>Product not found.</p>${faults.deadEnd ? '' : '<a href="/market">Go to Market</a>'}`);
  if (pathname === '/trending' && faults.oldDate) parts.push('<p>Expected: Q1 2025</p>');
  if (pathname === '/size-charts') parts.push(`<h2>Bespoke Size Charts</h2>${faults.certified ? '<p>ISO Certified Tailoring</p>' : ''}`);
  if (pathname === '/profile' && searchParams.get('orderId') && (searchParams.get('tab') === 'orders' || !faults.tabNeeded)) parts.push('<h3>You have confirmed receipt</h3>');
  if (pathname === '/admin/finance') parts.push(`<p>Refunds ₦0.00</p>${faults.rawFinance ? '<p>NEEDS_ATTENTION</p>' : ''}`);
  if (searchParams.get('tab') === 'market-preferences') parts.push(`<div id="prefs"></div><script>fetch('${API_ORIGIN}/user/preferences/market').then(r=>{if(r.status>=500)prefs.innerHTML='<p role="alert">Could not load</p><button>Retry Market preferences</button>${faults.optOutLost ? '' : '<button>Turn off Market personalisation</button>'}'})</script>`);
  if (pathname === '/help/verified-badge' && role === 'brand') parts.push(`<main><a href="/studio/store">Back to studio store</a> <a href="${faults.sameButtons ? '/studio/store' : '/studio/verification'}">Verification</a></main>`);
  const policy = ['/terms', '/privacy', '/cookies', '/seller-terms', '/buyer-policy', '/payment-policy', '/community-guidelines', '/copyright', '/account-deletion'].includes(pathname);
  if (policy) parts.push(`<main><p>${'A policy in plain words that anyone can follow. '.repeat(14)}</p><p>Write to <code style="color:${faults.hiddenWords ? '#fefefe' : '#222'}">support</code></p>${faults.codeInPolicy ? '<p>DEFAULT_SEED_AUTO_RELEASE_DAYS = 7, see deleteOwnAccount()</p>' : ''}<a href="https://weaz.me/account/delete">Delete</a> <a href="https://weaz.me/legal/archive">Archive</a> <a href="https://weaz.me/help">Help</a></main>`);
  if (faults.missingPages && ['/account/delete', '/legal/archive', '/help'].includes(pathname)) parts.push('<h2>Page Not Found</h2>');
  if (pathname === '/market') {
    parts.push(`<button id="open" aria-label="Toggle sidebar" onclick="menu.hidden=shade.hidden=false;${faults.menuLoose ? '' : "menu.querySelector('a').focus()"}">=</button><button>Behind</button>
      <div id="shade" class="shade" hidden style="position:fixed;inset:0;background:#0008"></div><div id="menu" hidden style="position:fixed;left:0;top:0;width:240px;height:100%;background:#fff"><a href="/size-charts">Size Charts</a><br><a href="/legal">Legal</a></div>
      <script>if(!${Boolean(faults.menuLoose)})addEventListener('keydown',e=>{if(menu.hidden)return;const all=[...menu.querySelectorAll('a')];if(e.key==='Tab'){e.preventDefault();all[(all.indexOf(document.activeElement)+1)%all.length].focus()}if(e.key==='Escape'){menu.hidden=shade.hidden=true;document.getElementById('open').focus()}})</script>`);
    if (searchParams.has('sort')) parts.push(`<button>Clear all</button>${faults.sortUnnamed ? '' : '<button>Price: high to low ×</button>'}`);
    if (searchParams.has('view') && faults.twoSorts) parts.push('<main><select><option>Newest</option></select></main>');
  }
  if (pathname === '/runway') {
    parts.push(`<main><textarea placeholder="Message brand..." style="background:#fff" class="hint"></textarea><style>.hint::placeholder{color:${faults.faintHint ? '#fff' : '#555'}}</style></main>
      <button aria-label="Previous design" onclick="${faults.stageStuck ? '' : 'step(-1)'}">Up</button><button aria-label="Filter by tag" onclick="tag.hidden=false">Tag</button><form id="tag" hidden onsubmit="event.preventDefault();rail.textContent=${faults.wrongRail ? "'No other designs to show yet.'" : "'Arrangement'"}"><input aria-label="Filter discovery by tag"><button type="submit">Apply filters</button></form><aside id="rail" aria-label="Discover more designs">Filani</aside>
      <button aria-label="Message Brand" onclick="${faults.noWayIn ? '' : 'box2.hidden=false'}">Message</button><div role="dialog" id="box2" hidden><button>Sign In</button></div>
      <button aria-label="My Bag" onclick="${faults.bagReloads ? 'location.reload()' : 'bag2.hidden=false'}">B</button><div role="dialog" id="bag2" hidden>Sign in to view your bag</div>
      <button aria-label="Runway help" onclick="tour.hidden=false">?</button><section id="tour" hidden aria-label="Runway guide" style="background:rgba(255,255,255,${faults.glassTour ? '0.2' : '1'})">1/3</section><script>{let n=1;const draw=()=>{tour.innerHTML=n+"/3 "+(n<3?"<button>Next</button>${faults.noSkip ? "" : "<button>Skip tour</button>"}":"<button>Done</button>")};document.querySelector("[aria-label='Runway help']").addEventListener("click",()=>{n=1;draw()});tour.onclick=(e)=>{if(e.target.textContent==="Next"){n+=1;draw()}else if(e.target.tagName==="BUTTON")tour.hidden=true}}</script>`);
  }
  if (pathname === '/size-charts') parts.push(`<section><h3>Women Alpha Size Conversion Chart</h3><table><thead><tr><th>Alpha</th><th>Bust/Chest</th></tr></thead><tbody><tr><td>XS</td><td>84-88</td></tr><tr><td>S</td><td>89-94</td></tr><tr><td>M</td><td>${faults.sizeGap ? '99-104' : '95-104'}</td></tr></tbody></table></section>`);
  if (pathname === '/search' && faults.innerWords) parts.push('<p>inspect a different entity type</p>');
  if (pathname === '/help/verified-badge' && role === 'guest') parts.push(`<main>Verified badge meaning ${faults.sellerButtons ? '<a href="/studio/store">Back to studio store</a>' : ''}</main>`);
  if (pathname.endsWith('-aso-oke-tailored-set') || pathname === '/p/another') parts.push(`<main><h1 id="top">Piece</h1><div style="height:2500px"></div><section><h2>Complete the Look</h2><a href="/p/another">Another</a></section></main>${pathname === '/p/another' && faults.opensLow ? '<script>onload=()=>scrollTo(0,2000)</script>' : ''}`);
  if (role !== 'guest' && ['/legal', '/cookies', '/market', '/size-charts'].includes(pathname)) parts.push(`<header>${faults.flashesGuest ? '<button id="flash">Sign In</button><script>setTimeout(()=>flash.remove(),900)</script>' : ''}</header>`);
  if (pathname.startsWith('/admin/custom-orders/') && faults.oldFeeWords) parts.push('<p>Payment processing fee</p>');
  if (pathname === '/profile' && searchParams.get('kind') === 'custom' && faults.pipes) parts.push('<p>Refund needs ARU attention | ₦107,500.00.</p>');
  if (pathname.startsWith('/studio/custom-orders/')) parts.push(`<button onclick="line.hidden=false">Timeline</button><p id="line" hidden>${faults.rawTimeline ? 'Target Type: PRODUCTION' : 'Extra time for: Production'}</p>`);
  if (pathname === '/admin/finance') parts.push('<p>Money returned out</p><p>Refunded funds ₦0.00</p>');
  if (pathname === '/admin') parts.push(`<div><p>${'Admin home with enough words to count as loaded. '.repeat(5)}</p><button style="background:#eee;color:${faults.faintButton ? '#fff' : '#222'}">Review now</button></div>`);
  if (['/admin/disputes', '/admin/reviews'].includes(pathname)) parts.push(`<div><div style="overflow-x:auto;max-width:600px"><table><tr><td><div style="width:${faults.cutTable ? 900 : 100}px">Row</div></td><td><button>${pathname.endsWith('disputes') ? 'Open' : 'View detail'}</button></td></tr></table></div></div>`);
  if (pathname === '/admin/orders') parts.push(`<p>Orders</p>${faults.brokenIcons ? '<button>?? Subscription tiers</button>' : ''}`);
  if (['/login', '/signup'].includes(pathname)) parts.push(`<a href="/terms" style="color:${faults.goldLinks ? '#d4af37' : '#4b1d7a'}">Terms of Service</a>`);
  if (pathname === '/size-charts' && faults.pricingWord) parts.push('<p>Hybrid pricing picks the stricter</p>');
  if (pathname === '/admin/audit') parts.push(`<nav><a href="/admin/disputes">Disputes</a></nav><div><h2>Audit log</h2><p>${faults.codedAudit ? '64be9271... on Design (c3bbb7a8)' : 'Ada on Design Gbada'}</p><input type="search" aria-label="Search audit logs" onkeydown="if(event.key==='Enter')hits.textContent=${faults.deafSearch ? "'Nothing 2d ago'" : "(this.value==='dispute'?'Dispute claimed':'User Force Password Reset')+' 2d ago'"}"><button id="hits"></button></div>`);
  if (pathname === '/brand/the02liners') {
    if (searchParams.get('tab') === 'Us' && faults.twoHeadings) parts.push('<h1>The 02 Liners</h1>');
    if (faults.staffSentAway && role === 'admin') parts.push('<script>history.replaceState(null,"","/admin")</script>');
    parts.push(`<main><h1 style="font-size:28px"><span>The 02 Liners</span><a href="/help/verified-badge" aria-label="Verified" style="${faults.farSeal ? 'margin-left:600px' : 'margin-left:4px'}">V</a></h1><button aria-label="Add to wishlist" style="width:40px;height:40px">h</button>${faults.coversHeart ? '<button aria-label="Scroll to bottom" style="position:fixed;inset:0;opacity:.2">v</button>' : ''}
      <details><summary>Filter and sort</summary>${faults.fewFilters ? '' : 'Minimum price, On sale only, In stock only, Colors, '}Sizes</details></main>`);
    const name = faults.namelessPrice ? '' : 'aria-label="Price"';
    const colour = (words, paint) => `<button onclick="${faults.greyColours ? '' : "this.setAttribute('aria-pressed','true')"}" aria-label="${words}" style="width:32px;height:32px;background:${faults.greyColours ? '#cbd5e1' : paint}"></button>`;
    parts.push(`<header><button onclick="history.pushState({usr:{from:${faults.forgetsPage ? "'/'" : 'location.pathname'}}},'','/login')">Sign In</button></header>`);
    parts.push(`<main><div data-testid="catalog-store-typeahead"><input id="q" style="border:1px solid #ddd;border-radius:12px;outline:none" oninput="hits.hidden=!q.value"><div id="hits" data-testid="catalog-store-suggestions" hidden><div role="option" onclick="show('product')">Lagos piece</div></div></div><div id="list">
      <button id="sort" onclick="menu.hidden=false">Newest</button><div id="menu" hidden><button role="menuitem" onclick="sort.textContent='Price: Low to High';${faults.menuStays ? '' : 'menu.hidden=true'}">Price: Low to High</button></div>
      <aside><div><h5>Color</h5><div>${colour('Indigo', '#312e81')}${colour('Teal', '#0f766e')}</div></div><input type="number" ${name}><input type="number" ${name}></aside>
      <button onclick="show('all')">View all</button></div>
      <div id="all" hidden><section><h3>All Collections</h3><div><div role="button" style="padding:20px">Harmattan</div></div></section></div><div id="product" hidden><h1>Lagos piece</h1></div></main>
      <script>const views=['list','all','product'];const draw=v=>views.forEach(n=>document.getElementById(n).hidden=n!==v);
      function show(v){draw(v);${faults.backLeaves ? '' : "history.pushState({v},'')"}}
      document.querySelector('#all [role=button]').onclick=()=>show('product');addEventListener('popstate',e=>draw(e.state?.v??'list'))</script>`);
  }
  return parts;
}

/** Records and pages for the P0 cycle flows, healthy unless a fault is planted. */
const HIDDEN = [['DRAFT', 60], ['IN_REVIEW', 61], ['ARCHIVED', 62]].map(([status, n]) => ({ id: uuid(n), status, publicationStatus: status, visibility: 'PRIVATE', name: `Hidden ${n}`, title: `Hidden ${n}` }));
const shopPiece = (n, price, faults) => ({ id: uuid(n), sourceId: uuid(n), title: `Piece ${n}`, name: `Piece ${n}`, price: { effectiveAmount: price }, availability: { totalStock: faults.soldOut ? 0 : 3 }, brand: { id: n === 73 ? OTHER : BRAND, name: 'Stand-in', acceptsOrders: n !== 73 } });
function cyclePages({ pathname }, faults, role) {
  if (pathname === '/market') return [`<main>${[71, 72, 73, 74].slice(faults.wrongFirst ? 1 : 0).map((n) => `<p>Piece ${n} ₦1,000</p>`).join('')}</main>`];
  if (pathname === `/products/${uuid(73)}`) return [`<main><button ${faults.closedSells ? '' : 'disabled'}>Bag It</button><p role="status">Orders are off. This brand is not verified yet.</p></main>`];
  if (pathname === '/bag/payment-history') return [`<p>₦${faults.oldHistory ? '1' : '99,086.30'}</p>`];
  if (pathname === '/deep/link' && faults.lostNotice) return ['<p>Page not found</p>'];
  if (pathname === `/orders/${uuid(41)}` && role === 'shopper' && faults.otherOrder) return [`<p>${uuid(41)}</p>`];
  const hidden = HIDDEN.find((item) => pathname.endsWith(item.id));
  if (hidden && faults.hiddenPage) return [`<p>${hidden.name}</p>`];
  if (pathname === '/profile' && role === 'brand') return [`<button aria-label="Quick edit profile" onclick="quick.hidden=false">E</button><form id="quick" hidden onsubmit="event.preventDefault();${faults.anyCity ? `fetch('${API_ORIGIN}/users/me/profile',{method:'PATCH'}).catch(()=>{})` : "why.textContent=c.value+' isn\\'t an area of '+s.value"}"><input placeholder="Country"><input id="s" placeholder="State"><input id="c" placeholder="City"><p id="why" role="alert"></p><button type="submit">Save</button></form>`];
  return [];
}

export function standIn({ faults = {} } = {}) {
  const records = new Map(); let next = 100; const writes = []; const renewals = { count: 0 };
  const product = { id: uuid(20), name: 'Stand-in Kaftan', slug: 'stand-in-kaftan', price: 1000, brandId: BRAND, publicationStatus: 'PUBLISHED', brand: { id: BRAND, name: 'Stand-in', state: 'Lagos State', country: faults.wrongCountry ? 'American Samoa' : 'Nigeria', ...(faults.publicEmail ? { contactEmail: 'owner@fixture.invalid' } : {}) } };
  const design = { id: uuid(21), title: 'Stand-in Design', status: 'PUBLISHED', visibility: 'PUBLIC', ownerId: OWNER, brandId: OTHER };
  const customOrder = (view) => ({
    id: uuid(30), orderNumber: 'CO-STANDIN1', buyerPriceSummary: { grandTotal: 139000 }, createdAt: '2026-12-01T00:00:00Z', completedAt: faults.datesMixed ? '2026-11-01T00:00:00Z' : undefined, queue: { lane: 'ACTIVE', ...(faults.keepsPlace ? { position: 1, waitingCount: 1 } : {}), refundSummary: { amount: view === 'brand' && faults.refundDiffers ? 1 : 107500, status: 'PROCESSING' } }, status: view === 'admin' && faults.disagree ? 'COMPLETED' : 'DISPUTED', brand: { name: 'Stand-in', ...(faults.brandEmail ? { email: 'owner@fixture.invalid' } : {}) },
    contactMasked: view === 'brand' ? !faults.unmasked : undefined,
    contactInfo: view === 'brand' && !faults.unmasked ? { email: 's•••@fixture.invalid', phone: '•••• 0000' } : { email: 'shopper@fixture.invalid', phone: '+2348000000000' },
    timelineEvents: [{ action: 'OPENED', actorType: 'ADMIN', ...(faults.staffIds ? { actorId: uuid(12) } : {}) }],
    progressEvents: [{ stage: 'CUTTING', ...(faults.staffIds ? { changedById: uuid(13) } : {}) }],
    disputes: [{ id: uuid(31), openedAt: '2026-12-10T00:00:00Z', status: 'AWAITING_PARTY_CONSENT', proposal: { resolution: 'EXTEND' } }],
    ...(view === 'admin' ? { disputeFunds: { frozenForDispute: 5000, activeRelease: null } } : {}),
  });
  const money = { itemSubtotal: 95000, shippingAmount: 2500, discountAmount: 0, grossAmount: 97500, paymentReference: 'REF-1', escrowStatus: faults.lateRelease ? 'HELD' : 'RELEASED', releaseSchedule: [{ stage: 'DELIVERED_RELEASE', eligibleAt: '2026-12-03T00:00:00Z', releasedAt: faults.lateRelease ? null : '2026-12-03T00:10:00Z' }] };
  const payment = { reference: 'REF-1', state: 'ORDER_READY', amount: 97500, processingFee: 1586.3, totalCharged: faults.wrongTotal ? 99000 : 99086.3, orderCount: 1, refunds: [{ orderId: uuid(35), orderType: 'CUSTOM', amount: 107500, currency: 'NGN', status: 'PROCESSING' }] };
  const standardOrder = (view, id = uuid(40)) => ({ id, buyerId: id === uuid(40) ? uuid(10) : uuid(11), paymentStatus: 'PAID', totalAmount: 97500, financeBreakdown: money, buyerReceipt: { grossAmount: faults.wrongReceipt ? 95000 : 97500 }, status: 'DELIVERED', deliveredAt: '2026-12-01T00:00:00Z', contactMasked: view === 'brand' ? false : undefined, contactInfo: { email: 'shopper@fixture.invalid', phone: '+2348000000000' }, brand: { name: 'Stand-in' } });

  const roleOf = (request) => { const token = (request.headers().authorization ?? '').split(/[ .]/).pop(); return accounts[token] ? token : 'guest'; };

  function api(method, path, role, body, query) {
    const ok = (data) => [200, { statusCode: 200, message: 'Success', data }];
    const no = (status) => [status, { statusCode: status, message: 'Refused' }];
    const record = [...records.values()].find((item) => path.includes(item.id));
    if (path === '/auth/refresh') { renewals.count += 1; return role === 'guest' ? no(401) : ok({ accessToken: bearer(role) }); }
    if (method !== 'GET') {
      writes.push(`${method} ${path}`);
      if (role !== 'brand') return no(403);
      if (['/products', '/designs/initialize', '/store-collections/initialize'].includes(path)) {
        const id = uuid(next += 1);
        const kind = path.split('/')[1];
        records.set(id, { ...body, id, kind, status: 'DRAFT', visibility: 'PRIVATE', publicationStatus: 'DRAFT', archivedAt: null });
        if (faults.lostCreate) return [504, {}];
        return ok(kind === 'products' ? records.get(id) : kind === 'designs' ? { designId: id, uploads: [] } : { sessionId: id });
      }
      if (!record) return no(404);
      if (method === 'DELETE') { records.delete(record.id); return ok({ success: true }); }
      if (/\/archive$/.test(path)) { Object.assign(record, { status: 'ARCHIVED', archivedAt: 'now', isActive: false }); return ok(record); }
      if (/\/unarchive$/.test(path)) { Object.assign(record, { status: 'DRAFT', archivedAt: null, ...(faults.restorePublishes ? { isActive: true, status: 'PUBLISHED', visibility: 'PUBLIC' } : {}) }); return ok(record); }
      Object.assign(record, body);
      return faults.lostEdit ? [504, {}] : ok(record);
    }
    if (path === '/ready') return ok({ status: 'ready' });
    if (path === '/legal/versions') return ok([{ key: 'terms' }]);
    if (path === '/collections/market') return ok({ items: [design] });
    if (path === '/store-collections') return ok({ items: [] });
    if (path === '/market/catalog') {
      if (!query.has('sort') && query.get('limit') !== '48' && !query.has('price.min') && !query.has('inStockOnly')) return ok({ items: [product] });
      const pieces = [[71, 1000], [72, 2000], [73, 3000], [74, 4000]].map(([n, price]) => shopPiece(n, price, query.has('inStockOnly') ? faults : {})).filter((row) => faults.looseBand || !query.has('price.min') || (row.price.effectiveAmount >= query.get('price.min') && row.price.effectiveAmount <= query.get('price.max')));
      if (faults.wrongSort && query.get('sort') === 'price_asc') pieces.push(pieces.shift());
      return ok({ items: [...(query.get('sort') === 'price_desc' ? pieces.reverse() : pieces), ...(faults.draftListed ? [{ id: HIDDEN[0].id }] : [])] });
    }
    if (role === 'brand' && path === `/brands/${BRAND}/products` && query.get('publicationStatus') && query.get('limit') === '20') return ok({ items: HIDDEN.filter((item) => item.status === query.get('publicationStatus')) });
    if (role === 'brand' && path === `/designs/user/${OWNER}`) return ok({ items: HIDDEN });
    if (HIDDEN.some((item) => path.endsWith(item.id))) return faults.draftOpen ? ok(HIDDEN[0]) : no(404);
    if (path === '/notifications' && ['shopper', 'brand'].includes(role)) return ok({ items: [{ id: uuid(80), type: 'ORDER_STATUS_UPDATED', payload: { targetUrl: '/deep/link' } }] });
    if (path === '/payment/attempts' && role === 'shopper') return ok({ items: [payment, ...(faults.paidTwice ? [{ ...payment, reference: 'REF-1' }] : [])], nextCursor: null });
    const fourth = fourthApi(path, role, faults, query);
    if (fourth) return ok(fourth);
    const demo = demoApi(path, role, faults, query);
    if (demo) return ok(demo);
    if (path === `/brands/${BRAND}/products`) return ok({ items: role === 'brand' ? [product, ...records.values()] : [product] });
    if (path === `/brands/${OTHER}/products`) return ok({ items: [] });
    if (path === `/products/${product.id}`) return ok(product);
    if (path === `/designs/${design.id}`) return ok(design);
    if (path === `/brands/${OWNER}` && role === 'guest') return ok({ id: OWNER, brandFullName: 'Stand-in', verificationStatus: 'PENDING', isStoreOpen: true, storeAvailability: faults.calledOpen ? 'OPEN' : 'LIMITED' });
    if (path === `/brands/${BRAND}/subscription` && role === 'brand') return ok({ invoices: [{ status: 'PAID', amountNgn: 5000 }, { status: faults.leftWaiting ? 'PENDING' : 'FAILED', amountNgn: 5000, createdAt: '2026-12-28T02:10:00Z' }] });
    if (path === `/collections/user/${OWNER}`) return ok({ items: [design] });
    const third = thirdApi(path, role, faults);
    if (third) return ok(path === '/v1/search' ? { ...third, products: [product] } : third);
    if (path === '/custom-orders/preferences/display-chart') return no(400);
    if (record) return role === 'brand' || faults.draftLeaks ? ok(record) : no(404);
    if (path === '/designs/my/drafts' || path.startsWith('/store-collections/user/')) return role === 'brand' ? ok({ items: [...records.values()] }) : no(401);
    if (role === 'guest') return faults.openAdmin && path === '/admin/users' ? ok([]) : no(401);
    if (path === '/auth/profile') return ok(accounts[role]);
    if (path.startsWith('/admin')) {
      if (role !== 'admin') return no(403);
      if (path === '/admin/finance/overview') return ok({ totalRefunds: faults.twoRefunds ? 0 : 654000, settlementState: { refundedFunds: 654000 } });
      if (path === '/admin/custom-orders/risk-dashboard') return ok({ brandRisk: [{ brandId: BRAND, brandName: 'Stand-in', currentOpenDisputes: 2 }] });
      if (path === '/admin/custom-orders') return ok([customOrder('admin')]);
      if (path === `/admin/custom-orders/${uuid(30)}`) return ok(customOrder('admin'));
      if (path === '/admin/orders') return ok([standardOrder('admin')]);
      return ok(standardOrder('admin'));
    }
    if (path.startsWith(`/brands/${BRAND}`) && role === 'brand') {
      if (/payouts\/overview$/.test(path)) return ok({ currency: 'NGN', availableBalance: 383620, frozenForDispute: 5000, releasedBalance: 400000, reservedPayoutBalance: faults.lostMoney ? 0 : 1380, paidOutBalance: 10000 });
      if (/payouts\/incoming$/.test(path)) return ok({ items: [{ referenceId: uuid(40), currency: 'NGN', netAmount: 450000, transactionType: 'ESCROW_RELEASE', createdAt: '2026-12-01T00:00:00Z' }, ...(faults.noReversal ? [] : [{ referenceId: uuid(40), currency: 'NGN', netAmount: 50000, transactionType: 'REVERSAL', createdAt: '2026-12-02T00:00:00Z' }]), ...(faults.releasedInDispute ? [{ referenceId: uuid(30), currency: 'NGN', netAmount: 0, transactionType: 'ESCROW_RELEASE', createdAt: '2026-12-12T00:00:00Z' }] : [])], totalPages: 1 });
      if (/custom-orders$/.test(path)) return ok([customOrder('brand')]);
      if (/orders$/.test(path)) return ok([standardOrder('brand'), standardOrder('brand', uuid(41))]);
      return ok(path.includes('custom-orders') ? customOrder('brand') : standardOrder('brand', path.split('/').pop()));
    }
    if (path.startsWith('/brands/')) return no(403);
    if (path === '/store/status') return ok({ isStoreOpen: Boolean(faults.openUnapproved) });
    if (role === 'shopper' && path === '/store/orders') return ok({ items: [standardOrder()] });
    if (role === 'shopper' && path === '/custom-orders') return ok([customOrder(), ...FINISHED, REFUNDING]);
    if (role === 'shopper' && path.startsWith('/custom-orders/')) return ok(customOrder());
    if (role === 'shopper' && path.startsWith('/store/orders/')) return path.endsWith(uuid(41)) && !faults.otherOrder ? no(404) : ok(standardOrder());
    return no(404);
  }

  const TITLES = { '/market': 'Market', '/size-charts': 'Size Charts', '/profile': 'Profile', '/bag': 'Bag', '/bag/payment-history': 'Payment History', '/notifications': 'Notifications', '/messages': 'Messages', '/account/reviews': 'My Reviews', '/settings': 'Settings', '/studio': 'Studio', '/admin': 'Admin', '/search': 'Search', '/login': 'Sign In', '/signup': 'Sign Up', '/forgot-password': 'Forgot Password', '/trending': 'Trending', '/legal': 'Legal' };
  function page(url, role) {
    const { pathname, searchParams } = url;
    const tab = searchParams.get('tab');
    let title = TITLES[pathname] ?? 'Stand-in';
    if (pathname === '/profile' && tab === 'orders') title = 'Orders';
    if (pathname.startsWith('/profile/')) title = faults.plainBrandTitle ? 'ARU' : 'Stand-in brand';
    if (tab === 'account-security') title = 'Account Security';
    if ((faults.plainGuestTitles && ['/search', '/login', '/signup', '/trending'].includes(pathname)) || (faults.plainLegalTitle && ['/legal', '/admin/finance'].includes(pathname))) title = 'ARU';
    if (faults.echoTitle && pathname.startsWith('/market/sections/')) title = 'Live Check No Such List';
    if (faults.sameTitles && role === 'shopper') title = 'ARU';
    title = fourthTitle(pathname, faults) ?? title;
    const parts = ['<h2>Stand-in page with enough words</h2>'];
    const photo = `<img alt="" width="80" height="80" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')}">`;
    if (['/market', '/search'].includes(pathname) || pathname.startsWith('/p/')) parts.push(`<p>${product.name} ₦1,000</p>${photo}`);
    if (pathname === '/profile') {
      parts.push('<button id="qr">Show QR code</button><div role="dialog" id="box" hidden><button id="close">Close</button></div>');
      parts.push(`<script>const b=qr,d=box;b.onclick=()=>{d.hidden=false;document.getElementById('close').focus()};addEventListener('keydown',e=>{if(e.key==='Escape'){d.hidden=true;${faults.focusLost ? '' : 'b.focus()'}}})</script>`);
      if (faults.wideProfile) parts.push('<p style="width:1400px;background:#eee">Recent orders</p>');
      if (faults.nairaCode) parts.push('<p>NGN 5,000</p>');
      if (searchParams.get('kind') === 'custom') parts.push(`<p>Issue under review</p>${faults.liveClock ? '<p>3 days left</p>' : ''}${faults.activeChip ? '<p>🧵 Active</p>' : ''}<h3>A way to settle this</h3><button>Yes, that works</button><button>No, keep looking at it</button>`);
    }
    parts.push(...demoPages(url, faults, role), ...cyclePages(url, faults, role), ...thirdPages(url, faults, role), ...fourthPages(url, faults, role), ...demoTablePages(url, faults, role, `Bearer ${bearer(role)}`));
    if (pathname.startsWith('/orders/')) parts.push(faults.reviewClash ? '<p>Reviews are temporarily unavailable.</p><button>Write a review</button>' : '<button>Write a review</button>');
    if (pathname.startsWith('/studio/custom-orders/')) parts.push(`<p id="late"></p><script>fetch('${API_ORIGIN}/brands/${BRAND}/custom-orders/'+location.pathname.split('/').pop(),{headers:{Authorization:'Bearer ${bearer(role)}'}}).then(r=>r.json()).then(({data:o})=>{const due=new Date(o.promisedProductionAt);if(${Boolean(faults.alwaysLate)}||(!${Boolean(faults.neverLate)}&&o.status==='IN_PRODUCTION'&&due<new Date()))late.textContent='Overdue since '+due.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})})</script>`);
    if (pathname === '/runway' && role === 'shopper') parts.push(`<script>addEventListener('online',()=>{const me='${accounts.shopper.id}:${uuid(900)}:1:User';for(const [key,path] of [['offline_thread_queue_v1',x=>'/collections/'+x.id+'/reactions/thread'],['offline_comment_queue_v1',x=>'/api/v1/collections/'+x.targetId+'/comments']])for(const x of JSON.parse(localStorage.getItem(key)||'[]'))if(!${Boolean(faults.deafQueue)}&&(${Boolean(faults.anyonesQueue)}||x.ownerId===me))fetch('${API_ORIGIN}'+path(x),{method:'POST'}).catch(()=>{})})</script>`);
    if (pathname === `/profile/${OWNER}`) parts.push(`<span role="img" data-store-status="${faults.badgeOpen ? 'OPEN' : 'LIMITED'}">Limited</span>`);
    if (pathname.startsWith('/studio/custom-orders/')) parts.push(`<p>Full email and phone shown once you dispatch the order</p>${faults.rawWords ? '<p>PAYMENT_CONFIRMED</p>' : ''}`);
    if (pathname === '/studio' && tab === 'finance') parts.push(`<p>Available <b>₦${faults.wrongBalance ? '1' : '383,620.00'}</b></p><p>Held while a dispute is open: ₦5,000.00</p>`);
    if (tab === 'store-general') parts.push(`<main>Store settings <a href="/market">Market</a>${faults.deadLink ? '<a href="#">More</a>' : ''}</main>`);
    if (pathname === '/admin/custom-orders') parts.push(`<p>Stand-in</p><p>Open disputes ${faults.riskHidden ? 0 : 2} • Refunds 0</p>`);
    if (pathname.startsWith('/admin/custom-orders/')) parts.push('<div data-testid="dispute-frozen-funds">Frozen while dispute is open: ₦5,000<button disabled>Release frozen funds</button></div>');
    const edited = [...records.values()].find((item) => pathname.includes(item.id));
    if (edited && (role === 'brand' || faults.draftLeaks)) parts.push(`<p>${edited.name ?? edited.title}</p>`);
    if (pathname === '/change-email/confirm' && faults.confirmsOnLoad) parts.push(`<script>fetch('${API_ORIGIN}/auth/change-email/confirm',{method:'POST'}).catch(()=>{})</script>`);
    if (searchParams.has('token')) parts.push('<script>history.replaceState(null,"",location.pathname)</script>');
    if (role === 'shopper' && pathname === '/notifications') parts.push(`<script>fetch('${API_ORIGIN}/auth/refresh',{method:'POST',headers:{Authorization:'Bearer ${bearer('shopper')}'}}).then(r=>{if(r.status>=500&&${Boolean(faults.outageSignsOut)}){fetch('${API_ORIGIN}/auth/logout',{method:'POST'}).catch(()=>{});history.replaceState(null,'','/login')}})</script>`);
    // Like the app, every full page load renews the session, signed out or not.
    parts.push(`<script>fetch('${API_ORIGIN}/auth/refresh',{method:'POST',headers:{Authorization:'Bearer ${bearer(role)}'}}).catch(()=>{})</script>`);
    if (role !== 'guest') parts.push(`<script>fetch('${API_ORIGIN}/ready',{headers:{Authorization:'Bearer ${bearer(role)}'}})</script>`);
    return `<!doctype html><meta charset="utf-8"><title>${title === 'ARU' ? title : `${title} | ARU`}</title><meta name="viewport" content="width=device-width"><body style="margin:8px">${parts.join('')}</body>`;
  }

  const PRIVATE = /^\/(orders|messages|notifications|settings|bag|account\/reviews|studio|admin|profile)(\/|$)/;
  const cors = { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*' };
  /** One handler per role, because the stand-in has no real sign-in. */
  const transport = (pageRole) => async (route) => {
    const request = route.request(); const url = new URL(request.url());
    if (url.origin === API_ORIGIN) {
      const [status, body] = api(request.method(), url.pathname, roleOf(request), request.postDataJSON(), url.searchParams);
      return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname === '/version.json') return route.fulfill({ contentType: 'application/json', body: '{"buildId":"stand-in"}' });
    if (url.pathname === '/robots.txt') return route.fulfill({ contentType: 'text/plain', body: faults.robots ? 'User-agent: *\nAllow: /\n\nUser-agent: *\nDisallow: /' : 'User-agent: *\nDisallow: /' });
    if (pageRole === 'guest' && PRIVATE.test(url.pathname) && !/^\/profile\/./.test(url.pathname)) return route.fulfill({ contentType: 'text/html', headers: { 'x-robots-tag': 'noindex' }, body: '<title>Sign in</title><p>Please sign in to go on</p><script>history.replaceState(null,"","/login")</script>' });
    return route.fulfill({ contentType: 'text/html', headers: { 'x-robots-tag': 'noindex, nofollow' }, body: page(url, pageRole) });
  };
  return { transport, writes, records, renewals };
}
