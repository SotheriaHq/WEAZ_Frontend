// Stand-in pages for replays-third.mjs, in their repaired state unless a fault is planted.
const DESIGN = 'c3bbb7a8-c19c-4f56-b4a2-c5f3a9662aef';
const ORDER = '00000000-0000-4000-8000-000000000040';
const CODE = `#${ORDER.slice(0, 8)}`;

/** Two finished custom orders of the shopper: one just delivered, one past its 72 hours. */
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
export const FINISHED = [[33, 1], [34, 9]].map(([n, days]) => ({ id: `00000000-0000-4000-8000-0000000000${n}`, orderNumber: `CO-DONE${n}`, status: 'COMPLETED', deliveredAt: daysAgo(days), completedAt: daysAgo(days), brand: { name: 'Stand-in' }, disputes: [], timelineEvents: [] }));

export const thirdApi = (path, role, faults) => {
  const done = role === 'shopper' && FINISHED.find((order) => path === `/custom-orders/${order.id}`);
  if (done) return done;
  if (path === `/designs/${DESIGN}/custom-order-configuration`) return { id: 'configuration' };
  if (path === `/designs/${DESIGN}`) return { id: DESIGN, title: 'Navy Agbada', status: 'PUBLISHED', ownerId: '00000000-0000-4000-8000-000000000003' };
  if (role === 'shopper' && path === '/store/cart') return { items: [] };
  if (role === 'shopper' && path === '/custom-orders/checkout-bag') return { items: [] };
  if (role === 'admin' && path === '/admin/finance/escrow-holds') return { items: [{ id: 'h', referenceId: '00000000-0000-4000-8000-000000000030', holdType: 'CUSTOM_ORDER', status: faults.notFrozen ? 'RELEASED' : 'FROZEN', canManualRelease: Boolean(faults.notFrozen) }] };
  if (path === '/v1/search') return { products: [{ id: 'x', name: 'Stand-in Kaftan' }], storeCollections: [{ id: 'c', title: 'Harmattan', ...(faults.bareCollection ? {} : { imageUrl: 'https://weaz.me/a.webp' }) }] };
  return null;
};

const panel = (id, name, label, loose) => `<button id="open-${id}" aria-label="${label}">${label}</button><div id="veil-${id}" hidden style="position:fixed;inset:0;background:#0006"></div><div role="dialog" id="${id}" aria-label="${name}" hidden style="position:fixed;right:0;top:0;width:300px;height:100%;background:#fff"><h2>Your ${name}</h2><button>One</button><button>Two</button></div>
  <script>{const box=document.getElementById('${id}'),veil=document.getElementById('veil-${id}'),from=document.getElementById('open-${id}'),all=()=>[...box.querySelectorAll('button')];from.addEventListener('click',()=>{box.hidden=veil.hidden=false;${loose ? '' : 'all()[0].focus()'}});
  if(!${Boolean(loose)})addEventListener('keydown',e=>{if(box.hidden)return;if(e.key==='Tab'){e.preventDefault();all()[(all().indexOf(document.activeElement)+1)%2].focus()}if(e.key==='Escape'){box.hidden=veil.hidden=true;from.focus()}})}</script>`;

export function thirdPages({ pathname, searchParams }, faults, role) {
  const parts = []; const tab = searchParams.get('tab');
  if (pathname === '/market') {
    parts.push(`<nav><a href="/market">Market</a> <a href="/runway">Runway</a> <a href="/size-charts">Size Charts</a>${faults.deadMenu ? ' <a href="/history">🕒 History</a>' : ''}</nav>`);
    if (role === 'shopper') parts.push(panel('wish', 'Wishlist', 'Wishlist', faults.loosePanels), panel('sack', 'My Bag', 'My Bag', faults.looseBag));
    if (searchParams.has('sort') && !faults.quietSort) parts.push('<a href="#list">Go to sorted pieces</a>');
  }
  if (pathname === '/brand/the02liners' && faults.sortOff) parts.push('<style>#sort{position:absolute;left:1600px}</style>');
  if (pathname === '/profile' && role === 'shopper') {
    if (tab === 'orders' && !searchParams.has('orderId')) parts.push(`<p>${faults.twoNumbers ? '#ORD-0000' : CODE}</p>`);
    if (faults.keepsWorking && searchParams.get('kind') === 'custom') parts.push('<p>Your order is still live and your maker has been told to keep working</p>');
    if (tab === 'fits') parts.push('<div role="dialog">My measurements</div>');
    parts.push(`<button onclick="share.hidden=false">Quick Share</button><div role="dialog" id="share" hidden><input aria-label="Username or email" oninput="hit.textContent='${faults.twoAts ? '@@' : '@'}the02liners'"><p id="hit"></p></div>`);
  }
  const done = FINISHED.findIndex((order) => order.id === searchParams.get('orderId'));
  if (pathname === '/profile' && done >= 0) parts.push(`<p>${FINISHED[done].orderNumber} Completed</p>${done === 0 || faults.lateReport ? `<details><summary>Report issue</summary><label>What went wrong<textarea></textarea></label>${faults.noPhoto ? '' : '<input type="file">'}</details>` : ''}`);
  if (pathname === '/payment-policy' && faults.typo) parts.push('<p>passed througe are deducted</p>');
  if (pathname === '/admin/finance') parts.push(`<button onclick="holds.hidden=false">🔒 Escrow</button><table id="holds" hidden><tbody><tr><td>Frozen</td><td><button>View order</button></td></tr></tbody></table>`);
  if (pathname === '/custom-orders/new') parts.push(`<label><input type="checkbox" ${faults.ticked ? 'checked' : ''}>I confirm these measurement values are the exact snapshot I want</label>`);
  if (pathname === '/orders') parts.push(`<main><button onclick="std.hidden=true;cus.hidden=false">Custom orders tab</button><p>${faults.twoNumbers ? '#ORD-0000' : CODE}</p><div id="std"><p>Total orders</p><p>1</p><p>In progress</p><p>0</p><p>Completed</p><p>${faults.uncounted ? 0 : 1}</p></div><div id="cus" hidden><p>Custom orders</p><p>1</p><p>In progress</p><p>0</p><p>Action needed</p><p>${faults.uncounted ? 0 : 1}</p></div></main>`);
  if (pathname === `/orders/${ORDER}`) parts.push(`<p>Order ID ${CODE}</p>`);
  if (pathname === '/checkout') parts.push(`<p>Your bag is empty</p><script>history.replaceState(null,'','${faults.bagToRunway ? '/runway' : '/bag'}')</script>`);
  if (pathname === '/settings') {
    parts.push(`<main><p>Settings for your account, with enough words here to count as a page that did open.</p><a href="/settings?tab=account-security">Go to account settings</a>${faults.unfinished ? '<a href="#">Upload Preferences</a>' : ''}</main>`);
    if (tab === 'email-preferences') parts.push(`<h1>Email notifications</h1><p>Order updates</p>${faults.staffEmails ? '<p>Custom Order Acceptance Sla Risk</p>' : ''}`);
    if (tab === 'size-fits') parts.push(`<button onclick="location.href='/profile${faults.fitsLost ? '' : '?tab=fits'}'">Edit my measurements</button>`);
    if (tab === 'notifications') parts.push(`<button onclick="sw.hidden=false">Orders and brands you patch</button><div id="sw" hidden><p>Order placed</p>${faults.brandSwitches ? '<p>Contributions</p>' : ''}</div>`);
    if (tab === 'live-check-no-such-section' && faults.twoAnswers) parts.push('<p>Coming Soon</p>');
    if (role === 'brand' && faults.badRequest) parts.push('<script>fetch("https://api.weaz.me/custom-orders/preferences/display-chart",{headers:{Authorization:"Bearer brand"}}).catch(()=>{})</script>');
  }
  if (pathname === '/runway') {
    parts.push(`<main><section role="region" aria-label="Scroll through designs" id="stage" tabindex="0"><button id="photo">Photo</button></section><div id="active" data-active-design="1">1</div><button aria-label="Next design" onclick="step(1)">Down</button></main>
      <script>{let at=1;const go=by=>{at+=by;active.dataset.activeDesign=at;${faults.dropsFocus ? 'document.activeElement.blur()' : ''}};window.step=go;addEventListener('keydown',e=>{const onStage=stage.contains(document.activeElement);if(!onStage&&${Boolean(faults.deafKeys || faults.dropsFocus)})return;if(e.key==='ArrowDown')go(1);if(e.key==='ArrowUp')go(-1)})}</script>`);
  }
  if (pathname === `/designs/${DESIGN}`) parts.push(`<main><h2>Navy Agbada</h2>${faults.nameTwice ? '<h1>Navy Agbada</h1>' : ''}<p style="width:${faults.stackedRange ? '70px' : '300px'}">₦95,000 – ₦140,000</p></main>`);
  if (pathname === '/messages') parts.push(`<main><button onclick="talk.hidden=false">The 02 Liners</button><div id="talk" hidden><button>🙏 Thank you</button>${faults.sellerReplies ? '<button>🚚 On it</button>' : ''}</div></main>`);
  if (pathname === '/notifications') parts.push(`<main><p style="width:200px;${faults.cutNotice ? 'height:20px;overflow:hidden' : ''}">Open payment status for order readiness; do not pay again until it says so.</p></main>`);
  if (pathname.endsWith('-aso-oke-tailored-set') && role === 'shopper') parts.push(`<main><button onclick="opts.hidden=false">Bag It</button><div role="dialog" id="opts" aria-label="Select options for Piece" hidden>${(faults.mixedSizes ? ['XS', 'XL', 'M'] : ['XS', 'M', 'XL']).map((size) => `<button aria-pressed="false">${size}</button>`).join('')}</div></main>`);
  if (role === 'shopper' && ['/admin', '/studio'].includes(pathname) && !faults.silentHome) parts.push("<p>That page is for ARU staff. You're back on the home page.</p>");
  if (pathname === '/bag/payment-history') parts.push(`<p>${faults.calledReady ? 'Payment confirmed; order ready' : 'Payment confirmed. Your order has been placed.'}</p>`);
  if (pathname === '/studio' && role === 'brand') parts.push(`<nav><button onclick="${faults.staysOpen ? '' : "document.getElementById('order')?.remove();history.replaceState(null,'','/studio?tab=reviews')"}">Reviews</button></nav>${searchParams.has('orderId') ? `<div id="order">Order ${CODE}</div>` : ''}`);
  if (pathname.startsWith('/studio/custom-orders/') && faults.lockWords) parts.push('<p>Updates are locked</p>');
  return parts;
}
