import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4183';
const profile={id:'11111111-1111-4111-8111-111111111111',type:'REGULAR',role:'SuperAdmin',email:'admin@example.test',firstName:'Synthetic',lastName:'Admin',username:'fixture-admin',isEmailVerified:true,mustResetPassword:false};
const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:profile.id})).toString('base64url')+'.sig';
const overview={currency:'NGN',gmv:500000,totalCommissions:50000,totalPayouts:200000,totalRefunds:10000,pendingPayouts:3,activeEscrowHolds:4,unresolvedReconciliationItems:123456789,recentRuns:[{id:'run-fixture',scope:'LEDGER_INTEGRITY',status:'COMPLETED',startedAt:'2026-12-28T10:05:06Z',_count:{items:1}}],recentDocuments:[]};
const policy={id:'policy-fixture',orderType:'STANDARD_ORDER',scope:'PLATFORM',brandId:null,currency:'NGN',releaseMode:'HOLD_UNTIL_DELIVERY',upfrontReleaseEnabled:false,upfrontReleasePercent:0,settlementDelayHours:48,autoReleaseDays:7,finalReleaseTrigger:'DELIVERY_CONFIRMED',isActive:true,isDefault:true,effectiveFrom:'2026-12-28T10:05:06Z',effectiveTo:null};

async function fixture(page:Page){
  const deniedWrites:string[]=[];
  const served={refresh:0,profile:0,overview:0,policies:0,refunds:0,captures:0};
  await page.addInitScript(({profile,token})=>{
    const consent=JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,thirdPartySignIn:false,updatedAt:'2026-12-01T00:00:00Z'});
    localStorage.setItem('aru.consent.v1',consent);
    localStorage.setItem('aru.consent',JSON.stringify({version:1,decidedAt:new Date().toISOString(),analytics:false,thirdPartySignIn:false}));
    localStorage.setItem('wiez.consent',consent);
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  },{profile,token});
  await page.routeWebSocket(/.*/, socket=>socket.close());
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
    if(url.origin===origin&&['GET','HEAD'].includes(method)&&(['document','script','stylesheet','font','image','media'].includes(req.resourceType())||path==='/version.json'))return route.continue();
    if(url.protocol==='data:'||url.protocol==='blob:')return route.continue();
    if(req.resourceType()==='document'||![origin,'https://audit-fixture.invalid','https://api.weaz.me'].includes(url.origin))return route.abort('blockedbyclient');
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({success:true,statusCode:200,message:'OK',data})});
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')){served.refresh++;return ok({accessToken:token,user:profile});}
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/me')){served.profile++;return ok({user:profile,...profile});}
    if(!['GET','HEAD'].includes(method)){if(path.includes('/admin/finance/')) deniedWrites.push(path);return route.abort();}
    if(path.endsWith('/users/me'))return ok(profile);
    if(path.endsWith('/admin/custom-order-queue/refunds')){served.refunds++;return ok({refunds:[],nextCursor:null});}
    if(path.endsWith('/admin/subscriptions/compensations')){served.captures++;return ok({captures:[],nextCursor:null,serverNow:'2026-12-28T10:05:06Z'});}
    if(path.endsWith('/admin/finance/standard-delivery-pilot/capability'))return ok({standardDeliveryPilotAvailable:false,activePermit:null});
    if(path.endsWith('/admin/finance/overview')){served.overview++;return ok(overview);}
    if(path.endsWith('/admin/finance/settlement-policies')){served.policies++;return ok([policy]);}
    if(path.endsWith('/admin/brands'))return ok({items:[],total:0});
    if(path.includes('/notifications'))return ok({items:[],total:0,unreadCount:0});
    return ok({});
  });
  return {deniedWrites,served};
}

for(const width of [390,840,1280]){
  test(`Admin finance dates and metric/header containment at ${width}px`, async ({page})=>{
    await page.setViewportSize({width,height:900});
    const {deniedWrites,served}=await fixture(page);
    page.on('pageerror',error=>console.log('Synthetic finance render exception',error.message));
    await page.goto('/admin/finance');
    const consent=page.getByRole('button',{name:'Reject optional'});
    if(await consent.isVisible())await consent.click();
    const heading=page.getByRole('heading',{name:'Finance Console'});
    try {
      await expect(heading).toBeVisible();
    } catch(error) {
      console.log('Synthetic finance fixture gate',new URL(page.url()).pathname,JSON.stringify(served));
      console.log('Synthetic finance visible headings',await page.getByRole('heading').allTextContents());
      throw error;
    }
    await expect.poll(()=>served.overview,{message:'Finance overview fixture requested'}).toBeGreaterThan(0);
    await expect.poll(()=>served.refunds,{message:'Typed refund fixture requested'}).toBeGreaterThan(0);
    await expect.poll(()=>served.captures,{message:'Typed compensation fixture requested'}).toBeGreaterThan(0);
    await expect(page.getByText('No custom-order refunds need reconciliation.',{exact:true})).toBeVisible();
    await expect(page.getByText('No subscription captures require compensation.',{exact:true})).toBeVisible();
    await expect(page.getByText('28 Dec 2026, 10:05:06',{exact:true})).toBeVisible();
    const label=page.getByText('Unresolved reconciliation',{exact:true});
    const chip=label.locator('..');
    await expect(chip.getByText('123456789',{exact:true})).toBeVisible();
    const geometry=await chip.evaluate(el=>{
      const box=el.getBoundingClientRect();const children=Array.from(el.children).map(c=>({rect:c.getBoundingClientRect().toJSON(),overflow:c.scrollWidth-c.clientWidth}));
      return {box:box.toJSON(),children,overflow:el.scrollWidth-el.clientWidth};
    });
    expect(geometry.overflow).toBeLessThanOrEqual(1);
    for(const c of geometry.children){expect(c.rect.left).toBeGreaterThanOrEqual(geometry.box.left-1);expect(c.rect.right).toBeLessThanOrEqual(geometry.box.right+1);expect(c.overflow).toBeLessThanOrEqual(1);}
    const desc=page.getByText('Admin source of truth for captured payments, escrow, ledger activity, commission rules, reconciliation, and generated finance documents.',{exact:true});
    await expect(desc).toBeVisible();
    const dims=await desc.evaluate(el=>({width:el.getBoundingClientRect().width,overflow:el.scrollWidth-el.clientWidth,header:el.closest('header')!.getBoundingClientRect().width}));
    expect(dims.width).toBeGreaterThanOrEqual(Math.min(200,dims.header-2));
    expect(dims.overflow).toBeLessThanOrEqual(1);
    expect(await page.getByRole('button',{name:/Run ledger check/}).isVisible()).toBe(true);
    await page.goto('/admin/finance/settlement-policies');
    await expect.poll(()=>served.policies,{message:'Settlement policy fixture requested'}).toBeGreaterThan(0);
    await expect(page.getByText('28 Dec 2026, 10:05:06',{exact:true})).toBeVisible();
    await expect(page.getByText('to Not set',{exact:true})).toBeVisible();
    expect(deniedWrites).toEqual([]);
  });
}
