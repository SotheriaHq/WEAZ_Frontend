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
async function installOwnerMocks(page:Page, writes:Array<{path:string, data: any}>, wizard=false){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,setupWizard})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
    if(setupWizard) localStorage.setItem('store-progress:'+profile.id,JSON.stringify({
      ownerUserId:profile.id,setupWizardVersion:2,step:2,savedAt:Date.now(),
      name:profile.brandFullName,slug:profile.username,description:profile.brandDescription,
      categories:profile.brandTags,tags:profile.brandTags,contactEmail:profile.email,
      shippingRegions:['nigeria','ghana'],processingTime:'3-5',shippingMethods:['standard'],
      returnsAccepted:true,returnWindow:'14',returnConditions:['unworn'],refundMethod:'original',
      responseTimeSla:'24h',customOrdersEnabled:true,customOrderLeadTime:'4-7',
    }));
  },{profile:user,tokenValue:token,setupWizard:wizard});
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
    if(wizard&&!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh')) {
      // The visual wizard fixture does not save or publish. It intercepts and
      // blocks the wizard's background autosave (no state-changing request can leave this synthetic page).
      return route.abort();
    }
    if(req.method()==='PATCH'&&(path.endsWith('/store/policies')||path.endsWith('/store/profile'))){writes.push({path,data:req.postDataJSON()});return ok(path.endsWith('/store/policies')?policies:{brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[]});}
    if(!['GET','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh'))return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:!wizard,isSetupComplete:!wizard,isPublished:!wizard,isEmailVerified:true,isProfileComplete:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags,description:story,contactEmail:'fixture@atelier.example'}});
    if(path.endsWith('/store/wizard/prefill'))return ok({flags:{essentialsComplete:true},brand:{storeName:'Fixture Atelier',slug:'fixtureatelier',description:story,contactEmail:'fixture@atelier.example',tags:user.brandTags}});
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

for(const {width,embedded} of [
  ...[320,390,768,820,960,1024,1363].map(width=>({width,embedded:false})),
  ...[320,820].map(width=>({width,embedded:true})),
]) test(`Expanded store size chart stays inside its own scroll panel at ${width}px ${embedded?'embedded':'web'}`,async({page})=>{
  const writes:Array<{path:string,data:any}>=[];
  const height=[820,960].includes(width)?500:760;
  await page.setViewportSize({width,height});
  await installOwnerMocks(page,writes,true);
  await page.goto('/studio/store/setup'+(embedded?'?surface=mobile-app':''));
  const consent=page.getByRole('button',{name:'Reject optional'});
  await consent.waitFor({state:'visible',timeout:5000}).catch(()=>{});
  if(await consent.isVisible()) await consent.click();
  await expect(page.getByRole('heading',{name:'Set Your Policies',exact:true})).toBeVisible({timeout:30_000});
  const chart=page.locator('.store-policy-size-chart');
  const toggle=chart.getByRole('button',{name:/Size Chart Configurator/});
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  const region=chart.getByRole('region',{name:'Size chart table'});
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute('tabindex','0');
  const uk=chart.locator('.store-policy-preset').filter({hasText:'UK/EU Conversion'});
  await expect(uk).toBeVisible();
  await uk.click();
  await expect(uk).toHaveAttribute('aria-pressed','true');
  const table=region.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveCount(4);
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByText('UK 6 / EU 34',{exact:true})).toBeVisible();
  await expect(table.getByText('UK 14 / EU 42',{exact:true})).toBeVisible();
  const geometry=await region.evaluate(el=>{
    const box=el.getBoundingClientRect(),preview=el.closest('.store-policy-chart-preview')!.getBoundingClientRect();
    const style=getComputedStyle(el);
    return {left:box.left,right:box.right,previewLeft:preview.left,previewRight:preview.right,client:el.clientWidth,scroll:el.scrollWidth,overflow:style.overflowX};
  });
  expect(geometry.left).toBeGreaterThanOrEqual(geometry.previewLeft-1);
  expect(geometry.right).toBeLessThanOrEqual(geometry.previewRight+1);
  expect(geometry.left).toBeGreaterThanOrEqual(-1);
  expect(geometry.right).toBeLessThanOrEqual(width+1);
  expect(geometry.overflow).toBe('auto');
  if(width<=390) expect(geometry.scroll).toBeGreaterThan(geometry.client);
  if(geometry.scroll>geometry.client+3){
    await region.scrollIntoViewIfNeeded();
    await region.focus();
    await expect(region).toBeFocused();
    await region.press('ArrowRight');
    await expect.poll(()=>region.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
    await region.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
    const rightmost=await region.evaluate(el=>{
      const last=el.querySelector('tbody tr:last-child td:last-child')!.getBoundingClientRect();
      const r=el.getBoundingClientRect();
      return {right:last.right,viewportRight:r.right,scrollLeft:el.scrollLeft};
    });
    expect(rightmost.scrollLeft).toBeGreaterThan(0);
    expect(rightmost.right).toBeLessThanOrEqual(rightmost.viewportRight+1);
  }
  await noHorizontalOverflow(page);
  // All preset labels remain present, not ellipsized or clipped by a card.
  for(const preset of await chart.locator('.store-policy-preset').all()){
    const content=await preset.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,labels:Array.from(el.querySelectorAll('h5,p')).map(n=>getComputedStyle(n).textOverflow)}));
    expect(content.overflow).toBeLessThanOrEqual(2);
    expect(content.labels.every(value=>value!=='ellipsis')).toBe(true);
  }
  const continueButton=page.getByRole('button',{name:'Continue',exact:true});
  await expect(continueButton).toBeVisible();
  await continueButton.scrollIntoViewIfNeeded();
  const footerBox=(await continueButton.boundingBox())!;
  expect(footerBox.x).toBeGreaterThanOrEqual(-1);
  expect(footerBox.x+footerBox.width).toBeLessThanOrEqual(width+1);
  expect(footerBox.y+footerBox.height).toBeLessThanOrEqual(height+1);
  await continueButton.click({trial:true}); // inspect reachability; never advance or save
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(region).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Continue'})).toBeVisible();
  await noHorizontalOverflow(page);
  expect(writes).toHaveLength(0);
});
