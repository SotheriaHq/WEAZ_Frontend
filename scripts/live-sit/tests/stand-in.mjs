// A tiny stand-in for the SIT site and API, answered inside the browser's own
// request handler. Nothing leaves the computer. `faults` plants defects so the
// tests can show that a flow fails when the site is wrong.
import { API_ORIGIN, SITE_ORIGIN } from '../guard.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BRAND = uuid(1); const OTHER = uuid(2); const OWNER = uuid(3);
const accounts = {
  shopper: { id: uuid(10), type: 'REGULAR', role: 'User', email: 'shopper@fixture.invalid' },
  brand: { id: OWNER, type: 'BRAND', role: 'User', username: 'standin-brand', activeBrandId: BRAND, verificationStatus: 'PENDING', email: 'brand@fixture.invalid' },
  admin: { id: uuid(12), type: 'REGULAR', role: 'SuperAdmin', email: 'admin@fixture.invalid' },
};

/** The places where live demos found bugs, in their repaired state unless a fault is planted. */
function demoPages({ pathname, searchParams }, faults, role) {
  const parts = [];
  const chip = `🧵 ${faults.stillActive ? 'Active' : 'Issue under review'}`;
  if ((pathname === '/profile' && searchParams.get('kind') === 'custom') || pathname.startsWith('/studio/custom-orders/') || pathname.startsWith('/admin/custom-orders')) parts.push(`<button>CO-00000000 ${chip} In dispute</button><p>${chip}</p>`);
  if (pathname === '/market') {
    parts.push(`<button onclick="sheet.hidden=false">Sort &amp; filter</button><div role="dialog" id="sheet" hidden><button aria-pressed="false" onclick="min.value='85,000.01'"> ✓ ₦${faults.oldBandLabel ? '85,000' : '85,001'} – ₦100,000</button><label>Min ₦<input id="min"></label><button onclick="location.href='/market?price.min=85000.01&price.max=100000'">Show results</button></div>`);
    const terms = faults.plainTerms ? 'Terms of Service and Privacy Policy' : '<a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>';
    parts.push(`<button aria-label="My Bag" onclick="bag.hidden=false">B</button><div role="dialog" id="bag" hidden><h2>Sign in to view your bag</h2><p>${terms}</p></div>`);
  }
  if (pathname.endsWith('-aso-oke-tailored-set')) parts.push(`<button aria-pressed="${Boolean(faults.sizePicked)}">XS</button><button aria-pressed="false">M</button>`);
  if (/live-check-no-such/.test(pathname)) parts.push(`<p>Product not found.</p>${faults.deadEnd ? '' : '<a href="/market">Go to Market</a>'}`);
  if (pathname === '/trending' && faults.oldDate) parts.push('<p>Expected: Q1 2025</p>');
  if (pathname === '/size-charts') parts.push(`<h2>Bespoke Size Charts</h2>${faults.certified ? '<p>ISO Certified Tailoring</p>' : ''}`);
  if (pathname === '/profile' && searchParams.get('orderId') && (searchParams.get('tab') === 'orders' || !faults.tabNeeded)) parts.push('<h3>You have confirmed receipt</h3>');
  if (pathname === '/admin/finance') parts.push(`<p>Refunds ₦0.00</p>${faults.rawFinance ? '<p>NEEDS_ATTENTION</p>' : ''}`);
  if (searchParams.get('tab') === 'market-preferences') parts.push(`<div id="prefs"></div><script>fetch('${API_ORIGIN}/user/preferences/market').then(r=>{if(r.status>=500)prefs.innerHTML='<p role="alert">Could not load</p><button>Retry Market preferences</button>${faults.optOutLost ? '' : '<button>Turn off Market personalisation</button>'}'})</script>`);
  if (pathname === '/help/verified-badge' && role === 'brand') parts.push(`<main><a href="/studio/store">Back to studio store</a> <a href="${faults.sameButtons ? '/studio/store' : '/studio/verification'}">Verification</a></main>`);
  if (pathname === '/brand/the02liners') {
    const name = faults.namelessPrice ? '' : 'aria-label="Price"';
    const colour = (words, paint) => `<button onclick="${faults.greyColours ? '' : "this.setAttribute('aria-pressed','true')"}" aria-label="${words}" style="width:32px;height:32px;background:${faults.greyColours ? '#cbd5e1' : paint}"></button>`;
    parts.push(`<header><button onclick="history.pushState({usr:{from:${faults.forgetsPage ? "'/'" : 'location.pathname'}}},'','/login')">Sign In</button></header>`);
    parts.push(`<main><div data-testid="catalog-store-typeahead"><input id="q" oninput="hits.hidden=!q.value"><div id="hits" data-testid="catalog-store-suggestions" hidden><div role="option" onclick="show('product')">Lagos piece</div></div></div><div id="list">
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

export function standIn({ faults = {} } = {}) {
  const records = new Map(); let next = 100; const writes = []; const renewals = { count: 0 };
  const product = { id: uuid(20), name: 'Stand-in Kaftan', slug: 'stand-in-kaftan', price: 1000, brandId: BRAND, publicationStatus: 'PUBLISHED', brand: { id: BRAND, name: 'Stand-in', state: 'Lagos State', country: faults.wrongCountry ? 'American Samoa' : 'Nigeria', ...(faults.publicEmail ? { contactEmail: 'owner@fixture.invalid' } : {}) } };
  const design = { id: uuid(21), title: 'Stand-in Design', status: 'PUBLISHED', visibility: 'PUBLIC', ownerId: OWNER, brandId: OTHER };
  const customOrder = (view) => ({
    id: uuid(30), orderNumber: 'CO-STANDIN1', queue: { lane: 'ACTIVE' }, status: view === 'admin' && faults.disagree ? 'COMPLETED' : 'DISPUTED', brand: { name: 'Stand-in', ...(faults.brandEmail ? { email: 'owner@fixture.invalid' } : {}) },
    contactMasked: view === 'brand' ? !faults.unmasked : undefined,
    contactInfo: view === 'brand' && !faults.unmasked ? { email: 's•••@fixture.invalid', phone: '•••• 0000' } : { email: 'shopper@fixture.invalid', phone: '+2348000000000' },
    timelineEvents: [{ action: 'OPENED', ...(faults.staffIds ? { actorId: uuid(12) } : {}) }],
    disputes: [{ id: uuid(31), status: 'AWAITING_PARTY_CONSENT', proposal: { resolution: 'EXTEND' } }],
    ...(view === 'admin' ? { disputeFunds: { frozenForDispute: 5000, activeRelease: null } } : {}),
  });
  const standardOrder = (view) => ({ id: uuid(40), status: 'DELIVERED', deliveredAt: '2026-12-01T00:00:00Z', contactMasked: view === 'brand' ? false : undefined, contactInfo: { email: 'shopper@fixture.invalid', phone: '+2348000000000' }, brand: { name: 'Stand-in' } });

  const roleOf = (request) => { const token = (request.headers().authorization ?? '').replace('Bearer ', ''); return accounts[token] ? token : 'guest'; };

  function api(method, path, role, body) {
    const ok = (data) => [200, { statusCode: 200, message: 'Success', data }];
    const no = (status) => [status, { statusCode: status, message: 'Refused' }];
    const record = [...records.values()].find((item) => path.includes(item.id));
    if (path === '/auth/refresh') { renewals.count += 1; return role === 'guest' ? no(401) : ok({ accessToken: role }); }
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
    if (path === '/market/catalog') return ok({ items: [product] });
    if (path === `/brands/${BRAND}/products`) return ok({ items: role === 'brand' ? [product, ...records.values()] : [product] });
    if (path === `/brands/${OTHER}/products`) return ok({ items: [] });
    if (path === `/products/${product.id}`) return ok(product);
    if (path === `/designs/${design.id}`) return ok(design);
    if (path === `/collections/user/${OWNER}`) return ok({ items: [design] });
    if (path === '/v1/search') return ok({ products: [product] });
    if (record) return role === 'brand' || faults.draftLeaks ? ok(record) : no(404);
    if (path === '/designs/my/drafts' || path.startsWith('/store-collections/user/')) return role === 'brand' ? ok({ items: [...records.values()] }) : no(401);
    if (role === 'guest') return faults.openAdmin && path === '/admin/users' ? ok([]) : no(401);
    if (path === '/auth/profile') return ok(accounts[role]);
    if (path.startsWith('/admin')) {
      if (role !== 'admin') return no(403);
      if (path === '/admin/custom-orders/risk-dashboard') return ok({ brandRisk: [{ brandId: BRAND, brandName: 'Stand-in', currentOpenDisputes: 2 }] });
      if (path === '/admin/custom-orders') return ok([customOrder('admin')]);
      if (path === `/admin/custom-orders/${uuid(30)}`) return ok(customOrder('admin'));
      if (path === '/admin/orders') return ok([standardOrder('admin')]);
      return ok(standardOrder('admin'));
    }
    if (path.startsWith(`/brands/${BRAND}`) && role === 'brand') {
      if (/payouts\/overview$/.test(path)) return ok({ availableBalance: 383620, frozenForDispute: 5000 });
      if (/custom-orders$/.test(path)) return ok([customOrder('brand')]);
      if (/orders$/.test(path)) return ok([standardOrder('brand')]);
      return ok(path.includes('custom-orders') ? customOrder('brand') : standardOrder('brand'));
    }
    if (path.startsWith('/brands/')) return no(403);
    if (path === '/store/status') return ok({ isStoreOpen: Boolean(faults.openUnapproved) });
    if (role === 'shopper' && path === '/store/orders') return ok({ items: [standardOrder()] });
    if (role === 'shopper' && path === '/custom-orders') return ok([customOrder()]);
    if (role === 'shopper' && path.startsWith('/custom-orders/')) return ok(customOrder());
    if (role === 'shopper' && path.startsWith('/store/orders/')) return ok(standardOrder());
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
    if (faults.sameTitles && role === 'shopper') title = 'ARU';
    const parts = ['<h1>Stand-in page with enough words</h1>'];
    const photo = `<img alt="" width="80" height="80" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')}">`;
    if (['/market', '/search'].includes(pathname) || pathname.startsWith('/p/')) parts.push(`<p>${product.name} ₦1,000</p>${photo}`);
    if (pathname === '/profile') {
      parts.push('<button id="qr">Show QR code</button><div role="dialog" id="box" hidden><button id="close">Close</button></div>');
      parts.push(`<script>const b=qr,d=box;b.onclick=()=>{d.hidden=false;document.getElementById('close').focus()};addEventListener('keydown',e=>{if(e.key==='Escape'){d.hidden=true;${faults.focusLost ? '' : 'b.focus()'}}})</script>`);
      if (faults.wideProfile) parts.push('<p style="width:1400px;background:#eee">Recent orders</p>');
      if (faults.nairaCode) parts.push('<p>NGN 5,000</p>');
      if (searchParams.get('kind') === 'custom') parts.push(`<p>Issue under review</p>${faults.liveClock ? '<p>3 days left</p>' : ''}${faults.activeChip ? '<p>🧵 Active</p>' : ''}<h3>A way to settle this</h3><button>Yes, that works</button><button>No, keep looking at it</button>`);
    }
    parts.push(...demoPages(url, faults, role));
    if (pathname.startsWith('/orders/')) parts.push(faults.reviewClash ? '<p>Reviews are temporarily unavailable.</p><button>Write a review</button>' : '<button>Write a review</button>');
    if (pathname.startsWith('/studio/custom-orders/')) parts.push(`<p>Full email and phone shown once you dispatch the order</p>${faults.rawWords ? '<p>PAYMENT_CONFIRMED</p>' : ''}`);
    if (pathname === '/studio' && tab === 'finance') parts.push(`<p>Available <b>₦${faults.wrongBalance ? '1' : '383,620.00'}</b></p><p>Held while a dispute is open: ₦5,000.00</p>`);
    if (tab === 'store-general') parts.push(`<main>Store settings <a href="/market">Market</a>${faults.deadLink ? '<a href="#">More</a>' : ''}</main>`);
    if (pathname === '/admin/custom-orders') parts.push(`<p>Stand-in</p><p>Open disputes ${faults.riskHidden ? 0 : 2} • Refunds 0</p>`);
    if (pathname.startsWith('/admin/custom-orders/')) parts.push('<div data-testid="dispute-frozen-funds">Frozen while dispute is open: ₦5,000<button disabled>Release frozen funds</button></div>');
    const edited = [...records.values()].find((item) => pathname.includes(item.id));
    if (edited && (role === 'brand' || faults.draftLeaks)) parts.push(`<p>${edited.name ?? edited.title}</p>`);
    if (pathname === '/change-email/confirm' && faults.confirmsOnLoad) parts.push(`<script>fetch('${API_ORIGIN}/auth/change-email/confirm',{method:'POST'}).catch(()=>{})</script>`);
    if (searchParams.has('token')) parts.push('<script>history.replaceState(null,"",location.pathname)</script>');
    if (role === 'shopper' && pathname === '/notifications') parts.push(`<script>fetch('${API_ORIGIN}/auth/refresh',{method:'POST',headers:{Authorization:'Bearer shopper'}}).then(r=>{if(r.status>=500&&${Boolean(faults.outageSignsOut)}){fetch('${API_ORIGIN}/auth/logout',{method:'POST'}).catch(()=>{});history.replaceState(null,'','/login')}})</script>`);
    // Like the app, every full page load renews the session, signed out or not.
    parts.push(`<script>fetch('${API_ORIGIN}/auth/refresh',{method:'POST',headers:{Authorization:'Bearer ${role}'}}).catch(()=>{})</script>`);
    if (role !== 'guest') parts.push(`<script>fetch('${API_ORIGIN}/ready',{headers:{Authorization:'Bearer ${role}'}})</script>`);
    return `<!doctype html><meta charset="utf-8"><title>${title === 'ARU' ? title : `${title} | ARU`}</title><meta name="viewport" content="width=device-width"><body style="margin:8px">${parts.join('')}</body>`;
  }

  const PRIVATE = /^\/(orders|messages|notifications|settings|bag|account|studio|admin|profile)(\/|$)/;
  const cors = { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*' };
  /** One handler per role, because the stand-in has no real sign-in. */
  const transport = (pageRole) => async (route) => {
    const request = route.request(); const url = new URL(request.url());
    if (url.origin === API_ORIGIN) {
      const [status, body] = api(request.method(), url.pathname, roleOf(request), request.postDataJSON());
      return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname === '/version.json') return route.fulfill({ contentType: 'application/json', body: '{"buildId":"stand-in"}' });
    if (url.pathname === '/robots.txt') return route.fulfill({ contentType: 'text/plain', body: faults.robots ? 'User-agent: *\nAllow: /\n\nUser-agent: *\nDisallow: /' : 'User-agent: *\nDisallow: /' });
    if (pageRole === 'guest' && PRIVATE.test(url.pathname) && !/^\/profile\/./.test(url.pathname)) return route.fulfill({ contentType: 'text/html', headers: { 'x-robots-tag': 'noindex' }, body: '<title>Sign in</title><p>Please sign in to go on</p><script>history.replaceState(null,"","/login")</script>' });
    return route.fulfill({ contentType: 'text/html', headers: { 'x-robots-tag': 'noindex, nofollow' }, body: page(url, pageRole) });
  };
  return { transport, writes, records, renewals };
}
