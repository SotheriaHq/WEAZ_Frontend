// Stand-in pages for flows/demos.mjs, in their healthy state unless a fault is planted.
const API = 'https://api.weaz.me';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 86_400_000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();

const disputes = (faults) => [
  { id: id(81), status: 'OPEN', claimedByAdminId: null, claimDueAt: at(-1), claimOverdue: !faults.lateUnmarked },
  { id: id(82), status: 'IN_PROGRESS', claimedByAdminId: id(12), claimDueAt: at(-3), claimOverdue: false, decisionDueAt: at(4), decisionOverdue: false },
];

export function demoApi(path, role, faults, query) {
  if (role === 'shopper' && path === '/notifications/settings') return { orders: { placed: true, statusChanges: false } };
  if (role === 'brand' && path === '/store/wallet') return { currency: 'NGN', brandId: id(1), summary: { availableForPayout: 0 }, paymentAccount: null };
  if (role === 'admin' && path === '/admin/dispute-queue') {
    const rows = disputes(faults); const kind = query.get('ownership');
    const items = kind === 'overdue' ? rows.slice(0, 1) : kind === 'unclaimed' ? rows.filter((row) => !row.claimedByAdminId) : rows;
    return { items, counts: { overdue: faults.wrongCount ? 3 : 1, unclaimed: 1, mine: 0 } };
  }
  return null;
}

const PAYOUT = (token, faults) => `<button id="ask">Request payout ›</button><div role="dialog" id="pay" hidden><h2>Request payout</h2><p id="can"></p>
  <div id="how"><input id="sum" aria-label="Payout amount"><p role="alert" id="no"></p><button id="look" disabled>Review payout</button></div>
  <div id="see" hidden><dl><div><dt>Amount</dt><dd class="a"></dd></div><div><dt>Fee</dt><dd>₦0.00</dd></div><div><dt>You receive</dt><dd class="a"></dd></div><div><dt>To</dt><dd id="to"></dd></div></dl><button id="edit">Change amount</button></div><button id="stop">Cancel</button></div>
  <script>{const $=(n)=>document.getElementById(n);const money=(n)=>'₦'+Number(n).toLocaleString('en-NG',{minimumFractionDigits:2});
  $('ask').onclick=()=>fetch('${API}/store/wallet',{headers:{Authorization:'${token}'}}).then(r=>r.json()).then(({data:w})=>{const max=w.summary.availableForPayout;$('pay').hidden=false;$('can').textContent='Available to pay out: '+money(max);$('to').textContent=w.paymentAccount.bankName+' • '+w.paymentAccount.maskedAccountNumber;
  $('sum').oninput=()=>{const n=Number($('sum').value);$('no').textContent=n<5000&&!${Boolean(faults.anyPayout)}?'The minimum payout is '+money(5000)+'.':n>max?'You can pay out up to '+money(max)+'.':'';$('look').disabled=Boolean($('no').textContent)}});
  $('look').onclick=()=>{for(const a of document.querySelectorAll('.a'))a.textContent=money($('sum').value);$('how').hidden=true;$('see').hidden=false};
  $('edit').onclick=()=>{$('how').hidden=false;$('see').hidden=true};$('stop').onclick=()=>{$('pay').hidden=true}}</script>`;

export function demoTablePages({ pathname, searchParams }, faults, role, token) {
  const parts = [];
  if (role === 'shopper' && searchParams.get('notificationSection') === 'commerce') parts.push(`<button role="switch" aria-label="Order placed" aria-checked="${!faults.switchLies}">s</button><button role="switch" aria-label="Order updates" aria-checked="false">s</button>`);
  if (role === 'brand' && pathname === '/studio' && searchParams.get('tab') === 'finance') parts.push(PAYOUT(token, faults));
  if (role === 'shopper' && pathname === `/orders/${id(40)}`) parts.push(`<section id="undo" aria-label="Cancel this order" hidden><p>You can cancel: <span id="left"></span></p><button>Cancel order</button></section><script>fetch('${API}/store/orders/${id(40)}',{headers:{Authorization:'${token}'}}).then(r=>r.json()).then(({data:o})=>{const m=Math.floor((new Date(o.cancellableUntil)-Date.now())/60000);if(o.cancellableUntil&&(m>0||${Boolean(faults.lateCancel)})){left.textContent='1 hour '+(m-60)+' minutes left';undo.hidden=false}})</script>`);
  if (pathname === '/admin/disputes') parts.push(`<div role="tablist"><button role="tab" onclick="${faults.deafTab ? '' : "calm.hidden=true"}">Overdue 1</button></div><table><tbody><tr><td>Unclaimed — overdue</td></tr><tr id="calm"><td>${faults.deafTab ? 'Decision — overdue' : 'Claimed'}</td></tr></tbody></table>`);
  if (pathname === '/admin/orders' && faults.wideAdmin) parts.push('<p style="width:700px;background:#eee">Orders</p>');
  if (pathname === '/market') parts.push(`<main><span style="color:${faults.greyPrice ? '#333' : '#4e11b8'};font-weight:700">₦95,000</span> <del style="color:${faults.purpleOld ? '#4e11b8' : '#555'}">₦99,000</del></main>`);
  if (pathname === '/login') parts.push(`<input type="email" style="border:1px solid #ddd;border-radius:12px;outline:none" ${faults.ringField ? 'onfocus="this.style.boxShadow=\'0 0 0 2px #7c3aed\'"' : ''}>`);
  if (pathname === '/runway') parts.push(`<button onclick="this.textContent=this.textContent==='Gallery view'?'Stage view':'Gallery view';if(${Boolean(faults.losesPlace)})step(1)">Gallery view</button>`);
  if (pathname === '/runway') parts.push(`<main><div class="desktop-runway-media-strip-items"><button aria-current="true" style="border:2px solid ${faults.litPhoto ? '#7c3aed' : 'transparent'}">Photo 1</button></div><p id="range" style="color:#4e11b8;font-weight:700;width:${faults.brokenRange ? 90 : 300}px">₦85,000 – ₦120,000</p>
    <div style="position:fixed;left:300px;top:300px"><button aria-label="Unmute" style="width:44px;height:44px">s</button><button aria-label="Threads" style="width:44px;height:44px;${faults.soundCovers ? 'margin-left:-30px' : ''}">t</button></div>
    <span class="desktop-runway-scroll-cue" style="position:fixed;left:${faults.cueCovers ? 310 : 500}px;top:310px">Scroll to explore</span><div class="desktop-runway-guide-spotlight" style="position:fixed;left:0;top:0;width:20px;height:20px;box-shadow:0 0 0 200px rgba(0,0,0,.01)${faults.litSpot ? ',0 0 0 2px #7c3aed' : ''}"></div></main>${faults.faintTyping ? '<style>.hint:not(:placeholder-shown){color:#fff}</style>' : ''}`);
  if (pathname === '/brand/the02liners' && searchParams.get('tab') === 'Us') parts.push(`<main><section style="max-width:800px"><img alt="" width="${faults.halfBanner ? 400 : 800}" height="80" style="max-width:100%"><h2>About</h2></section></main>`);
  if (pathname.startsWith('/p/')) parts.push(`<main><button aria-pressed="true" aria-label="Indigo" style="border:2px solid ${faults.litColour ? '#10b981' : 'transparent'}">I</button><img alt="" width="400" height="300" style="max-width:100%;border-radius:${faults.squarePhoto ? 0 : 12}px"></main>`);
  return parts;
}
