import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Locator } from '@playwright/test';
const origin='http://127.0.0.1:4182';
const brandId='22222222-2222-4222-8222-222222222222', viewerId='11111111-1111-4111-8111-111111111111', threadId='33333333-3333-4333-8333-333333333333', productId='44444444-4444-4444-8444-444444444444';
const title='Synthetic handwoven occasion coat';
const image='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="800"><rect width="560" height="800" fill="#675a7e"/></svg>');
const brand={id:brandId,name:'Fixture Atelier',acceptsOrders:true,isVerified:true};
const product={id:productId,slug:'fixture-product',title,name:title,description:'Synthetic product for interface verification only.',brandId,brand,price:95000,effectivePrice:95000,currency:'NGN',status:'ACTIVE',publicationStatus:'PUBLISHED',images:[image],media:[{id:'image1',url:image,type:'IMAGE'}],totalStock:7,variants:[{size:'M',stock:7,price:95000}],standardCheckoutEnabled:true,customOrderEnabled:false,createdAt:'2026-12-01T00:00:00Z'};
const marketItem={id:productId,sourceId:productId,sourceType:'PRODUCT',entityType:'PRODUCT',title,subtitle:'Synthetic fixture',brand,media:{fileId:null,url:image,thumbnailUrl:image,type:'IMAGE',alt:title},price:{amount:95000,saleAmount:null,effectiveAmount:95000,currency:'NGN'},availability:{totalStock:7,customOrderEnabled:false,standardCheckoutEnabled:true,isOnSale:false},category:{id:'cat-1',slug:'occasion',name:'Occasion wear'},tags:[],createdAt:product.createdAt};
async function install(page:Page,actor:'guest'|'REGULAR'|'BRAND'){
  const profile=actor==='guest'?null:{id:viewerId,type:actor,role:'USER',username:'testviewer',email:'testviewer@example.test',firstName:'Synthetic',lastName:'Viewer',isEmailVerified:true,gender:'MAN'};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:viewerId,sid:'55555555-5555-4555-8555-555555555555',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,token})=>{if(profile){localStorage.setItem('ARU_ACCESS_TOKEN',token);localStorage.setItem('ARU_USER',JSON.stringify(profile));}const consent=JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,updatedAt:'2026-11-25T00:00:00Z'});localStorage.setItem('aru.consent.v1',consent);localStorage.setItem('wiez.consent',consent);},{profile,token});
  const reads:string[]=[];const writes:string[]=[];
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
    if(path.includes('/messaging/')&&req.method()==='POST'&&/\/messages$|\/conversations\/start$/.test(path))writes.push(path);
    if(path.endsWith('/messaging/inbox'))return ok({items:[],hasNextPage:false});
    if(path.endsWith('/store/status'))return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
    if(path.includes('/reviews'))return ok({items:[],summary:{reviewCount:0,averageRating:0,ratingBreakdown:{1:0,2:0,3:0,4:0,5:0}},hasNextPage:false});
    if(['image','media','font'].includes(req.resourceType()))return route.abort();
    return ok({});
  });return {reads,writes};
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
  return {bag,message};
}
for(const width of [390,1440])test(`canonical product at ${width}px places shopper actions together and opens existing brand conversation without sending`,async({page})=>{
  await page.setViewportSize({width,height:900});const {reads,writes}=await install(page,'REGULAR');
  await page.goto('/p/fixture-product');
  await dismissFixtureConsent(page);
  if(width<1024)await page.getByRole('button',{name:/View details/}).click();
  const pair=page.getByTestId('product-primary-actions');const {bag,message}=await assertPair(pair);
  await expect(bag).toBeEnabled();
  expect(await bag.evaluate(el => getComputedStyle(el).animationName)).toBe('aru-bag-action-breathe');
  await message.click();
  await expect(page).toHaveURL(/\/messages\?threadId=33333333-3333-4333-8333-333333333333/);expect(reads).toEqual([brandId]);expect(writes).toEqual([]);
});
for(const actor of ['guest','BRAND'] as const)test(`Market overlay at 390px retains correct ${actor} commerce and conversation behavior`,async({page})=>{
  await page.setViewportSize({width:390,height:844});const {reads,writes}=await install(page,actor);await page.goto('/market');
  await dismissFixtureConsent(page);
  const card=page.locator('[data-market-cell]').filter({hasText:title}).first();await expect(card).toBeVisible();
  await expect(card.getByRole('button',{name:'Message Brand'})).toHaveCount(0);
  await card.getByText(title,{exact:true}).first().click();
  const pair=page.getByTestId('product-primary-actions');const {bag,message}=await assertPair(pair);
  if(actor==='BRAND'){
    await expect(bag).toBeDisabled();
    expect(await bag.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  }
  await message.click();
  if(actor==='BRAND'){await expect(page).toHaveURL(/\/messages\?threadId=/);expect(reads).toEqual([brandId]);}
  else{await expect(page.getByText('Please sign in to message this brand.')).toBeVisible();expect(reads).toEqual([]);}
  expect(writes).toEqual([]);
});

test('Bag actions beat continuously only while enabled, including reduced motion', async ({ page }) => {
  const css = readFileSync('src/index.css', 'utf8');
  await page.setContent(`<style>${css}</style>
    <button id="all" class="aru-bag-action-pulse">Bag All</button>
    <button id="preview" class="aru-bag-action-pulse">Bag It</button>
    <button id="detail">Bag It<span class="bag-pulse-icon bag-pulse-detail bag-pulse-not-bagged"><span class="bag-pulse-core">bag</span></span></button>
    <button id="rail">Bag It<span class="bag-pulse-icon bag-pulse-rail bag-pulse-not-bagged"><span class="bag-pulse-core">bag</span></span></button>
    <button id="card" class="wiez-bag-heartbeat">Bag It<span class="wiez-bag-it-chip">bag</span></button>
    <button id="disabled" disabled class="aru-bag-action-pulse">Bag All</button>
    <button id="aria" aria-disabled="true" class="aru-bag-action-pulse">Bag It</button>
    <button id="busy" aria-busy="true" class="aru-bag-action-pulse">Bagging</button>
    <button id="railDisabled" disabled><span class="bag-pulse-icon bag-pulse-rail bag-pulse-not-bagged"><span class="bag-pulse-core">bag</span></span></button>
    <button id="bagging"><span class="bag-pulse-icon bag-pulse-detail bag-pulse-bagging"><span class="bag-pulse-core">bag</span></span></button>
    <button id="other">Checkout</button>`);
  const animation = (selector: string) => page.locator(selector).evaluate(el => {
    const style = getComputedStyle(el);
    return { name: style.animationName, iterations: style.animationIterationCount };
  });
  for (const selector of ['#all', '#preview', '#detail', '#rail .bag-pulse-core', '#card .wiez-bag-it-chip']) {
    expect(await animation(selector)).toMatchObject({ iterations: 'infinite' });
    expect((await animation(selector)).name).not.toBe('none');
  }
  for (const selector of ['#detail .bag-pulse-core', '#disabled', '#aria', '#busy', '#railDisabled .bag-pulse-core', '#bagging', '#bagging .bag-pulse-core', '#other']) {
    expect((await animation(selector)).name).toBe('none');
  }
  await page.locator('#all').evaluate(el => { (el as HTMLButtonElement).disabled = true; });
  expect((await animation('#all')).name).toBe('none');
  await page.locator('#all').evaluate(el => { (el as HTMLButtonElement).disabled = false; });
  expect((await animation('#all')).name).toBe('aru-bag-action-breathe');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of ['#all', '#preview', '#detail', '#rail .bag-pulse-core', '#card .wiez-bag-it-chip']) {
    expect((await animation(selector)).name).toBe('none');
  }
});

test('all raw bag and collection action entry points opt into shared motion', () => {
  const scopes = {
    'src/components/catalog/InlineStoreCollectionView.tsx': [/handleAddAllToCart[\s\S]{0,350}aru-bag-action-pulse/],
    'src/components/collections/InlineCollectionViewer.tsx': [/handleAddAllToCart[\s\S]{0,200}aru-bag-action-pulse/],
    'src/components/collections/CollectionCartPreviewModal.tsx': [/onClick=\{handleAddToCart\}[\s\S]{0,250}aru-bag-action-pulse/],
    'src/components/collections/CollectionMetadata.tsx': [/onClick=\{onAddToCart\}[\s\S]{0,150}aru-bag-action-pulse/],
    'src/components/designs/WishlistDrawer.tsx': [/requiresOptionSelection\(product\) \? "" : "aru-bag-action-pulse"/],
    'src/components/bagging/ProductBagSelectorModal.tsx': [/handleSubmit\(\)\}[\s\S]{0,120}aru-bag-action-pulse/],
    'src/pages/catalog/ProductDetailsPage.tsx': [/handleModalSaveAndAdd[\s\S]{0,150}aru-bag-action-pulse/, /handleStartCustomOrder[\s\S]{0,350}aru-bag-action-pulse/],
    'src/components/catalog/InlineProductDetail.tsx': [/handleModalSaveAndAdd[\s\S]{0,150}aru-bag-action-pulse/, /handleStartCustomOrder\(\)[\s\S]{0,280}aru-bag-action-pulse/],
  };
  for (const [file, checks] of Object.entries(scopes)) {
    const source = readFileSync(file, 'utf8');
    for (const check of checks) expect(source, file).toMatch(check);
  }
});
