import { expect, test, type Page, type Locator } from '@playwright/test';
const origin='http://127.0.0.1:4182';
const brandId='22222222-2222-4222-8222-222222222222', viewerId='11111111-1111-4111-8111-111111111111', threadId='33333333-3333-4333-8333-333333333333', productId='44444444-4444-4444-8444-444444444444';
const title='Synthetic handwoven occasion coat';
const image='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="800"><rect width="560" height="800" fill="#675a7e"/></svg>');
const brand={id:brandId,name:'Fixture Atelier',acceptsOrders:true,isVerified:true};
const product={id:productId,slug:'fixture-product',title,name:title,description:'Synthetic product for interface verification only.',brandId,brand,price:95000,effectivePrice:95000,currency:'NGN',status:'ACTIVE',publicationStatus:'PUBLISHED',images:[image],media:[{id:'image1',url:image,type:'IMAGE'}],totalStock:7,variants:[{size:'M',stock:7,price:95000}],standardCheckoutEnabled:true,customOrderEnabled:false,createdAt:'2026-12-01T00:00:00Z'};
const marketItem={id:productId,sourceId:productId,sourceType:'PRODUCT',entityType:'PRODUCT',title,subtitle:'Synthetic fixture',brand,media:{fileId:null,url:image,thumbnailUrl:image,type:'IMAGE',alt:title},price:{amount:95000,saleAmount:null,effectiveAmount:95000,currency:'NGN'},availability:{totalStock:7,customOrderEnabled:false,standardCheckoutEnabled:true,isOnSale:false},category:{id:'cat-1',slug:'occasion',name:'Occasion wear'},tags:[],createdAt:product.createdAt};
async function install(page:Page,actor:'guest'|'REGULAR'|'BRAND',ownerPreview=false){
  const profile=actor==='guest'?null:{id:ownerPreview?brandId:viewerId,type:actor,role:'USER',username:'testviewer',email:'testviewer@example.test',firstName:'Synthetic',lastName:'Viewer',isEmailVerified:true,gender:'MAN',...(ownerPreview?{brandFullName:brand.name,brandDescription:'Synthetic atelier for media geometry verification.',brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire'],activeBrandId:brandId,storeId:brandId,isVerifiedBrand:true,verificationStatus:'APPROVED',brandMemberships:[{brandId,brandName:brand.name,role:'OWNER',status:'ACTIVE',isOwner:true}]}:{})};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:ownerPreview?brandId:viewerId,sid:'55555555-5555-4555-8555-555555555555',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async(data:ShareData)=>{sessionStorage.setItem('fixture-product-share',JSON.stringify(data));}}));
  await page.addInitScript(({profile,token})=>{if(profile){localStorage.setItem('ARU_ACCESS_TOKEN',token);localStorage.setItem('ARU_USER',JSON.stringify(profile));}const consent=JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,updatedAt:'2026-11-25T00:00:00Z'});localStorage.setItem('aru.consent.v1',consent);localStorage.setItem('wiez.consent',consent);},{profile,token});
  const reads:string[]=[];const writes:string[]=[];const commerceWrites:string[]=[];
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,data,message:'OK'})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(['/auth/refresh','/auth/profile','/auth/me','/users/me'].some(p=>path.endsWith(p)))return profile?ok({accessToken:token,user:profile,...profile}):route.fulfill({status:401,headers,contentType:'application/json',body:JSON.stringify({message:'Unauthorized'})});
    if(path.endsWith('/public/products/slug/fixture-product'))return ok({id:productId,slug:'fixture-product',name:title});
    if(path.endsWith('/products/'+productId))return ok(product);
    if(path.endsWith('/market/page'))return ok({generatedAt:new Date().toISOString(),epoch:'fixture',metadata:{partial:false},sections:[{key:'fresh-drops',title:'Fresh Drops',template:'RAIL',layout:'HORIZONTAL_RAIL',items:[marketItem],viewAll:{enabled:false,label:'View all',availableSorts:[]}}]});
    if(path.endsWith('/market/catalog'))return ok({items:[marketItem],nextCursor:null,hasNextPage:false,pagination:{hasNextPage:false,nextCursor:null}});
    if(path.endsWith('/market/facets'))return ok({audience:[],categories:[],categoryTypes:[],brands:[],tags:[],colors:[],sizes:[],fulfilment:[],onSale:[],inStockOnly:[],dimensions:{},price:{min:95000,max:95000,count:1,bands:[]}});
    if(path.endsWith('/messaging/conversations/resolve')){reads.push(url.searchParams.get('brandId')??'');return ok({brandId,threadId,contextType:'INQUIRY',targetUrl:`/messages?threadId=${threadId}`});}
    if(path.endsWith(`/messaging/threads/${threadId}/resolve`))return ok({brandId,threadId,contextType:'INQUIRY',targetUrl:`/messages?threadId=${threadId}`});
    if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(bag|cart|orders|checkout|payments)(\/|$)/.test(path))commerceWrites.push(path);
    if(path.includes('/messaging/')&&req.method()==='POST'&&/\/messages$|\/conversations\/start$/.test(path))writes.push(path);
    if(path.endsWith('/messaging/inbox'))return ok({items:[],hasNextPage:false});
    if(path.endsWith('/store/status'))return ok(ownerPreview?{brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,isEmailVerified:true,isProfileComplete:true,profileMissingFields:[],missingFields:[],profile:{name:brand.name,tags:['adire']}}:{hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
    if(path.includes('/reviews'))return ok({items:[],summary:{reviewCount:0,averageRating:0,ratingBreakdown:{1:0,2:0,3:0,4:0,5:0}},hasNextPage:false});
    if(['image','media','font'].includes(req.resourceType()))return route.abort();
    return ok({});
  });return {reads,writes,commerceWrites};
}
async function dismissFixtureConsent(page:Page){
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible())await reject.click();
  await expect(reject).not.toBeVisible();
}
async function assertPair(pair:Locator){
  const bag=pair.getByRole('button',{name:'Bag It',exact:true}),message=pair.getByRole('button',{name:'Message Brand',exact:true});
  await expect(bag).toBeVisible();await expect(message).toBeVisible();
  await message.scrollIntoViewIfNeeded();
  const [b,m,g]=await Promise.all([bag.boundingBox(),message.boundingBox(),pair.boundingBox()]);
  expect(b&&m&&g).toBeTruthy();
  expect(Math.abs(b!.y-m!.y)).toBeLessThanOrEqual(2);
  expect(b!.width/g!.width).toBeGreaterThan(.53);expect(b!.width/g!.width).toBeLessThan(.65);
  expect(m!.x).toBeGreaterThanOrEqual(b!.x+b!.width-1);
  expect(m!.x+m!.width).toBeLessThanOrEqual(g!.x+g!.width+1);
  expect(await message.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(message.locator('svg')).toBeVisible();
  expect(m!.height).toBeGreaterThanOrEqual(44);
  return {bag,message};
}
test('mobile guest product metadata handle uses the current-price token without recoloring its label',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {reads,writes,commerceWrites}=await install(page,'guest');
  await page.goto('/p/fixture-product');
  await dismissFixtureConsent(page);
  const handle=page.getByRole('button',{name:/View details/});
  await expect(handle).toBeVisible();
  await expect(handle).toHaveAttribute('aria-expanded','false');
  const price=handle.locator('.aru-price-current');
  await expect(price).toHaveText(/95[,\s]?000/);
  const before=await price.evaluate(el=>{
    const s=getComputedStyle(el),label=getComputedStyle(el.parentElement!);
    const raw=getComputedStyle(document.documentElement).getPropertyValue('--aru-price-current').trim();
    const rgb=/^#[0-9a-f]{6}$/i.test(raw)?'rgb('+[1,3,5].map(i=>parseInt(raw.slice(i,i+2),16)).join(', ')+')':raw;
    return {color:s.color,token:rgb,weight:Number(s.fontWeight),labelColor:label.color,text:el.textContent};
  });
  expect(before.color).toBe(before.token);
  expect(before.weight).toBeGreaterThanOrEqual(700);
  expect(before.labelColor).not.toBe(before.color);
  await handle.click();
  const expanded=page.getByRole('button',{name:/Collapse details/});
  await expect(expanded).toHaveAttribute('aria-expanded','true');
  await expect(expanded.locator('.aru-price-current')).toHaveText(before.text!);
  const detailPrice=page.locator('#product-metadata-panel .text-3xl.aru-price-current');
  await expect(detailPrice).toBeVisible();
  await expect(detailPrice).toHaveText(before.text!);
  await expect(detailPrice).toHaveCSS('color',before.color);
  expect(reads).toEqual([]);expect(writes).toEqual([]);expect(commerceWrites).toEqual([]);
});

for(const width of [390,1440])test(`canonical product at ${width}px places shopper actions together and opens existing brand conversation without sending`,async({page})=>{
  await page.setViewportSize({width,height:900});const {reads,writes}=await install(page,'REGULAR');
  await page.goto('/p/fixture-product');
  await dismissFixtureConsent(page);
  if(width<1024)await page.getByRole('button',{name:/View details/}).click();
  const pair=page.getByTestId('product-primary-actions');const {bag,message}=await assertPair(pair);
  await expect(bag).toBeEnabled();await message.click();
  await expect(page).toHaveURL(/\/messages\?threadId=33333333-3333-4333-8333-333333333333/);expect(reads).toEqual([brandId]);expect(writes).toEqual([]);
});
for(const width of [390,1440])test(`canonical guest product at ${width}px opens the real sign-in prompt without messaging or navigation`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {reads,writes,commerceWrites}=await install(page,'guest');
  await page.goto('/p/fixture-product');await dismissFixtureConsent(page);
  if(width<1024)await page.getByRole('button',{name:/View details/}).click();
  const pair=page.getByTestId('product-primary-actions');const {message}=await assertPair(pair);
  const originalUrl=page.url();
  await message.click();
  const prompt=page.getByRole('dialog',{name:'Sign in to message this brand'});
  await expect(prompt).toBeVisible();await expect(prompt).toHaveAttribute('aria-modal','true');
  await expect(prompt.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
  await expect(prompt.getByRole('button',{name:'Create Account',exact:true})).toBeVisible();
  await expect(prompt.getByRole('button',{name:'Close',exact:true})).toBeFocused();
  await prompt.getByRole('button',{name:'Close',exact:true}).click();
  await expect(prompt).not.toBeVisible();await expect(message).toBeFocused();
  await expect(page).toHaveURL(originalUrl);
  expect(reads).toEqual([]);expect(writes).toEqual([]);expect(commerceWrites).toEqual([]);
});

for(const actor of ['guest','BRAND'] as const)test(`Market overlay at 390px retains correct ${actor} commerce and conversation behavior`,async({page})=>{
  await page.setViewportSize({width:390,height:844});const {reads,writes}=await install(page,actor);await page.goto('/market');
  await dismissFixtureConsent(page);
  const card=page.locator('[data-market-cell]').filter({hasText:title}).first();await expect(card).toBeVisible();
  await expect(card.getByRole('button',{name:'Message Brand'})).toHaveCount(0);
  await card.getByText(title,{exact:true}).first().click();
  const pair=page.getByTestId('product-primary-actions');const {bag,message}=await assertPair(pair);
  const share=page.getByRole('button',{name:'Share product',exact:true});
  await expect(share).toBeVisible();
  await expect(share.locator('svg')).toBeVisible();
  const shareGeometry=await share.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,overflow:el.scrollWidth-el.clientWidth}));
  expect(shareGeometry.width).toBeGreaterThanOrEqual(44);expect(shareGeometry.width).toBeLessThanOrEqual(135);
  expect(shareGeometry.height).toBeGreaterThanOrEqual(44);expect(shareGeometry.overflow).toBeLessThanOrEqual(1);
  await share.click();
  const shared=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-product-share')||'null'));
  expect(shared.title).toBe(title);
  expect(['/p/fixture-product','/products/'+productId]).toContain(new URL(shared.url).pathname);
  expect(writes).toEqual([]);
  if(actor==='BRAND')await expect(bag).toBeDisabled();
  await message.click();
  if(actor==='BRAND'){await expect(page).toHaveURL(/\/messages\?threadId=/);expect(reads).toEqual([brandId]);}
  else{
    const originalUrl=page.url();
    const parent=page.getByRole('dialog',{name:`Product details: ${title}`});
    const prompt=page.getByRole('dialog',{name:'Sign in to message this brand'});
    await expect(prompt).toBeVisible();await expect(prompt).toHaveAttribute('aria-modal','true');
    await expect(prompt.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
    await expect(prompt.getByRole('button',{name:'Create Account',exact:true})).toBeVisible();
    await expect(prompt.getByRole('button',{name:'Close',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(prompt).not.toBeVisible();await expect(parent).toBeVisible();await expect(message).toBeFocused();
    await expect(page).toHaveURL(originalUrl);expect(reads).toEqual([]);
  }
  expect(writes).toEqual([]);
});

for(const width of [390,1440])test(`Market quick view traps keyboard, closes nested gallery first, and restores exact card at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:850});
  const {reads,writes,commerceWrites}=await install(page,'guest');await page.goto('/market');await dismissFixtureConsent(page);
  const card=page.locator('[data-market-cell]').filter({hasText:title}).first();await expect(card).toBeVisible();
  const opener=card.locator('a[data-market-card]');await expect(opener).toBeVisible();
  await card.getByText(title,{exact:true}).first().click();
  const dialog=page.getByRole('dialog',{name:`Product details: ${title}`});
  await expect(dialog).toBeVisible();await expect(dialog).toHaveAttribute('aria-modal','true');
  const back=dialog.getByRole('button',{name:'Previous product or listing'});const close=dialog.getByRole('button',{name:'Collapse product details'});await expect(back).toBeFocused();
  await back.press('Shift+Tab');expect(await dialog.evaluate(node=>node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');await expect(back).toBeFocused();
  const zoom=dialog.getByRole('button',{name:'Zoom product image'});await expect(zoom).toBeVisible();await zoom.click();
  const gallery=page.getByRole('dialog',{name:'Image lightbox'});await expect(gallery).toBeVisible();
  await expect(gallery.getByRole('button',{name:'Close lightbox'})).toBeFocused();
  await page.keyboard.press('Escape');await expect(gallery).not.toBeVisible();await expect(dialog).toBeVisible();
  await expect(zoom).toBeFocused();
  await zoom.press('Escape');await expect(dialog).not.toBeVisible();await expect(opener).toBeFocused();
  await expect(page).toHaveURL(/\/market$/);expect(reads).toEqual([]);expect(writes).toEqual([]);
  await opener.press('Enter');await expect(dialog).toBeVisible();await expect(back).toBeFocused();
  await close.click();await expect(dialog).not.toBeVisible();await expect(opener).toBeFocused();
  await expect(page).toHaveURL(/\/market$/);expect(writes).toEqual([]);expect(commerceWrites).toEqual([]);
});

for(const width of [390,1440])test(`Bag Options Escape restores its exact quick-view opener without closing parent at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:850});
  if(width===390)await page.emulateMedia({reducedMotion:'reduce'});
  const {commerceWrites}=await install(page,'REGULAR');
  await page.route(new RegExp('/store/products/'+productId+'/bag-status(?:\\?|$)'),async route=>{
    if(route.request().method()==='OPTIONS')return route.fallback();
    await new Promise(resolve=>setTimeout(resolve,200));
    const status={canBag:true,standard:{available:true,stock:7,requiresSize:true,requiresColor:true,sizes:['M','L'],colors:['Black','Blue'],alreadyBagged:false},custom:{available:false,fittingState:'COMPLETE',alreadyBagged:false},ui:{defaultAction:'OPEN_SELECTOR'}};
    return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:status})});
  });
  await page.goto('/market');await dismissFixtureConsent(page);
  const card=page.locator('[data-market-cell]').filter({hasText:title}).first();
  const anchor=card.locator('a[data-market-card]');
  await card.getByText(title,{exact:true}).first().click();
  const parent=page.getByRole('dialog',{name:`Product details: ${title}`});
  const opener=parent.getByRole('button',{name:'Bag It',exact:true});
  await expect(opener).toBeEnabled();
  if(width===390)await opener.click();else {await opener.focus();await opener.press('Enter');}
  const child=page.getByRole('dialog',{name:`Select options for ${title}`});
  await expect(child).toBeVisible();await expect(child.getByRole('button',{name:'Close selector'})).toBeFocused();
  await expect(child.getByRole('button',{name:/Add to bag/})).toBeDisabled();
  await page.keyboard.press('Escape');await expect(child).not.toBeVisible();await expect(parent).toBeVisible();
  await expect(opener).toBeFocused();
  await page.keyboard.press('Escape');await expect(parent).not.toBeVisible();await expect(anchor).toBeFocused();
  expect(commerceWrites).toEqual([]);
});

for(const [width,stockAfter] of [[390,3],[1440,0]] as const)test(`Size Guide Back restores exact media and size with current inventory at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:width===1440?700:900});await install(page,'REGULAR');
  const secondImage='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="800"><rect width="560" height="800" fill="#284a83"/></svg>');
  let returning=false;let freshReads=0;const bagWrites:string[]=[];
  page.on('request',req=>{if(/\/bag(?:\/|\?|$)/.test(new URL(req.url()).pathname)&&['POST','PUT','PATCH','DELETE'].includes(req.method()))bagWrites.push(req.method());});
  await page.route(new RegExp('/products/'+productId+'(?:\\?|$)'),route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const url=new URL(route.request().url());
    if(returning && url.searchParams.get('freshInventory')==='true')freshReads++;
    const current={...product,images:[image,secondImage],media:[{id:'image1',url:image,type:'IMAGE'},{id:'image2',url:secondImage,type:'IMAGE'}],variants:[{id:'sku-xs',size:'XS',stock:4,price:95000},{id:'sku-m',size:'M',stock:returning?stockAfter:3,price:95000}],totalStock:4+(returning?stockAfter:3)};
    return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:current})});
  });
  await page.goto('/p/fixture-product');await dismissFixtureConsent(page);
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible({timeout:20000});
  const image2=page.getByRole('button',{name:'View image 2 of 2',exact:true});
  await image2.click();await expect(image2).toHaveAttribute('aria-pressed','true');
  if(width<1024)await page.getByRole('button',{name:/View details/}).click();
  const size=page.getByRole('button',{name:'M',exact:true});
  await size.click();await expect(size).toHaveAttribute('aria-pressed','true');
  const original=page.url();
  const guide=page.getByRole('button',{name:'Size Guide',exact:true});
  if(width===1440)await guide.evaluate(el=>window.scrollTo({top:Math.max(0,window.scrollY+el.getBoundingClientRect().top-140),behavior:'instant'}));
  await guide.scrollIntoViewIfNeeded();
  const beforePosition=await page.evaluate(()=>({y:window.scrollY,panel:document.getElementById('product-metadata-panel')?.scrollTop??0}));
  if(width===1440)expect(beforePosition.y).toBeGreaterThan(0);
  await guide.click();
  await expect(page).toHaveURL(/\/size-charts$/);
  // Wait for the guide to mount, rather than a rapid Back during a lazy route transition.
  await expect(page.getByRole('tab',{name:'Find point',exact:true})).toBeVisible({timeout:20000});
  returning=true;await page.goBack();await expect(page).toHaveURL(original);
  await expect(image2).toHaveAttribute('aria-pressed','true',{timeout:20000});
  await expect(size).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>freshReads).toBeGreaterThan(0);
  await expect.poll(()=>page.evaluate(expected=>Math.abs(window.scrollY-expected),beforePosition.y)).toBeLessThanOrEqual(2);
  if(width===390)await expect.poll(()=>page.evaluate(expected=>Math.abs((document.getElementById('product-metadata-panel')?.scrollTop??0)-expected),beforePosition.panel)).toBeLessThanOrEqual(2);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(expected=>Math.abs(window.scrollY-expected),beforePosition.y)).toBeLessThanOrEqual(2);
  if(stockAfter>0)await expect(page.getByRole('button',{name:'Bag It',exact:true})).toBeEnabled();
  else {
    await expect(page.getByRole('status').filter({hasText:'Your previous selection is no longer available.'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Sold Out',exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'XS',exact:true}).click();
    await expect(page.getByRole('button',{name:'Bag It',exact:true})).toBeEnabled();
  }
  expect(bagWrites).toEqual([]);
});

for(const [width,stockAfter] of [[390,3],[1440,0]] as const)test(`Recommendation Back restores each exact product entry and rechecks inventory at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:width===1440?700:900});
  const {commerceWrites}=await install(page,'REGULAR');
  const b='66666666-6666-4666-8666-666666666666',c='77777777-7777-4777-8777-777777777777';
  const names:Record<string,string>={[productId]:title,[b]:'Synthetic indigo recommendation',[c]:'Synthetic copper recommendation'};
  const secondImage='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="800"><rect width="560" height="800" fill="#284a83"/></svg>');
  const freshReads:string[]=[];
  let returning=false;
  const fixtureResponse=(route:import('@playwright/test').Route,data:unknown)=>route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data})});
  await page.route(new RegExp('/products/('+[productId,b,c].join('|')+')(?:\\?|$)'),route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const url=new URL(route.request().url()),id=url.pathname.split('/').at(-1)!;
    if(url.searchParams.get('freshInventory')==='true')freshReads.push(id);
    const stock=returning&&id===productId?stockAfter:3;
    return fixtureResponse(route,{...product,id,slug:id===productId?'fixture-product':id,title:names[id],name:names[id],images:[image,secondImage],media:[{id:id+'-first',url:image,type:'IMAGE'},{id:id+'-second',url:secondImage,type:'IMAGE'}],variants:[{id:id+'-xs',size:'XS',stock:4,price:95000},{id:id+'-m',size:'M',stock,price:95000}],totalStock:4+stock});
  });
  await page.route(/\/market\/suggestions(?:\?|$)/,route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const targetId=new URL(route.request().url()).searchParams.get('targetId');
    const next=targetId===productId?b:targetId===b?c:null;
    return fixtureResponse(route,{generatedAt:new Date().toISOString(),context:'PRODUCT_DETAIL',targetType:'PRODUCT',targetId,blocks:next?[{blockKey:'fixture-recommendations',title:'Related products',layout:'MIXED_GRID',sourceType:'PRODUCT',items:[{...marketItem,id:next,sourceId:next,title:names[next]}]}]:[]});
  });
  await page.goto('/p/fixture-product');await dismissFixtureConsent(page);
  const size=page.getByRole('button',{name:'M',exact:true}),image2=page.getByRole('button',{name:'View image 2 of 2',exact:true});
  const prepare=async(id:string,next:string)=>{
    await expect(page.getByRole('heading',{name:names[id],exact:true})).toBeVisible({timeout:20000});
    await image2.click();await expect(image2).toHaveAttribute('aria-pressed','true');
    if(width<1024)await page.getByRole('button',{name:/View details/}).click();
    await size.click();await expect(size).toHaveAttribute('aria-pressed','true');
    const recommendation=page.getByRole('button',{name:new RegExp(names[next])}).first();
    await recommendation.scrollIntoViewIfNeeded();
    // Record the actual click position in capture phase, before the React action
    // navigates. Pointer activation may itself scroll a nested panel a few pixels.
    const capture=page.evaluateHandle(()=>({y:0,panel:0,captured:false}));
    const positionHandle=await capture;
    await recommendation.evaluate((element,position)=>{
      element.addEventListener('click',()=>{
        position.y=window.scrollY;
        position.panel=document.getElementById('product-metadata-panel')?.scrollTop??0;
        position.captured=true;
      },{capture:true,once:true});
    },positionHandle);
    await recommendation.click();
    await expect(page).toHaveURL(new RegExp('/products/'+next+'$'));
    const position=await positionHandle.jsonValue();
    await positionHandle.dispose();
    expect(position.captured).toBe(true);
    // Mobile uses the independently scrollable metadata panel; desktop scrolls the document.
    expect(width<1024?position.panel:position.y).toBeGreaterThan(0);
    return position;
  };
  const original=page.url();
  const firstPosition=await prepare(productId,b);
  const secondPosition=await prepare(b,c);
  await expect(page.getByRole('heading',{name:names[c],exact:true})).toBeVisible({timeout:20000});
  returning=true;
  const assertRestored=async(id:string,position:{y:number;panel:number})=>{
    await expect(page.getByRole('heading',{name:names[id],exact:true})).toBeVisible({timeout:20000});
    await expect(image2).toHaveAttribute('aria-pressed','true');
    await expect(size).toHaveAttribute('aria-pressed','true');
    await expect.poll(()=>freshReads.includes(id)).toBe(true);
    await expect.poll(()=>page.evaluate(expected=>Math.abs(window.scrollY-expected),position.y)).toBeLessThanOrEqual(2);
    if(width===390)await expect.poll(()=>page.evaluate(expected=>Math.abs((document.getElementById('product-metadata-panel')?.scrollTop??0)-expected),position.panel)).toBeLessThanOrEqual(2);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(expected=>Math.abs(window.scrollY-expected),position.y)).toBeLessThanOrEqual(2);
  };
  await page.goBack();await expect(page).toHaveURL(new RegExp('/products/'+b+'$'));
  await assertRestored(b,secondPosition);
  await page.goBack();await expect(page).toHaveURL(original);
  await assertRestored(productId,firstPosition);
  if(stockAfter>0)await expect(page.getByRole('button',{name:'Bag It',exact:true})).toBeEnabled();
  else {
    await expect(page.getByRole('status').filter({hasText:'Your previous selection is no longer available.'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Sold Out',exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'XS',exact:true}).click();
    await expect(page.getByRole('button',{name:'Bag It',exact:true})).toBeEnabled();
  }
  expect(commerceWrites).toEqual([]);
});

for (const {width,height,ownerPreview} of [
  {width:390,height:844,ownerPreview:false},
  {width:1363,height:936,ownerPreview:false},
  {width:1920,height:900,ownerPreview:false},
  {width:1363,height:936,ownerPreview:true},
]) test(`full product main media keeps intrinsic geometry at ${width}×${height}${ownerPreview?' in Studio preview':''}`,async({page},info)=>{
  await page.setViewportSize({width,height});
  const {commerceWrites}=await install(page,ownerPreview?'BRAND':'guest',ownerPreview);
  const shapes=[[640,800],[1200,600],[800,800],[640,584]];
  const views=shapes.map(([w,h],index)=>'data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${['#735468','#596a85','#b7a179','#8e644b'][index]}"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/4}" fill="#fff"/></svg>`));
  await page.route(new RegExp('/products/'+productId+'(?:\\?|$)'),route=>route.request().method()!=='GET'||route.request().resourceType()==='document'?route.fallback():route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{...product,images:views,media:views.map((url,index)=>({id:'img-aspect-'+index,url,type:'IMAGE'}))}})}));
  await page.goto(ownerPreview?'/studio/store/products/'+productId:'/p/fixture-product');
  await dismissFixtureConsent(page);
  const mainImage=page.locator(`img.media-intrinsic[alt="${title}"]`);
  await expect(mainImage).toBeVisible({timeout:30000});
  for(let index=0;index<shapes.length;index++){
    await page.getByRole('button',{name:`View image ${index+1} of ${shapes.length}`,exact:true}).click();
    await expect.poll(()=>mainImage.evaluate((el:HTMLImageElement)=>[el.naturalWidth,el.naturalHeight])).toEqual(shapes[index]);
    const geometry=await mainImage.evaluate((el:HTMLImageElement)=>{
      const r=el.getBoundingClientRect(),frame=el.closest('.media-frame')!.getBoundingClientRect(),style=getComputedStyle(el);
      return {natural:el.naturalWidth/el.naturalHeight,ratio:r.width/r.height,height:r.height,width:r.width,maxHeight:parseFloat(style.maxHeight),fit:style.objectFit,transform:style.transform,contained:r.left>=frame.left-1&&r.right<=frame.right+1,frameWidth:frame.width,centerDelta:Math.abs((r.left+r.right-frame.left-frame.right)/2)};
    });
    expect(geometry.fit).toBe('contain');
    expect(geometry.transform).toBe('none');
    expect(geometry.contained).toBe(true);
    if(width>=1024){
      expect(Math.abs(geometry.ratio-geometry.natural)).toBeLessThan(.015);
      expect(geometry.height).toBeLessThanOrEqual(height*.85+1);
      expect(geometry.centerDelta).toBeLessThanOrEqual(2);
      // The landscape control must not be reduced below native size where
      // it already fits the width and the viewport height cap.
      const expectedWidth=Math.min(shapes[index][0],geometry.frameWidth,height*.85*geometry.natural);
      expect(Math.abs(geometry.width-expectedWidth)).toBeLessThanOrEqual(2);
    }
    await page.screenshot({path:info.outputPath(`main-media-${index+1}.png`)});
  }
  expect(commerceWrites).toEqual([]);
});

// Real built Web routes and actual ProductDetailsPage/Brand layer, intercepted synthetic reads only.
for (const variant of [{width:390,height:700,theme:'light'},{width:1363,height:620,theme:'dark'}] as const) {
  test(`product side canvas retains actual Market/Brand history, public scope, geometry and focus at ${variant.width} ${variant.theme}`, async({page})=>{
    await page.setViewportSize({width:variant.width,height:variant.height});
    await page.emulateMedia({colorScheme:variant.theme,reducedMotion:'reduce'});
    const {commerceWrites}=await install(page,'guest');
    const b='66666666-6666-4666-8666-666666666666', c='77777777-7777-4777-8777-777777777777';
    const privateId='88888888-8888-4888-8888-888888888888', draftId='99999999-9999-4999-8999-999999999999', mismatchId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const names:Record<string,string>={[productId]:title,[b]:'Synthetic indigo recommendation',[c]:'Synthetic copper brand product'};
    const fixtureResponse=(route:import('@playwright/test').Route,data:unknown,status=200)=>route.fulfill({status,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:status,data})});
    const foreignBrand='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', foreignProduct='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const catalogRows=Array.from({length:16},(_,i)=>({...product,id:`fixture-${i}`,title:`Fixture product ${i}`,name:`Fixture product ${i}`,brandId,isActive:true,publicationStatus:'PUBLISHED',sizes:['M'],colors:[],sizeAvailability:[{size:'M',inStock:true,quantity:7}],threadsCount:0,viewsCount:0,isOutOfStock:false,isLowStock:false,isFeatured:false}));
    const validC={...catalogRows.at(-1)!,id:c,title:names[c],name:names[c]};
    const productReads=new Map<string,number>();let brandReads=0;
    await page.route(new RegExp('/products/('+[productId,b,c,privateId,draftId,mismatchId].join('|')+')(?:\\?|$)'),async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      const id=new URL(route.request().url()).pathname.split('/').at(-1)!;
      const count=(productReads.get(id)??0)+1; productReads.set(id,count);
      if(count>1 && [productId,b,c].includes(id))await new Promise(resolve=>setTimeout(resolve,950));
      if(id===privateId)return fixtureResponse(route,{...product,id,title:'Private forbidden fixture',visibility:'PRIVATE'});
      if(id===draftId)return fixtureResponse(route,{...product,id,title:'Draft forbidden fixture',publicationStatus:'DRAFT',status:'DRAFT'});
      if(id===mismatchId)return fixtureResponse(route,{...product,id:foreignProduct,title:'Mismatched forbidden fixture'});
      return fixtureResponse(route,{...product,id,title:names[id],name:names[id]});
    });
    await page.route(new RegExp('/brands/'+brandId+'(?:\\?|$)'),route=>fixtureResponse(route,{id:brandId,brandFullName:brand.name,description:'Synthetic public brand only.',isStoreOpen:true,storeAvailability:'OPEN',verificationStatus:'APPROVED',tags:[],socialLinks:{},contactInfo:{},country:'Nigeria'}));
    await page.route(new RegExp('/brands/'+brandId+'/products(?:\\?|$)'),async route=>{if(++brandReads>1)await new Promise(resolve=>setTimeout(resolve,950));return fixtureResponse(route,{catalogScope:{brandId,ownerId:brandId},items:[...catalogRows.slice(0,-1),{...catalogRows[0],id:draftId,name:'Draft forbidden card',publicationStatus:'DRAFT'},{...catalogRows[0],id:foreignProduct,name:'Foreign forbidden card',brandId:foreignBrand},validC],hasNextPage:false,nextCursor:null});});
    await page.route(/\/market\/suggestions(?:\?|$)/,route=>{
      if(route.request().method()!=='GET')return route.fallback();
      const targetId=new URL(route.request().url()).searchParams.get('targetId');
      return fixtureResponse(route,{generatedAt:new Date().toISOString(),context:'PRODUCT_DETAIL',targetType:'PRODUCT',targetId,blocks:targetId===productId?[{blockKey:'fixture-recommendations',title:'Related products',layout:'MIXED_GRID',sourceType:'PRODUCT',items:[{...marketItem,id:b,sourceId:b,title:names[b]}]}]:[]});
    });
    await page.goto('/market');await dismissFixtureConsent(page);
    await page.evaluate(theme=>{const root=document.documentElement;root.classList.remove('light','dark');root.classList.add(theme);root.dataset.theme=theme;root.style.colorScheme=theme;},variant.theme);
    const card=page.locator('[data-market-cell]').filter({hasText:title}).first();
    const opener=card.locator('a[data-market-card]');await expect(opener).toBeVisible();
    // The Market anchor is intentionally keyboard-only (pointer-events:none).
    // Use the same real title click as shoppers at phone width and keyboard
    // activation of the accessible card anchor at desktop width.
    const titleOpener=card.getByText(title,{exact:true}).first();
    if(variant.width<1024)await titleOpener.scrollIntoViewIfNeeded();else await opener.focus();
    const original=await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.clientWidth}));
    const readCardLayout=()=>opener.evaluate(node=>{
      const anchor=node as HTMLElement,cell=anchor.closest<HTMLElement>('[data-market-cell]')!;
      const rect=anchor.getBoundingClientRect(),cellRect=cell.getBoundingClientRect(),style=getComputedStyle(anchor);
      // ARU deliberately scales keyboard-focused links (independent CSS
      // scale, not a layout change). Keep both actual layout and the intended
      // visual focus cue independently measured, without disabling either.
      const scale=style.scale==='none'?1:Number.parseFloat(style.scale);
      const originX=Number.parseFloat(style.transformOrigin);
      return {width:rect.width/scale,x:rect.x+(scale-1)*originX,visualWidth:rect.width,visualX:rect.x,
        offsetWidth:anchor.offsetWidth,offsetLeft:anchor.offsetLeft,cellWidth:cellRect.width,cellX:cellRect.x,
        scale,originX,transform:style.transform,focusVisible:anchor.matches(':focus-visible'),filter:style.filter,
        focusScale:Number.parseFloat(style.getPropertyValue('--aru-scale-control'))};
    });
    const originalLayout=await readCardLayout();
    expect(originalLayout.transform).toBe('none');
    expect(originalLayout.focusScale).toBeCloseTo(1.03,3);
    const assertCardLayout=(actual:Awaited<ReturnType<typeof readCardLayout>>)=>{
      expect(actual.transform).toBe('none');
      expect(Math.abs(originalLayout.width-actual.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(originalLayout.x-actual.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(originalLayout.offsetWidth-actual.offsetWidth)).toBeLessThanOrEqual(2);
      expect(Math.abs(originalLayout.offsetLeft-actual.offsetLeft)).toBeLessThanOrEqual(2);
      expect(Math.abs(originalLayout.cellWidth-actual.cellWidth)).toBeLessThanOrEqual(2);
      expect(Math.abs(originalLayout.cellX-actual.cellX)).toBeLessThanOrEqual(2);
      expect(Math.abs(actual.visualWidth-originalLayout.width*actual.scale)).toBeLessThanOrEqual(2);
      expect(Math.abs(actual.visualX-(originalLayout.x-(actual.scale-1)*actual.originX))).toBeLessThanOrEqual(2);
    };
    if(variant.width<1024)await titleOpener.click();else await opener.press('Enter');
    const layer=page.locator('[data-product-layer]'),pane=layer.locator('[data-product-layer-scroll]');
    await expect(layer.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await expect(page.locator('#root')).toHaveAttribute('aria-hidden','true');
    expect(await page.locator('#root').evaluate(el=>(el as HTMLElement).inert)).toBe(true);
    const box=await layer.boundingBox();expect(box).toBeTruthy();
    expect(box!.width / variant.width).toBeGreaterThanOrEqual(variant.width<1024?.98:.84);
    expect(box!.width / variant.width).toBeLessThanOrEqual(variant.width<1024?1.01:.88);
    if(variant.width<1024){expect(Math.abs(box!.x)).toBeLessThanOrEqual(1);expect(Math.abs(box!.x+box!.width-variant.width)).toBeLessThanOrEqual(1);}
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(1);
    expect(await pane.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    const colors=await layer.evaluate(el=>({primary:getComputedStyle(el).backgroundColor, token:getComputedStyle(document.documentElement).getPropertyValue('--surface-primary').trim()}));
    expect(colors.primary).toBe(variant.theme==='dark'?'rgb(0, 0, 0)':'rgb(248, 250, 252)');expect(colors.token).not.toBe('');
    const header=layer.locator('header').first();
    const headerColors=await header.evaluate(el=>({surface:getComputedStyle(el).backgroundColor,text:getComputedStyle(el.querySelector('button')!).color}));
    expect(headerColors.surface).toBe(variant.theme==='dark'?'rgb(22, 18, 38)':'rgb(255, 255, 255)');
    expect(headerColors.text).toBe(variant.theme==='dark'?'rgb(250, 250, 250)':'rgb(10, 10, 10)');
    expect(await page.evaluate(()=>document.documentElement.clientWidth)).toBe(original.width);
    await expect.poll(async()=>Math.abs((await readCardLayout()).scale-1)).toBeLessThanOrEqual(.001);
    const retainedLayout=await readCardLayout();expect(retainedLayout.focusVisible).toBe(false);assertCardLayout(retainedLayout);
    const suggested=layer.getByRole('button',{name:new RegExp(names[b])}).first();await suggested.scrollIntoViewIfNeeded();
    const aScroll=await pane.evaluate(el=>el.scrollTop);
    await suggested.evaluate(el=>{el.addEventListener('click',()=>{const pane=el.closest('[data-product-layer-scroll]') as HTMLElement;pane.dataset.fixtureActivationScroll=String(pane.scrollTop);},{capture:true,once:true});});
    await suggested.click();
    const activationScroll=await pane.getAttribute('data-fixture-activation-scroll');expect(activationScroll).not.toBeNull();
    expect(Math.abs(Number(activationScroll)-aScroll)).toBeLessThanOrEqual(3);await expect(layer.getByRole('heading',{name:names[b],exact:true})).toBeVisible();
    await layer.getByRole('button',{name:'Previous product or listing'}).click();
    await expect(layer.locator('[data-product-layer-content-ready="true"]')).not.toBeVisible();
    await expect(layer.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await expect(layer.locator('[data-product-layer-content-ready="true"]')).toBeVisible();
    await expect.poll(()=>pane.evaluate((el,y)=>Math.abs(el.scrollTop-y),aScroll)).toBeLessThanOrEqual(3);
    await expect(suggested).toBeFocused();
    const brandLink=layer.getByRole('link',{name:brand.name,exact:true});await brandLink.click();
    await expect(layer.getByRole('heading',{name:brand.name,exact:true})).toBeVisible();
    await expect(layer.getByText('Draft forbidden card')).toHaveCount(0);
    await expect(layer.getByText('Foreign forbidden card')).toHaveCount(0);
    const brandC=layer.getByText(names[c],{exact:true}).first();await brandC.scrollIntoViewIfNeeded();
    const brandScroll=await pane.evaluate(el=>el.scrollTop);expect(brandScroll).toBeGreaterThan(0);
    await brandC.click();await expect(layer.getByRole('heading',{name:names[c],exact:true})).toBeVisible();
    await layer.getByRole('button',{name:'Previous product or listing'}).click();
    await expect(layer.locator('[data-product-layer-content-ready="true"]')).not.toBeVisible();
    await expect(layer.getByRole('heading',{name:brand.name,exact:true})).toBeVisible();
    await expect(layer.locator('[data-product-layer-content-ready="true"]')).toBeVisible();
    await expect.poll(()=>pane.evaluate((el,y)=>Math.abs(el.scrollTop-y),brandScroll)).toBeLessThanOrEqual(3);
    await layer.getByRole('button',{name:'Previous product or listing'}).click();
    await expect(layer.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await expect(brandLink).toBeFocused();
    // A deliberate keyboard/wheel gesture while the returning Product read is still delayed cancels both historical retries.
    await suggested.scrollIntoViewIfNeeded();await suggested.click();
    await expect(layer.getByRole('heading',{name:names[b],exact:true})).toBeVisible();
    const back=layer.getByRole('button',{name:'Previous product or listing'}),collapse=layer.getByRole('button',{name:'Collapse product details'});
    await back.click();await expect(layer.locator('[data-product-layer-content-ready="true"]')).not.toBeVisible();
    await back.focus();await page.keyboard.press('Tab');await expect(collapse).toBeFocused();
    await pane.evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));});
    await expect(layer.locator('[data-product-layer-content-ready="true"]')).toBeVisible();
    await expect(collapse).toBeFocused();expect(await pane.evaluate(el=>el.scrollTop)).toBeLessThanOrEqual(3);
    // The control is already keyboard-focused above; activate it by Enter
    // so the restored card must show the approved keyboard focus cue.
    await collapse.press('Enter');await expect(layer).not.toBeVisible();
    await expect(opener).toBeFocused();
    await expect(opener).toBeVisible();
    await expect.poll(async()=>Math.abs((await readCardLayout()).scale-1.03)).toBeLessThanOrEqual(.001);
    const restoredLayout=await readCardLayout();
    // Preserve the original strict layout and verify the actual visual
    // bounds separately: only the approved neutral focus lift may differ.
    assertCardLayout(restoredLayout);
    expect(restoredLayout.focusVisible).toBe(true);expect(restoredLayout.focusScale).toBeCloseTo(1.03,3);
    expect(restoredLayout.filter).toContain('drop-shadow');expect(restoredLayout.filter).toMatch(/rgba?\(0,\s*0,\s*0/);
    await expect(page.locator('#root')).not.toHaveAttribute('aria-hidden','true');
    expect(await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.clientWidth}))).toEqual(original);
    for(const [id,name] of [[privateId,'Private forbidden fixture'],[draftId,'Draft forbidden fixture'],[mismatchId,'Mismatched forbidden fixture']]){
      await page.goto('/market?productLayer='+id);await dismissFixtureConsent(page);
      await expect(layer.getByText(/Product not found|Unable to load product/)).toBeVisible();
      await expect(layer.getByText(name,{exact:true})).toHaveCount(0);
    }
    expect(commerceWrites).toEqual([]);
  });
}

for(const width of [390,1363])test(`successful synthetic recommendation add at ${width}px hands off to Bag and returns to the exact Market listing`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  const {commerceWrites}=await install(page,'REGULAR');
  const other='66666666-6666-4666-8666-666666666666',otherTitle='Synthetic recommendation for bag handoff';
  const bagPosts:unknown[]=[];
  const response=(route:import('@playwright/test').Route,data:unknown)=>route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data})});
  await page.route(new RegExp('/products/'+other+'(?:\\?|$)'),route=>route.request().method()==='GET'?response(route,{...product,id:other,title:otherTitle,name:otherTitle}):route.fallback());
  await page.route(/\/market\/suggestions(?:\?|$)/,route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const targetId=new URL(route.request().url()).searchParams.get('targetId');
    return response(route,{generatedAt:new Date().toISOString(),context:'PRODUCT_DETAIL',targetType:'PRODUCT',targetId,blocks:targetId===productId?[{blockKey:'fixture-bag-recommendation',title:'Related products',layout:'MIXED_GRID',sourceType:'PRODUCT',items:[{...marketItem,id:other,sourceId:other,title:otherTitle}]}]:[]});
  });
  await page.route(new RegExp('/store/products/'+other+'/bag-status(?:\\?|$)'),route=>{
    if(route.request().method()!=='GET')return route.fallback();
    return response(route,{canBag:true,standard:{available:true,stock:7,requiresSize:false,requiresColor:false,sizes:['M'],colors:[],alreadyBagged:bagPosts.length>0,selectedSize:'M'},custom:{available:false,fittingState:'COMPLETE',alreadyBagged:false},ui:{defaultAction:'ADD_STANDARD'}});
  });
  await page.route(/\/store\/cart(?:\?|$)/,route=>{
    const method=route.request().method();
    if(method==='POST')bagPosts.push(route.request().postDataJSON());else if(method!=='GET')return route.fallback();
    const items=bagPosts.length?[{id:'synthetic-bag-line',productId:other,quantity:1,selectedSize:'M',itemTotal:95000,product:{id:other,name:otherTitle,thumbnail:image,price:95000,effectivePrice:95000,isOnSale:false,sizes:['M'],colors:[],totalStock:7},brand}]:[];
    return response(route,{items,itemCount:items.length,totalQuantity:items.length,subtotal:items.length?95000:0,currency:'NGN'});
  });
  await page.goto('/market');await dismissFixtureConsent(page);
  const card=page.locator('[data-market-cell]').filter({hasText:title}).first(),anchor=card.locator('a[data-market-card]');
  await expect(anchor).toBeVisible();
  const listingUrl=page.url(),listingIdx=await page.evaluate(()=>window.history.state.idx);
  await card.getByText(title,{exact:true}).first().click();
  const layer=page.locator('[data-product-layer]');
  await expect(layer.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await layer.getByRole('button',{name:new RegExp(otherTitle)}).first().click();
  await expect(layer.getByRole('heading',{name:otherTitle,exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.history.state.idx)).toBe(listingIdx+2);
  await layer.getByRole('button',{name:'Bag It',exact:true}).click();
  const drawer=page.getByRole('dialog',{name:'My Bag'});
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(otherTitle,{exact:true})).toBeVisible();
  await expect(layer).not.toBeVisible();
  expect(bagPosts).toHaveLength(1);expect(bagPosts[0]).toMatchObject({productId:other,quantity:1});expect(commerceWrites).toEqual([]);
  if(width<1024)await page.goBack();else await page.keyboard.press('Escape');
  await expect(drawer).not.toBeVisible();await expect(layer).not.toBeVisible();
  await expect(page).toHaveURL(listingUrl);await expect(anchor).toBeFocused();
  expect(await page.evaluate(()=>window.history.state.idx)).toBe(listingIdx);
  expect(bagPosts).toHaveLength(1);expect(commerceWrites).toEqual([]);
});
