import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4191';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const queueOrders=Array.from({length:5},(_,i)=>({
  id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),sourceTitle:'Synthetic queue order '+(i+1),
  status:'PENDING_BRAND_ACCEPTANCE',paymentStatus:'PAID',sourceType:'DESIGN',
  buyer:{name:'Fixture buyer '+(i+1)},buyerPriceSummary:{grandTotal:95000+i*1000,currency:'NGN'},
  queue:{lane:i===0?'UP_NEXT':'PENDING',canCancel:true}
}));
const names=['Handwoven ceremony collection with a deliberately long complete label','Indigo after-hours wardrobe collection with a second long title'];
const collections=names.map((title,i)=>({
  id:`collection-${i}`,title,name:title,status:i===0?'PUBLISHED':'DRAFT',storedStatus:i===0?'PUBLISHED':'DRAFT',
  visibility:'PUBLIC',owner:{id:brandId,firstName:'Fixture'},coverImage:cover,isAvailableInStore:true,linkedProductCount:2,
  catalogEligibleProductCount:i===0?2:0,updatedAt:'2026-01-01T16:00:00Z',
}));
async function installOwnerMocks(page:Page, initialMode: "loaded" | "empty" | "failed" = "loaded"){
  let mode = initialMode;
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  },{profile:user,tokenValue:token});
  await page.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());const path=url.pathname;
    if(path==='/fixture-owner-banner.svg'||path==='/fixture-owner-logo.svg'){
      const source=path.includes('banner')?banner:cover;
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(source.slice(source.indexOf(',')+1))});
    }
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/custom-orders/messages/summaries'))return ok({items:[]});
    if(!['GET','HEAD'].includes(req.method())&&!path.endsWith('/auth/refresh'))return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/verification'))return ok({verificationStatus:'APPROVED'});
    if(path.endsWith('/store-collections/user/'+brandId)){
      if(mode==='failed')return route.fulfill({status:500,headers,contentType:'application/json',body:'{"message":"Fixture failure"}'});
      return ok({items:mode==='empty'?[]:collections,hasNextPage:false});
    }
    if(path.includes('/custom-orders/queue/brands/')) return ok({brandId,counts:{PENDING:4,UP_NEXT:1,ACTIVE:0,IN_DELIVERY:0},capacity:{tierKey:'STANDARD',active:1,inDelivery:1,queueJumpAllowed:false},queueJumpEnabled:false,intakeBlocked:false,intakeAllowed:true,jumpAvailable:false,openOrderCount:0,serverNow:'2026-12-24T10:00:00Z'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.endsWith('/dashboard/analytics'))return ok({currency:'NGN',salesChart:[{date:'2026-12-01',amount:12300}],topProducts:[],recentOrders:[]});
    if(path.endsWith('/dashboard/overview'))return ok({currency:'NGN',totalRevenue:0,totalOrders:0,actionRequired:[]});
    if(path.endsWith('/brands/'+brandId+'/custom-orders')){
      const lane=url.searchParams.get('queueLane');
      if(lane)await new Promise(resolve=>setTimeout(resolve,lane==='PENDING'?650:300));
      const items=lane?queueOrders.filter(order=>order.queue.lane===lane):queueOrders;
      return ok({items,total:items.length,limit:30,page:1});
    }
    if(path.endsWith('/products')||path.includes('/orders')||path.includes('/custom-orders')||path.includes('/customer'))return ok({items:[],total:0,limit:20,summary:{},settings:{effectiveMinimumOrders:1}});

    if(path.includes('/draft'))return ok({items:[],data:[],hasNextPage:false});
    if(path.includes('/saved'))return ok({});
    if(path.includes('/notification'))return ok({items:[],unreadCount:2,total:0});
    if(path.includes('/reviews'))return ok({items:[],reviews:[],total:0,averageRating:0});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
  return () => { mode = 'loaded'; };
}
async function dismissConsent(page:Page){
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible()) await reject.click();
}
async function noHorizontalOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}


async function settleScroll(page:Page){
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    let y=window.scrollY,stable=0,frames=0;
    const frame=()=>{const current=window.scrollY;stable=Math.abs(current-y)<0.5?stable+1:0;y=current;
      if(stable>=6)return resolve();if(++frames>180)return reject(Error('Unsettled document scroll'));requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
  }));
}
for(const width of [390,1440]){
  test('Studio order types stay neutral and keyboard navigable at '+width,async({page})=>{
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page);
    await page.goto('/studio?tab=orders&orderTab=custom');
    await dismissConsent(page);
    const types=page.getByRole('navigation',{name:'Order types'});
    const custom=types.getByRole('link',{name:'Custom',exact:true});
    const standard=types.getByRole('link',{name:'Standard',exact:true});
    const assertType=async(selected:typeof custom,other:typeof custom)=>{
      await expect(selected).toHaveAttribute('aria-current','page');
      await expect(other).not.toHaveAttribute('aria-current','page');
      await expect(types.locator('[aria-current="page"]')).toHaveCount(1);
      expect(await selected.evaluate(el=>{
        const probe=document.createElement('span');
        probe.style.color='var(--text-primary)';
        el.append(probe);
        const neutral=getComputedStyle(el).color===getComputedStyle(probe).color;
        probe.remove();return neutral;
      })).toBe(true);
      expect(await other.evaluate(el=>{
        const probe=document.createElement('span');
        probe.className='text-theme-secondary';
        el.append(probe);
        const neutral=getComputedStyle(el).color===getComputedStyle(probe).color;
        probe.remove();return neutral;
      })).toBe(true);
    };
    await assertType(custom,standard);
    await standard.focus();
    await expect(standard).toBeFocused();
    await standard.press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/studio'&&url.searchParams.get('tab')==='orders'&&!url.searchParams.has('orderTab'));
    await assertType(standard,custom);
    await custom.focus();
    await expect(custom).toBeFocused();
    await custom.press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/studio'&&url.searchParams.get('tab')==='orders'&&url.searchParams.get('orderTab')==='custom');
    await assertType(custom,standard);
    await noHorizontalOverflow(page);
  });

  test('Studio custom queue five-one-zero stable shell and rapid route return at '+width,async({page})=>{
    await page.setViewportSize({width,height:820});await installOwnerMocks(page);
    await page.goto('/studio?tab=orders&orderTab=custom');await dismissConsent(page);
    const region=page.getByRole('region',{name:'Custom order list'});
    const tabs=page.getByRole('navigation',{name:'Queue categories'});
    await expect(region.getByRole('article')).toHaveCount(5,{timeout:20000});
    await expect(page.getByRole('button',{name:'Review waiting-order cancellations'})).toBeVisible();
    await tabs.scrollIntoViewIfNeeded();await settleScroll(page);
    const metric=()=>page.evaluate(()=>{
      const nav=document.querySelector('[aria-label="Queue categories"]')!;
      const list=document.querySelector('[data-stable-queue-list]')!;
      const orderTypes=document.querySelector('[aria-label="Order types"]')!;
      return {navTop:nav.getBoundingClientRect().top,navLeft:nav.getBoundingClientRect().left,
        navHeight:nav.getBoundingClientRect().height,listHeight:list.getBoundingClientRect().height,
        headerTop:orderTypes.getBoundingClientRect().top,docScroll:window.scrollY};
    });
    const before=await metric();
    const buttonWidths=await tabs.getByRole('button').evaluateAll(elements=>elements.map(el=>(el as HTMLElement).offsetWidth));
    const assertNeutralSelection=async(label:RegExp)=>{
      const selected=tabs.getByRole('button',{name:label});
      await expect(selected).toHaveAttribute('aria-pressed','true');
      await expect(tabs.getByRole('button',{pressed:true})).toHaveCount(1);
      await expect(selected).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(selected).toHaveCSS('background-image','none');
      await expect(selected).toHaveCSS('box-shadow','none');
      expect(await selected.evaluate(el=>{
        const probe=document.createElement('span');
        probe.style.color='var(--text-primary)';el.append(probe);
        const neutral=getComputedStyle(el).color===getComputedStyle(probe).color;
        probe.remove();return neutral;
      })).toBe(true);
      expect(await tabs.getByRole('button').evaluateAll(elements=>elements.map(el=>(el as HTMLElement).offsetWidth))).toEqual(buttonWidths);
    };
    await assertNeutralSelection(/^All/);
    const assertStable=async()=>{
      await settleScroll(page);const next=await metric();
      for(const key of Object.keys(before) as (keyof typeof before)[])expect(Math.abs(next[key]-before[key]),key).toBeLessThanOrEqual(2);
    };
    await tabs.getByRole('button',{name:/^Up Next/}).click();
    await expect(region).toHaveAttribute('aria-busy','true');
    await expect(region.getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Review waiting-order cancellations'})).toBeVisible();
    await expect(region.getByRole('article')).toHaveCount(1,{timeout:10000});
    await expect(region.getByText('Synthetic queue order 1')).toBeVisible();
    await assertNeutralSelection(/^Up Next/);
    await assertStable();await noHorizontalOverflow(page);
    await tabs.getByRole('button',{name:/^Active/}).click();
    await expect(region.getByRole('article')).toHaveCount(0);
    await expect(region.getByText('No custom orders match the current search and filter state.')).toBeVisible();
    await assertNeutralSelection(/^Active/);
    await assertStable();
    const obsolete=page.waitForResponse(response=>new URL(response.url()).searchParams.get('queueLane')==='PENDING');
    await tabs.getByRole('button',{name:/^Pending/}).click();
    await expect(region).toHaveAttribute('aria-busy','true');
    await tabs.getByRole('button',{name:/^All/}).click();
    await expect(region.getByRole('article')).toHaveCount(5);
    await obsolete; // the actual delayed obsolete response completed after switching tabs
    await expect(region.getByRole('article')).toHaveCount(5);
    await expect(tabs.getByRole('button',{name:/^All/})).toHaveAttribute('aria-pressed','true');
    await assertNeutralSelection(/^All/);
    await assertStable();
    await tabs.getByRole('button',{name:/^Up Next/}).click();
    await expect(region.getByRole('article')).toHaveCount(1);
    await region.getByRole('button',{name:'Open order Synthetic queue order 1'}).click();
    await expect(page).toHaveURL(/\/studio\/custom-orders\//);
    await page.goBack();
    await expect(tabs.getByRole('button',{name:/^Up Next/})).toHaveAttribute('aria-pressed','true');
    await expect(region.getByRole('article')).toHaveCount(1);
    await assertNeutralSelection(/^Up Next/);
    expect(await region.evaluate(element=>element.scrollTop)).toBe(0);
    await noHorizontalOverflow(page);
  });
}
