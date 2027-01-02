import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const lead='Handwoven festival jacket with a long complete display title';
const products=Array.from({length:7},(_,i)=>({
  id:`product-${i}`,name:i===0?lead:`Award ceremony product ${i}`,status:'ACTIVE',publicationStatus:'PUBLISHED',
  thumbnail:cover,price:12500+i,totalStock:10,isActive:true,brandId,images:[{url:cover}],
}));
async function installOwnerMocks(page:Page, theme: "light" | "dark" = "light"){
  const themedUser={...user,themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,themePreference})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',themePreference);
    localStorage.setItem('wiez.theme',themePreference);
  },{profile:themedUser,tokenValue:token,themePreference:theme});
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
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:themedUser,...themedUser});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/products'))return ok({items:products,total:products.length});
    if(path.endsWith('/categories'))return ok([{id:'category-1',slug:'outerwear',name:'Outerwear',types:[]}]);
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
  test(`readable collection builder at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    await installOwnerMocks(page);
    await page.goto('/studio/store/collections/new?mode=existing&fresh=1');
    await expect(page.getByRole('heading',{name:'Create Collection',exact:true})).toHaveCount(1,{timeout:20000});
    await dismissConsent(page);
    const existing=page.getByRole('button',{name:'Existing products',exact:true});
    const create=page.getByRole('button',{name:'Create new product',exact:true});
    await expect(existing).toHaveAttribute('aria-pressed','true');
    const card=page.getByRole('article').filter({hasText:lead});
    await expect(card.getByText(lead,{exact:true})).toBeVisible();
    expect(await card.getByText(lead,{exact:true}).evaluate(e=>getComputedStyle(e).textOverflow)).toBe('clip');
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`products-${width}.png`),animations:'disabled'});

    const search=page.getByRole('button',{name:'Search collection products'});
    await search.click();
    const query=page.getByPlaceholder('Search products...');
    await query.fill('Handwoven');
    await expect(page.getByRole('article')).toHaveCount(1);
    await card.getByRole('button',{name:`Select ${lead}`}).click();
    await card.getByRole('button',{name:`Set ${lead} as primary`}).click();
    await expect(card.getByRole('button',{name:`Set ${lead} as primary`})).toHaveAttribute('aria-pressed','true');
    await query.fill('');
    await search.click();
    await expect(query).toHaveCount(0);
    for(let i=1;i<=5;i++) await page.getByRole('button',{name:`Select Award ceremony product ${i}`,exact:true}).click();
    await expect(page.getByText('Selected 5/5',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Select Award ceremony product 5',exact:true})).toHaveAttribute('aria-pressed','false');

    await create.click();
    await expect(create).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('button',{name:'Create a Product'})).toBeVisible();
    await existing.click();
    await expect(card.getByRole('button',{name:`Set ${lead} as primary`})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'Next: Collection details'}).click();
    await expect(page.getByLabel('Title',{exact:true})).toBeVisible();
    await page.getByLabel('Title',{exact:true}).fill('Fixture collection title');
    const hashtag=page.getByPlaceholder('Add hashtag...');
    await expect(hashtag).toBeVisible();
    await hashtag.fill('fixtureweave');
    await expect(hashtag).toHaveCSS('box-shadow','none');
    await expect(hashtag).toHaveCSS('border-bottom-width','0px');
    await expect(hashtag).toHaveCSS('outline-style','none');
    await expect(hashtag).toHaveCSS('transform','none');
    const actions=page.locator('footer[aria-label="Collection editor actions"]');
    const surface=await actions.evaluate(element=>{const css=getComputedStyle(element);return {background:css.backgroundColor,image:css.backgroundImage,border:css.borderTopWidth,shadow:css.boxShadow};});
    expect(surface.background).toBe('rgba(0, 0, 0, 0)');
    expect(surface.image).toContain('rgb(248, 250, 252)');
    expect(surface.border).toBe('0px');
    expect(surface.shadow).toBe('none');
    const save=actions.getByRole('button',{name:'Save Draft',exact:true});
    await save.click({trial:true});
    const box=(await save.boundingBox())!;
    expect(box.y+box.height).toBeLessThanOrEqual(800-75);
    await expect(actions.getByRole('button',{name:'Back',exact:true})).toHaveText('👈');
    await actions.getByRole('button',{name:'Back',exact:true}).click({trial:true});
    await expect(actions.getByRole('button',{name:/go live|submit/i})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`details-${width}.png`),fullPage:true,animations:'disabled'});
    await actions.getByRole('button',{name:'Back',exact:true}).click();
    await expect(existing).toBeVisible();
    await expect(page.getByRole('button',{name:'Back to collections',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Back to collections',exact:true})).toHaveText('👈');
  });
}

const persistenceId='33333333-3333-4333-8333-333333333333';
const dimensions=['style','heritage','occasion','fabric','color-family','fit'].map((slug,index)=>({
  id:'dimension-'+index,slug,name:slug,isMulti:true,appliesTo:['COLLECTION','STORE_COLLECTION','PRODUCT'],
  values:[{id:`value-${index}-1`,slug:`fixture-${index}-1`,name:`Fixture ${index+1} A`},{id:`value-${index}-2`,slug:`fixture-${index}-2`,name:`Fixture ${index+1} B`}],
}));
const allFilterIds=dimensions.flatMap(dimension=>dimension.values.map(value=>value.id));
const selectedIdsForProduct=(id:string)=>dimensions.map(dimension=>dimension.values[id==='product-0'?0:1].id);
const groupedFilters=(ids:string[])=>Object.fromEntries(dimensions.map(dimension=>[dimension.id,dimension.values.filter(value=>ids.includes(value.id)).map(value=>value.id)]).filter(([,values])=>values.length));
const filterRows=(ids:string[])=>dimensions.flatMap(dimension=>dimension.values.filter(value=>ids.includes(value.id)).map(value=>({dimensionId:dimension.id,valueId:value.id})));
const persistenceProducts=products.slice(0,2).map(product=>({...product,categoryId:'category-1',categoryTypeId:'type-1',subCategoryId:'type-1',gender:'MALE',tags:[]}));
type PersistenceState={members:string[];filterIds:string[];metadata:Record<string,unknown>;initializations:number;adds:string[][];addRequests:Array<{productIds:string[];preserveClassification?:boolean}>;removeRequests:Array<{productIds:string[];preserveClassification?:boolean}>;metadataWrites:any[];hiddenTail:boolean;reorders:number;finalizes:Array<{id:string;body:any}>;detailReads:number;delayDetails:boolean;releaseDetails:()=>void;detailsBarrier:Promise<void>;mismatchOnce:boolean;membershipMismatchOnce:boolean;addFault:'false'|'partial'|'cap'|null;previousIds:string[]};
function persistenceFixture(existing=false):PersistenceState{
  let releaseDetails!:()=>void;const detailsBarrier=new Promise<void>(resolve=>{releaseDetails=resolve;});
  return {members:existing?['product-1','product-0']:[],filterIds:existing?[...allFilterIds]:[],metadata:existing?{title:'Durable private fixture',description:'Original collection description',visibility:'PRIVATE',type:'MALE',isAvailableInStore:true,categoryId:'category-1',categoryTypeId:'type-1',tags:['fixtureone','fixturetwo','fixturethree','fixturefour']}: {},initializations:0,adds:[],addRequests:[],removeRequests:[],metadataWrites:[],hiddenTail:false,reorders:0,finalizes:[],detailReads:0,delayDetails:!existing,releaseDetails,detailsBarrier,mismatchOnce:false,membershipMismatchOnce:false,addFault:null,previousIds:[]};
}
async function installPersistenceMocks(page:Page,state:PersistenceState){
  await installOwnerMocks(page);
  const response=(route:import('@playwright/test').Route,data:unknown,status=200,message?:unknown)=>route.fulfill({status,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':route.request().headers()['access-control-request-headers']??'authorization,content-type'},contentType:'application/json',body:JSON.stringify({statusCode:status,data,message})});
  await page.route(/\/categories\/filters(?:\?|$)/,route=>route.request().method()==='GET'?response(route,dimensions):route.fallback());
  await page.route(/\/categories(?:\?|$)/,route=>route.request().method()==='GET'?response(route,[{id:'category-1',slug:'outerwear',name:'Outerwear',types:[{id:'type-1',name:'Kaftan'}]}]):route.fallback());
  await page.route(new RegExp('/brands/'+brandId+'/products(?:\\?|$)'),route=>route.request().method()==='GET'?response(route,{items:persistenceProducts,total:2}):route.fallback());
  await page.route(/\/products\/product-[01](?:\?|$)/,async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    const id=new URL(route.request().url()).pathname.split('/').at(-1)!;state.detailReads++;
    if(state.delayDetails)await state.detailsBarrier;
    const ids=selectedIdsForProduct(id);return response(route,{...persistenceProducts.find(product=>product.id===id),filters:filterRows(ids),filterSelection:groupedFilters(ids),filterValueIds:ids});
  });
  await page.route(/\/tags\/approved-reuse(?:\?|$)/,route=>response(route,{items:[]}));
  await page.route(/\/store-collections\/initialize(?:\?|$)/,async route=>{
    if(route.request().method()!=='POST')return route.fallback();state.initializations++;state.metadata=route.request().postDataJSON();return response(route,{sessionId:persistenceId});
  });
  await page.route(new RegExp('/store-collections/'+persistenceId+'(?:/|\\?|$)'),async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(req.method()==='OPTIONS')return route.fallback();
    if(path.endsWith('/add-products')&&req.method()==='POST'){
      const body=req.postDataJSON();const ids=body.productIds as string[];state.adds.push(ids);state.addRequests.push(body);
      if(state.addFault==='false')return response(route,{success:false});
      if(state.addFault==='cap')return response(route,null,409,{code:'COLLECTION_MAX_MEMBERSHIP',message:'One or more products already belong to 3 collections.'});
      // The partial-success fault models a dishonest or interrupted attachment
      // acknowledgement, not the normal atomic server cap behavior.
      const attached=state.addFault==='partial'?ids.slice(0,1):ids;
      state.members=[...new Set([...state.members,...attached])];
      if(!body.preserveClassification)state.filterIds=[...new Set(state.members.flatMap(selectedIdsForProduct))];
      return response(route,{success:true});
    }
    if(path.endsWith('/remove-products')&&req.method()==='POST'){
      const body=req.postDataJSON();const ids=body.productIds as string[];state.removeRequests.push(body);state.members=state.members.filter(id=>!ids.includes(id));
      if(!body.preserveClassification)state.filterIds=[...new Set(state.members.flatMap(selectedIdsForProduct))];
      return response(route,{success:true});
    }
    if(path.endsWith('/reorder-products')&&req.method()==='PATCH'){
      state.reorders++;
      const requested=req.postDataJSON().items.sort((a:any,b:any)=>a.orderIndex-b.orderIndex).map((item:any)=>item.productId);
      // Reorder only existing members, as the real server does. Never create
      // links from an arbitrary request or mask a failed attachment.
      if(requested.length!==state.members.length||new Set(requested).size!==requested.length||requested.some((id:string)=>!state.members.includes(id)))return response(route,null,400,'Invalid member set');
      state.members=requested;return response(route,{success:true});
    }
    if(path.endsWith('/finalize')&&req.method()==='POST'){
      const body=req.postDataJSON();state.finalizes.push({id:persistenceId,body});state.previousIds=[...state.filterIds];
      state.filterIds=Array.isArray(body.collectionMetadata.filterValueIds)?body.collectionMetadata.filterValueIds:[...new Set(state.members.flatMap(selectedIdsForProduct))];
      state.metadata={...state.metadata,...body.collectionMetadata,status:body.action==='publish'?'PUBLISHED':'DRAFT'};
      return response(route,{id:persistenceId,status:state.metadata.status});
    }
    if(path.endsWith('/'+persistenceId)&&req.method()==='PATCH'){
      const body=req.postDataJSON();state.metadataWrites.push(body);state.metadata={...state.metadata,...body};
      if(Array.isArray(body.filterValueIds))state.filterIds=body.filterValueIds;
      return response(route,{id:persistenceId,status:state.metadata.status||'DRAFT'});
    }
    if(path.endsWith('/'+persistenceId)&&req.method()==='GET'){
      const ids=state.mismatchOnce&&state.finalizes.length===1?(state.mismatchOnce=false,state.previousIds):state.filterIds;
      const visibleMembers=state.membershipMismatchOnce&&state.finalizes.length===1?(state.membershipMismatchOnce=false,[]):state.members;
      const storedStatus=state.metadata.status||'DRAFT';
      const rawMembers=state.hiddenTail?[...state.members,'hidden-archived-product']:state.members;
      const membershipLinks=rawMembers.map((id,index)=>({productId:id,orderIndex:index,isPrimary:id==='product-0'}));
      return response(route,{...state.metadata,id:persistenceId,status:storedStatus,storedStatus,filterSelection:groupedFilters(ids),filters:filterRows(ids),filterValueIds:ids,membershipLinks,products:visibleMembers.map((id,index)=>({id:`link-${id}`,collectionId:persistenceId,productId:id,orderIndex:index,isPrimary:id==='product-0',product:persistenceProducts.find(product=>product.id===id)}))});
    }
    return route.fallback();
  });
}
async function enterCollectionDetails(page:Page){
  await page.getByRole('button',{name:'Next: Collection details'}).click();
  await expect(page.getByLabel('Title',{exact:true})).toBeVisible();
}
async function assertSavedDetails(page:Page,expectCount:number){
  await expect(page.getByRole('button',{name:'Set Award ceremony product 1 as primary'})).toHaveAttribute('aria-pressed','true');
  await enterCollectionDetails(page);
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Durable private fixture');
  await expect(page.getByLabel('Description',{exact:true})).toHaveValue('Original collection description');
  await expect(page.getByRole('button',{name:'Private',exact:true})).toBeVisible();
  for(const tag of ['fixtureone','fixturetwo','fixturethree','fixturefour'])await expect(page.getByText('#'+tag,{exact:true})).toBeVisible();
  if(expectCount){
    await expect(page.getByText(`${expectCount} selected`,{exact:true})).toBeVisible();
    for(const dimension of dimensions)await expect(page.getByText(dimension.values.map(value=>value.name).join(', '),{exact:true})).toBeVisible();
  }else await expect(page.getByText(/^\d+ selected$/)).toHaveCount(0);
}

test('inherited collection draft omits a premature empty override and reopens with twelve durable style details in a fresh browser',async({page,browser})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture();await installPersistenceMocks(page,state);
  await page.goto('/studio/store/collections/new?mode=existing&fresh=1');await dismissConsent(page);
  await page.getByRole('button',{name:`Select ${lead}`,exact:true}).click();
  await page.getByRole('button',{name:'Select Award ceremony product 1',exact:true}).click();
  await page.getByRole('button',{name:'Set Award ceremony product 1 as primary'}).click();
  await enterCollectionDetails(page);await expect.poll(()=>state.detailReads).toBeGreaterThan(0);
  await expect(page.getByText('12 selected',{exact:true})).toHaveCount(0);
  await page.getByLabel('Title',{exact:true}).fill('Durable private fixture');await page.getByLabel('Description',{exact:true}).fill('Original collection description');
  await page.getByRole('button',{name:'Public',exact:true}).click();await page.getByRole('menuitem',{name:'Private',exact:true}).click();
  const hashtag=page.getByPlaceholder('Add hashtag...');for(const tag of ['fixtureone','fixturetwo','fixturethree','fixturefour']){await hashtag.fill(tag);await hashtag.press('Enter');}
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect.poll(()=>state.finalizes.length).toBe(1);state.releaseDetails();state.delayDetails=false;
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.initializations).toBe(1);expect(state.adds).toHaveLength(1);expect(state.members).toEqual(['product-1','product-0']);
  expect(state.finalizes[0].body.action).toBe('draft');expect(state.finalizes[0].body.collectionMetadata).not.toHaveProperty('filterValueIds');
  expect(state.filterIds.slice().sort()).toEqual(allFilterIds.slice().sort());
  const fresh=await browser.newContext({viewport:{width:390,height:820}});
  try{const reopened=await fresh.newPage();await installPersistenceMocks(reopened,state);await reopened.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(reopened);await assertSavedDetails(reopened,12);}finally{await fresh.close();}
});

test('manual clear is explicit; ambiguous durable verification preserves the same editor and retry confirms that draft',async({page,browser})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);state.mismatchOnce=true;await installPersistenceMocks(page,state);
  await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(page);await assertSavedDetails(page,12);
  const clears=page.getByRole('button',{name:/^Clear (Style details|Cultural vibe|Where would you wear it\?|Fabric|Color family|Fit)$/i});
  await expect(clears).toHaveCount(6);for(let i=0;i<6;i++)await clears.first().click();
  await expect(page.getByText('12 selected',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page.getByText('Draft style details could not be confirmed. Keep this editor open and retry saving.')).toBeVisible();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Durable private fixture');await expect(page).toHaveURL(new RegExp('collectionId='+persistenceId));
  await expect(page.getByText('12 selected',{exact:true})).toHaveCount(0);expect(state.finalizes[0].body.collectionMetadata.filterValueIds).toEqual([]);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();await expect.poll(()=>state.finalizes.length).toBe(2);
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.finalizes.every(call=>call.id===persistenceId&&call.body.action==='draft'&&call.body.collectionMetadata.filterValueIds.length===0)).toBe(true);
  expect(state.initializations).toBe(0);expect(state.adds).toEqual([]);
  const fresh=await browser.newContext({viewport:{width:390,height:820}});
  try{const reopened=await fresh.newPage();await installPersistenceMocks(reopened,state);await reopened.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(reopened);await assertSavedDetails(reopened,0);}finally{await fresh.close();}
});


async function fillPrivateCollection(page:Page,title='Durable private fixture'){
  await enterCollectionDetails(page);
  await page.getByLabel('Title',{exact:true}).fill(title);
  await page.getByLabel('Description',{exact:true}).fill('Original collection description');
  await page.getByRole('button',{name:'Public',exact:true}).click();
  await page.getByRole('menuitem',{name:'Private',exact:true}).click();
  const hashtag=page.getByPlaceholder('Add hashtag...');
  for(const tag of ['fixtureone','fixturetwo','fixturethree','fixturefour']){await hashtag.fill(tag);await hashtag.press('Enter');}
}

for(const fault of ['false','partial','cap'] as const){
  test(`collection ${fault} attachment cannot report saved or finalize; explicit retry uses same authoritative draft`,async({page})=>{
    await page.setViewportSize({width:390,height:820});const state=persistenceFixture();state.delayDetails=false;state.addFault=fault;
    await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?mode=existing&fresh=1');await dismissConsent(page);
    await page.getByRole('button',{name:`Select ${lead}`,exact:true}).click();
    await page.getByRole('button',{name:'Select Award ceremony product 1',exact:true}).click();
    await page.getByRole('button',{name:'Set Award ceremony product 1 as primary'}).click();
    await fillPrivateCollection(page);
    if(fault==='cap') {
      await expect(page.getByText('12 selected',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:/go live/i}).click();
    } else await page.getByRole('button',{name:'Save Draft',exact:true}).click();
    const message=fault==='cap'?'One or more products already belong to 3 collections.':'Collection products could not be confirmed. Keep this editor open and retry saving.';
    await expect(page.getByText(message,{exact:true})).toBeVisible({timeout:30000});
    await expect(page.getByRole('button',{name:'Save Draft',exact:true})).toBeEnabled();
    await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Durable private fixture');
    await expect(page).toHaveURL(/studio\/store\/collections\/new/);
    expect(state.initializations).toBe(1);expect(state.adds).toEqual([['product-1','product-0']]);
    expect(state.reorders).toBe(0);expect(state.finalizes).toHaveLength(0);
    expect(state.members).toEqual(fault==='partial'?['product-1']:[]);
    if(fault!=='cap'){
      state.addFault=null;
      await page.getByRole('button',{name:'Save Draft',exact:true}).click();
      await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
      expect(state.initializations).toBe(1);expect(state.finalizes).toHaveLength(1);
      expect(state.finalizes[0].id).toBe(persistenceId);expect(state.members).toEqual(['product-1','product-0']);
      expect(state.adds[1]).toEqual(fault==='partial'?['product-0']:['product-1','product-0']);
    }
  });
}

test('matching filters alone cannot confirm Save if authoritative post-finalize membership is absent',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture();state.delayDetails=false;state.membershipMismatchOnce=true;
  await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?mode=existing&fresh=1');await dismissConsent(page);
  await page.getByRole('button',{name:`Select ${lead}`,exact:true}).click();
  await page.getByRole('button',{name:'Select Award ceremony product 1',exact:true}).click();
  await page.getByRole('button',{name:'Set Award ceremony product 1 as primary'}).click();
  await fillPrivateCollection(page);await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page.getByText('Collection products could not be confirmed. Keep this editor open and retry saving.',{exact:true})).toBeVisible({timeout:30000});
  expect(state.finalizes).toHaveLength(1);expect(state.filterIds.slice().sort()).toEqual(allFilterIds.slice().sort());
  await expect(page).toHaveURL(/studio\/store\/collections\/new/);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.initializations).toBe(1);expect(state.adds).toHaveLength(1);expect(state.finalizes).toHaveLength(2);
  expect(state.finalizes.every(call=>call.id===persistenceId&&call.body.action==='draft')).toBe(true);
});

test('genuine returned child selection keeps committed links and attaches missing membership only on explicit Save',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);
  state.members=['product-0'];state.filterIds=selectedIdsForProduct('product-0');
  await installPersistenceMocks(page,state);
  await page.addInitScript(({id})=>sessionStorage.setItem('store-collection-created:'+id+':product-1','created'),{id:persistenceId});
  await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=new&productId=product-1&createdProductId=product-1');await dismissConsent(page);
  await expect(page.getByRole('button',{name:'Create new product',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'Select Award ceremony product 1',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByText('Selected 2/5',{exact:true})).toBeVisible();
  expect(state.adds).toEqual([]);expect(state.members).toEqual(['product-0']);expect(state.finalizes).toHaveLength(0);
  await page.getByRole('button',{name:'Set Award ceremony product 1 as primary'}).click();
  await fillPrivateCollection(page);expect(state.adds).toEqual([]);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.initializations).toBe(0);expect(state.adds).toEqual([['product-1']]);expect(state.members).toEqual(['product-1','product-0']);
  expect(state.finalizes).toHaveLength(1);expect(state.finalizes[0].id).toBe(persistenceId);
});


test('Go Live uses the same already attached current draft and verifies public publication without duplicate membership',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);state.addFault='cap';
  await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(page);await assertSavedDetails(page,12);
  await page.getByRole('button',{name:'Private',exact:true}).click();await page.getByRole('menuitem',{name:'Public',exact:true}).click();
  await page.getByRole('button',{name:/go live/i}).click();
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.initializations).toBe(0);expect(state.adds).toEqual([]);expect(state.members).toEqual(['product-1','product-0']);
  expect(state.finalizes).toHaveLength(1);expect(state.finalizes[0]).toMatchObject({id:persistenceId,body:{action:'publish',collectionMetadata:{visibility:'PUBLIC'}}});
  expect(state.finalizes[0].body.collectionMetadata.filterValueIds.slice().sort()).toEqual(allFilterIds.slice().sort());
  expect(state.metadata.status).toBe('PUBLISHED');expect(state.metadata.visibility).toBe('PUBLIC');
});


test('owner-only raw membership exposes a hidden trailing link and prevents any silent edit or deletion',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);state.hiddenTail=true;
  await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(page);await assertSavedDetails(page,12);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page.getByText('This collection has hidden or archived linked products. Review those links before saving.',{exact:true})).toBeVisible({timeout:30000});
  expect(state.initializations).toBe(0);expect(state.adds).toEqual([]);expect(state.removeRequests).toEqual([]);expect(state.reorders).toBe(0);expect(state.metadataWrites).toEqual([]);expect(state.finalizes).toEqual([]);
  expect(state.hiddenTail).toBe(true);expect(state.members).toEqual(['product-1','product-0']);
  await expect(page).toHaveURL(new RegExp('collectionId='+persistenceId));
});

test('published edit preserves deliberate manual classifiers through actual membership derivation',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);state.metadata.status='PUBLISHED';state.filterIds=[allFilterIds[0]];
  await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(page);
  const oldProduct=page.getByRole('button',{name:`Select ${lead}`,exact:true});
  await expect(oldProduct).toHaveAttribute('aria-pressed','true');await oldProduct.click();
  await expect(oldProduct).toHaveAttribute('aria-pressed','false');await enterCollectionDetails(page);
  await expect(page.getByText('1 selected',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.metadataWrites).toHaveLength(1);expect(state.metadataWrites[0].filterValueIds).toEqual([allFilterIds[0]]);
  expect(state.removeRequests).toEqual([{productIds:['product-0'],preserveClassification:true}]);
  expect(state.members).toEqual(['product-1']);expect(state.filterIds).toEqual([allFilterIds[0]]);expect(state.finalizes).toEqual([]);
});


test('draft edit retains explicit empty classifiers during a deliberate membership change',async({page})=>{
  await page.setViewportSize({width:390,height:820});const state=persistenceFixture(true);state.filterIds=[];
  await installPersistenceMocks(page,state);await page.goto('/studio/store/collections/new?collectionId='+persistenceId+'&mode=edit');await dismissConsent(page);
  const oldProduct=page.getByRole('button',{name:`Select ${lead}`,exact:true});
  await expect(oldProduct).toHaveAttribute('aria-pressed','true');await oldProduct.click();await enterCollectionDetails(page);
  await expect(page.getByText(/^\d+ selected$/)).toHaveCount(0);
  await page.getByRole('button',{name:'Save Draft',exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\?view=collections$/, {timeout:30000});
  expect(state.removeRequests).toEqual([{productIds:['product-0'],preserveClassification:true}]);
  expect(state.members).toEqual(['product-1']);expect(state.filterIds).toEqual([]);expect(state.finalizes).toHaveLength(1);
  expect(state.finalizes[0].body.collectionMetadata.filterValueIds).toEqual([]);
});

for(const theme of ['light','dark'] as const) test(`Brand collection selected badge, product and active step are neutral (${theme})`,async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await installOwnerMocks(page,theme);
  const unexpectedWrites:string[]=[];
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(['POST','PATCH','PUT','DELETE'].includes(request.method())&&/(collections|products|presign|finalize)/i.test(path)) unexpectedWrites.push(path);
  });
  await page.goto('/studio/store/collections/new?mode=existing&fresh=1');await dismissConsent(page);
  const card=page.getByRole('article').filter({hasText:lead});
  const select=card.getByRole('button',{name:`Select ${lead}`});
  await expect(select).toBeVisible();await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference',theme);
  const assertNeutral=async (locator:import('@playwright/test').Locator)=>{
    await expect(locator).toBeVisible();
    await expect.poll(()=>locator.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.backgroundColor='var(--text-primary)';probe.style.color='var(--surface-primary)';
      el.append(probe);
      const css=getComputedStyle(el),expected=getComputedStyle(probe);
      const neutral=css.backgroundColor===expected.backgroundColor&&css.color===expected.color&&css.color!==css.backgroundColor;
      probe.remove();return neutral;
    })).toBe(true);
  };
  const step=page.locator('button[aria-current="step"]');
  await assertNeutral(step.locator('span').first());
  // The badge contains an SVG and a leading JSX text space. Playwright
  // regex filters match raw text; allow only surrounding whitespace.
  const badge=card.locator('span').filter({hasText:/^\s*Selected\s*$/});
  await expect(badge).toHaveCount(0);
  await select.press('Space');await expect(select).toHaveAttribute('aria-pressed','true');
  await assertNeutral(select);
  await expect(badge).toHaveCount(1);await assertNeutral(badge);
  await expect(select).toBeFocused();
  await select.press('Space');await expect(select).toHaveAttribute('aria-pressed','false');
  await expect(badge).toHaveCount(0);
  expect(unexpectedWrites).toEqual([]);
  await noHorizontalOverflow(page);
});
