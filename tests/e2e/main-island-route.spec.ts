import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4193';
const wait = () => { let release!: () => void; const pending = new Promise<void>(done => { release = done; }); return {pending,release}; };
const user = { id:'22222222-2222-4222-8222-222222222222',type:'REGULAR',role:'USER',firstName:'Fixture',lastName:'Shopper',username:'fixtureisland',isEmailVerified:true,gender:'MAN',email:'synthetic@example.invalid' };
const visitor = {...user,id:'44444444-4444-4444-8444-444444444444',username:'fixturevisitor'};
const catalogueBrand = {...visitor,type:'BRAND',username:'fixturebrand',brandFullName:'Fixture Brand',description:'Synthetic catalogue fixture',isStoreOpen:true,storeStatus:'OPEN',country:'Nigeria',state:'Lagos',city:'Lagos',location:null,bannerImage:null,logoImage:null,socialLinks:{},contactInfo:{email:null},tags:[],verified:true,verificationStatus:'APPROVED',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'};

async function installMocks(page:Page, signedIn=false, notificationItems: Record<string, unknown>[] = []) {
  const runwayChunk = wait(); const runwayFeed = wait(); let chunkStarted = false; let feedStarted = false; let notificationReadWrites = 0;
  const token = 'eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:user.id,sid:'33333333-3333-4333-8333-333333333333',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  if(signedIn) await page.addInitScript(({profile,tokenValue})=>{localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);localStorage.setItem('ARU_USER',JSON.stringify(profile));},{profile:user,tokenValue:token});
  await page.route('**/*',async route=>{
    const request=route.request();const url=new URL(request.url());const path=url.pathname;
    if(url.origin===origin && /\/assets\/Runway-[^/]+\.js$/.test(path)) {chunkStarted=true;await runwayChunk.pending;return route.continue();}
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(request.resourceType()))) return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':request.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(request.method()==='OPTIONS') return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/me')||path.endsWith('/auth/profile')) return signedIn ? ok({accessToken:token,user,...user}) : route.fulfill({status:401,headers});
    if(path.endsWith('/users/me/profile')) return ok(user);
    if(path.includes(visitor.id)) {
      if(!notificationItems.length) return ok(visitor);
      if(path.includes('/collections')||path.includes('/designs')||path.includes('/products')||path.includes('/reviews'))return ok({items:[],hasNextPage:false,endCursor:null});
      return ok(catalogueBrand);
    }
    if(path.endsWith('/collections/market')) {feedStarted=true;await runwayFeed.pending;return ok({items:[],hasNextPage:false,nextCursor:null});}
    if(path.endsWith('/feed/categories'))return ok({categories:[]});
    if(path.endsWith('/market/page'))return ok({sections:[],epoch:'fixture'});
    if(path.endsWith('/market/catalog'))return ok({items:[],total:0,hasNextPage:false,nextCursor:null});
    if(path.endsWith('/market/facets'))return ok({categories:[],audiences:[],colors:[],sizes:[]});
    if(path.endsWith('/notifications/unread-count'))return ok({count:notificationItems.filter(item=>!item.isRead).length});
    if(path.endsWith('/notifications') && request.method()==='GET')return ok({items:notificationItems,hasNextPage:false,endCursor:null});
    if(/\/notifications\/(?:[^/]+\/read|mark-all-read)$/.test(path) && request.method()!=='GET'){notificationReadWrites++;return ok({success:true});}
    if(path.includes('/notification'))return ok({items:[],unreadCount:0,total:0});
    if(path.includes('/saved')||path.includes('/designs/user/')||path.includes('/collections/user/'))return ok({items:[],hasNextPage:false});
    if(['image','font','media'].includes(request.resourceType()))return route.abort();
    return ok({});
  });
  return {runwayChunk,runwayFeed,chunkStarted:()=>chunkStarted,feedStarted:()=>feedStarted,notificationReadWrites:()=>notificationReadWrites};
}

type Frame = {ms:number;path:string;selected:string;oldVisible:boolean;targetVisible:boolean;markerX:number|null};
async function beginFrames(page:Page) {
  await page.evaluate(()=>{
    const frames:Frame[]=[]; const begin=performance.now();
    const visible=(el:Element|null)=>Boolean(el&&el.getBoundingClientRect().width&&el.getBoundingClientRect().height&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none');
    const capture=()=>{
      const active=document.querySelector('nav[aria-label="Primary navigation"] button[aria-current="page"]');
      const runway=document.querySelector('[data-primary-route-shell="runway"], [aria-label="Loading runway"]');
      const chrome=document.querySelector('button[aria-label="Search"].fixed, [aria-label="Search"].pointer-events-auto');
      const old=document.querySelector('[role="group"][aria-label="Audience"]');
      const marker=document.querySelector('nav[aria-label="Primary navigation"] .island-glide');
      frames.push({ms:Math.round(performance.now()-begin),path:location.pathname,selected:active?.getAttribute('aria-label')??'',oldVisible:visible(old),targetVisible:visible(runway)||visible(chrome),markerX:visible(marker)?marker!.getBoundingClientRect().x:null});
      if(frames.length<450)requestAnimationFrame(capture);
    };
    (window as unknown as {routeFrames:Frame[]}).routeFrames=frames;requestAnimationFrame(capture);
  });
}
const framesOf=(page:Page)=>page.evaluate(()=>(window as unknown as {routeFrames:Frame[]}).routeFrames);

for(const width of [320,360,390,430]) test(`mobile route commit and first shell at ${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:800});
  if(width===320)await page.emulateMedia({reducedMotion:'reduce'});
  const mock=await installMocks(page);
  try {
    await page.goto('/market');
    const consent=page.getByRole('button',{name:'Reject optional'});if(await consent.isVisible())await consent.click();
    const nav=page.getByRole('navigation',{name:'Primary navigation'});
    const market=nav.getByRole('button',{name:'Market',exact:true});const runway=nav.getByRole('button',{name:'Runway',exact:true});
    await expect(market).toHaveAttribute('aria-current','page');await expect(page.getByRole('group',{name:'Audience'})).toBeVisible();
    await beginFrames(page);const press=await runway.boundingBox();if(!press)throw new Error('Runway control unavailable');
    await page.mouse.move(press.x+press.width/2,press.y+press.height/2);await page.mouse.down();
    await page.waitForTimeout(120);const preClick=await framesOf(page);const clickAt=preClick.at(-1)?.ms??0;
    await page.mouse.up();
    await expect.poll(mock.chunkStarted,{timeout:10000}).toBe(true);
    await page.waitForTimeout(180);
    const duringChunk=await framesOf(page);
    mock.runwayChunk.release();
    await expect.poll(mock.feedStarted,{timeout:10000}).toBe(true);
    await expect(page.getByLabel('Loading runway')).toBeVisible({timeout:10000});
    const duringFeed=await framesOf(page);
    mock.runwayFeed.release();
    await expect(runway).toHaveAttribute('aria-current','page');
    await info.attach('route-frames.json',{body:JSON.stringify({width,clickAt,preClick,duringChunk,duringFeed}),contentType:'application/json'});
    const firstSelected=duringChunk.find(frame=>frame.selected==='Runway');
    const firstTarget=duringChunk.find(frame=>frame.targetVisible&&!frame.oldVisible);
    const initialMarker=preClick.find(frame=>frame.markerX!==null)?.markerX;
    const firstMarkerMove=duringChunk.find(frame=>initialMarker!==undefined&&initialMarker!==null&&frame.markerX!==null&&Math.abs(frame.markerX-initialMarker)>1.5);
    console.log(JSON.stringify({width,clickAt,firstSelected,firstTarget,firstMarkerMove}));
    expect(preClick.every(frame=>frame.selected==='Market'&&frame.oldVisible)).toBe(true);
    expect(preClick.filter(frame=>frame.markerX!==null).every(frame=>initialMarker!==undefined&&initialMarker!==null&&Math.abs(frame.markerX!-initialMarker)<=1.5)).toBe(true);
    expect(firstSelected).toBeDefined();expect(firstTarget).toBeDefined();
    expect(firstTarget!.ms-firstSelected!.ms).toBeLessThanOrEqual(34);
    expect(firstSelected!.ms-clickAt).toBeLessThan(250);
    expect(duringChunk.filter(frame=>frame.selected==='Runway').every(frame=>!frame.oldVisible&&frame.targetVisible)).toBe(true);
    // Keyboard and Back must choose the route, not a stale optimistic marker.
    await market.focus();await page.keyboard.press('Enter');await expect(market).toHaveAttribute('aria-current','page');await page.goBack();await expect(runway).toHaveAttribute('aria-current','page');
  } finally {mock.runwayChunk.release();mock.runwayFeed.release();}
});

test('rapid switch and Back preserve route selection while a target chunk is pending',async({page})=>{
  await page.setViewportSize({width:390,height:800});const mock=await installMocks(page);
  try{await page.goto('/market');const consent=page.getByRole('button',{name:'Reject optional'});if(await consent.isVisible())await consent.click();
    const nav=page.getByRole('navigation',{name:'Primary navigation'});const market=nav.getByRole('button',{name:'Market',exact:true});const runway=nav.getByRole('button',{name:'Runway',exact:true});
    await expect(market).toHaveAttribute('aria-current','page');await runway.click();await expect.poll(mock.chunkStarted).toBe(true);await market.click();await expect(market).toHaveAttribute('aria-current','page');
    mock.runwayChunk.release();mock.runwayFeed.release();await expect(page.getByRole('group',{name:'Audience'})).toBeVisible();await expect(market).toHaveAttribute('aria-current','page');await page.goBack();await expect(runway).toHaveAttribute('aria-current','page');
  } finally{mock.runwayChunk.release();mock.runwayFeed.release();}
});

test('own and visitor profile routes derive selection from actual actor identity',async({page})=>{
  await page.setViewportSize({width:430,height:800});const mock=await installMocks(page,true);mock.runwayChunk.release();mock.runwayFeed.release();
  await page.goto('/profile');const consent=page.getByRole('button',{name:'Reject optional'});if(await consent.isVisible())await consent.click();
  const nav=page.getByRole('navigation',{name:'Primary navigation'});const selected=nav.getByRole('button',{name:'Profile',exact:true});await expect(selected).toHaveAttribute('aria-current','page');
  await page.goto(`/profile/${visitor.id}`);await expect(nav).toBeVisible();await expect(selected).not.toHaveAttribute('aria-current','page');
});

test('already-read bag catalogue entity opens Store and Back restores its exact keyboard opener', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 936 });
  const createdAt = new Date().toISOString();
  const notificationItems = [
    { id: 'fixture-read-bag', type: 'BAG_ITEM_ADDED', message: 'Your fixture garment was bagged.', createdAt,
      isRead: true, targetUrl: '/bag', payload: { productId: '55555555-5555-4555-8555-555555555555', productName: 'Fixture garment', brandId: visitor.id, brandName: 'Fixture Brand' } },
    { id: 'fixture-unread-bag', type: 'BAG_ITEM_ADDED', message: 'Another fixture garment was bagged.', createdAt,
      isRead: false, targetUrl: '/bag', payload: { productId: '66666666-6666-4666-8666-666666666666', productName: 'Another fixture garment', brandId: '77777777-7777-4777-8777-777777777777', brandName: 'Other Fixture Brand' } },
  ];
  const mock = await installMocks(page, true, notificationItems);
  mock.runwayChunk.release(); mock.runwayFeed.release();
  page.on('pageerror', (error) => console.log('STORE-TAB-DIAG pageerror', error.message));
  page.on('console', (message) => { if (message.type() === 'error') console.log('STORE-TAB-DIAG console', message.text().slice(0, 300)); });
  await page.goto('/notifications');
  const consent = page.getByRole('button', { name: 'Reject optional' });
  if (await consent.isVisible()) await consent.click();
  const readRow = page.getByRole('group', { name: /^Read notification: Your fixture garment was bagged/ });
  const unreadRow = page.getByRole('group', { name: /^Unread notification: Another fixture garment was bagged/ });
  const catalogue = readRow.getByRole('button', { name: "Open Fixture Brand's catalogue" });
  await expect(catalogue).toBeVisible();
  await expect(unreadRow).toBeVisible();
  await catalogue.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/profile/${visitor.id}?tab=Store`);
  try {
    await expect(page.getByRole('tab', { name: /^Store/ })).toHaveAttribute('aria-selected', 'true', { timeout: 15000 });
  } catch (error) {
    console.log('STORE-TAB-DIAG url', page.url());
    console.log('STORE-TAB-DIAG aria', (await page.locator('body').ariaSnapshot()).slice(0, 6000));
    throw error;
  }
  await page.goBack();
  await expect(page).toHaveURL('/notifications');
  await expect(catalogue).toBeFocused({ timeout: 10000 });
  await expect(readRow).toBeVisible();
  await expect(unreadRow).toBeVisible();
  expect(mock.notificationReadWrites()).toBe(0);
});
