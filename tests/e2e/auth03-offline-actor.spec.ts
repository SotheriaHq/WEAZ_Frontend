import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:5179';
const fixtureApi = 'https://audit-fixture.invalid';
const actors = {
  shopper: {sub:'11111111-1111-4111-8111-111111111111',sid:'11111111-1111-4111-8111-222222222222',authVersion:1,role:'User'},
  brand: {sub:'33333333-3333-4333-8333-333333333333',sid:'33333333-3333-4333-8333-444444444444',authVersion:1,role:'Brand'},
  newShopperSession: {sub:'11111111-1111-4111-8111-111111111111',sid:'11111111-1111-4111-8111-555555555555',authVersion:1,role:'User'},
};
const identity = (actor: typeof actors.shopper) => [actor.sub,actor.sid,actor.authVersion,actor.role].join(':');
const syntheticToken = (actor: typeof actors.shopper) => 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify(actor)).toString('base64url') + '.fixture';
const tokens = Object.fromEntries(Object.entries(actors).map(([k,v]) => [k,syntheticToken(v)]));

// The loopback document imports the actual production queue, transport and identity
// modules. No real login, account, app API, provider, or external browser is used.
const fixtureDocument = `<!doctype html><html><body><main>AUTH03 isolated queue fixture</main><script type="module">
import { OfflineComments } from '/src/lib/offlineComments.ts';
import { OfflineThreads } from '/src/lib/offlineThreads.ts';
import { persistAccessToken, dropStoredAccessToken, getApiSecurityIdentity } from '/src/api/httpClient.ts';
import { env } from '/src/config/env.ts';
if (env.apiBaseUrl !== 'https://audit-fixture.invalid' || env.api.withCredentials) throw Error('Invalid test API boundary');
window.auth03Fixture = {
  actor(token) { dropStoredAccessToken(); if (token) persistAccessToken(token); return getApiSecurityIdentity(); },
  enqueue(label) {
    OfflineComments.enqueue('COLLECTION_MEDIA', label+'-comment', 'synthetic queued '+label);
    OfflineThreads.enqueueCollectionToggle(label+'-collection');
    OfflineThreads.enqueueCollectionMediaToggle(label+'-media');
  },
  async flush() { await Promise.all([OfflineComments.flush(),OfflineThreads.flush()]); },
  queue() {
    return ['offline_comment_queue_v1','offline_thread_queue_v1'].map(key =>
      JSON.parse(localStorage.getItem(key) || '[]').map(item => item.ownerId));
  },
};
</script></body></html>`;

type Fixture = {actor(token:string|null):string|null;enqueue(label:string):void;flush():Promise<void>;queue():string[][]};
type BrowserWindow = Window & {auth03Fixture?:Fixture};

test('AUTH03 offline comments and likes cannot replay under the next account or new session', async ({page,context}) => {
  const requests: {target:string;actor:string;method:string}[] = [];
  const external: string[] = [];
  const unexpected: string[] = [];
  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route('**/*', async route => {
    const req=route.request(),url=new URL(req.url()),method=req.method();
    if(url.origin===origin&&url.pathname==='/auth03-fixture'&&method==='GET') {
      return route.fulfill({status:200,contentType:'text/html',body:fixtureDocument});
    }
    if(url.origin===origin&&url.pathname==='/favicon.ico'&&method==='GET') return route.fulfill({status:204});
    if(url.origin===origin&&['GET','HEAD'].includes(method)&&['script','stylesheet','font','image','document'].includes(req.resourceType())) return route.continue();
    if(url.protocol==='data:'||url.protocol==='blob:') return route.continue();
    if(url.origin!==fixtureApi){external.push(url.origin);return route.abort('blockedbyclient');}
    const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type,x-client-event-id'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    const known=/^\/api\/v1\/collections\/media\/(shopper|brand)-comment\/comments$/.test(url.pathname)||
      /^\/collections\/(shopper|brand)-collection\/reactions\/thread$/.test(url.pathname)||
      /^\/collections\/media\/(shopper|brand)-media\/reaction\/thread$/.test(url.pathname);
    if(!known||method!=='POST'){unexpected.push(method+' '+url.pathname);return route.fulfill({status:403,headers,body:'fixture denies unexpected request'});}
    const auth=(await req.allHeaders()).authorization;
    const actor=Object.keys(tokens).find(key=>auth==='Bearer '+tokens[key])??'unknown';
    const target=url.pathname.includes('shopper-')?'shopper':'brand';
    requests.push({target,actor,method});
    return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({success:true,statusCode:200,message:'OK',data:{id:'synthetic',threads:1,threaded:true,dislikes:0}})});
  });
  await page.goto('/auth03-fixture');
  await expect.poll(()=>page.evaluate(()=>!!(window as BrowserWindow).auth03Fixture)).toBe(true);
  await context.setOffline(true);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
  expect(await page.evaluate(token=>(window as BrowserWindow).auth03Fixture!.actor(token),tokens.shopper)).toBe(identity(actors.shopper));
  await page.evaluate(async()=>{const f=(window as BrowserWindow).auth03Fixture!;f.enqueue('shopper');await f.flush();});
  expect(await page.evaluate(()=> (window as BrowserWindow).auth03Fixture!.queue())).toEqual([[identity(actors.shopper)],[identity(actors.shopper),identity(actors.shopper)]]);
  expect(requests).toEqual([]);
  // Deliberately leave the previous actor's durable records in the browser: this
  // is stronger than relying on explicit logout cleanup alone.
  expect(await page.evaluate(token=>(window as BrowserWindow).auth03Fixture!.actor(token),tokens.brand)).toBe(identity(actors.brand));
  await page.evaluate(async()=>{const f=(window as BrowserWindow).auth03Fixture!;f.enqueue('brand');await f.flush();});
  expect(requests).toEqual([]);
  await context.setOffline(false);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(true);
  // Positive control: the next actor's own queued work must actually traverse
  // the real transport and be accepted only by the synthetic intercepted API.
  await expect.poll(()=>requests.length).toBe(3);
  expect(requests.every(x=>x.target==='brand'&&x.actor==='brand'&&x.method==='POST')).toBe(true);
  await expect.poll(()=>page.evaluate(()=> (window as BrowserWindow).auth03Fixture!.queue())).toEqual([[identity(actors.shopper)],[identity(actors.shopper),identity(actors.shopper)]]);
  await page.evaluate(async()=>{await (window as BrowserWindow).auth03Fixture!.flush();});
  // Even the original user returning under a different server session cannot
  // replay the old session's queued comment or likes.
  expect(await page.evaluate(token=>(window as BrowserWindow).auth03Fixture!.actor(token),tokens.newShopperSession)).toBe(identity(actors.newShopperSession));
  await page.evaluate(async()=>{await (window as BrowserWindow).auth03Fixture!.flush();});
  expect(requests).toHaveLength(3);
  expect(requests.every(x=>x.target==='brand'&&x.actor==='brand')).toBe(true);
  expect(external).toEqual([]);
  expect(unexpected).toEqual([]);
});
