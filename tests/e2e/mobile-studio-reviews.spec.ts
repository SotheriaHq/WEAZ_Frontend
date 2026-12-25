import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4186';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const targetName='An intentionally long garment target name testing natural line wraps';
const dashboard={items:[{id:'synthetic-review',reviewerId:'fixture-buyer',reviewer:{displayName:'Synthetic buyer with a long display name'},targetType:'PRODUCT',target:{name:targetName},rating:5,satisfaction:'HAPPY',verifiedPurchase:true,reviewText:'Synthetic review testing long review copy without truncation. '.repeat(4),createdAt:'2026-01-01T12:00:00Z',status:'APPROVED'}],summary:{averageRating:4.8,reviewCount:123,flaggedCount:4,hiddenCount:2,pendingModerationCount:8},breakdown:{targets:[{targetType:'PRODUCT',targetId:'synthetic-target',name:targetName,reviewCount:123,averageRating:4.8}]},nextCursor:null};
async function installOwnerMocks(page:Page, resolveReviews?: (url:URL)=>Promise<unknown>){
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
    if (!['GET','OPTIONS'].includes(req.method()) && !path.endsWith('/auth/refresh')) return route.abort();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/reviews/lifecycle'))return ok(resolveReviews ? await resolveReviews(url) : dashboard);
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/draft'))return ok({items:[],data:[],hasNextPage:false});
    if(path.includes('/saved'))return ok({});
    if(path.includes('/notification'))return ok({items:[],unreadCount:2,total:0});
    if(path.includes('/reviews'))return ok({items:[],reviews:[],total:0,averageRating:0});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
}
async function dismissConsent(page:Page){
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible()) await reject.click();
}
async function noHorizontalOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}
for(const width of [320,360,390]){
  test(`compact Studio Reviews at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page);
    await page.goto('/studio?tab=reviews');
    await expect(page.getByRole('heading',{name:'Reviews',exact:true})).toBeAttached({timeout:20000});
    await expect(page.locator('nav').getByText('Reviews',{exact:true}).first()).toBeVisible();
    await dismissConsent(page);
    await expect(page.getByRole('region',{name:'Review metrics'})).toContainText('4.8/5');
    await expect(page.getByText('Synthetic buyer with a long display name')).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`reviews-${width}.png`),fullPage:true,animations:'disabled'});
    await page.getByLabel('About reviews').click();
    await expect(page.getByText(/cannot hide or delete buyer reviews/)).toBeVisible();
    await noHorizontalOverflow(page);
    await page.getByLabel('About reviews').click();
    await page.getByText('Filters',{exact:true}).click();
    await expect(page.getByText('Status',{exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.getByText('Target breakdown (1)',{exact:true}).click();
    await expect(page.getByRole('button',{name:new RegExp(targetName)})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`filters-${width}.png`),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:'Report',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'Report review'})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'Report review'})).toHaveCount(0);
  });
}

for(const width of [390,1440]){
  test('Studio Reviews exact filter transition at '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    const product=dashboard.items[0];
    const design={...product,id:'synthetic-design',targetType:'DESIGN',target:{name:'Synthetic fixture design'},reviewText:'Synthetic design review'};
    let finishDesign: (()=>void)|undefined;
    let finishPending: (()=>void)|undefined;
    const base={...dashboard,summary:{...dashboard.summary,reviewCount:2}};
    await installOwnerMocks(page,async(url)=>{
      const type=url.searchParams.get('targetType'),status=url.searchParams.get('status');
      if(status==='PENDING_MODERATION'){await new Promise<void>(resolve=>{finishPending=resolve;});return {...base,items:[]};}
      if(status==='FLAGGED')return {...base,items:[{...design,status:'FLAGGED',hiddenReason:'Brand report: OFF_TOPIC'}]};
      if(type==='DESIGN'){await new Promise<void>(resolve=>{finishDesign=resolve;});return {...base,items:[design]};}
      if(type==='PRODUCT')return {...base,items:[product]};
      return {...base,items:[product,design]};
    });
    await page.goto('/studio?tab=reviews');
    await dismissConsent(page);
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(2);
    await page.getByText('Filters',{exact:true}).click();
    const target=page.getByRole('button',{name:'Target type',exact:true});
    await target.click();
    await page.getByRole('option',{name:'Products',exact:true}).click();
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(1);
    await target.click();
    await page.getByRole('option',{name:'Designs',exact:true}).click();
    await expect.poll(()=>Boolean(finishDesign)).toBeTruthy();
    await expect(page.getByText('Loading reviews for these filters…')).toBeVisible();
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(0);
    await expect(page.getByText(/Synthetic review testing long review copy/)).toHaveCount(0);
    finishDesign!();
    await expect(page.getByText('Synthetic design review',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(1);
    await page.getByRole('button',{name:'Status',exact:true}).click();
    await page.getByRole('option',{name:'Pending moderation',exact:true}).click();
    await expect.poll(()=>Boolean(finishPending)).toBeTruthy();
    await expect(page.getByText('Loading reviews for these filters…')).toBeVisible();
    await expect(page.getByText('Synthetic design review',{exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(0);
    finishPending!();
    await expect(page.getByText('No lifecycle reviews match these filters.')).toBeVisible();
    await page.getByRole('button',{name:'Clear filters'}).click();
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(2);
    await page.getByRole('button',{name:'Status',exact:true}).click();
    await page.getByRole('option',{name:'Flagged',exact:true}).click();
    await expect(page.getByText('Reported',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Report',exact:true})).toHaveCount(0);
  });
}
