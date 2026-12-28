// Stand-in pages for replays-fourth.mjs, in their repaired state unless a fault is planted.
const DESIGN = 'c3bbb7a8-c19c-4f56-b4a2-c5f3a9662aef';
const ORDER = '00000000-0000-4000-8000-000000000040';
const STORE = '00000000-0000-4000-8000-000000000001';

/** A custom order that was cancelled in the queue and is being refunded. */
export const REFUNDING = { id: '00000000-0000-4000-8000-000000000035', orderNumber: 'CO-REFUND35', status: 'REFUND_IN_PROGRESS', deliveredAt: null, brand: { name: 'Stand-in' }, disputes: [], timelineEvents: [1, 2, 3].map((n) => ({ id: `q${n}`, eventType: 'QUEUE_UPDATED' })) };

export const fourthApi = (path, role, faults, query) => {
  if (role === 'shopper' && path === `/custom-orders/${REFUNDING.id}`) return REFUNDING;
  if (path === '/products/categories') return [{ id: 'k', slug: 'kaftans', name: 'Kaftans' }, ...(faults.emptyShelf ? [{ id: 'h', slug: 'hats', name: 'Hats' }] : [])];
  if (path === `/brands/${STORE}/products` && query.has('category')) return { items: query.get('category') === 'kaftans' ? [{ id: 'x' }] : [] };
  if (role === 'shopper' && path === '/messaging/conversations/resolve') return { threadId: 'chat' };
  return null;
};

const kept = (faults) => `<main><div id="one"><button data-list="view=" >Standard Orders</button><button data-list="view=custom">Custom Orders</button><button data-list="tab=">All Orders</button><button data-list="tab=completed">Completed</button></div>
  ${faults.emptyForm ? '<button>Start custom order</button>' : '<button onclick="location.href=\'/runway\'">Find a design to order</button>'}
  <div role="link" ${faults.mouseOnly ? '' : 'tabindex="0"'} aria-label="Open order #1" onclick="location.href='/orders/${ORDER}'" onkeydown="if(event.key==='Enter'&&!${Boolean(faults.mouseOnly)})this.click()">Order</div></main>
  <script>{const draw=()=>{const at=new URLSearchParams(location.search);for(const b of document.querySelectorAll('[data-list]')){const [k,v]=b.dataset.list.split('=');b.setAttribute('aria-pressed',(at.get(k)??'')===v)}};
  for(const b of document.querySelectorAll('[data-list]'))b.onclick=()=>{const [k,v]=b.dataset.list.split('=');const at=new URLSearchParams(location.search);v?at.set(k,v):at.delete(k);if(!${Boolean(faults.forgetsList)})history.replaceState(null,'','/orders?'+at);b.parentNode.querySelectorAll('[data-list^="'+k+'"]').forEach(x=>x.setAttribute('aria-pressed',x===b))};draw()}</script>`;

export function fourthPages({ pathname, searchParams }, faults, role) {
  const parts = [];
  const custom = pathname === '/profile' && searchParams.get('kind') === 'custom';
  if (pathname === '/brand/the02liners') parts.push(`<script>fetch('https://api.weaz.me/products/categories${faults.wholeShelf ? '' : `?brandId=${STORE}`}').catch(()=>{})</script>`);
  if (pathname === '/account/reviews') parts.push(`<p>Review ${faults.namelessReview ? 'this product' : 'Lagos piece'} from order #00000000</p>`);
  if (pathname === '/orders' && role === 'shopper') parts.push(kept(faults));
  if (custom && searchParams.get('orderId') === REFUNDING.id) parts.push(`<p>CO-00000000 Refund in progress</p>${faults.reportLater ? '<p>You can report a problem for 72 hours after this order is delivered.</p>' : ''}<details><summary>Order activity</summary><p>${faults.sameSteps ? 'Queue Updated</p><p>Queue Updated' : 'Paid and in the queue</p><p>Refund started'}</p></details>`);
  if (custom && faults.staffWords) parts.push('<p>Status: Admin Review</p>');
  if (pathname.endsWith('-aso-oke-tailored-set') && role === 'shopper') parts.push(`<main><button onclick="sessionStorage.seen=1;location.href='/size-charts'">Size Guide</button><p id="gone"></p><script>if(${Boolean(faults.guideBlocks)}&&sessionStorage.seen){gone.textContent='Your previous selection is no longer available.';for(const b of document.querySelectorAll('button'))if(b.innerText==='Bag It')b.disabled=true}</script></main>`);
  if (pathname === '/runway' && role === 'shopper' && searchParams.get('runwayDesign') === DESIGN) {
    parts.push(`<main><button id="take" onclick="win.hidden=false;inside.focus()">Bag It</button><div id="win" ${faults.namelessWindow ? '' : 'role="dialog" aria-label="Custom order"'} hidden style="position:fixed;inset:0;background:#fff"><button id="inside">Close custom order</button><p>Your measurements</p></div>
      <button aria-label="Message Brand" id="ask" style="position:relative;z-index:9">Message</button><p id="sorry"></p></main>
      <script>addEventListener('keydown',e=>{if(e.key==='Escape'&&!win.hidden){win.hidden=true;${faults.windowDropsFocus ? '' : 'take.focus()'}}});for(const b of document.querySelectorAll('[aria-label="Message Brand"]'))b.onclick=()=>{${faults.chatRefused ? "sorry.textContent=\"Could not open this brand's conversation. Please try again.\"" : "location.href='/messages?threadId=chat'"}}</script>`);
  }
  if (pathname === '/bag/payment-history') parts.push(`<ul aria-label="Refunds from this payment">${faults.silentRefund ? '' : '<li>Refund in progress: ₦107,500.00 <a href="/orders">Open order #00000000</a></li>'}</ul>`);
  if (pathname === '/market' && searchParams.get('view') === 'all' && !faults.linkToNext) parts.push('<script>for(const a of document.querySelectorAll(\'a[href="#list"]\'))a.remove()</script>');
  if (pathname === `/orders/${ORDER}`) parts.push(`${faults.noWayToBrand ? '<p>Stand-in</p>' : '<a href="/brand/standin-brand">Stand-in</a><button>Open conversation</button>'}<p>Total ₦97,500.00${faults.unexplained ? '' : ' Includes ₦2,500.00 delivery'}</p>`);
  if (pathname === '/settings/delete-account') parts.push(faults.oldAddress ? '<h2>Page Not Found</h2>' : '<script>history.replaceState(null,"","/settings?tab=account-security")</script>');
  if (pathname === '/settings' && searchParams.get('tab') === 'privacy') parts.push(`<main><button id="cookies" onclick="choose.hidden=false;pick.focus()">Change cookie settings</button><div role="dialog" id="choose" aria-label="Choose your cookies" hidden><h2 id="pick" tabindex="-1">Choose your cookies</h2></div></main><script>addEventListener('keydown',e=>{if(e.key==='Escape'&&!choose.hidden){choose.hidden=true;${faults.cookiesDropFocus ? '' : 'cookies.focus()'}}})</script>`);
  return parts;
}

/** Tab titles that these replays look at. Null leaves the title to the other pages. */
export function fourthTitle(pathname, faults) {
  if (/^\/orders\/./.test(pathname)) return faults.plainOrderTitle ? 'ARU' : 'Order | ARU';
  if (pathname === '/live-check-no-such-page') return 'Page not found | ARU';
  if (pathname === '/brand/the02liners') return faults.lateBrandTitle ? 'ARU' : 'The 02 Liners on ARU';
  return null;
}
