import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const orderId='testing-order-01';
const orderTitle='Bespoke ceremony collection with an intentionally long order title';
const order={
  id:orderId,source:{title:orderTitle,brandName:brand.brandName,primaryMediaUrl:cover},
  status:'DISPUTED',paymentStatus:'PAID',currentProgressStage:'DESIGN_MODE',
  contactInfo:{customerName:'Synthetic Customer With a Longer Name',email:'long.synthetic.address@example.com'},
  shippingAddress:{street:'10 Long Fictional Street',city:'Lagos',country:'Nigeria'},
  buyerPriceSummary:{grandTotal:195000,currency:'NGN',productionCharge:190000,shippingFee:5000},
  measurementSnapshot:{shoulderWidth:42,fullLengthFromShoulder:115},
  progressEvents:[{id:'progress-1',stage:'ORDER_RECEIVED',changedAt:'2026-01-01T10:00:00Z',note:'Initial production intake.'}],
  timelineEvents:[],extensionRequests:[],issues:[],
  disputes:[{id:'dispute-1',status:'OPEN',reasonType:'DELIVERY_DELAY',openedAt:'2026-01-01T10:00:00Z'}],
  promisedDeliveryAt:'2026-01-12T10:00:00Z',
};

const lateOrder={...order,status:'IN_PRODUCTION',disputes:[],promisedProductionAt:'2026-01-05T10:00:00Z',
  timelineEvents:[
    {id:'activity-1',actorType:'BRAND',eventType:'EXTENSION_REQUESTED',createdAt:'2026-01-04T10:00:00Z',payloadJson:{reason:'UNREASONABLE_DELAY',nextStatus:'IN_PRODUCTION',id:'fixture-id-not-for-display'}},
    {id:'activity-2',actorType:'SYSTEM',eventType:'BRAND_NEW_SIGNAL',createdAt:'2026-01-04T11:00:00Z',payloadJson:null}
  ]};
const financeOverview={currency:'NGN',availableBalance:15000,releasedBalance:490540,reservedPayoutBalance:123456789.12,paidOutBalance:123456789012.34,incomingCredits:12490540,totalOrders:4,queuedCustomHeldAmount:7000,queuedCustomOrderCount:2,pendingRefundAmount:1500};

async function installOwnerMocks(page:Page, theme:'light'|'dark'='light',isLate=false){
  const profile={...user,themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,fixtureTheme})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',fixtureTheme);
    localStorage.setItem('wiez.theme',fixtureTheme);
  },{profile,tokenValue:token,fixtureTheme:theme});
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
    if (!['GET','HEAD'].includes(req.method()) && !path.endsWith('/auth/refresh')) return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:profile,...profile});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/custom-orders/'+orderId))return ok(isLate?lateOrder:order);
    if(path.endsWith('/brands/'+brandId+'/custom-orders')){
      const items=Array.from({length:8},(_,i)=>({id:i===7?orderId:`fixture-order-${i}`,sourceTitle:i===7?orderTitle:`Synthetic ceremony design ${i+1}`,status:'IN_PRODUCTION',paymentStatus:'PAID',sourceType:'DESIGN',buyer:{name:'Synthetic Customer'},buyerPriceSummary:{grandTotal:195000,currency:'NGN'},queue:{lane:'ACTIVE'}}));
      return ok({items,total:items.length,page:1,limit:30});
    }
    if(path.includes('/custom-orders/queue/brands/'))return ok({brandId,counts:{PENDING:0,UP_NEXT:0,ACTIVE:8,IN_DELIVERY:0},capacity:{tierKey:'STANDARD',active:8,inDelivery:1,queueJumpAllowed:false},queueJumpEnabled:false,intakeBlocked:false,intakeAllowed:true,jumpAvailable:false,openOrderCount:8,serverNow:'2026-12-26T10:00:00Z'});
    if(path.endsWith('/brands/'+brandId+'/payouts/overview'))return ok(financeOverview);
    if(path.includes('/payouts'))return ok({items:[],total:0});
    if(path.includes('/orders')||path.includes('/custom-orders'))return ok({items:[],total:0,limit:20});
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
  test(`disputed seller custom-order detail at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page);
    await page.goto('/studio/custom-orders/'+orderId);
    const heading=page.getByRole('heading',{name:orderTitle});
    await expect(heading).toBeVisible({timeout:20000});
    await dismissConsent(page);
    await expect(page.getByRole('button',{name:'Back',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Open conversation',exact:true})).toBeVisible();
    await expect(page.getByRole('region',{name:'Production progress'}).locator('[aria-current="step"]')).toBeVisible();
    expect(await heading.evaluate(e=>({wrap:getComputedStyle(e).textOverflow,extra:e.scrollWidth-e.clientWidth}))).toMatchObject({wrap:'clip',extra:0});
    const nav=page.getByRole('navigation',{name:'Order workspace'});
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`overview-${width}.png`),fullPage:true,animations:'disabled'});
    for(const label of ['Notices','Measurements','Operations','Timeline']){
      const tab=nav.getByRole('button',{name:label});
      await expect(tab).toBeVisible();
      expect((await tab.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-pressed','true');
      if(label==='Notices') await expect(page.getByText('Disputes',{exact:true})).toBeVisible();
      if(label==='Measurements'){
        await expect(page.getByText('42',{exact:true})).toBeVisible();
        await expect(page.getByText('42 cm',{exact:true})).toHaveCount(0);
        await expect(page.getByText(/Units were not recorded for this order/)).toBeVisible();
      }
      if(label==='Operations'){
        await expect(page.getByText(/Updates are locked/)).toBeVisible();
        await expect(page.getByRole('button',{name:'Production status',exact:true})).toBeDisabled();
        await expect(page.getByRole('button',{name:'Lifecycle status',exact:true})).toBeDisabled();
      }
      if(label==='Timeline') await expect(page.getByText('Stage history',{exact:true})).toBeVisible();
      await noHorizontalOverflow(page);
      await page.screenshot({path:info.outputPath(`${label.toLowerCase()}-${width}.png`),fullPage:true,animations:'disabled'});
    }
  });
}


for(const [width,theme] of [[390,'light'],[600,'dark']] as const){
  test(`seller opens scrolled order list at top with overdue and plain timeline (${width}px ${theme})`,async({page})=>{
    await page.setViewportSize({width,height:460});
    await installOwnerMocks(page,theme,true);
    await page.goto('/studio?tab=orders&orderTab=custom');
    await dismissConsent(page);
    const list=page.getByRole('region',{name:'Custom order list'});
    const orderButton=list.getByRole('button',{name:`Open order ${orderTitle}`});
    await expect(orderButton).toBeVisible({timeout:30000});
    await orderButton.scrollIntoViewIfNeeded();
    // A short landscape/phone viewport exercises the real scrolled list entry.
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
    const listingTitle=orderButton.getByText(orderTitle,{exact:true});
    expect(await listingTitle.evaluate(el=>({wrap:getComputedStyle(el).overflowWrap,color:getComputedStyle(el).color}))).toMatchObject({wrap:'break-word'});
    const listingColour=await listingTitle.evaluate(el=>getComputedStyle(el).color);
    const listingPrice=orderButton.getByText(/195,000/);
    expect(await listingPrice.evaluate(el=>getComputedStyle(el).whiteSpace)).toBe('nowrap');
    await orderButton.click();
    await expect(page).toHaveURL(/\/studio\/custom-orders\/testing-order-01/);
    const heading=page.getByRole('heading',{name:orderTitle});
    await expect(heading).toBeVisible({timeout:20000});
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(1);
    expect(await heading.evaluate(el=>getComputedStyle(el).color)).toBe(listingColour);
    await expect(page.getByText(/Overdue since /)).toBeVisible();
    await page.getByRole('navigation',{name:'Order workspace'}).getByRole('button',{name:'Timeline'}).click();
    const activity=page.getByText('Extra time requested',{exact:true});
    await expect(activity).toBeVisible();
    await expect(page.getByText('Brand new signal',{exact:true})).toBeVisible();
    await expect(page.getByText('Unreasonable delay',{exact:true})).toBeVisible();
    await expect(page.getByText('In production',{exact:true}).last()).toBeVisible();
    await expect(page.getByText(/EXTENSION_REQUESTED|UNREASONABLE_DELAY|IN_PRODUCTION|BRAND_NEW_SIGNAL|fixture-id-not-for-display/)).toHaveCount(0);
    const tone=await activity.evaluate(el=>{const card=el.parentElement!.parentElement!;const style=getComputedStyle(card);return {border:style.borderTopWidth,background:style.backgroundColor}});
    expect(tone.border).toBe('0px');
    expect(tone.background).toBe(theme==='dark'?'rgba(255, 255, 255, 0.04)':'rgba(0, 0, 0, 0.03)');
    await noHorizontalOverflow(page);
  });
}

for(const [width,theme] of [[320,'light'],[600,'dark'],[1024,'light'],[1363,'dark']] as const){
  test(`Finance preserves full single-line synthetic balance amounts (${width}px ${theme})`,async({page})=>{
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page,theme);
    await page.goto('/studio?tab=finance');
    await dismissConsent(page);
    const card=page.getByRole('region',{name:'Balance summary'});
    for(const [label,value] of [['Released',490540],['Incoming',12490540],['Reserved',123456789.12],['Paid out',123456789012.34]] as const){
      const expected=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(value);
      const amount=card.getByRole('term').filter({hasText:new RegExp('^'+label+'$')}).locator('xpath=..').getByText(expected,{exact:true});
      await expect(amount).toBeVisible({timeout:30000});
      const bounds=await amount.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        const r=range.getBoundingClientRect(),box=el.getBoundingClientRect();
        return {lineCount:range.getClientRects().length,overflow:el.scrollWidth-el.clientWidth,right:r.right-box.right,left:box.left-r.left,whiteSpace:getComputedStyle(el).whiteSpace};
      });
      expect(bounds.whiteSpace).toBe('nowrap');
      expect(bounds.lineCount).toBe(1);
      expect(bounds.overflow, `${label} at ${width}px`).toBeLessThanOrEqual(1);
      expect(bounds.right, `${label} at ${width}px, right edge`).toBeLessThanOrEqual(1);
      expect(bounds.left).toBeLessThanOrEqual(1);
    }
    await noHorizontalOverflow(page);
  });
}
