import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4195';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const policies = {
  brandId, shippingRegions:['nigeria','ghana'], processingTime:'3-5', shippingMethods:['standard'], returnsAccepted:true, returnWindow:'14', returnConditions:['unworn','receipt'], refundMethod:'original', responseTimeSla:'24h',
  sizeChart:{presetKey:'africa-west-south',system:'africa-west-south',url:null},
  shippingRules:{shippingMethod:'standard',shippingRates:[],orderSettings:{orderProcessingMode:'auto-confirm',orderCancellationWindow:'24h',allowOrderNotes:true},customOrderSettings:{customOrdersEnabled:true,leadTime:'4-7',rushSupported:false}},
};
const impactedTitle='An exceptionally long synthetic atelier design title for checking complete production warning text';
async function installOwnerMocks(page:Page, writes:Array<{path:string, data: any}>){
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
    if(req.method()==='PATCH'&&(path.endsWith('/store/policies')||path.endsWith('/store/profile'))){writes.push({path,data:req.postDataJSON()});return ok(path.endsWith('/store/policies')?policies:{brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[]});}
    if(!['GET','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh'))return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/store/policies/custom-order-lead-time-impact'))return ok({affectedCount:1,designCount:1,productCount:0,maxDays:4,affected:[{id:'fixture-garment',title:impactedTitle,sourceType:'DESIGN',productionLeadDays:7}]});
    if(path.endsWith('/store/policies'))return ok(policies);
    if(path.endsWith('/store/settings/general'))return ok({brandId,contactEmail:'fixture@atelier.example'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/draft'))return ok({items:[],data:[],hasNextPage:false});
    if(path.includes('/saved'))return ok({});
    if(path.includes('/notification'))return ok({items:[],unreadCount:2,total:0});
    if(path.includes('/reviews'))return ok({items:[],reviews:[],total:0,averageRating:0});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
}
async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}
for (const width of [320,360,390,1280]) {
  test(`Store Policies uses available width and preserves controls at ${width}px`,async({page},info)=>{
    const writes:Array<{path:string,data:any}>=[];
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page,writes);
    await page.goto('/settings?tab=store-policies');
    const reject=page.getByRole('button',{name:'Reject optional'});
    if(await reject.isVisible()) await reject.click();
    await expect(page.getByRole('heading',{name:'Store Policies',exact:true})).toHaveCount(1,{timeout:20000});
    const root=page.locator('.store-policy-settings-flow');
    await expect(root).toBeVisible();
    await expect(page.getByRole('heading',{name:'Set Your Policies',exact:true})).toHaveCount(0);
    const measured=await root.evaluate((el)=>({width:el.getBoundingClientRect().width,parent:el.parentElement!.getBoundingClientRect().width}));
    expect(measured.width).toBeGreaterThanOrEqual(measured.parent-2);
    if(width<500){
      const shipping=page.locator('.store-policy-section').filter({has:page.getByRole('heading',{name:'Shipping Policy',exact:true})});
      const sectionWidth=(await shipping.boundingBox())?.width??0;
      expect(sectionWidth).toBeGreaterThanOrEqual(measured.width*0.95);
    }
    const nigeria=page.getByRole('button',{name:/Nigeria/});
    const ghana=page.getByRole('button',{name:/Ghana/});
    await expect(nigeria).toHaveAttribute('aria-pressed','true');
    await expect(ghana).toHaveAttribute('aria-pressed','true');
    await ghana.click();
    await expect(ghana).toHaveAttribute('aria-pressed','false');
    const returns=page.getByRole('switch',{name:'Returns & Exchanges'});
    await returns.click();
    await expect(page.getByRole('button',{name:'Return Window'})).toHaveCount(0);
    await returns.click();
    await expect(page.getByRole('button',{name:'Return Window'})).toBeVisible();
    await page.getByRole('button',{name:'Apply Recommended'}).click();
    await expect(nigeria).toHaveAttribute('aria-pressed','true');
    await expect(ghana).toHaveAttribute('aria-pressed','false');
    await expect(page.getByRole('checkbox',{name:'Standard Shipping'})).toBeChecked();
    await expect(page.getByRole('checkbox',{name:'Express Shipping'})).toBeChecked();
    await expect(page.getByText(impactedTitle,{exact:true})).toBeVisible();
    const warning=page.getByText(impactedTitle,{exact:true});
    expect(await warning.evaluate(el=>getComputedStyle(el).textOverflow)).not.toBe('ellipsis');
    await expect(page.getByLabel('Contact Email')).toHaveValue('fixture@atelier.example');
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`policies-${width}.png`),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:/Size Chart Configurator/}).click();
    await expect(page.getByRole('region',{name:'Size chart table'})).toBeVisible();
    const table=page.getByRole('region',{name:'Size chart table'});
    if(width<500) expect(await table.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`size-chart-${width}.png`),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:/Size Chart Configurator/}).click();
    await page.getByRole('button',{name:'Save Policies'}).click();
    await expect.poll(()=>writes.length).toBe(2);
    const saved=writes.find(w=>w.path.endsWith('/store/policies'))?.data;
    expect(saved).toMatchObject({shippingRegions:['nigeria'],shippingMethods:['standard','express'],returnsAccepted:true,returnWindow:'14',shippingRules:{customOrderSettings:{customOrdersEnabled:true,leadTime:'2-4',rushSupported:false}}});
    expect(writes.find(w=>w.path.endsWith('/store/profile'))?.data).toEqual({contactEmail:'fixture@atelier.example'});
  });
}
