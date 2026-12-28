import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const landscape='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#e3d8c8"/><path d="M160 60 L480 60 L430 300 L210 300 Z" fill="#374151"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const names=['Handwoven ceremony collection with a deliberately long complete label','Indigo after-hours wardrobe collection with a second long title'];
const collections=names.map((title,i)=>({
  id:`collection-${i}`,title,name:title,status:i===0?'PUBLISHED':'DRAFT',storedStatus:i===0?'PUBLISHED':'DRAFT',
  visibility:'PUBLIC',owner:{id:brandId,firstName:'Fixture'},coverImage:cover,isAvailableInStore:true,linkedProductCount:2,
  catalogEligibleProductCount:i===0?2:0,previewImages:[{url:cover},{url:landscape}],updatedAt:'2026-01-01T16:00:00Z',
}));
async function installOwnerMocks(page:Page, initialMode: "loaded" | "empty" | "failed" = "loaded", editorDetails = false, listFixtures: unknown[] = collections){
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
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/verification'))return ok({verificationStatus:'APPROVED'});
    if(editorDetails && /\/store-collections\/collection-[01]$/.test(path)){
      const index=path.endsWith('0')?0:1;
      const product={id:'portrait-product',name:'Portrait garment',title:'Portrait garment',price:10000,totalStock:3,publicationStatus:'PUBLISHED',isActive:true,thumbnail:cover,images:[cover],brandId};
      return ok({...collections[index],categoryId:'category-1',categoryTypeId:'type-1',tags:['adire'],type:'EVERYBODY',filters:[],filterSelection:{},filterValueIds:[],products:index===0?[{product,productId:product.id,orderIndex:0}]:[]});
    }
    if(editorDetails && path.endsWith('/categories'))return ok([{id:'category-1',name:'Outerwear',types:[{id:'type-1',name:'Jacket'}]}]);
    if(path.endsWith('/store-collections/user/'+brandId)){
      if(mode==='failed')return route.fulfill({status:500,headers,contentType:'application/json',body:'{"message":"Fixture failure"}'});
      return ok({items:mode==='empty'?[]:listFixtures,hasNextPage:false});
    }
    if(path.endsWith('/brands/'+brandId+'/products'))return ok({items:[
      {id:'portrait-product',name:'Portrait garment',price:10000,totalStock:3,publicationStatus:'PUBLISHED',isActive:true,thumbnail:cover,images:[cover]},
      {id:'landscape-product',name:'Landscape garment',price:20000,totalStock:2,publicationStatus:'PUBLISHED',isActive:true,thumbnail:landscape,images:[landscape]},
    ],total:2,totalPages:1,hasNextPage:false});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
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
for(const width of [320,360,390]){
  test(`collection management filters and menu at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    await installOwnerMocks(page);
    await page.goto('/studio/store?view=collections');
    await dismissConsent(page);
    const heading=page.getByRole('heading',{name:'Collections Management',exact:true});
    await expect(heading).toHaveCount(1);
    expect((await heading.boundingBox())?.height).toBeLessThanOrEqual(45);
    const cards=page.getByRole('article');
    for(const name of names){
      const title=cards.getByRole('heading',{name,exact:true});
      await expect(title).toBeVisible({timeout:20000});
      expect(await title.evaluate(e=>getComputedStyle(e).textOverflow)).toBe('clip');
    }
    const seal=page.getByRole('link',{name:'Brand verification approved'});
    await expect(seal).toBeVisible();
    await expect(page.getByRole('button',{name:/New collection/})).toBeVisible();
    const menu=page.getByRole('button',{name:`Collection actions for ${names[0]}`,exact:true});
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await expect(page.getByRole('button',{name:'Gallery',exact:true})).toBeVisible();
    await menu.click();
    const filter=page.getByRole('button',{name:/Search, filter and sort/});
    await filter.click();
    const drawer=page.getByRole('dialog',{name:'Filter collections'});
    await drawer.getByRole('searchbox',{name:'Search'}).fill('nothing will match these words');
    await drawer.getByRole('button',{name:'Show results'}).click();
    await expect(page.getByText('No collections match your current filters.')).toBeVisible();
    await expect(page.getByText('No collections yet.')).toHaveCount(0);
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`filtered-${width}.png`),animations:'disabled'});
    await page.getByRole('button',{name:'Clear filters',exact:true}).click();
    await expect(cards.getByRole('heading',{name:names[0],exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`populated-${width}.png`),animations:'disabled'});
  });
  test(`collection management empty vs failed at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    const recover=await installOwnerMocks(page,'failed');
    await page.goto('/studio/store?view=collections');
    await dismissConsent(page);
    await expect(page.getByText('Couldn’t load collections.')).toBeVisible({timeout:30000});
    await expect(page.getByText('No collections yet.')).toHaveCount(0);
    await page.screenshot({path:info.outputPath(`failed-${width}.png`),animations:'disabled'});
    recover();
    await page.getByRole('button',{name:'Retry',exact:true}).click();
    await expect(page.getByRole('heading',{name:names[0],exact:true})).toBeVisible();
  });
  test(`truly empty collections at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    await installOwnerMocks(page,'empty');
    await page.goto('/studio/store?view=collections');
    await dismissConsent(page);
    await expect(page.getByText('No collections yet.')).toBeVisible({timeout:20000});
    await expect(page.getByRole('button',{name:'Next',exact:true})).not.toBeVisible();
    await expect(page.getByText('No collections match your current filters.')).toHaveCount(0);
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`empty-${width}.png`),animations:'disabled'});
  });
}

async function expectCenteredContain(image: import('@playwright/test').Locator) {
  await expect(image).toBeVisible();
  await expect.poll(()=>image.evaluate((element: HTMLImageElement)=>element.naturalWidth)).toBeGreaterThan(0);
  const metrics=await image.evaluate((element: HTMLImageElement)=>{
    const style=getComputedStyle(element);
    const box=element.getBoundingClientRect();
    const frame=element.parentElement!.getBoundingClientRect();
    return {
      fit:style.objectFit,position:style.objectPosition,
      widthDifference:Math.abs(box.width-frame.width),heightDifference:Math.abs(box.height-frame.height),
      centerXDifference:Math.abs((box.left+box.right-frame.left-frame.right)/2),
      centerYDifference:Math.abs((box.top+box.bottom-frame.top-frame.bottom)/2),
    };
  });
  expect(metrics.fit).toBe('contain');
  expect(metrics.position).toBe('50% 50%');
  expect(metrics.widthDifference).toBeLessThanOrEqual(2);
  expect(metrics.heightDifference).toBeLessThanOrEqual(2);
  expect(metrics.centerXDifference).toBeLessThanOrEqual(2);
  expect(metrics.centerYDifference).toBeLessThanOrEqual(2);
}

for(const width of [360,1280]){
  test(`collection detail media fits and centers portrait/landscape at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    await installOwnerMocks(page);
    await page.goto('/studio/store?view=collections');
    await dismissConsent(page);
    await page.getByRole('button',{name:`View collection ${names[0]}`,exact:true}).click();
    const preview=page.getByRole('group',{name:`${names[0]} collection preview`});
    await expect(preview).toBeVisible();
    await expectCenteredContain(preview.locator('img').first());
    await expectCenteredContain(preview.locator('img').nth(1));
    await page.getByRole('button',{name:'Open gallery',exact:true}).click();
    const main=page.getByRole('group',{name:'Collection gallery image'});
    const portrait=main.getByRole('img',{name:'Portrait garment image 1',exact:true});
    await expectCenteredContain(portrait);
    await page.screenshot({path:info.outputPath(`portrait-gallery-${width}.png`),animations:'disabled'});
    await main.getByRole('button',{name:'Next image'}).click();
    const landscapeImage=main.getByRole('img',{name:'Landscape garment image 1',exact:true});
    await expectCenteredContain(landscapeImage);
    await main.getByRole('button',{name:'Previous image'}).click();
    await expectCenteredContain(portrait);
    await main.getByRole('button',{name:'Close gallery'}).click();
    await expect(main).toHaveCount(0);
    await expect(preview).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

test('published edit, Back and New do not restore or mutate the previous collection', async ({page}) => {
  await page.setViewportSize({width:1280,height:900});
  await installOwnerMocks(page,'loaded',true);
  const mutations: string[]=[];
  page.on('request',request=>{
    const url=new URL(request.url());
    if(url.pathname.includes('/store-collections') && ['POST','PATCH','PUT','DELETE'].includes(request.method())) mutations.push(url.pathname);
  });
  await page.goto('/studio/store/collections/new?collectionId=collection-0&mode=edit');
  await dismissConsent(page);
  await expect(page.getByRole('heading',{name:'Edit Collection',exact:true})).toBeVisible({timeout:20000});
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue(names[0]);
  await expect(page.getByRole('button',{name:'Save changes',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Collections Management',exact:true})).toBeVisible();
  await page.getByRole('button',{name:/New collection/}).click();
  await expect(page.getByRole('heading',{name:'Create Collection',exact:true})).toBeVisible();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('');
  await expect(page.getByRole('button',{name:'Save changes',exact:true})).toHaveCount(0);
  await expect(page).toHaveURL(/\/studio\/store\/collections\/new(?:\?fresh=1)?$/);
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Collections Management',exact:true})).toBeVisible();
  const draft=page.getByRole('article').filter({hasText:names[1]});
  await draft.getByRole('button',{name:`Edit ${names[1]}`,exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\/collections\/new\?collectionId=collection-1&mode=edit$/);
  await expect(page.getByRole('heading',{name:'Edit Collection Draft',exact:true})).toBeVisible();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue(names[1]);
  expect(mutations).toEqual([]);
});

test('late published collection detail cannot hydrate a new editor after Back', async ({page}) => {
  await page.setViewportSize({width:1280,height:900});
  await installOwnerMocks(page,'loaded',true);
  let release = () => {};
  const delayed = new Promise<void>(resolve => {release=resolve;});
  let started=false;
  await page.route(/\/store-collections\/collection-0(?:\?.*)?$/,async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    started=true;
    await delayed;
    await route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({data:{...collections[0],type:'EVERYBODY',products:[]}})}).catch(()=>undefined);
  });
  const mutations:string[]=[];
  page.on('request',request=>{
    if(new URL(request.url()).pathname.includes('/store-collections') && ['POST','PATCH','PUT','DELETE'].includes(request.method())) mutations.push(request.url());
  });
  await page.goto('/studio/store/collections/new?collectionId=collection-0&mode=edit');
  await dismissConsent(page);
  await expect.poll(()=>started).toBe(true);
  await expect(page.getByText('Loading collection…',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('storeCollectionDraftSnapshot:')))).toEqual([]);
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await page.getByRole('button',{name:/New collection/}).click();
  await expect(page.getByRole('heading',{name:'Create Collection',exact:true})).toBeVisible();
  release();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('');
  await expect(page.getByRole('button',{name:'Save changes',exact:true})).toHaveCount(0);
  expect(mutations).toEqual([]);
});

const mixedCollectionCards = [
  {...collections[0],id:'mixed-0',title:'Indigo',name:'Indigo'},
  {...collections[1],id:'mixed-1',title:'An intentionally long ceremony collection title which must remain readable at every responsive width',name:'An intentionally long ceremony collection title which must remain readable at every responsive width',visibility:'PRIVATE',publicationBlockedReason:'PRODUCTS_IN_REVIEW',status:'IN_REVIEW'},
  {...collections[1],id:'mixed-2',title:'Empty draft',name:'Empty draft',coverImage:null,previewImages:[],linkedProductCount:0,catalogEligibleProductCount:0,publicationBlockedReason:'NO_PRODUCTS'},
  {...collections[0],id:'mixed-3',title:'Landscape capsule',name:'Landscape capsule',coverImage:landscape,previewImages:[{url:landscape}]},
];
for(const width of [320,760,1280]){
  test(`collection cards keep equal height and aligned compact media actions at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:900});
    await installOwnerMocks(page,'loaded',false,mixedCollectionCards);
    await page.goto('/studio/store?view=collections'); await dismissConsent(page);
    const cards=page.getByRole('article'); await expect(cards).toHaveCount(4);
    const geometries=[];
    for(const entry of mixedCollectionCards){
      const card=cards.filter({has:page.getByRole('heading',{name:entry.name,exact:true})});
      await expect(card).toBeVisible();
      const title=card.getByRole('heading',{name:entry.name,exact:true});
      await expect(title).toBeVisible();
      const preview=card.getByRole('button',{name:new RegExp(`^(View collection|Open draft) ${entry.name}$`)});
      const edit=card.getByRole('button',{name:`Edit ${entry.name}`,exact:true});
      const remove=card.getByRole('button',{name:`Delete ${entry.name}`,exact:true});
      const menu=card.getByRole('button',{name:`Collection actions for ${entry.name}`,exact:true});
      await expect(preview).toBeVisible(); await expect(edit).toBeVisible(); await expect(remove).toBeVisible(); await expect(menu).toBeVisible();
      const [outer,media,action,deleteAction,text]=await Promise.all([card.boundingBox(),preview.boundingBox(),edit.boundingBox(),remove.boundingBox(),title.boundingBox()]);
      expect(outer&&media&&action&&deleteAction&&text).toBeTruthy();
      geometries.push({height:outer!.height,mediaOffset:media!.y-outer!.y,actionOffset:action!.y-outer!.y,mediaHeight:media!.height});
      expect(Math.abs(action!.y-deleteAction!.y)).toBeLessThanOrEqual(1);
      expect(action!.y-(media!.y+media!.height)).toBeLessThanOrEqual(6);
      expect(action!.y).toBeGreaterThanOrEqual(media!.y+media!.height-1);
      expect(text!.x+text!.width).toBeLessThanOrEqual(outer!.x+outer!.width+1);
      expect(await title.evaluate(node=>getComputedStyle(node).textOverflow)).toBe('clip');
      expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    }
    for(const key of ['height','mediaOffset','actionOffset','mediaHeight'] as const){
      const values=geometries.map(geometry=>geometry[key]);
      expect(Math.max(...values)-Math.min(...values),`${key} at ${width}px`).toBeLessThanOrEqual(2);
    }
    await expect(page.getByText('Some linked products are still in review.',{exact:true})).toBeVisible();
    await expect(page.getByText('Add at least one published product before going live.',{exact:true})).toBeVisible();
    await expect(page.getByText('No images yet',{exact:true})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`equal-collection-cards-${width}.png`),fullPage:true,animations:'disabled'});
  });
}
