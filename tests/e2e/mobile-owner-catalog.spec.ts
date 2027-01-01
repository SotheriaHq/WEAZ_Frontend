import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const landscapeCover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#514668"/></svg>');
const squareCover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="620" height="620"><rect width="620" height="620" fill="#796578"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const design={id:'design-01',entityType:'DESIGN',title:'Owner Design',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:false,ownerId:brandId,coverImage:cover,coverMediaId:'media-01',medias:[{id:'media-01',file:{url:cover}}],postsCount:1,itemCount:1,minPrice:75000,maxPrice:90000,threadsCount:0,commentsCount:0};
const product={id:'product-01',entityType:'PRODUCT',name:'Owner Product',brandId,brand:{id:brandId,name:'Fixture Atelier',currency:'NGN',acceptsOrders:true},thumbnail:cover,images:[{url:cover}],price:95000,effectivePrice:95000,isOnSale:false,totalStock:5,viewsCount:2,isActive:true,publicationStatus:'PUBLISHED',isOutOfStock:false,isLowStock:false,customAvailable:false,category:{id:'cat-1',name:'Outerwear',slug:'outerwear'},categorySlug:'outerwear',sizes:['M'],colors:['Black']};

async function installOwnerMocks(page:Page, visitor=false, ownerStates=false, storeCounts=false, guest=false, theme: "light" | "dark" = "light", naturalFixture=false,searchFixture=false,distinctCatalogScope=false,footerFixture?: "active" | "disabled",upgradeFixture=false){
  const secondProduct={...product,...(naturalFixture ? { thumbnail:landscapeCover, images:[{url:landscapeCover}] } : {}),id:'product-02',name:'Fixture Dress',price:65000,effectivePrice:65000,totalStock:2,isLowStock:true,category:{id:'cat-2',name:'Dresses & Gowns',slug:'dresses'},categorySlug:'dresses'};
  const thirdProduct={...product,id:'product-03',name:'Square fixture garment',thumbnail:squareCover,images:[{url:squareCover}]};
  const collection={id:'collection-01',entityType:'COLLECTION',title:'Fixture Collection',description:'Synthetic collection',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,ownerId:brandId,owner:{id:brandId},coverImage:cover,itemCount:2,products:[{product,orderIndex:0},{product:secondProduct,orderIndex:1}]};
  const pendingDesign={...design,id:'pending-design-01',title:'Owner Pending Design',status:'IN_REVIEW',publicationStatus:'IN_REVIEW'};
  const failedDesign={...design,id:'failed-design-01',title:'Owner Failed Design',status:'FAILED',publicationStatus:'FAILED'};
  const draftDesign={...design,id:'draft-design-01',title:'Owner Draft Design',status:'DRAFT',publicationStatus:'DRAFT',visibility:'PRIVATE'};
  const baseViewer=visitor ? {id:'22222222-2222-4222-8222-222222222222',type:'REGULAR',role:'USER',firstName:'Fixture',lastName:'Shopper',username:'fixtureshopper',isEmailVerified:true,gender:'MAN',email:'synthetic@example.invalid'} : user;
  const viewer={...baseViewer,themePreference:theme,...(footerFixture ? { verificationStatus:footerFixture==='active'?'APPROVED':'NOT_VERIFIED' } : {})};
  const visitorDesign={...design,title:'A deliberately exceptionally long full garment title with details visible in narrow cards',brandName:'Fixture Atelier',username:'fixtureatelier',minPrice:1234567.89,maxPrice:9876543.21,threadsCount:4,commentsCount:8};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:viewer.id,sid:"33333333-3333-4333-8333-333333333333",authVersion:1,role:"USER"})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,isGuest,fixtureTheme})=>{
    if (!isGuest) {
      localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
      localStorage.setItem('ARU_USER',JSON.stringify(profile));
    }
    localStorage.setItem('theme',fixtureTheme);
    localStorage.setItem('wiez.theme',fixtureTheme);
  },{profile:viewer,tokenValue:token,isGuest:guest,fixtureTheme:theme});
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
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:viewer,...viewer});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/public/storefronts/fixtureatelier'))return ok({ownerId:brandId,slug:'fixtureatelier',displayName:'Fixture Atelier'});
    if(path.endsWith('/brands/'+brandId+'/products')||path.endsWith('/store/brands/'+brandId+'/products')){
      const canonicalBrandId=distinctCatalogScope?'44444444-4444-4444-8444-444444444444':brandId;
      const catalogScope={brandId:canonicalBrandId,ownerId:brandId};
      const scopedProduct=(item:typeof product)=>({...item,brandId:canonicalBrandId,brand:{...item.brand,id:canonicalBrandId}});
      const category=url.searchParams.get('category');
      const query=url.searchParams.get('q')?.toLowerCase();
      const extraProducts=searchFixture?Array.from({length:9},(_,i)=>({...product,id:`search-fixture-${i}`,name:`Owner garment ${i+1} with full long label`,price:95000+i})):[];
      let items=naturalFixture?[product,secondProduct,thirdProduct,...extraProducts]:storeCounts?[product,secondProduct,...extraProducts]:[product,...extraProducts];
      if(searchFixture&&query==='ow'){await new Promise(resolve=>setTimeout(resolve,500));return ok({catalogScope,items:[scopedProduct({...product,id:'stale-search-fixture',name:'Owner stale response'})],total:1,hasNextPage:false,nextCursor:null});}
      if(footerFixture) items=[
        {...product,name:'Lagos Teal Woven Tailored Set',price:visitor?1000:95000,effectivePrice:visitor?1000:95000,...(!visitor?{totalStock:123456}:{})},
        {...product,id:'footer-long-price',name:'Navy Silver Ceremony Kaftan Product Lifecycle Fixture',thumbnail:landscapeCover,images:[{url:landscapeCover}],price:987654321.25,effectivePrice:987654321.25,...(!visitor?{totalStock:2,isLowStock:true}:{}),...(visitor ? {brand:{...product.brand,acceptsOrders:false}} : {})},
        {...product,id:'footer-sale',name:'Indigo Ivory Jacquard Midi Fixture',thumbnail:squareCover,images:[{url:squareCover}],price:123456789.25,salePrice:87654321.25,effectivePrice:87654321.25,isOnSale:true,...(!visitor?{publicationStatus:'DRAFT',isActive:false,totalStock:0}:{})},
      ];
      if(category) items=items.filter(item=>item.categorySlug===category);
      if(query) items=items.filter(item=>item.name.toLowerCase().includes(query));
      if(url.searchParams.get('sortBy')==='price_asc') items.sort((a,b)=>a.price-b.price);
      const scopedItems=items.map(scopedProduct);
      if(distinctCatalogScope&&query==='owner')scopedItems.push({...product,id:'foreign-product',name:'Owner foreign product'});
      return ok({catalogScope,items:scopedItems,total:scopedItems.length,hasNextPage:false,nextCursor:null});
    }
    if(searchFixture&&path.endsWith('/products/'+product.id))return ok(product);
    if(path.endsWith('/bag/sources/COLLECTION/'+collection.id+'/status'))return ok({
      sourceType:'COLLECTION',sourceId:collection.id,
      collection:{id:collection.id,title:collection.title,priceRange:{min:82000,max:82000,currency:'NGN'}},
      summary:{currency:'NGN',totalPrice:82000},
      products:[{productId:product.id,name:product.name,coverImage:cover,media:[],price:82000,currency:'NGN',
        defaultAction:'OPEN_SELECTOR',availableSizes:['S','M','L'],availableColors:[],canBag:true}],
    });
    if(storeCounts && path.endsWith('/store-collections/user/'+brandId))return ok({items:[collection],hasNextPage:false});
    if(storeCounts && (path.endsWith('/store-collections/'+collection.id)||path.endsWith('/collections/'+collection.id)))return ok(collection);
    if(path.endsWith('/products/categories'))return ok([{id:'cat-1',slug:'outerwear',name:'Outerwear',description:null},...(storeCounts?[{id:'cat-2',slug:'dresses',name:'Dresses & Gowns',description:null}]:[])]);
    if(upgradeFixture&&path.endsWith('/brands/'+brandId+'/customer-settings'))return ok({tierKey:'FREE',canUpgrade:true,canConfigureCustomers:false,customerMinimumOrders:1,effectiveMinimumOrders:1,serverNow:'2026-12-27T00:00:00Z'});
    if(upgradeFixture&&path.endsWith('/brands/'+brandId+'/subscription'))return ok({subscription:null,tiers:[],invoices:[],serverNow:'2026-12-27T00:00:00Z'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/private-access/my-states'))return ok([]);
    if(path.includes('/designs/user/')||path.includes('/collections/user/')){
      return ok({items:path.includes('/designs/user/')&&!url.searchParams.has('onlyDeleted')?(visitor?[visitorDesign]:ownerStates?[design,pendingDesign,failedDesign]:[design]):[],hasNextPage:false});
    }
    if(path.endsWith('/collections/market') && visitor) return ok({
      items:[{id:'media-01',collectionId:'design-01',designId:'design-01',legacyCollectionId:'design-01',entityType:'DESIGN',coverMediaId:'media-01',mediaType:'POST_IMAGE',mediaUrl:cover,width:400,height:520,createdAt:'2026-11-01T00:00:00Z',collection:{id:'design-01',title:visitorDesign.title,description:'Fixture details',tags:[],minPrice:visitorDesign.minPrice,owner:{id:brandId,brandName:'Fixture Atelier',username:'fixtureatelier'}},commentsCount:8,threadsCount:4}],
      hasNextPage:false,hasMore:false,nextCursor:null,anchorIncluded:true,exhaustedReason:'NONE',
    });
    if(path.endsWith('/comments-unified')) return ok({items:[],hasNextPage:false,endCursor:null});
    if(path.includes('/draft'))return ok({items:ownerStates?[draftDesign]:[],hasNextPage:false});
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
for(const width of [320,390]){
  test(`owner Store availability badge remains readable at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page);
    await page.goto('/profile?tab=Store');
    const store=page.getByRole('tab',{name:'Store (Open)'});
    await expect(store).toBeVisible({timeout:20000});
    await dismissConsent(page);
    const badge=store.locator('[data-store-status="OPEN"]');
    await expect(page.locator('[data-store-status]')).toHaveCount(1);
    await expect(badge).toBeVisible();
    await expect(badge.getByText('Open',{exact:true})).toHaveCount(0);
    const glyph=store.locator('svg[data-aru-icon="store-open"]');
    await expect(glyph).toBeVisible();
    const glyphBounds=await glyph.boundingBox();
    const tabBounds=await store.boundingBox();
    expect(glyphBounds!.x).toBeGreaterThanOrEqual(tabBounds!.x);
    expect(glyphBounds!.x+glyphBounds!.width).toBeLessThanOrEqual(Math.min(width,tabBounds!.x+tabBounds!.width)+1);
    expect(glyphBounds!.width).toBeGreaterThanOrEqual(22);
    expect(await badge.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await noHorizontalOverflow(page);
  });
}
for(const width of [360,430]){
  test(`compact owner Store, Content and About at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page);
    await page.goto('/profile?tab=Store');
    const store=page.getByRole('tab',{name:/Store.*Open/i});
    await expect(store).toBeVisible({timeout:20000});
    await dismissConsent(page);
    const brandBanner=page.getByRole('img',{name:/Fixture Atelier.*banner/i});
    await expect(brandBanner).toBeVisible();
    expect((await brandBanner.boundingBox())!.height).toBeLessThanOrEqual(170);
    // Availability belongs on the Store tab, not duplicated in the profile header.
    await expect(page.locator('[data-store-status]')).toHaveCount(1);
    await expect(store.locator('[data-store-status="OPEN"]')).toBeVisible();
    await expect(store.locator('[data-store-status="OPEN"]').getByText('Open',{exact:true})).toHaveCount(0);
    await expect(store.locator('svg[data-aru-icon="store-open"]')).toBeVisible();
    await expect(page.getByRole('button',{name:/^Notifications/})).toHaveCount(0);
    const menu=page.getByRole('button',{name:/Profile menu/});
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.getByText('Notifications',{exact:true})).toBeVisible();
    await menu.click();
    const featured=page.locator('[data-owner-featured-row]');
    await expect(featured).toBeVisible();
    const featureBounds=await featured.boundingBox();
    expect(featureBounds?.height).toBeLessThanOrEqual(100);
    await expect(featured.getByRole('button',{name:'Create Collection'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Open search'})).toHaveCount(1);
    await expect(page.locator('main').getByRole('button',{name:'Open search'})).toHaveCount(0);
    await expect(page.getByRole('img',{name:'Available for shoppers'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Bag It'})).toHaveCount(0);
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`store-${width}.png`),fullPage:true,animations:'disabled'});
    const filter=page.getByText(/Filter and sort ·/);
    await filter.click();
    await expect(page.getByRole('combobox',{name:'Search this store'})).toBeVisible();
    await expect(page.getByRole('combobox',{name:'Category'})).toBeVisible();
    await expect(page.getByRole('combobox',{name:'Sort by'})).toBeVisible();
    await filter.click();
    await page.getByRole('tab',{name:'My Content'}).click();
    const card=page.locator('[data-card-layout="image-text"]').first();
    const metadata=card.locator('[data-owner-card-metadata]');
    await expect(metadata.getByRole('heading',{name:'Owner Design'})).toBeVisible();
    const image=await card.locator(':scope > div').first().boundingBox();
    const body=await metadata.boundingBox();
    expect(body!.y).toBeGreaterThanOrEqual(image!.y+image!.height-1);
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`content-${width}.png`),fullPage:true,animations:'disabled'});
    await page.getByRole('tab',{name:'Us'}).click();
    const about=page.locator('[data-mobile-about]');
    await expect(about.getByText(story)).toBeVisible();
    await expect(about.getByRole('img')).toHaveCount(0);
    expect((await brandBanner.boundingBox())!.height).toBeLessThanOrEqual(170);
    await expect(about.getByRole('link',{name:'+2348000000000'})).toBeVisible();
    await expect(about.getByText('private-fixture@example.com')).toHaveCount(0);
    await expect(about.getByText('contact@brand.com')).toHaveCount(0);
    await about.getByText('Brand details',{exact:true}).click();
    await expect(about.getByText('a-long-specialty-without-spaces')).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`about-${width}.png`),fullPage:true,animations:'disabled'});
  });
}

for(const width of [320,390,1440]){
  test(`public Content card media remains uncovered and full copy fits width ${width}`,async({page},info)=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,true);
    await page.goto('/profile/'+brandId+'?tab=Content');
    await dismissConsent(page);
    const card=page.locator('[data-public-content-card="true"]').first();
    await expect(card).toBeVisible({timeout:20000});
    await expect(page.getByRole('tab',{name:'Private',exact:true})).toHaveCount(0);
    const media=card.locator('[data-card-media]');
    const metadata=card.locator('[data-public-card-metadata]');
    const heading=metadata.getByRole('heading',{name:/A deliberately exceptionally long full garment title/});
    await expect(heading).toBeVisible();
    const publicGap=await card.evaluate(el=>{
      const image=el.querySelector('[data-card-media]')!.getBoundingClientRect();
      const details=el.querySelector('[data-public-card-metadata]')!.getBoundingClientRect();
      return details.top-image.bottom;
    });
    expect(publicGap).toBeGreaterThanOrEqual(-1);
    expect(await heading.evaluate((e)=>e.scrollHeight<=e.clientHeight+1 && e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
    await expect(metadata.getByLabel('Price band')).toBeVisible();
    expect(await metadata.getByLabel('Price band').evaluate((e)=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
    const garment=media.locator('img').first();
    await expect(garment).toBeVisible();
    expect(await garment.evaluate((e)=>getComputedStyle(e).objectFit)).toBe('contain');
    await expect(metadata.getByRole('button',{name:/Open comments/})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`public-card-${width}.png`),fullPage:true,animations:'disabled'});
    const viewDesign=media.getByRole('button',{name:/View design/i});
    await expect(viewDesign).toBeVisible();
    const compactHeight=await metadata.evaluate(el=>({height:el.clientHeight,title:el.querySelector('h3')!.clientHeight,actions:(el.querySelector('.card-actions') as HTMLElement).clientHeight}));
    // At the 320px edge, the deliberately long six-figure range and full action labels may wrap; never truncate or shrink to fit.
    expect(compactHeight.actions).toBeLessThanOrEqual(88);
    // The moved actions add a new minimum target row; retain the previous cap for other metadata.
    expect(compactHeight.height-compactHeight.title-compactHeight.actions+36).toBeLessThanOrEqual(width === 320 ? 126 : 102);
    await viewDesign.click();
    await expect(page).toHaveURL(/\/runway\?.*design/i);
  });
}

for (const width of [320,390,1440]) {
  test(`actual owner My Content keeps full image and management below/around it ${width}`,async({page},info)=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,false,true);
    await page.goto('/profile?tab=Content');
    await dismissConsent(page);
    const card=page.locator('[data-card-layout="image-text"]').filter({has:page.getByRole('heading',{name:'Owner Design',exact:true})});
    const media=card.locator('[data-card-media]');
    const body=card.locator('[data-owner-card-metadata]');
    await expect(body.getByRole('heading',{name:'Owner Design'})).toBeVisible({timeout:20000});
    const ownerGap=await card.evaluate(el=>{
      // Both rectangles must come from one layout sample; separate RPCs can
      // observe different scroll or hover transform animation frames.
      const image=el.querySelector('[data-card-media]')!.getBoundingClientRect();
      const details=el.querySelector('[data-owner-card-metadata]')!.getBoundingClientRect();
      return details.top-image.bottom;
    });
    expect(ownerGap).toBeGreaterThanOrEqual(-1);
    expect(await media.locator('img').first().evaluate(e=>getComputedStyle(e).objectFit)).toBe('contain');
    await expect(media.getByRole('button',{name:/View design/i})).toBeVisible();
    await expect(card.getByRole('group',{name:'Thread and Clip'}).getByRole('button',{name:/Clip unavailable on your own design/i})).toBeDisabled();
    await expect(body.getByRole('button',{name:/clip|thread/i})).toHaveCount(0);
    const compactHeight=await body.evaluate(el=>({height:el.clientHeight,title:el.querySelector('h3')!.clientHeight,actions:(el.querySelector('.card-actions') as HTMLElement).clientHeight}));
    // Preserve the normal narrow card's full action/price labels with a four-pixel layout tolerance.
    expect(compactHeight.actions).toBeLessThanOrEqual(88);
    expect(compactHeight.height-compactHeight.title-compactHeight.actions+36).toBeLessThanOrEqual(width === 320 ? 106 : 102);
    await expect(body.getByRole('button',{name:/Open comments/i})).toBeVisible();
    await card.getByRole('button',{name:'Manage Owner Design'}).click();
    await expect(page.getByRole('menuitem',{name:/Edit/i})).toBeVisible();
    await expect(page.getByRole('menuitem',{name:/Delete/i})).toBeVisible();
    await card.getByRole('button',{name:'Manage Owner Design'}).click();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`owner-full-photo-${width}.png`),fullPage:true,animations:'disabled'});
  });
}
test('actual owner status tabs keep pending, draft and failed cards readable below media',async({page})=>{
  await page.setViewportSize({width:1440,height:850});
  await installOwnerMocks(page,false,true);
  for (const [visibility,title,status,action] of [
    ['In Review','Owner Pending Design',/Review/i,null],
    ['Drafts','Owner Draft Design',/Draft/i,/Continue/i],
    ['Needs Attention','Owner Failed Design',/Attention|Failed/i,/Edit/i]
  ] as const) {
    await page.goto('/profile?tab=Content&visibility='+encodeURIComponent(visibility));
    await dismissConsent(page);
    const card=page.locator('[data-card-layout="image-text"]').filter({has:page.getByRole('heading',{name:title,exact:true})});
    const body=card.locator('[data-owner-card-metadata]');
    await expect(body.getByRole('heading',{name:title})).toBeVisible({timeout:20000});
    const ownerGap=await card.evaluate(el=>{
      // Both rectangles must come from one layout sample; separate RPCs can
      // observe different scroll or hover transform animation frames.
      const image=el.querySelector('[data-card-media]')!.getBoundingClientRect();
      const details=el.querySelector('[data-owner-card-metadata]')!.getBoundingClientRect();
      return details.top-image.bottom;
    });
    expect(ownerGap).toBeGreaterThanOrEqual(-1);
    await expect(body.getByText(status).first()).toBeVisible();
    if(action)await expect(body.getByRole('button',{name:action})).toBeVisible();
  }
});

test('actual Catalog comment entry focuses exact desktop Runway comments and Back returns to the source tab',async({page})=>{
  await page.setViewportSize({width:1440,height:850});
  await installOwnerMocks(page,true);
  const source='/profile/'+brandId+'?tab=Content';
  await page.goto(source);
  await dismissConsent(page);
  const card=page.locator('[data-public-content-card="true"]').first();
  await expect(card).toBeVisible({timeout:20000});
  await card.getByRole('button',{name:/Open comments/i}).click();
  await expect(page).toHaveURL(/\/runway\?.*comments=1/);
  const meta=page.getByRole('complementary',{name:'Design information'});
  await expect(meta.getByRole('region',{name:'Comments'})).toBeFocused({timeout:20000});
  await expect(meta.getByRole('heading',{name:/A deliberately exceptionally long full garment title/})).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp('/profile/'+brandId+'\\?tab=Content$'));
  await expect(card).toBeVisible({timeout:20000});
});

for (const [width,guest] of [[320,true],[390,false],[1440,true],[1440,false]] as const) {
  test(`public Store hides inventory totals at ${width}px (${guest?'guest':'shopper'})`,async({page})=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,true,false,true,guest);
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const main=page.locator('main');
    const dress=main.getByRole('heading',{name:'Fixture Dress',exact:true});
    const jacket=main.getByRole('heading',{name:'Owner Product',exact:true});
    const counts=main.getByText(/^\d+ (items?|products?|variants?)$/i);
    await expect(dress).toBeVisible({timeout:20000});
    await expect(jacket).toBeVisible();
    await expect(main.getByText('Low stock',{exact:true})).toHaveCount(1);
    await expect(main.getByText('Low stock',{exact:true})).toBeVisible();
    await expect(counts).toHaveCount(0);
    if(width<768){
      await main.getByText(/Filter and sort ·/).click();
      await main.getByRole('combobox',{name:'Category'}).selectOption('dresses');
      await main.getByRole('combobox',{name:'Sort by'}).selectOption('price_asc');
    }else{
      await main.getByRole('button',{name:'Dresses & Gowns',exact:true}).click();
      await main.getByRole('button',{name:/Newest/}).click();
      await page.getByRole('menuitem',{name:/Price: Low to High/}).click();
    }
    await expect(dress).toBeVisible();
    await expect(jacket).toHaveCount(0);
    await expect(counts).toHaveCount(0);
    if(width<768){
      await main.getByRole('combobox',{name:'Category'}).selectOption('ALL');
      await main.getByText(/Filter and sort ·/).click();
    }else{
      await main.getByRole('button',{name:'Clear all',exact:true}).click();
      await expect(jacket).toBeVisible();
      await main.getByRole('button',{name:'Open search'}).click();
      await main.getByPlaceholder('Search store...').fill('Fixture Dress');
      await expect(jacket).toHaveCount(0);
      await expect(dress).toBeVisible();
      await expect(main.getByRole('option',{name:'Fixture Dress',exact:true})).toBeVisible();
      await main.getByRole('button',{name:'Clear search',exact:true}).click();
      await expect(jacket).toBeVisible();
      await main.getByPlaceholder('Search store...').fill('Fixture Dress');
      await expect(jacket).toHaveCount(0);
      await main.getByRole('button',{name:'Close search'}).click();
      await expect(main.getByRole('button',{name:'Open search'})).toBeVisible();
      await expect(main.getByPlaceholder('Search store...')).toHaveCount(0);
    }
    await expect(jacket).toBeVisible();
    await expect(counts).toHaveCount(0);
    await main.getByRole('button',{name:'View all',exact:true}).click();
    await expect(main.getByRole('heading',{name:'All Collections'})).toBeVisible();
    await expect(counts).toHaveCount(0);
    await main.getByRole('button',{name:'Back to products'}).click();
    await main.getByText('Fixture Collection',{exact:true}).click();
    await expect(main.getByRole('heading',{name:'Fixture Collection'})).toBeVisible();
    await expect(counts).toHaveCount(0);
    await expect(main.getByRole('button',{name:'Bag All'})).toBeVisible();
    await main.getByRole('button',{name:'Store',exact:true}).click();
    await expect(jacket).toBeVisible();
    await expect(counts).toHaveCount(0);
    await noHorizontalOverflow(page);
  });
}

test('owner Store retains aggregate counts and filtered singular count',async({page})=>{
  await page.setViewportSize({width:1440,height:850});
  await installOwnerMocks(page,false,false,true);
  await page.goto('/profile?tab=Store');
  await dismissConsent(page);
  const main=page.locator('main');
  await expect(main.getByText('2 items',{exact:true})).toHaveCount(2,{timeout:20000});
  await main.getByRole('button',{name:'Dresses & Gowns',exact:true}).click();
  await expect(main.getByText('1 item',{exact:true})).toBeVisible();
  await main.getByRole('button',{name:'Clear all',exact:true}).click();
  await expect(main.getByText('2 items',{exact:true})).toHaveCount(2);
  await main.getByText('Fixture Collection',{exact:true}).click();
  await expect(main.getByText('2 products',{exact:true})).toBeVisible();
});

for(const viewer of ['guest','shopper','owner'] as const){
  test(`canonical Store collection keeps count owner-only (${viewer})`,async({page})=>{
    await page.setViewportSize({width:1440,height:850});
    await installOwnerMocks(page,viewer!=='owner',false,true,viewer==='guest');
    await page.goto('/collections/collection-01');
    await dismissConsent(page);
    const main=page.locator('main');
    await expect(main.getByRole('heading',{name:'Fixture Collection'})).toBeVisible({timeout:20000});
    await expect(main.getByText('Fixture Dress',{exact:true})).toBeVisible();
    await expect(main.getByText('2 products',{exact:true})).toHaveCount(viewer==='owner'?1:0);
    await expect(main.getByRole('button',{name:'Bag All'})).toBeVisible();
  });
}

for(const theme of ['light','dark'] as const){
  test(`collection Bag All variant menu is pointer-reachable and keyboard-selectable in ${theme} theme`,async({page})=>{
    await page.setViewportSize({width:1280,height:720});
    await installOwnerMocks(page,true,false,true,false,theme);
    await page.goto('/collections/collection-01');
    await dismissConsent(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    const opener=page.getByRole('button',{name:'Bag All',exact:true});
    const writes:string[]=[];
    page.on('request',req=>{if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(bag|cart|orders|checkout|payments)(\/|$)/.test(new URL(req.url()).pathname))writes.push(req.method());});
    await opener.click();
    const dialog=page.getByRole('dialog',{name:'Bag All'});
    const add=dialog.getByRole('button',{name:'Bag It',exact:true});
    const size=dialog.getByRole('button',{name:'Size',exact:true});
    await expect(add).toBeDisabled();
    await expect(dialog.getByText('1 item selected')).toBeVisible();
    const price=dialog.getByText(/82,000/).first();
    const subtotal=dialog.getByText(/82,000/).last();
    await expect(subtotal).toHaveClass(/aru-price-current/);
    expect(await subtotal.evaluate(e=>Number(getComputedStyle(e).fontWeight))).toBeGreaterThanOrEqual(700);
    expect(await subtotal.evaluate(e=>getComputedStyle(e).color)).toBe(await price.evaluate(e=>getComputedStyle(e).color));
    await size.click();
    const medium=page.getByRole('option',{name:'M',exact:true});
    await expect(medium).toBeVisible();
    // A CSS-obstructed menu can be "visible" to DOM tooling but not hit-testable.
    // Assert the actual pointer target before using an ordinary, unforced click.
    await expect.poll(()=>medium.evaluate(e=>{
      const r=e.getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return hit===e || Boolean(hit&&e.contains(hit));
    })).toBe(true);
    await medium.click();
    await expect(size).toContainText('M');
    await expect(add).toBeEnabled();
    await size.press('ArrowDown');
    await expect(page.getByRole('option',{name:'M',exact:true})).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(size).toContainText('L');
    await expect(add).toBeEnabled();
    await size.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('listbox',{name:'Size'})).toHaveCount(0);
    await expect(size).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    expect(writes).toEqual([]);
    await noHorizontalOverflow(page);
  });
}

test('public Featured Collection brings inline details into view and restores the originating card on Back', async ({page})=>{
  await page.setViewportSize({width:1440,height:936});
  await page.emulateMedia({reducedMotion:'reduce'});
  await installOwnerMocks(page,true,false,true,true);
  await page.goto('/profile/'+brandId+'?tab=Store');
  await dismissConsent(page);
  const main=page.locator('main');
  const featured=main.getByRole('heading',{name:'Featured Collections',exact:true}).locator('..').locator('..').locator('..');
  const title=featured.getByText('Fixture Collection',{exact:true});
  await expect(title).toBeVisible({timeout:20000});
  await title.scrollIntoViewIfNeeded();
  const originRect=await title.boundingBox();
  expect(originRect).not.toBeNull();
  await title.click();
  const heading=main.getByRole('heading',{name:'Fixture Collection',exact:true});
  await expect(heading).toBeVisible();
  await expect.poll(async()=> (await heading.boundingBox())?.y ?? 10000).toBeLessThan(400);
  expect((await heading.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
  await main.getByRole('button',{name:'Store',exact:true}).click();
  await expect(title).toBeVisible();
  await expect.poll(async()=>Math.abs(((await title.boundingBox())?.y ?? 10000)-(originRect?.y ?? 0))).toBeLessThan(35);
});

for (const [width,height] of [[390,700],[960,500],[1440,936]] as const) {
  test(`own Store Featured Collection brings inline details into view and restores card at ${width}x${height}`,async({page})=>{
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installOwnerMocks(page,false,false,true);
    await page.goto('/profile?tab=Store');
    await dismissConsent(page);
    const main=page.locator('main');
    const featured=main.getByRole('heading',{name:'Featured Collections',exact:true}).locator('..').locator('..').locator('..');
    const title=featured.getByText('Fixture Collection',{exact:true});
    await expect(title).toBeVisible({timeout:20000});
    // Check real frame-to-frame geometry before interaction; never force a click
    // on a moving card. The owner header identity must remain fully readable.
    await expect.poll(()=>title.evaluate(el=>new Promise<number>(resolve=>{
      const points:number[]=[];
      const sample=()=>{points.push(el.getBoundingClientRect().y);if(points.length<24)requestAnimationFrame(sample);else resolve(Math.max(...points)-Math.min(...points));};
      requestAnimationFrame(sample);
    })),{timeout:15000}).toBeLessThanOrEqual(1);
    for(const text of ['Fixture Atelier','Lagos, Lagos, Nigeria']){
      const identity=main.getByText(text,{exact:true}).first();
      await expect(identity).toBeVisible();
      const geometry=await identity.evaluate(el=>{
        const wrapper=el.parentElement!;const bounds=wrapper.getBoundingClientRect();
        const range=document.createRange();range.selectNodeContents(el);
        const rects=Array.from(range.getClientRects());
        return {horizontal:rects.length>0&&rects.every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1),
          vertical:rects.length>0&&rects.every(r=>r.top>=bounds.top-2&&r.bottom<=bounds.bottom+2),
          contentWidth:wrapper.scrollWidth,wrapperWidth:wrapper.clientWidth};
      });
      expect(geometry.horizontal,`${text} horizontal ${JSON.stringify(geometry)}`).toBe(true);
      expect(geometry.vertical,`${text} vertical ${JSON.stringify(geometry)}`).toBe(true);
      expect(geometry.contentWidth).toBeLessThanOrEqual(geometry.wrapperWidth+1);
    }
    await title.scrollIntoViewIfNeeded();
    const origin=await title.boundingBox();
    const trigger=title.locator('xpath=ancestor::*[@role="button"][1]');
    await title.click();
    const target=main.locator('[aria-label="Collection details"]');
    const heading=target.getByRole('heading',{name:'Fixture Collection',exact:true});
    await expect(heading).toBeVisible();
    await expect(target).toBeFocused();
    await expect.poll(async()=> (await heading.boundingBox())?.y ?? 10000).toBeLessThan(Math.min(400,height*.75));
    expect((await heading.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
    await target.getByRole('button',{name:'Store',exact:true}).click();
    await expect(title).toBeVisible();
    await expect(trigger).toBeFocused();
    await expect.poll(async()=>Math.abs(((await title.boundingBox())?.y ?? 10000)-(origin?.y ?? 0))).toBeLessThan(35);
  });
}

async function expectNaturalImage(page: Page, title: string) {
  const frame = page.locator('[data-intrinsic-media-frame]').filter({has:page.getByRole('img',{name:title,exact:true})}).first();
  const image = frame.getByRole('img',{name:title,exact:true});
  await expect(image).toBeVisible({timeout:20000});
  await image.scrollIntoViewIfNeeded();
  await expect.poll(()=>image.evaluate((el: HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(()=>frame.evaluate(el=>{
    const image=el.querySelector('img')!;
    const a=el.getBoundingClientRect();
    const b=image.getBoundingClientRect();
    return Math.abs(a.height/a.width-image.naturalHeight/image.naturalWidth)+Math.abs(a.width-b.width)/a.width+Math.abs(a.height-b.height)/a.height;
  })).toBeLessThan(0.035);
  expect(await image.evaluate(el=>getComputedStyle(el).objectFit)).toBe('contain');
}

for (const width of [390,1440]) {
  test(`public Store products and featured collection use their natural image geometry ${width}`, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,true,false,true,true,'light',true);
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    await expectNaturalImage(page,'Owner Product');
    await expectNaturalImage(page,'Fixture Dress');
    await expectNaturalImage(page,'Square fixture garment');
    await expectNaturalImage(page,'Fixture Collection');
    await noHorizontalOverflow(page);
  });

  test(`owner Studio Store product tiles respect portrait, landscape and square images ${width}`, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,false,false,true,false,'dark',true);
    await page.goto('/studio/store');
    await dismissConsent(page);
    for(const title of ['Owner Product','Fixture Dress','Square fixture garment']) {
      await expectNaturalImage(page,title);
    }
    await noHorizontalOverflow(page);
  });
}

for(const theme of ['light','dark'] as const){
  for(const width of [320,360,760,1440]){
    for(const viewer of ['guest','shopper','owner'] as const){
      test(`design cards keep natural aspect and lower-right stacked labelled actions at ${width}px in ${theme} (${viewer})`,async({page},info)=>{
        await page.setViewportSize({width,height:900});
        await installOwnerMocks(page,viewer!=='owner',false,false,viewer==='guest',theme);
        await page.addInitScript(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async(data:ShareData)=>{sessionStorage.setItem('fixture-share',JSON.stringify(data));}}));
        const sizes=[[400,500],[627,627],[800,400],[300,600]];
        const designs=[[0,0,1],[1234,1250,4],[1,1,2],[987654,987654,12]].map(([threadsCount,commentsCount,itemCount],index)=>{
          const [w,h]=sizes[index];
          const color=['#fffefb','#171528','#af7595','#f5e3b8'][index];
          const img='data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${color}"/></svg>`);
          return {...design,id:`action-design-${index}`,title:`Ceremony Garment ${index+1}`,coverImage:img,
            medias:[{id:`media-${index}`,file:{url:img,...(index%2===0 ? {width:w,height:h} : {})}}],
            coverMediaId:`media-${index}`,threadsCount,commentsCount,itemCount,postsCount:itemCount,isThreaded:viewer==='shopper'&&index===1};
        });
        await page.route(/\/designs\/user\//,route=>route.request().method()==='GET'
          ?route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{items:new URL(route.request().url()).searchParams.has('onlyDeleted')?[]:designs,hasNextPage:false}})})
          :route.fallback());
        await page.route(/\/collections\/action-design-\d+\/reactions(?:\?|$)/,route=>route.request().method()==='GET'
          ?route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{users:[],totalThreads:0,totalDislikes:0}})})
          :route.fallback());
        await page.goto(viewer==='owner'?'/profile?tab=Content':`/profile/${brandId}?tab=Content`);
        const cards=page.locator('[data-compact-brand-design="true"]');
        await expect(cards).toHaveCount(4,{timeout:20000});
        await dismissConsent(page);
        await expect.poll(async()=>cards.evaluateAll(nodes=>nodes.every(card=>{
          const image=card.querySelector('[data-card-media] img') as HTMLImageElement;
          const media=card.querySelector('[data-card-media]') as HTMLElement;
          return !!image?.complete && image.naturalWidth>0 && Math.abs(media.clientWidth/media.clientHeight-image.naturalWidth/image.naturalHeight)<.025;
        })),{timeout:15000}).toBe(true);
        const issues=await cards.evaluateAll(nodes=>nodes.flatMap(card=>{
          const found:string[]=[];
          const media=card.querySelector('[data-card-media]')!.getBoundingClientRect();
          const box=card.getBoundingClientRect();
          const group=card.querySelector('[aria-label="Design interactions"]')!;
          const rail=card.querySelector('[data-card-photo-actions]')!;
          const railBox=rail.getBoundingClientRect();
          const stack=[...rail.querySelectorAll('button')];
          const buttons=[...stack,...group.querySelectorAll('button')];
          if(stack.length!==3)found.push('rail control count');
          const stackBoxes=stack.map(button=>button.getBoundingClientRect());
          if(stackBoxes.some((r,i)=>i>0&&r.top<stackBoxes[i-1].bottom-.75))found.push('not vertically stacked');
          if(rail.classList.contains('card-photo-actions--overlay')){
            if(railBox.right>media.right+.5||railBox.right<media.right-10||railBox.bottom>media.bottom+.5||railBox.bottom<media.bottom-10||railBox.top<media.top-.5)found.push('rail not lower-right');
            if(railBox.width>media.width*.7)found.push('rail too wide');
          }else if(railBox.top<media.bottom-1||railBox.right<media.right-12)found.push('short rail not lower-right below media');
          const manage=card.querySelector('[aria-label^="Manage "]');
          if(manage&&rail.contains(manage))found.push('management in rail');
          const scale=box.width/(card as HTMLElement).offsetWidth;
          if(getComputedStyle(rail).backgroundColor!=='rgba(0, 0, 0, 0)')found.push('photo rail background');
          const glyph=rail.querySelector('.thread-activity-indicator');
          const count=rail.querySelector('.thread-count-btn');
          if(!glyph||!count)found.push('missing distinct Thread controls');
          else {
            const text=document.createRange();text.selectNodeContents(count);
            const visibleGap=(text.getBoundingClientRect().top-glyph.getBoundingClientRect().bottom)/scale;
            if(visibleGap<-.75||visibleGap>6)found.push(`Thread glyph/count gap ${visibleGap}`);
            if(rail.classList.contains('card-photo-actions--overlay')&&getComputedStyle(count).textShadow==='none')found.push('missing photo text contrast');
          }
          if(buttons.length!==5)found.push(`buttons ${buttons.length}`);
          const footerButtons=[...group.querySelectorAll('button')];
          footerButtons.forEach(button=>{
            const style=getComputedStyle(button);
            if(style.borderTopWidth!=='1px'||style.backgroundColor!=='rgba(0, 0, 0, 0)')found.push('footer action lacks compact outline');
            if(!button.querySelector('svg'))found.push('footer action missing glyph');
          });
          if(footerButtons.length===2){
            const first=footerButtons[0].getBoundingClientRect(),second=footerButtons[1].getBoundingClientRect();
            const gap=(second.left-first.right)/scale;
            if(gap<0||gap>6)found.push(`footer action spacing ${gap}`);
          }
          buttons.forEach(button=>{
            const r=button.getBoundingClientRect();
            if(r.width/scale<35.9||r.height/scale<35.9)found.push(`target ${button.ariaLabel} ${r.width}x${r.height}`);
            if(group.contains(button)&&r.top<media.bottom-1)found.push(`metadata action over photo ${button.ariaLabel}`);
            if(r.left<box.left-0.5||r.right>box.right+0.5)found.push(`outside ${button.ariaLabel}`);
          });
          const labels=[...card.querySelectorAll('.card-actions__label,.card-actions__meta,.thread-count-btn')].map(node=>{
            const range=document.createRange();range.selectNodeContents(node);
            return {text:node.textContent,size:parseFloat(getComputedStyle(node).fontSize),lines:new Set([...range.getClientRects()].map(r=>Math.round(r.top))).size,rect:range.getBoundingClientRect()};
          });
          labels.forEach((label,i)=>{
            if(label.size<9)found.push(`small ${label.text} ${label.size}`);
            if(label.lines>(/Comments?$|threads?$/i.test(label.text??'') ? 2 : 1))found.push(`wrapped ${label.text}`);
            if(label.rect.left<box.left||label.rect.right>box.right)found.push(`clipped ${label.text}`);
            labels.slice(i+1).forEach(other=>{
              if(label.rect.left<other.rect.right&&other.rect.left<label.rect.right&&label.rect.top<other.rect.bottom&&other.rect.top<label.rect.bottom)found.push(`overlap ${label.text}/${other.text}`);
            });
          });
          return found;
        }));
        expect(issues).toEqual([]);
        await noHorizontalOverflow(page);
        await cards.first().scrollIntoViewIfNeeded();
        await page.screenshot({path:info.outputPath(`card-actions-${viewer}-${width}-${theme}.png`),fullPage:true,animations:'disabled'});
        const url=page.url();
        const exactCard=cards.filter({has:page.getByRole('heading',{name:'Ceremony Garment 1',exact:true})});
        await exactCard.getByRole('button',{name:'Share',exact:true}).click();
        const shared=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-share')||'null'));
        expect(shared.title).toBe('Ceremony Garment 1');
        expect(new URL(shared.url).pathname).toBe('/designs/action-design-0');
        expect(page.url()).toBe(url);
        const clip=exactCard.getByRole('button',{name:viewer==='owner'?'Clip unavailable on your own design':'Clip design'});
        if(viewer==='owner') await expect(clip).toBeDisabled();
        else if(viewer==='guest'){
          let savedWrites=0;
          page.on('request',req=>{if(/\/saved(?:\?|$)/.test(req.url()) && ['POST','DELETE'].includes(req.method()))savedWrites++});
          await clip.click({timeout:10000});
          await expect(page.getByText('Please sign in to clip this design.',{exact:true})).toBeVisible();
          expect(savedWrites).toBe(0);
        }else await clip.click({timeout:10000});
        const count=exactCard.getByRole('button',{name:'View 0 threads',exact:true});
        await count.click({timeout:10000});
        const threads=page.getByRole('dialog',{name:'Threads',exact:true});
        await expect(threads).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(threads).toHaveCount(0);
        await expect(count).toBeFocused();
        expect(page.url()).toBe(url);
      });
    }
  }
}


for(const theme of ['light','dark'] as const){
  for(const width of [360, 768, 1024, 1363, 1440]){
    test(`Clips media geometry and price follow brand Content cards at ${width}px (${theme})`,async({page})=>{
      await page.setViewportSize({width,height:850});
      await installOwnerMocks(page,true,false,false,false,theme);
      const sizes=[[400,520],[627,627],[800,400],[300,600]];
      const saved=Array.from({length:4},(_,index)=>{
        const [w,h]=sizes[index];
        const img=index===0 ? cover : 'data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#af7595"/></svg>`);
        return {id:`saved-${index}`,targetId:index===0?design.id:`design-${index}`,targetType:'DESIGN',title:index===0?'A deliberately exceptionally long full garment title with details visible in narrow cards':`Fixture Clip ${index}`,
        thumbnail:img,...(index%2===0?{thumbnailWidth:w,thumbnailHeight:h}:{}),
        ...(index===0?{price:1234567.89,minPrice:1234567.89,maxPrice:9876543.21}:{price:75000}),
        brand:{id:brandId,isBrand:true,brandFullName:'Fixture Atelier',username:'fixtureatelier'},createdAt:'2026-11-01T00:00:00Z'};
      });
      await page.route(/\/saved\/me(?:\?|$)/,route=>route.request().method()==='GET'
        ?route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:saved})})
        :route.fallback());
      await page.goto(`/profile/${brandId}?tab=Content`);
      await dismissConsent(page);
      const brandCard=page.locator('[data-public-content-card]').first();
      const brandMedia=brandCard.locator('[data-card-media]');
      await expect(brandMedia).toBeVisible({timeout:20000});
      await expect.poll(()=>brandMedia.evaluate(el=>{const img=el.querySelector('img');return !!img?.complete && img.naturalWidth>0 && Math.abs(el.clientWidth/el.clientHeight-img.naturalWidth/img.naturalHeight)<.025;})).toBe(true);
      const brandGeometry=await brandMedia.evaluate(el=>({width:el.clientWidth,ratio:el.clientWidth/el.clientHeight}));
      const brandPrice=(await brandCard.locator('[aria-label="Price band"]').innerText()).trim();
      expect(brandPrice).toContain('9,876,543');
      await page.goto('/profile?tab=clips');
      const grid=page.locator('[data-clips-grid]');
      await expect(grid.getByText(saved[0].title,{exact:true})).toBeVisible({timeout:20000});
      await expect(grid.getByRole('button',{name:/^Unclip/})).toHaveCount(4);
      await expect(grid.getByText(brandPrice,{exact:true})).toHaveCount(1);
      const media=grid.locator('[data-content-tile-media]');
      await expect(media).toHaveCount(4);
      await expect.poll(()=>media.evaluateAll(nodes=>nodes.every(el=>{
        const img=el.querySelector('img');
        return !!img?.complete && img.naturalWidth>0 && getComputedStyle(img).objectFit==='contain' && Math.abs(el.clientWidth/el.clientHeight-img.naturalWidth/img.naturalHeight)<.025;
      })),{timeout:15000}).toBe(true);
      const expectedTrack=Math.min(brandGeometry.width,await grid.evaluate(el=>el.clientWidth));
      const geometry=await media.evaluateAll(nodes=>nodes.map(el=>({width:el.clientWidth,ratio:el.clientWidth/el.clientHeight})));
      for(const item of geometry)expect(Math.abs(item.width-expectedTrack)).toBeLessThanOrEqual(2);
      // First saved design occupies the first masonry column.
      expect(Math.abs(geometry[0].ratio-brandGeometry.ratio)).toBeLessThan(.025);
      const columnGeometry=await grid.locator('.clips-masonry-column').evaluateAll(nodes=>nodes.map(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right})));
      const gridBounds=(await grid.boundingBox())!;
      for(const col of columnGeometry)expect(col.right).toBeLessThanOrEqual(gridBounds.x+gridBounds.width+2);
      expect(columnGeometry.length).toBe(Math.floor((gridBounds.width+(width>=640?24:12))/(expectedTrack+(width>=640?24:12))+.01));
      await noHorizontalOverflow(page);
    });
  }
}
for(const [width,visitor] of [[320,false],[360,true],[390,false],[430,true],[1440,true]] as const){
 test(`Store inline search has stable accessible suggestions at ${width}px (${visitor?'visitor':'owner'})`,async({page})=>{
  await page.setViewportSize({width,height:850});await installOwnerMocks(page,visitor,false,true,visitor,width===430?'dark':'light',false,true,visitor);
  await page.goto(visitor?'/brand/fixtureatelier?tab=Store':'/profile?tab=Store');await dismissConsent(page);
  const main=page.locator('main');await expect(main.getByText('Owner Product',{exact:true})).toBeVisible({timeout:20000});
  if(width<768)await main.getByText(/Filter and sort ·/).click();else await main.getByRole('button',{name:'Open search'}).click();
  const input=main.getByRole('combobox',{name:width<768?'Search this store':'Search',exact:true});
  await expect(input).toBeVisible();const anchor=width<768?main.getByRole('combobox',{name:'Category'}):main.getByRole('button',{name:'All Items',exact:true});
  const before=await anchor.boundingBox();
  await input.fill('Ow');await page.waitForTimeout(300);await input.fill('Owner');
  const option=main.getByRole('option',{name:'Owner Product',exact:true});await expect(option).toBeVisible();
  await expect(main.getByRole('option',{name:'Owner foreign product',exact:true})).toHaveCount(0);
  await page.waitForTimeout(550);await expect(main.getByRole('option',{name:'Owner stale response',exact:true})).toHaveCount(0);await expect(option).toBeVisible();
  const after=await anchor.boundingBox();for(const k of ['x','y','width','height'] as const)expect(Math.abs(before![k]-after![k])).toBeLessThanOrEqual(2);
  expect(await option.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  const dropdown=main.getByTestId('catalog-store-suggestions');
  const overlay=await dropdown.evaluate((el,anchorRect)=>{
    const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
    const ctx=canvas.getContext('2d')!;ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
    const popup=el.getBoundingClientRect();
    const left=Math.max(popup.left,anchorRect?.x??popup.left,0);
    const right=Math.min(popup.right,(anchorRect?.x??popup.left)+(anchorRect?.width??popup.width),innerWidth);
    const top=Math.max(popup.top,anchorRect?.y??popup.top,0);
    const bottom=Math.min(popup.bottom,(anchorRect?.y??popup.top)+(anchorRect?.height??popup.height),innerHeight);
    const x=right>left?(left+right)/2:Math.max(1,Math.min(innerWidth-1,popup.left+popup.width/2));
    const y=bottom>top?(top+bottom)/2:Math.max(1,Math.min(innerHeight-1,popup.top+Math.min(12,popup.height/2)));
    const docks=Array.from(document.querySelectorAll<HTMLElement>('nav[aria-label="Primary navigation"]')).map(nav=>nav.getBoundingClientRect()).filter(rect=>rect.height>0&&rect.top>innerHeight*.5&&rect.bottom>innerHeight-40&&rect.right>popup.left&&rect.left<popup.right);
    const safeBottom=Math.min(innerHeight,...docks.map(rect=>rect.top));
    return {alpha:ctx.getImageData(0,0,1,1).data[3],topmost:el.contains(document.elementFromPoint(x,y)),clearOfDock:popup.bottom<=safeBottom+1};
  },after);
  expect(overlay).toEqual({alpha:255,topmost:true,clearOfDock:true});
  const scrollBefore=await page.evaluate(()=>window.scrollY);
  for(let i=0;i<8;i++)await input.press('ArrowDown');
  await expect(main.getByRole('option',{name:/Owner garment 7/})).toHaveAttribute('aria-selected','true');
  expect(await dropdown.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
  expect(Math.abs(await page.evaluate(()=>window.scrollY)-scrollBefore)).toBeLessThanOrEqual(2);
  const afterScroll=await anchor.boundingBox();for(const k of ['x','y','width','height'] as const)expect(Math.abs(after![k]-afterScroll![k])).toBeLessThanOrEqual(2);
  await input.fill('missing');await expect(main.getByText('No matching products in loaded results.')).toBeVisible();
  await input.fill('Owner');await expect(option).toBeVisible();await input.press('ArrowDown');await expect(option).toHaveAttribute('aria-selected','true');
  if(visitor){
    // The Store projection deliberately uses image objects and a resolved
    // canonical brand distinct from its owner. The actual public detail DTO
    // is a different contract: Prisma String[] images + typed media.
    const detailBrandId='44444444-4444-4444-8444-444444444444';
    const detailReads:string[]=[];
    await page.route(new RegExp('/products/'+product.id+'(?:\\?|$)'),route=>{
      const request=route.request(),method=request.method();
      const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':request.headers()['access-control-request-headers']??'authorization,content-type'};
      if(method==='OPTIONS')return route.fulfill({status:204,headers});
      if(method!=='GET')throw new Error('Unexpected mutation of synthetic public detail');
      detailReads.push(new URL(request.url()).pathname);
      return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,data:{
        ...product,title:product.name,description:'Synthetic published Store search detail',status:'ACTIVE',currency:'NGN',
        brandId:detailBrandId,brand:{...product.brand,id:detailBrandId,isVerified:true},
        images:[cover],media:[{id:'detail-image',url:cover,type:'image',isPrimary:true}],
        variants:[{size:'M',color:'Black',stock:product.totalStock,price:product.price}],standardCheckoutEnabled:true,
      }})});
    });
    const card=main.locator('[data-card-branch="product"][data-product-id="'+product.id+'"] [data-product-opener]');
    await expect(card).toBeVisible();
    const originalCard=await card.elementHandle(),originalInput=await input.elementHandle();
    expect(originalCard&&originalInput).toBeTruthy();
    const storeUrl=page.url(),layerUrl=new URL(storeUrl);layerUrl.searchParams.set('productLayer',product.id);
    const originalScroll=await page.evaluate(()=>window.scrollY),originalIndex=await page.evaluate(()=>history.state.idx);
    await input.press('Enter');
    const layer=page.getByRole('dialog',{name:'Product details: Owner Product'});
    await expect(layer).toBeVisible();
    await expect(layer.getByRole('heading',{name:'Owner Product',exact:true,level:1})).toBeVisible();
    await expect(layer.getByRole('img',{name:'Owner Product',exact:true}).first()).toBeVisible();
    await expect(layer.getByRole('link',{name:'Fixture Atelier',exact:true})).toHaveAttribute('href','/profile/'+detailBrandId);
    expect(detailReads.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(layerUrl.toString());
    expect(await page.evaluate(()=>history.state.idx)).toBe(originalIndex+1);
    await expect(page.locator('#root')).toHaveAttribute('aria-hidden','true');
    await noHorizontalOverflow(page);
    await layer.getByRole('button',{name:'Previous product or listing'}).click();
    await expect(layer).not.toBeVisible();await expect(page).toHaveURL(storeUrl);
    expect(await page.evaluate(()=>history.state.idx)).toBe(originalIndex);
    await expect(main.getByRole('heading',{name:'Owner Product',exact:true,level:3})).toBeVisible();
    await expect(card).toBeFocused();await expect(input).toHaveValue('Owner');
    expect(await card.evaluate((node,original)=>node===original,originalCard!)).toBe(true);
    expect(await input.evaluate((node,original)=>node===original,originalInput!)).toBe(true);
    await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-originalScroll)).toBeLessThanOrEqual(2);
  }else{
    await input.press('Enter');
    await expect(main.getByRole('heading',{name:'Owner Product',exact:true,level:1})).toBeVisible();
    await main.getByRole('button',{name:/Back to/}).click();await expect(main.getByRole('heading',{name:'Owner Product',exact:true,level:3})).toBeVisible();
  }
  await noHorizontalOverflow(page);
 });
}

test('desktop Store search transfers focus on explicit open and close without stealing outside focus', async ({page}) => {
  await page.setViewportSize({width:1440,height:850});
  await installOwnerMocks(page,true,false,true,true, 'light', false, true, true);
  await page.goto('/brand/fixtureatelier?tab=Store');
  await dismissConsent(page);
  const main=page.locator('main');
  await expect(main.getByText('Owner Product',{exact:true})).toBeVisible({timeout:20000});
  const opener=main.getByRole('button',{name:'Open search',exact:true});
  await opener.focus();
  await opener.press('Enter');
  const input=main.getByRole('combobox',{name:'Search',exact:true});
  await expect(input).toBeFocused();
  await input.fill('Owner');
  await expect(main.getByRole('option',{name:'Owner Product',exact:true})).toBeVisible();
  await input.press('Escape');
  await expect(input).toBeFocused();
  const close=main.getByRole('button',{name:'Close search',exact:true});
  await close.focus();
  await close.press('Enter');
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(input).toBeFocused();
  const outside=main.getByRole('button',{name:'All Items',exact:true});
  await outside.click();
  await expect(opener).toBeVisible();
  await expect(outside).toBeFocused();
});

for(const [state,width,theme] of [['OPEN',390,'light'],['CLOSED',1440,'dark']] as const) {
  test(`public Store tab shows only canonical ${state} glyph without text or pill at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,true,false,false,true,theme);
    await page.route(new RegExp('/brands/'+brandId+'(?:\\?|$)'),route=>route.request().method()==='GET'
      ?route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{...brand,storeStatus:state,isStoreOpen:state==='OPEN'}})})
      :route.fallback());
    await page.goto('/profile/'+brandId+'?tab=Store');await dismissConsent(page);
    const label=state==='OPEN'?'Open':'Closed';
    const tab=page.getByRole('tab',{name:`Store (${label})`,exact:true});
    const badge=tab.locator(`[data-store-status="${state}"]`);
    const glyph=badge.locator(`svg[data-aru-icon="store-${label.toLowerCase()}"]`);
    await expect(glyph).toBeVisible({timeout:20000});
    await expect(badge.getByText(label,{exact:true})).toHaveCount(0);
    expect((await glyph.boundingBox())!.width).toBeGreaterThanOrEqual(22);
    expect(await badge.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await noHorizontalOverflow(page);
  });
}

for(const [width,theme] of [[390,'light'],[1440,'dark']] as const) {
  test(`unavailable public product has the transparent red stamp across the gray disabled Bag It button at ${width}px ${theme}`, async ({page},info)=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,true,false,true,false,theme);
    const closed={...product,id:'closed-product',name:'Unavailable fixture garment',brand:{...product.brand,acceptsOrders:false}};
    await page.route(new RegExp('/brands/'+brandId+'/products(?:\\?|$)'),route=>route.request().method()==='GET'
      ?route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{catalogScope:{brandId,ownerId:brandId},items:[closed,product],total:2,hasNextPage:false,nextCursor:null}})})
      :route.fallback());
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const card=page.locator('[data-card-branch="product"]').filter({has:page.getByRole('heading',{name:closed.name,exact:true})});
    const stamp=card.getByText('Orders off',{exact:true});
    const bag=card.getByRole('button',{name:'Bag It'});
    await expect(stamp).toBeVisible({timeout:20000});
    await expect(bag).toBeDisabled();
    await expect(bag).not.toHaveClass(/wiez-bag-heartbeat/);
    const geometry=await card.evaluate(el=>{
      const wrapper=el.querySelector('[data-orders-off-stamp]')!;
      const stamp=wrapper.firstElementChild!;
      const button=el.querySelector('button[aria-label="Bag It"]')!;
      const a=stamp.getBoundingClientRect(),b=button.getBoundingClientRect();
      const overlap=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      return {overlap:overlap/(a.width*a.height),centerFraction:((a.top+a.bottom)/2-b.top)/b.height,pointer:getComputedStyle(wrapper).pointerEvents,rotation:getComputedStyle(stamp).transform};
    });
    expect(geometry.overlap).toBeGreaterThan(.9);
    expect(geometry.centerFraction).toBeGreaterThan(0);
    expect(geometry.centerFraction).toBeLessThan(.45);
    expect(geometry.pointer).toBe('none');
    expect(geometry.rotation).not.toBe('none');
    const open=page.locator('[data-card-branch="product"]').filter({has:page.getByRole('heading',{name:product.name,exact:true})});
    await expect(open.getByText('Orders off',{exact:true})).toHaveCount(0);
    const enabled= open.getByRole('button',{name:'Bag It'});
    await expect(enabled).toBeEnabled();
    // Real CSS paint: the disabled Orders Off action is neutral gray, clearly distinct from the eligible purple.
    const paint=async(button:typeof bag)=>button.evaluate(el=>{
      const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
      const ctx=canvas.getContext('2d')!;ctx.fillStyle=getComputedStyle(el).backgroundColor;
      ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);
    });
    const livePaint=await paint(enabled),mutedPaint=await paint(bag);
    expect(livePaint[2]).toBeGreaterThan(livePaint[0]);
    expect(livePaint[0]).toBeGreaterThan(livePaint[1]);
    expect(livePaint[3]).toBe(255);
    expect(mutedPaint[3]).toBe(255);
    expect(Math.max(...mutedPaint.slice(0,3))-Math.min(...mutedPaint.slice(0,3))).toBeLessThanOrEqual(12);
    expect(Math.abs(mutedPaint[2]-livePaint[2])+Math.abs(mutedPaint[1]-livePaint[1])).toBeGreaterThan(60);
    const glyph=bag.locator('svg[data-aru-icon="bag"]');
    const label=bag.getByText('Bag It',{exact:true});
    await expect(glyph).toBeVisible();
    await expect(glyph).toHaveAttribute('data-aru-active','false');
    await expect(label).toBeVisible();
    // The stamp is a transparent outline and lettering, never an opaque layer masking the original action.
    expect(await stamp.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    const buttonBounds=await bag.boundingBox();
    const stampBounds=await stamp.boundingBox();
    for(const item of [glyph,label]){
      const bounds=await item.boundingBox();
      expect(bounds!.width).toBeGreaterThan(12);
      expect(bounds!.height).toBeGreaterThan(8);
      expect(bounds!.x).toBeGreaterThanOrEqual(buttonBounds!.x);
      expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(buttonBounds!.x+buttonBounds!.width+1);
      expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(buttonBounds!.y+buttonBounds!.height+1);
      // The stamp is still layered on the button, but neither underlying glyph
      // nor label is painted through the red lettering.
      expect(stampBounds!.y+stampBounds!.height).toBeLessThanOrEqual(bounds!.y+1);
      expect(await item.evaluate(el=>Number(getComputedStyle(el).opacity))).toBeGreaterThan(.9);
    }
    await card.screenshot({path:info.outputPath(`orders-off-muted-purple-${width}-${theme}.png`),animations:'disabled'});
    await noHorizontalOverflow(page);
  });
}

test('direct public collection uses exact resolved browser title, and missing private collection stays generic noindex',async({page})=>{
  await page.setViewportSize({width:390,height:850});await installOwnerMocks(page,true,false,true,true);
  const requests:string[]=[];
  await page.route(/\/public\/seo\/resolve(?:\?|$)/,async route=>{
    if(route.request().method()==='OPTIONS')return route.fallback();
    const exact=new URL(route.request().url()).searchParams.get('path')??'';
    requests.push(exact);
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true'};
    if(exact==='/collections/collection-01'){
      const title='Fixture Collection | ARU';
      return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({data:{title,description:'Public fixture',robots:'noindex,nofollow',canonicalUrl:'https://weaz.me'+exact,httpStatus:200,og:{title,description:'Public fixture',type:'website',url:'https://weaz.me'+exact},twitter:{title,description:'Public fixture',card:'summary'}}})});
    }
    return route.fulfill({status:404,headers,contentType:'application/json',body:JSON.stringify({message:'Not found'})});
  });
  await page.goto('/collections/collection-01');await dismissConsent(page);
  await expect(page).toHaveTitle('Fixture Collection | ARU',{timeout:20000});
  expect(requests).toContain('/collections/collection-01');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,nofollow');
  await page.goto('/collections/private-collection');
  await expect(page).toHaveTitle('Not Found | ARU',{timeout:20000});
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,nofollow');
  expect(requests).toContain('/collections/private-collection');
});

test('private route titles use fixed generic labels and never resolve private metadata',async({page})=>{
  await page.setViewportSize({width:390,height:850});await installOwnerMocks(page,true,false,false,false);
  const leaked:string[]=[];
  page.on('request',req=>{
    const url=new URL(req.url());
    if(url.pathname.endsWith('/public/seo/resolve')){
      const path=url.searchParams.get('path')??'';
      if(/^\/(profile(?:\?|$)|settings(?:\?|$)|messages(?:\?|$)|notifications(?:\?|$)|bag(?:\?|$))/.test(path))leaked.push(path);
    }
  });
  for(const [path,title] of [
    ['/profile','Profile | ARU'],
    ['/profile?tab=orders&kind=standard&name=private','Orders | ARU'],
    ['/profile?tab=orders&kind=custom&reference=secret','Orders | ARU'],
    ['/settings?tab=account-security&email=private','Account Security | ARU'],
    ['/messages','Messages | ARU'],['/notifications','Notifications | ARU'],['/bag','Bag | ARU'],
  ]){
    await page.goto(path);await dismissConsent(page);
    await expect(page).toHaveTitle(title,{timeout:20000});
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex,nofollow');
  }
  expect(leaked).toEqual([]);
});

// Owner rule, 26 December: every brand's name sits at the bottom of its banner,
// inside it, at every width and in both themes, whatever the name's length.
const headerCases = [
  { label: 'usual name', name: 'Fixture Atelier', banner: true },
  { label: 'short name', name: 'Bo', banner: true },
  { label: 'long name', name: 'The Exceptionally Long Heritage Couture Atelier of Lagos', banner: true },
  { label: 'no cover photo', name: 'Fixture Atelier', banner: false },
] as const;
for (const theme of ['light', 'dark'] as const) for (const item of headerCases) for (const width of [360, 500, 760, 1440]) {
  test(`visitor brand header seats the ${item.label} on the banner bottom with whole hashtags at ${width}px ${theme}`, async ({page}) => {
    await page.setViewportSize({width, height: 850});
    await installOwnerMocks(page, true, false, false, false, theme);
    const variant = {...brand, brandFullName: item.name, brandName: item.name, bannerImage: item.banner ? brand.bannerImage : null};
    await page.route(new RegExp('/brands/'+brandId+'(?:\\?|$)'), route => route.request().method() === 'GET'
      ? route.fulfill({status: 200, headers: {'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true'}, contentType: 'application/json', body: JSON.stringify({statusCode: 200, message: 'OK', data: variant})})
      : route.fallback());
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const name = page.getByRole('heading', {level: 1}).filter({hasText: item.name}).first();
    await expect(name).toBeVisible({timeout: 20000});
    const banner = page.locator('[data-profile-banner]').first();
    await expect(banner).toBeVisible();
    const text = name.getByText(item.name, {exact: true}).first();
    const [textBox, bannerBox] = await Promise.all([text.boundingBox(), banner.boundingBox()]);
    expect(textBox && bannerBox).toBeTruthy();
    const bannerBottom = bannerBox!.y + bannerBox!.height;
    // Seated at the bottom: inside the banner and within a few pixels of its edge.
    expect(textBox!.y).toBeGreaterThanOrEqual(bannerBox!.y);
    expect(textBox!.y + textBox!.height).toBeLessThanOrEqual(bannerBottom + 1);
    expect(bannerBottom - (textBox!.y + textBox!.height)).toBeLessThanOrEqual(12);
    if (item.banner) await expect(page.locator('[data-profile-banner-shade]')).toHaveCount(1);
    for (const tag of user.brandTags) {
      const chip = page.getByText('#' + tag, {exact: true}).first();
      await expect(chip).toBeVisible();
      expect(await chip.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const box = await chip.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    await noHorizontalOverflow(page);
  });
}

for (const width of [320, 390, 520, 711, 760, 853, 1024, 1280, 1440, 1920]) {
  test(`Studio owner price and Bag It always share one row at ${width}px`, async ({page}, info) => {
    await page.setViewportSize({width,height:950});
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installOwnerMocks(page,false,false,true,false,'light',false,false,false,'active');
    await page.goto('/studio/store');
    await dismissConsent(page);
    const footers=page.locator('[data-product-tile-footer]');
    await expect(footers).toHaveCount(3,{timeout:30000});
    const draftReminder=page.getByRole('heading',{name:'Continue your draft?',exact:true});
    await expect(draftReminder).toBeVisible();
    await page.getByRole('button',{name:'Later',exact:true}).click();
    await expect(draftReminder).toHaveCount(0);
    if(width===1280){
      // Reproduce the reported tiled-browser card width on the real Studio grid.
      for(let attempt=0;attempt<4;attempt++){
        const cardWidth=await footers.first().evaluate(el=>el.closest('article')!.getBoundingClientRect().width);
        if(Math.abs(cardWidth-228)<=4) break;
        const current=page.viewportSize()!;
        await page.setViewportSize({...current,width:Math.min(1600,Math.max(1024,Math.round(current.width+(228-cardWidth)*4)))});
      }
      const cardWidth=await footers.first().evaluate(el=>el.closest('article')!.getBoundingClientRect().width);
      expect(Math.abs(cardWidth-228)).toBeLessThanOrEqual(5);
    }
    const geometry=await footers.evaluateAll(elements=>elements.map(footer=>{
      const price=footer.querySelector('[data-product-tile-footer-price]')!;
      const action=footer.querySelector('[data-product-tile-footer-actions]')!;
      const button=action.querySelector('button')!;
      const f=footer.getBoundingClientRect(), p=price.getBoundingClientRect(), a=action.getBoundingClientRect(), b=button.getBoundingClientRect();
      const body=footer.closest('[data-studio-product-body]')!, title=body.querySelector('h3')!, meta=body.querySelector('[data-studio-product-meta]')!, edit=body.querySelector('[data-studio-product-edit]')!;
      const status=meta.querySelector('div > span:last-child')!, stock=meta.querySelector(':scope > span')!, label=button.querySelector('[data-bag-it-label]')!, icon=button.querySelector('svg')!;
      const rects=(el:Element)=>{const range=document.createRange();range.selectNodeContents(el);return [...range.getClientRects()]};
      const labelVisible=getComputedStyle(label).display!=='none';
      const e=edit.getBoundingClientRect(),m=meta.getBoundingClientRect(),priceLabel=price.querySelector('.aru-price-current')!;
      return {width:f.width, compactThreshold:11*parseFloat(getComputedStyle(document.documentElement).fontSize), sameRow:Math.abs((a.top+a.bottom)-(p.top+p.bottom))<2&&p.right<=b.left+1, inside:b.right<=f.right+1&&b.left>=f.left-1&&p.right<=f.right+1,
        maxOverflow:Math.max(price.scrollWidth-price.clientWidth,action.scrollWidth-action.clientWidth,button.scrollWidth-button.clientWidth,meta.scrollWidth-meta.clientWidth), text:price.textContent,
        titleGap:m.top-title.getBoundingClientRect().bottom, metaGap:f.top-m.bottom, labelVisible, labelLines:rects(label).length, statusLines:rects(status).length,
        iconWidth:icon.getBoundingClientRect().width, buttonHeight:b.height, buttonWidth:b.width, priceWidth:p.width, priceFont:Number.parseFloat(getComputedStyle(priceLabel).fontSize),
        priceLines:new Set(rects(priceLabel).filter(r=>r.width>0).map(r=>Math.round(r.top))).size,
        editAbove:e.bottom<=f.top+1&&e.left>=m.right-1&&e.top<m.bottom, stockVisible:rects(stock).every(r=>r.left>=m.left-1&&r.right<=m.right+1),metaText:meta.textContent};
    }));
    console.log('Studio owner price/action geometry',width,JSON.stringify(geometry));
    expect(geometry.every(card=>Math.abs(card.width-geometry[0].width)<2)).toBe(true);
    expect(geometry.every(card=>card.sameRow&&card.inside&&card.maxOverflow<=1)).toBe(true);
    expect(geometry.every(card=>card.labelVisible===(card.width>card.compactThreshold)&&card.labelLines===(card.labelVisible?1:0)&&card.statusLines===1&&card.buttonHeight>=35&&card.buttonWidth>=35&&card.iconWidth>=12&&card.priceFont>=14)).toBe(true);
    expect(geometry.every(card=>card.priceWidth>card.buttonWidth&&card.editAbove&&card.stockVisible)).toBe(true);
    expect(geometry.every(card=>card.titleGap>=-1&&card.titleGap<=12&&card.metaGap>=-1&&card.metaGap<=12)).toBe(true);
    expect(geometry.some(card=>card.metaText?.includes('123456 in stock'))).toBe(true);
    expect(geometry.some(card=>card.metaText?.includes('2 in stock'))).toBe(true);
    expect(geometry.some(card=>card.metaText?.includes('Draft')&&card.metaText?.includes('Out of stock'))).toBe(true);
    expect(geometry.some(card=>card.text?.includes('95,000')&&card.priceLines===1)).toBe(true);
    expect(geometry.some(card=>card.text?.includes('987,654,321.25'))).toBe(true);
    expect(geometry.some(card=>card.text?.includes('123,456,789.25')&&card.text?.includes('87,654,321.25'))).toBe(true);
    const firstCard=footers.first().locator('xpath=ancestor::article[1]');
    const edit=firstCard.getByRole('button',{name:'Edit product',exact:true});
    const bag=firstCard.getByRole('button',{name:'Bag It',exact:true});
    await edit.focus();await expect(edit).toBeFocused();
    await page.keyboard.press('Tab');await expect(bag).toBeFocused();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath('studio-product-footer.png'),fullPage:true});
    await firstCard.locator('xpath=..').screenshot({path:info.outputPath('studio-product-grid.png')});
  });
}

test('Studio compact disabled Bag It controls keep the same footer geometry',async({page})=>{
  await page.setViewportSize({width:390,height:900});
  await installOwnerMocks(page,false,false,true,false,'dark',false,false,false,'disabled');
  await page.goto('/studio/store');
  await dismissConsent(page);
  const footers=page.locator('[data-product-tile-footer]');
  await expect(footers).toHaveCount(3,{timeout:30000});
  const draftReminder=page.getByRole('heading',{name:'Continue your draft?',exact:true});
  await expect(draftReminder).toBeVisible();
  await page.getByRole('button',{name:'Later',exact:true}).click();
  await expect(draftReminder).toHaveCount(0);
  for(const footer of await footers.all()){
    await expect(footer.getByRole('button',{name:'Bag It'})).toBeDisabled();
    expect(await footer.evaluate(el=>{
      const price=el.querySelector('[data-product-tile-footer-price]')!.getBoundingClientRect();
      const actions=el.querySelector('[data-product-tile-footer-actions]')!;
      const a=actions.getBoundingClientRect();
      return Math.abs((a.top+a.bottom)-(price.top+price.bottom))<2&&price.right<=a.left+1&&actions.scrollWidth<=actions.clientWidth+1;
    })).toBe(true);
  }
});

for(const width of [320, 760, 1280, 1363, 1440]){
  test(`public Store mixed prices use a width-appropriate Bag It row at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installOwnerMocks(page,true,false,true,false,'light',false,false,false,'active');
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const cards=page.locator('[data-card-branch="product"]');
    await expect(cards).toHaveCount(3,{timeout:30000});
    for(const card of await cards.all()){
      const bag=card.getByRole('button',{name:'Bag It',exact:true});
      await expect(bag).toBeVisible();
      const result=await card.evaluate(el=>{
        const button=el.querySelector('button[aria-label="Bag It"]')!;
        const price=el.querySelector('.aru-price-current')!;
        const metadata=el.querySelector('[data-public-product-metadata]')!;
        const footer=el.querySelector('[data-product-tile-footer]')!;
        const priceArea=footer.querySelector('[data-product-tile-footer-price]')!;
        const r=el.getBoundingClientRect(),b=button.getBoundingClientRect(),p=price.getBoundingClientRect(),f=footer.getBoundingClientRect(),a=priceArea.getBoundingClientRect();
        const label=button.querySelector('[data-bag-it-label]')!,labelRange=document.createRange(); labelRange.selectNodeContents(label);
        return {footerWidth:f.width,inline:b.left>=a.right-1,centerDelta:Math.abs((a.top+a.bottom)-(b.top+b.bottom))/2,
          stacked:b.top>=a.bottom-1,inside:p.left>=r.left-1&&p.right<=r.right+1&&b.left>=r.left-1&&b.right<=r.right+1,
          price:price.textContent,metadataGap:f.top-metadata.getBoundingClientRect().bottom,labelLines:new Set([...labelRange.getClientRects()].map(x=>Math.round(x.top))).size};
      });
      expect(result.inside).toBe(true);
      if(result.footerWidth>=200){expect(result.inline).toBe(true);expect(result.centerDelta).toBeLessThanOrEqual(3);}
      else expect(result.stacked).toBe(true);
      expect(result.metadataGap).toBeLessThanOrEqual(9);
      expect(result.labelLines).toBeLessThanOrEqual(1);
      if(result.price?.includes('987,654,321.25')){
        await expect(bag).toBeDisabled();
        await expect(card.locator('[data-orders-off-stamp]')).toBeVisible();
      }else await expect(bag).toBeEnabled();
    }
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath('public-product-footer.png'),fullPage:true});
  });
}

// A populated discounted catalogue card is absent from live SIT. Exercise the
// rendered public Store card with the existing isolated, synthetic visitor fixture.
for(const theme of ['light','dark'] as const) for(const width of [390,1363]){
  test(`public Store former price stays neutral and struck through at ${width}px (${theme})`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,true,false,true,false,theme,false,false,false,'active');
    const writes:string[]=[];
    page.on('request',req=>{
      const pathname=new URL(req.url()).pathname;
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:bag|cart|orders|checkout|payments|preferences)(?:\/|$)/.test(pathname))writes.push(pathname);
    });
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const card=page.locator('[data-card-branch="product"]').filter({hasText:'Indigo Ivory Jacquard Midi Fixture'});
    await expect(card).toHaveCount(1,{timeout:30000});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.classList.contains('dark')||document.body.classList.contains('dark'))).toBe(theme==='dark');
    const current=card.locator('.aru-price-current'),former=card.locator('.aru-price-former');
    await expect(current).toBeVisible();
    await expect(former).toBeVisible();
    await expect(current).toHaveText(/87,654,321\.25/);
    await expect(former).toHaveText(/123,456,789\.25/);
    const money=await card.evaluate(el=>{
      const p=el.querySelector('.aru-price-current')!,f=el.querySelector('.aru-price-former')!;
      const root=getComputedStyle(document.documentElement);
      const token=(name:string)=>{const raw=root.getPropertyValue(name).trim();return /^#[0-9a-f]{6}$/i.test(raw)?'rgb('+[1,3,5].map(i=>parseInt(raw.slice(i,i+2),16)).join(', ')+')':raw};
      const cs=getComputedStyle(p),fs=getComputedStyle(f);
      return {current:cs.color,former:fs.color,currentToken:token('--aru-price-current'),formerToken:token('--aru-price-former'),currentWeight:Number(cs.fontWeight),formerDecoration:fs.textDecorationLine,currentDecoration:cs.textDecorationLine};
    });
    expect(money.current).toBe(money.currentToken);
    expect(money.currentWeight).toBeGreaterThanOrEqual(700);
    expect(money.currentDecoration).not.toContain('line-through');
    expect(money.former).toBe(money.formerToken);
    expect(money.former).not.toBe(money.current);
    expect(money.formerDecoration).toContain('line-through');
    expect(writes).toEqual([]);
  });
}

// Canonical public Store collection detail is built from the same ProductTile
// cards, not the legacy inline viewer. Keep both regular amounts and the actual
// Bag It controls visible at the measured width without exercising any action.
for (const width of [390, 760, 1280, 1363, 1440]) {
  test(`public collection product prices and Bag It use the compact footer at ${width}px`, async ({page}, info) => {
    await page.setViewportSize({width,height:950});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installOwnerMocks(page,true,false,true,true);
    const writes:string[]=[];
    page.on('request',req=>{
      if(!['GET','HEAD','OPTIONS'].includes(req.method()) && /\/(?:bag|cart|orders|checkout|payments)(?:\/|$)/.test(new URL(req.url()).pathname))writes.push(new URL(req.url()).pathname);
    });
    await page.goto('/collections/collection-01');
    await dismissConsent(page);
    const main=page.locator('main');
    await expect(main.getByRole('heading',{name:'Fixture Collection',exact:true})).toBeVisible({timeout:20000});
    const cards=main.locator('[data-card-branch="product"]');
    await expect(cards).toHaveCount(2,{timeout:20000});
    const results=[];
    for(const name of ['Owner Product','Fixture Dress']){
      const card=cards.filter({hasText:name});
      await expect(card.getByText(name,{exact:true})).toBeVisible();
      const bag=card.getByRole('button',{name:'Bag It',exact:true});
      await expect(bag).toBeVisible();
      await expect(bag).toBeEnabled();
      const geometry=await card.evaluate(el=>{
        const p=el.querySelector('.aru-price-current')!,b=el.querySelector('button[aria-label="Bag It"]')!;
        const footer=el.querySelector('[data-product-tile-footer]')!,area=footer.querySelector('[data-product-tile-footer-price]')!;
        const card=el.getBoundingClientRect(),pr=p.getBoundingClientRect(),br=b.getBoundingClientRect(),fr=footer.getBoundingClientRect(),ar=area.getBoundingClientRect();
        const range=document.createRange();range.selectNodeContents(p);
        const label=b.querySelector('[data-bag-it-label]')!,labelRange=document.createRange();labelRange.selectNodeContents(label);
        return {width:card.width,footerWidth:fr.width,price:p.textContent,centerDelta:Math.abs((pr.top+pr.bottom)-(br.top+br.bottom))/2,
          gap:br.left-pr.right,priceLines:new Set([...range.getClientRects()].map(r=>Math.round(r.top))).size,
          bagLabelLines:new Set([...labelRange.getClientRects()].map(r=>Math.round(r.top))).size,
          inline:br.left>=ar.right-1,stacked:br.top>=ar.bottom-1,
          inside:pr.left>=card.left-1&&pr.right<=card.right+1&&br.left>=card.left-1&&br.right<=card.right+1};
      });
      results.push(geometry);
    }
    await info.attach('public-collection-price-row-geometry',{body:JSON.stringify(results,null,2),contentType:'application/json'});
    await page.screenshot({path:info.outputPath('public-collection-price-rows.png'),fullPage:true});
    expect(results[0].price).toContain('95,000');
    expect(results[1].price).toContain('65,000');
    expect(Math.abs(results[0].width-results[1].width)).toBeLessThanOrEqual(1);
    for(const geometry of results){
      if(geometry.footerWidth>=200){
        expect.soft(geometry.inline).toBe(true);
        expect.soft(geometry.centerDelta,'price and Bag It must sit on one row').toBeLessThanOrEqual(3);
        expect.soft(geometry.gap,'price must not overlap Bag It').toBeGreaterThanOrEqual(-1);
      }else expect.soft(geometry.stacked).toBe(true);
      expect.soft(geometry.priceLines,'ordinary price must remain on one line').toBe(1);
      expect.soft(geometry.bagLabelLines).toBeLessThanOrEqual(1);
      expect.soft(geometry.inside).toBe(true);
    }
    if(results.every(x=>x.footerWidth>=200))expect.soft(Math.abs(results[0].gap-results[1].gap)).toBeLessThanOrEqual(8);
    expect(writes).toEqual([]);
    await noHorizontalOverflow(page);
  });
}

for(const width of [390,1363]){
  test(`Studio Store Upgrade reaches the actual Billing & Subscriptions plans at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:850});
    await installOwnerMocks(page,false,false,false,false,'light',false,false,false,undefined,true);
    const billingWrites:string[]=[];
    await page.route(/\/brands\/[^/]+\/subscription(?:[/?]|$)/,route=>{
      const request=route.request();
      if(request.method()==='POST' && new URL(request.url()).pathname.endsWith('/subscription/notice')){
        // The existing route-level notice claim is not a plan or payment mutation.
        return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{notice:null}})});
      }
      if(!['GET','HEAD','OPTIONS'].includes(request.method())){
        billingWrites.push(route.request().method()+' '+new URL(route.request().url()).pathname);
        return route.abort();
      }
      return route.fallback();
    });
    await page.goto('/studio/store');
    await dismissConsent(page);
    if(width>=1280){
      const upgrade=page.getByRole('button',{name:'Upgrade store plan',exact:true});
      await expect(upgrade).toBeVisible({timeout:30000});
      await upgrade.click();
    }else{
      const profileMenu=page.getByRole('button',{name:/^Profile menu/});
      await expect(profileMenu).toBeVisible({timeout:30000});
      await profileMenu.click();
      const upgrade=page.getByRole('menuitem',{name:'Upgrade',exact:true});
      await expect(upgrade).toBeVisible({timeout:30000});
      await upgrade.click();
    }
    await expect(page).toHaveURL(/\/settings\?tab=subscription-billing&from=studio$/);
    await expect(page.getByRole('heading',{name:'Billing & Subscriptions',exact:true})).toBeVisible({timeout:30000});
    await expect(page.getByRole('navigation',{name:'Billing sections'}).getByRole('button',{name:'Plans & Capacity',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('link',{name:'Back to Studio',exact:false})).toBeVisible();
    await page.getByRole('link',{name:'Back to Studio',exact:false}).click();
    await expect(page).toHaveURL(/\/studio\?tab=store$/);
    expect(billingWrites).toEqual([]);
  });
}


for(const theme of ['light','dark'] as const){
  for(const width of [390,1363]){
    test(`Billing sections use neutral selected geometry at ${width}px (${theme})`,async({page})=>{
      await page.setViewportSize({width,height:850});
      await installOwnerMocks(page,false,false,false,false,theme,false,false,false,undefined,true);
      const writes:string[]=[];
      const tier={tierKey:'THREAD',label:'Fixture Thread',monthlyPriceNgn:15000,maxActive:2,maxInDelivery:2,queueJumpAllowed:false};
      const queueSummary={brandId,counts:{PENDING:0,UP_NEXT:0,ACTIVE:0,IN_DELIVERY:0},capacity:{tierKey:'FREE',active:1,inDelivery:1,queueJumpAllowed:false},queueJumpEnabled:false,intakeBlocked:false,intakeAllowed:true,jumpAvailable:false,openOrderCount:0,serverNow:'2026-12-27T00:00:00Z'};
      await page.route('**/*',async route=>{
        const request=route.request(),path=new URL(request.url()).pathname,method=request.method();
        const ok=(data:unknown)=>route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
        const subscription='/brands/'+brandId+'/subscription';
        const queue='/custom-orders/queue/brands/'+brandId;
        if(method==='POST'&&path.endsWith(subscription+'/notice'))return ok({notice:null}); // synthetic view-level notice claim only
        if(!['GET','HEAD','OPTIONS'].includes(method)&&(/\/(?:subscription|custom-orders\/queue|payments?|saved-cards)(?:\/|$)/.test(path))){
          writes.push(method+' '+path);return route.abort();
        }
        if(method==='GET'&&path.endsWith(subscription))return ok({subscription:null,tiers:[tier],invoices:[],serverNow:'2026-12-27T00:00:00Z'});
        if(method==='GET'&&path.endsWith(subscription+'/payment-methods'))return ok([]);
        if(method==='GET'&&path.endsWith(subscription+'/history'))return ok({items:[],nextCursor:null});
        if(method==='GET'&&path.endsWith(queue))return ok(queueSummary);
        return route.fallback();
      });
      await page.goto('/settings?tab=subscription-billing');
      await dismissConsent(page);
      await expect(page.getByRole('heading',{name:'Billing & Subscriptions',exact:true})).toBeVisible({timeout:30000});
      const nav=page.getByRole('navigation',{name:'Billing sections',exact:true});
      const names=['Plans & Capacity','Billing History','Payment Methods','Queue Preferences'];
      const controls=names.map(name=>nav.getByRole('button',{name,exact:true}));
      const [plans,history,cards,preferences]=controls;
      const panels=[
        page.getByRole('heading',{name:'Available Studio Tiers',exact:true}),
        page.getByRole('heading',{name:'Recent Invoices & Payment Recovery',exact:true}),
        page.getByRole('heading',{name:'Payment methods',exact:true}),
        page.getByRole('button',{name:'Expand queue priority settings',exact:true}),
      ];
      const price=page.locator('#billing-tiers').getByText(/15,000\.00/);
      const upgrade=page.locator('#billing-tiers').getByRole('button',{name:'Upgrade',exact:true});
      await expect(price).toBeVisible();
      await expect(upgrade).toBeVisible();
      const priceClass=await price.getAttribute('class');
      const upgradeClass=await upgrade.getAttribute('class');
      expect(priceClass).toContain('font-black');
      expect(upgradeClass).toContain('bg-purple-600');
      const layout=()=>Promise.all(controls.map(control=>control.evaluate(el=>{
        const node=el as HTMLElement;return {width:node.offsetWidth,height:node.offsetHeight,left:node.offsetLeft,top:node.offsetTop};
      })));
      const baseline=await layout();
      const check=async(index:number)=>{
        const active=controls[index];
        await expect(active).toHaveAttribute('aria-pressed','true');
        await expect(active).toHaveClass(/\baru-selected\b/);
        await expect(nav.locator('button[aria-pressed="true"]')).toHaveCount(1);
        await expect.poll(()=>active.evaluate(el=>{
          const c=getComputedStyle(el);return [parseFloat(c.scale)||1,parseFloat(c.webkitTextStrokeWidth)>0,c.backgroundColor,c.borderTopColor,c.boxShadow];
        })).toEqual([1.04,true,'rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','none']);
        expect(await active.evaluate(el=>{
          const c=getComputedStyle(el),ink=document.createElement('canvas').getContext('2d');
          if(!ink)return false;ink.fillStyle=c.getPropertyValue('--text-primary').trim();const expected=ink.fillStyle;ink.fillStyle=c.color;return ink.fillStyle===expected;
        })).toBe(true);
        for(let i=0;i<controls.length;i++){
          if(i===index)continue;
          await expect(controls[i]).toHaveAttribute('aria-pressed','false');
          await expect(controls[i]).not.toHaveClass(/\baru-selected\b/);
          await expect.poll(()=>controls[i].evaluate(el=>{const c=getComputedStyle(el);return [parseFloat(c.scale)||1,parseFloat(c.webkitTextStrokeWidth)||0];})).toEqual([1,0]);
          await expect(panels[i]).toHaveCount(0);
        }
        await expect(panels[index]).toBeVisible();
        expect(await layout()).toEqual(baseline);
        expect(await nav.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
        await noHorizontalOverflow(page);
      };
      await check(0);
      await history.click();await check(1);
      await expect(page.getByRole('heading',{name:'Your history',exact:true})).toBeVisible();
      await expect(page.getByText('No billing payments yet.',{exact:true})).toBeVisible();
      await cards.click();await check(2);
      await preferences.click();await check(3);
      await plans.click();await check(0);
      await expect(price).toHaveAttribute('class',priceClass!);
      await expect(upgrade).toHaveAttribute('class',upgradeClass!);
      expect(writes).toEqual([]);
    });
  }
}

for(const [width,guest,visitor] of [[390,true,true],[1440,false,true],[760,false,false]] as const){
  test(`All Collections opens the exact public card by text, cover, and keyboard and restores list at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installOwnerMocks(page,visitor,false,true,guest,width===1440?'dark':'light');
    const publicCollection={id:'collection-01',entityType:'COLLECTION',title:'Fixture Collection',description:'Synthetic collection',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,ownerId:brandId,owner:{id:brandId},coverImage:cover,itemCount:2};
    const listing=[publicCollection,{...publicCollection,id:'private-collection',title:'Private fixture collection',visibility:'PRIVATE'},{...publicCollection,id:'draft-collection',title:'Draft fixture collection',status:'DRAFT',publicationStatus:'DRAFT'}];
    await page.route(new RegExp('/store-collections/user/'+brandId+'(?:\\?|$)'),route=>{
      if(route.request().method()!=='GET')return route.fallback();
      return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{items:listing,hasNextPage:false}})});
    });
    const collectionReads:string[]=[],writes:string[]=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(req.method()==='GET'&&/\/(?:store-collections|collections)\/(?:collection-01|private-collection|draft-collection)$/.test(path))collectionReads.push(path.split('/').at(-1)!);
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/saved/check/batch')&&/\/(?:bag|cart|orders|checkout|payments|saved|collections|store-collections)(?:\/|$)/.test(path))writes.push(path);
    });
    await page.goto('/profile/'+brandId+'?tab=Store&storeView=collections');
    await dismissConsent(page);
    const main=page.locator('main'),listHeading=main.getByRole('heading',{name:'All Collections',exact:true});
    const card=main.getByRole('button').filter({hasText:'Fixture Collection'}).first();
    await expect(listHeading).toBeVisible({timeout:30000});
    await expect(card).toBeVisible();
    await expect(main.getByText('Private fixture collection',{exact:true})).toHaveCount(0);
    await expect(main.getByText('Draft fixture collection',{exact:true})).toHaveCount(0);
    const url=page.url();
    for(const activation of ['text','cover','keyboard']){
      // Reveal the exact activation target, not merely a visible portion of
      // the card. A portrait cover can be visible while the title is still
      // below the viewport and the fixed mobile dock.
      const target=activation==='text'?card.getByText('Fixture Collection',{exact:true})
        :activation==='cover'?card.getByRole('img',{name:'Fixture Collection'}):card;
      const usableViewport=async()=>{
        const visibleDock=page.locator('nav[aria-label="Primary navigation"] .island-dock-pill:visible');
        const dock=await visibleDock.count()?await visibleDock.last().boundingBox():null;
        return {top:150,bottom:Math.min(page.viewportSize()!.height-24,dock?dock.y-12:Infinity)};
      };
      const visibleTargetCenter=async()=>{
        const box=await target.boundingBox(),usable=await usableViewport();
        const center=box?box.y+box.height/2:null;
        return {center,usable,visible:center!==null&&center>=usable.top&&center<=usable.bottom};
      };
      await page.mouse.move(width/2,400);
      for(let attempt=0;attempt<8;attempt++){
        const state=await visibleTargetCenter();
        if(state.visible)break;
        const delta=state.center===null?250:Math.round(state.center-(state.usable.top+state.usable.bottom)/2);
        await page.mouse.wheel(0,Math.max(-350,Math.min(350,delta)));
        await page.waitForTimeout(200);
      }
      expect((await visibleTargetCenter()).visible,`Reveal ${activation} within the unobstructed viewport`).toBe(true);
      if(activation==='text'){
        // A visitor's long intrinsic tag formerly alternated between 11px
        // and 9px each frame, shifting the card by a fractional pixel.
        const tag=main.getByText('#a-long-specialty-without-spaces',{exact:true});
        await expect(tag).toBeVisible();
        expect(await tag.evaluate(node=>{
          const chip=node.parentElement!;
          const range=document.createRange();
          range.selectNodeContents(node);
          const outer=chip.getBoundingClientRect();
          return [...range.getClientRects()].every(r=>r.left>=outer.left&&r.right<=outer.right&&r.top>=outer.top&&r.bottom<=outer.bottom);
        })).toBe(true);
        const samples=await target.evaluate(async node=>{
          const values:string[]=[];
          for(let i=0;i<60;i++){
            await new Promise<void>(done=>requestAnimationFrame(()=>done()));
            const r=node.getBoundingClientRect();
            values.push(JSON.stringify([r.x,r.y,r.width,r.height]));
          }
          return [...new Set(values)];
        });
        expect(samples, 'Collection title must not oscillate at subpixel precision').toHaveLength(1);
      }
      const positionHandle=await page.evaluateHandle(()=>({y:0,captured:false}));
      await card.evaluate((node,{position,keyboard})=>{
        node.addEventListener(keyboard?'keydown':'click',()=>{
          position.y=node.getBoundingClientRect().y;
          position.captured=true;
        },{capture:true,once:true});
      },{position:positionHandle,keyboard:activation==='keyboard'});
      if(activation==='keyboard')await card.press('Enter');
      else await target.click();
      const before=await positionHandle.jsonValue();
      await positionHandle.dispose();
      expect(before.captured).toBe(true);
      const details=main.locator('[aria-label="Collection details"]');
      await expect(details.getByRole('heading',{name:'Fixture Collection',exact:true})).toBeVisible({timeout:30000});
      await expect(listHeading).not.toBeVisible();
      // The open collection lives in the address, so browser Back and a
      // shared link both work; closing it returns to the exact list address.
      await expect(page).toHaveURL(url+'&collectionId=collection-01');
      await expect(details.getByRole('button',{name:'Bag All'})).toBeVisible();
      await details.getByRole('button',{name:'Store',exact:true}).click();
      await expect(listHeading).toBeVisible();
      await expect(card).toBeFocused();
      await expect.poll(async()=>Math.abs(((await card.boundingBox())?.y??10000)-before.y)).toBeLessThan(35);
      await expect(page).toHaveURL(url);
    }
    expect(collectionReads).toContain('collection-01');
    expect(collectionReads).not.toContain('private-collection');
    expect(collectionReads).not.toContain('draft-collection');
    expect(writes).toEqual([]);
    await noHorizontalOverflow(page);
  });
}

// UI-18: the existing public Store controls are real filters, not purple CTAs.
for(const theme of ['light','dark'] as const) for(const width of [390,1363]){
  test(`public Store selected filters keep neutral ink and geometry at ${width}px (${theme})`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,true,false,true,false,theme);
    const writes:string[]=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:bag|cart|orders|checkout|payments|preferences)(?:\/|$)/.test(path))writes.push(path);
    });
    await page.goto('/profile/'+brandId+'?tab=Store');
    await dismissConsent(page);
    const main=page.locator('main');
    const dress=main.getByRole('heading',{name:'Fixture Dress',exact:true});
    const jacket=main.getByRole('heading',{name:'Owner Product',exact:true});
    await expect(dress).toBeVisible({timeout:20000});
    await expect(jacket).toBeVisible();
    await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
    const neutral=async(control:ReturnType<typeof main.getByRole>)=>{
      await expect.poll(()=>control.evaluate(el=>{
        const s=getComputedStyle(el);
        const probe=document.createElement('span');probe.style.color='var(--text-primary)';el.append(probe);
        const ink=getComputedStyle(probe).color;probe.remove();
        return {color:s.color,ink,fill:s.backgroundColor,image:s.backgroundImage,shadow:s.boxShadow,border:s.borderTopColor,scale:parseFloat(s.scale)||1};
      })).toMatchObject({fill:'rgba(0, 0, 0, 0)',image:'none',shadow:'none',border:'rgba(0, 0, 0, 0)',scale:1.04});
      expect(await control.evaluate(el=>{
        const probe=document.createElement('span');probe.style.color='var(--text-primary)';el.append(probe);
        const matches=getComputedStyle(el).color===getComputedStyle(probe).color;probe.remove();return matches;
      })).toBe(true);
    };
    if(width<768){
      await main.getByText(/Filter and sort ·/).click();
    }else{
      const category=main.getByRole('button',{name:'Dresses & Gowns',exact:true});
      const initialWidth=await category.evaluate(el=>(el as HTMLElement).offsetWidth);
      await category.click();
      await expect(category).toHaveAttribute('aria-pressed','true');
      await neutral(category);
      expect(await category.evaluate(el=>(el as HTMLElement).offsetWidth)).toBe(initialWidth);
      await expect(dress).toBeVisible();
      await expect(jacket).toHaveCount(0);
      await main.getByRole('button',{name:'Clear all',exact:true}).click();
      await expect(category).toHaveAttribute('aria-pressed','false');
      await expect(jacket).toBeVisible();
    }
    const size=main.getByRole('button',{name:'M',exact:true});
    const initialSize=await size.evaluate(el=>({w:(el as HTMLElement).offsetWidth,h:(el as HTMLElement).offsetHeight}));
    await expect(size).toHaveAttribute('aria-pressed','false');
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed','true');
    await neutral(size);
    expect(await size.evaluate(el=>({w:(el as HTMLElement).offsetWidth,h:(el as HTMLElement).offsetHeight}))).toEqual(initialSize);
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed','false');
    if(width<768)await main.getByText(/Filter and sort ·/).click();
    else{
      // Tailwind w-12/w-72 are 3rem/18rem; the ordinary web root is 16.5px.
      const rootRem=await page.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      expect(rootRem).toBeGreaterThan(0);
      const collapsedWidth=Math.round(rootRem*3);
      const expandedWidth=Math.round(rootRem*18);
      const collapse=main.getByRole('button',{name:'Collapse filters'});
      // The inner locator is relative to the aside, not to another main.
      const sidebar=main.locator('aside').filter({has:page.getByRole('button',{name:/^(Collapse|Expand) filters$/})});
      await expect(sidebar).toHaveCount(1);
      await expect(collapse).toHaveAttribute('aria-expanded','true');
      await expect.poll(()=>sidebar.evaluate(el=>Math.round(el.getBoundingClientRect().width))).toBe(expandedWidth);
      await collapse.click();
      const expand=main.getByRole('button',{name:'Expand filters'});
      await expect(expand).toHaveAttribute('aria-expanded','false');
      await expect.poll(()=>sidebar.evaluate(el=>Math.round(el.getBoundingClientRect().width))).toBe(collapsedWidth);
      await neutral(expand);
      await expand.click();
      await expect(collapse).toHaveAttribute('aria-expanded','true');
      await expect.poll(()=>sidebar.evaluate(el=>Math.round(el.getBoundingClientRect().width))).toBe(expandedWidth);
    }
    await expect(jacket).toBeVisible();await expect(dress).toBeVisible();
    const price=main.locator('.aru-price-current').first();
    await expect(price).toBeVisible();
    expect(await price.evaluate(el=>{
      const s=getComputedStyle(el),probe=document.createElement('span');probe.style.color='var(--aru-price-current)';el.append(probe);
      const correct=s.color===getComputedStyle(probe).color&&Number(s.fontWeight)>=700;probe.remove();return correct;
    })).toBe(true);
    await noHorizontalOverflow(page);expect(writes).toEqual([]);
  });
}

// UI-18: Studio Stock options are filter selections, not branded action CTAs.
for(const theme of ['light','dark'] as const) for(const width of [390,1363]){
  test(`Studio Store stock options use neutral selected colours at ${width}px (${theme})`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,false,false,true,false,theme);
    await page.goto('/studio/store');
    await dismissConsent(page);
    const trigger=page.getByRole('button',{name:/Search, filter and sort/i});
    await expect(trigger).toBeVisible();
    await trigger.click();
    const dialog=page.getByRole('dialog',{name:'Filter products'});
    const stock=dialog.getByRole('group',{name:'Stock',exact:true});
    const all=stock.getByRole('button',{name:'All Stock',exact:true});
    const low=stock.getByRole('button',{name:'Low Stock',exact:true});
    await expect(all).toHaveAttribute('aria-pressed','true');
    await expect(low).toHaveAttribute('aria-pressed','false');
    await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
    const neutral=async(control:typeof all)=>{
      await expect.poll(()=>control.evaluate((el,dark)=>{
        const probe=document.createElement('span');
        probe.style.color='var(--wiez-text-primary)';
        probe.style.backgroundColor=dark?'rgba(255,255,255,0.2)':'rgba(0,0,0,0.1)';
        el.append(probe);
        const expected=getComputedStyle(probe), actual=getComputedStyle(el);
        const canvas=document.createElement('canvas').getContext('2d')!;
        const color=(value:string)=>{canvas.fillStyle='#123456';canvas.fillStyle=value;return canvas.fillStyle;};
        const checked= {ink:color(actual.color)===color(expected.color),fill:color(actual.backgroundColor)===color(expected.backgroundColor)};
        probe.remove();return checked;
      },theme==='dark')).toEqual({ink:true,fill:true});
    };
    const size=await low.evaluate(el=>({w:(el as HTMLElement).offsetWidth,h:(el as HTMLElement).offsetHeight}));
    await neutral(all);
    await low.focus();
    await page.keyboard.press('Enter');
    await expect(low).toBeFocused();
    await expect(low).toHaveAttribute('aria-pressed','true');
    await expect(all).toHaveAttribute('aria-pressed','false');
    await neutral(low);
    expect(await low.evaluate(el=>({w:(el as HTMLElement).offsetWidth,h:(el as HTMLElement).offsetHeight}))).toEqual(size);
    await expect(page).not.toHaveURL(/stock=low_stock/);
    await dialog.getByRole('button',{name:'Show results'}).click();
    await expect(dialog).not.toBeVisible();
    await expect(page).toHaveURL(/stock=low_stock/);
    await trigger.click();
    await expect(low).toHaveAttribute('aria-pressed','true');
    await neutral(low);
    await dialog.getByRole('button',{name:'Clear all'}).click();
    await expect(all).toHaveAttribute('aria-pressed','true');
    await neutral(all);
    await dialog.getByRole('button',{name:'Show results'}).click();
    await expect(dialog).not.toBeVisible();
    await expect(page).not.toHaveURL(/stock=low_stock/);
    await noHorizontalOverflow(page);
  });
}

test('Studio stock API filters before pagination and clearing restores canonical URL', async ({page})=>{
  await page.setViewportSize({width:390,height:900});
  await installOwnerMocks(page,false,false,true);
  const items=Array.from({length:27},(_,i)=>({...product,id:'stock-'+i,name:'Stock fixture '+i,totalStock:i<14?3:i<26?10:0}));
  const requests:string[]=[];
  await page.route(new RegExp('/brands/'+brandId+'/products(?:\\?|$)'),async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const params=new URL(route.request().url()).searchParams;
    const stock=params.get('stock');
    requests.push(stock??'all');
    const selected=items.filter(p=>stock==='low_stock'?p.totalStock>0&&p.totalStock<=5:stock==='in_stock'?p.totalStock>0:stock==='out_of_stock'?p.totalStock===0:true);
    const pageNum=Number(params.get('page')??1),limit=Number(params.get('limit')??12);
    const rows=selected.slice((pageNum-1)*limit,pageNum*limit);
    await route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{catalogScope:{brandId,ownerId:brandId},items:rows,total:selected.length,nextCursor:rows.at(-1)?.id??null}})});
  });
  await page.goto('/studio/store?productStatus=all&stock=low_stock&q=Stock');
  await dismissConsent(page);
  await expect(page.getByText('Showing 1-12 of 14 products',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'2',exact:true}).click();
  await expect(page.getByText('Showing 13-14 of 14 products',{exact:true})).toBeVisible();
  await expect(page.getByText('Stock fixture 12',{exact:true})).toBeVisible();
  await expect(page.getByText('Stock fixture 14',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:/^Remove Stock filter: Low Stock$/i}).click();
  await expect(page).not.toHaveURL(/(?:[?&])stock=/);
  await expect(page).toHaveURL(/(?:[?&])q=Stock(?:&|$)/);
  await expect(page).toHaveURL(/(?:[?&])productStatus=all(?:&|$)/);
  await expect(page.getByText('Showing 1-12 of 27 products',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('Showing 1-12 of 27 products',{exact:true})).toBeVisible();
  expect(requests).toContain('low_stock');
  expect(requests.at(-1)).toBe('all');
});
