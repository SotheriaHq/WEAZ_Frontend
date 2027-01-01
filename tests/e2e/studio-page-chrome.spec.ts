import { expect, test, type Locator, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4188';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const names=['Handwoven ceremony collection with a deliberately long complete label','Indigo after-hours wardrobe collection with a second long title'];
const collections=names.map((title,i)=>({
  id:`collection-${i}`,title,name:title,status:i===0?'PUBLISHED':'DRAFT',storedStatus:i===0?'PUBLISHED':'DRAFT',
  visibility:'PUBLIC',owner:{id:brandId,firstName:'Fixture'},coverImage:cover,isAvailableInStore:true,linkedProductCount:2,
  catalogEligibleProductCount:i===0?2:0,updatedAt:'2026-01-01T16:00:00Z',
}));
const liveProductId='33333333-3333-4333-8333-333333333333';
const liveProduct={id:liveProductId,brandId,name:'Navy handwoven ceremony garment with a deliberately long readable title',title:'Navy handwoven ceremony garment with a deliberately long readable title',description:'Synthetic product',price:82000,currency:'NGN',totalStock:6,isActive:true,publicationStatus:'PUBLISHED',images:[cover],thumbnail:cover,variants:[],sizes:[],colors:[],brand:{id:brandId,name:'Fixture Atelier',ownerId:brandId,isStoreOpen:true}};
type UnpublishFixture={draft:boolean;calls:unknown[];unexpectedWrites:string[];nonowner?:boolean;guardRows?:boolean};
type CollectionFlowFixture={unexpectedWrites:string[];requests:{brandPath:string;collectionId:string|null}[]};
const flowCollectionNames={many:names[0],draft:names[1],single:'One garment collection',empty:'Empty collection'};
const flowCollections=[
  {...collections[0],previewImages:[{url:cover},{url:banner},{url:cover.replace('65465e','456654')}]},
  collections[1],
  {...collections[0],id:'collection-single',title:flowCollectionNames.single,name:flowCollectionNames.single,linkedProductCount:1,catalogEligibleProductCount:1,previewImages:[{url:cover}]},
  {...collections[0],id:'collection-empty',title:flowCollectionNames.empty,name:flowCollectionNames.empty,linkedProductCount:0,catalogEligibleProductCount:0,coverImage:undefined,previewImages:[]},
];
const flowSecondProduct={...liveProduct,id:'55555555-5555-4555-8555-000000000001',name:'Second synthetic garment',title:'Second synthetic garment',images:[banner],thumbnail:banner};
const flowStoreDistractor={...liveProduct,id:'55555555-5555-4555-8555-000000000099',name:'Unlinked Store distractor garment',title:'Unlinked Store distractor garment'};
async function installOwnerMocks(page:Page, initialMode: "loaded" | "empty" | "failed" = "loaded",liveProducts=false,theme?: "light" | "dark",pagedProducts=false,unpublishFixture?:UnpublishFixture,collectionFlow?:CollectionFlowFixture){
  let mode = initialMode;
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify(liveProducts?{sub:brandId,sid:'22222222-2222-4222-8222-222222222222',authVersion:1,role:'User'}:{sub:brandId})).toString('base64url')+'.sig';
  const profile={...user,...(theme?{themePreference:theme}:{}),...(unpublishFixture?.nonowner?{brandMemberships:[{...user.brandMemberships[0],role:'CATALOG_MANAGER',isOwner:false}]}:{})};
  await page.addInitScript(({profile,tokenValue,initialTheme})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',initialTheme);
    localStorage.setItem('wiez.theme',initialTheme);
  },{profile,tokenValue:token,initialTheme:theme??'light'});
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
    if(unpublishFixture&&req.method()==='POST'&&path.endsWith('/products/bulk/unpublish')){
      const payload=req.postDataJSON();unpublishFixture.calls.push(payload);
      if(JSON.stringify(payload)!==JSON.stringify({productIds:[liveProductId]}))return route.abort();
      unpublishFixture.draft=true;
      return ok({requestedCount:1,unpublishedCount:1,failedCount:0,successIds:[liveProductId],failures:[]});
    }
    if((unpublishFixture||collectionFlow)&&req.method()==='POST'&&path===`/brands/${brandId}/subscription/notice`)return ok({notice:null});
    if(!['GET','HEAD'].includes(req.method())&&!path.endsWith('/auth/refresh')){
      unpublishFixture?.unexpectedWrites.push(req.method()+' '+path);
      collectionFlow?.unexpectedWrites.push(req.method()+' '+path);return route.abort();
    }
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:profile,...profile});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/verification'))return ok({verificationStatus:'APPROVED'});
    if(path.endsWith('/store-collections/user/'+brandId)){
      if(mode==='failed')return route.fulfill({status:500,headers,contentType:'application/json',body:'{"message":"Fixture failure"}'});
      return ok({items:mode==='empty'?[]:collectionFlow?flowCollections:collections,hasNextPage:false});
    }
    if(collectionFlow&&path.endsWith('/store-collections/collection-1'))return ok({...flowCollections[1],products:[],items:[]});
    if(path.includes('/custom-orders/queue/brands/')) return ok({brandId,counts:{PENDING:0,UP_NEXT:0,ACTIVE:0,IN_DELIVERY:0},capacity:{tierKey:'STANDARD',active:1,inDelivery:1,queueJumpAllowed:false},queueJumpEnabled:false,intakeBlocked:false,intakeAllowed:true,jumpAvailable:false,openOrderCount:0,serverNow:'2026-12-24T10:00:00Z'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.endsWith('/dashboard/analytics'))return ok({currency:'NGN',salesChart:[{date:'2026-12-01',amount:12300}],topProducts:[],recentOrders:[]});
    if(path.endsWith('/dashboard/overview'))return ok({currency:'NGN',totalRevenue:0,totalOrders:0,actionRequired:[]});
    if(collectionFlow&&/\/brands\/[^/]+\/products$/.test(path)&&!path.endsWith('/brands/'+brandId+'/products')){
      collectionFlow.requests.push({brandPath:path,collectionId:url.searchParams.get('collectionId')});
      return route.fulfill({status:404,headers,contentType:'application/json',body:'{"message":"Unknown fixture brand"}'});
    }
    if(liveProducts&&path.endsWith('/brands/'+brandId+'/products')){
      if(collectionFlow){
        const selected=url.searchParams.get('collectionId');
        collectionFlow.requests.push({brandPath:path,collectionId:selected});
        if(selected!==null&&!['collection-0','collection-single','collection-empty'].includes(selected)){
          return route.fulfill({status:404,headers,contentType:'application/json',body:'{"message":"Unknown fixture collection"}'});
        }
        const items=selected===null?[flowStoreDistractor]:selected==='collection-0'?[liveProduct,flowSecondProduct]:selected==='collection-single'?[liveProduct]:[];
        return ok({items,total:items.length,nextCursor:null});
      }
      if(pagedProducts){
        let rows=Array.from({length:13},(_,i)=>({...liveProduct,id:i===0?liveProductId:`55555555-5555-4555-8555-${String(i).padStart(12,'0')}`,name:`Fixture product ${i+1}`,title:`Fixture product ${i+1}`,...(i===0&&unpublishFixture?.draft?{isActive:false,publicationStatus:'DRAFT'}:{}),...(unpublishFixture?.guardRows&&i===1?{brandId:'99999999-9999-4999-8999-999999999999'}:{}),...(unpublishFixture?.guardRows&&i===2?{brandId:undefined}:{}),...(unpublishFixture?.guardRows&&i===3?{isActive:false,publicationStatus:'DRAFT'}:{})}));
        if(unpublishFixture&&url.searchParams.get('isActive')==='true')rows=rows.filter(row=>row.isActive);
        if(unpublishFixture&&url.searchParams.get('publicationStatus')==='DRAFT')rows=rows.filter(row=>row.publicationStatus==='DRAFT');
        const pageNumber=Number(url.searchParams.get('page')??1);
        const limit=Number(url.searchParams.get('limit')??12);
        return ok({items:rows.slice((pageNumber-1)*limit,pageNumber*limit),total:rows.length,nextCursor:null});
      }
      const q=(url.searchParams.get('search')??'').toLowerCase();
      if(q==='n'){await new Promise(resolve=>setTimeout(resolve,500));return ok({items:[{...liveProduct,id:'44444444-4444-4444-8444-444444444444',name:'Navy stale response'}],total:1,nextCursor:null});}
      const others=Array.from({length:9},(_,i)=>({...liveProduct,id:`55555555-5555-4555-8555-${String(i+1).padStart(12,'0')}`,name:`Navy garment ${i+1} with a fully readable title`}));
      const items=(!q||liveProduct.name.toLowerCase().includes(q))&&url.searchParams.get('publicationStatus')!=='DRAFT'?[liveProduct,...others]:[];
      return ok({items,total:items.length,nextCursor:null});
    }
    if(liveProducts&&path.endsWith('/products/'+liveProductId))return ok(liveProduct);
    if(path.endsWith('/products')||path.includes('/orders')||path.includes('/custom-orders')||path.includes('/customer'))return ok({items:[],total:0,limit:20,summary:{},settings:{effectiveMinimumOrders:1}});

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

const assertHeading = async (page: Page, name: string) => {
  const heading=page.getByRole('heading',{name,exact:true});
  await expect(heading).toHaveCount(1);
  expect(await heading.evaluate(node=>getComputedStyle(node).position)).toBe('absolute');
};
for (const width of [320,390,1440]) {
  for (const embedded of width === 1440 ? [false] : [false,true]) {
    const suffix=embedded?'&surface=mobile-app':'';
    test(`Studio root chrome and Store actions at ${width}px ${embedded?'native WebView':'browser'}`,async({page},info)=>{
      await page.setViewportSize({width,height:820});
      await installOwnerMocks(page);
      if(embedded) await page.addInitScript(()=>{ document.addEventListener('DOMContentLoaded',()=>{ document.documentElement.dataset.nativeOrdersInfo='true';document.documentElement.dataset.nativeStoreVerification='true'; }); });
      await page.goto('/studio?tab=analytics'+suffix);
      await dismissConsent(page);
      await expect(page.getByRole('group',{name:'Analytics period'})).toBeVisible({timeout:25000});
      await dismissConsent(page);
      await assertHeading(page,'Analytics');
      if(!embedded) await expect(page.locator('nav').getByText('Analytics',{exact:true}).first()).toBeVisible();
      await page.getByRole('button',{name:'7 Days',exact:true}).click();
      await expect(page.getByRole('button',{name:'7 Days',exact:true})).toHaveAttribute('aria-pressed','true');
      await noHorizontalOverflow(page);
      await page.goto('/studio?tab=orders'+suffix);
      await expect(page.getByRole('navigation',{name:'Order types'})).toBeVisible({timeout:25000});
      await assertHeading(page,'Orders');
      if(embedded) {
        await expect(page.getByRole('button',{name:'About orders',exact:true})).toBeHidden();
        await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wiez:studio-orders-info-open')));
      } else {
        const infoButton=page.getByRole('button',{name:'About orders',exact:true});
        await expect(infoButton).toHaveCount(1); await infoButton.click();
      }
      const dialog=page.getByRole('dialog',{name:'About orders'});
      await expect(dialog).toBeVisible(); await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await expect(dialog).not.toBeVisible();
      await page.getByRole('link',{name:'Custom',exact:true}).click();
      await expect(page.getByRole('link',{name:'Custom',exact:true})).toHaveAttribute('aria-current','page');
      await page.getByRole('button',{name:'Search and sort custom orders'}).click();
      await expect(page.getByRole('region',{name:'Queue search and sort'})).toBeVisible();
      if(embedded) await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wiez:studio-orders-info-open')));
      else await page.getByRole('button',{name:'About orders',exact:true}).click();
      await expect(page.getByRole('dialog',{name:'About orders'})).toBeVisible();
      await page.getByRole('dialog',{name:'About orders'}).getByRole('button',{name:'Close',exact:true}).click();
      await noHorizontalOverflow(page);
      await page.goto('/studio?tab=store'+suffix);
      const row=page.getByTestId('studio-store-first-row');
      await expect(row).toBeVisible({timeout:25000});
      const views=row.getByRole('navigation',{name:'Store views'});
      const controls=[views.getByRole('link',{name:'Collections',exact:true}),views.getByRole('link',{name:'Products',exact:true}),row.getByRole('button',{name:'Open create menu'}),row.getByRole('button',{name:/Search, filter and sort/})];
      await expect(controls[1]).toHaveAttribute('aria-current','page');
      await expect(controls[0]).not.toHaveAttribute('aria-current','page');
      await expect(controls[0]).toHaveCSS('border-bottom-width','2px');
      const bounds=await Promise.all(controls.map(async el=>{const b=await el.boundingBox();if(!b)throw Error('Missing store control');return b;}));
      expect(bounds[0].x+bounds[0].width).toBeLessThanOrEqual(bounds[1].x+2);
      expect(bounds[1].x+bounds[1].width).toBeLessThanOrEqual(bounds[2].x+2);
      expect(bounds[3].x-bounds[2].x-bounds[2].width).toBeLessThanOrEqual(8);
      expect(Math.abs((bounds[0].y+bounds[0].height/2)-(bounds[2].y+bounds[2].height/2))).toBeLessThan(4);
      expect((await row.boundingBox())!.height).toBeLessThanOrEqual(52);
      await expect(row.getByRole('button',{name:'Analytics',exact:true})).toHaveCount(0);
      const analytics=page.locator('button[aria-label="Analytics"][aria-expanded]');
      await expect(analytics).toBeVisible();
      await analytics.click();await expect(analytics).toHaveAttribute('aria-expanded','true');
      await page.getByRole('button',{name:'Close Analytics',exact:true}).click();await expect(analytics).toHaveAttribute('aria-expanded','false');
      await controls[2].click();await expect(page.getByRole('group',{name:'Create catalog items'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Create Product',exact:true})).toBeVisible();
      await expect(page.getByRole('button',{name:'Create Collection',exact:true})).toBeVisible();
      await expect(page.getByText(/Create Look|Layout Mode/)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await controls[3].click();await expect(page.getByRole('dialog',{name:'Filter products'})).toBeVisible();
      await page.keyboard.press('Escape');
      await noHorizontalOverflow(page);
      await page.screenshot({path:info.outputPath('store-first-row.png'),animations:'disabled'});
    });
  }
}


test.describe('Embedded Store touch filter stability', () => {
  test.use({ isMobile: true, hasTouch: true });
  for (const width of [320, 390]) {
    test(`can tap, change, dismiss and reopen the filter at ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 730 });
      await installOwnerMocks(page);
      await page.goto('/studio?surface=mobile-app&tab=store');
      const trigger = page.getByTestId('studio-store-first-row').getByRole('button', { name: /Search, filter and sort/ });
      await expect(trigger).toBeVisible({ timeout: 25000 });
      await trigger.tap();
      const dialog = page.getByRole('dialog', { name: 'Filter products' });
      await expect(dialog).toBeVisible();
      const before = await dialog.boundingBox();
      const drafts = dialog.getByRole('button', { name: 'Product Drafts', exact: true });
      await drafts.tap();
      await expect(drafts).toHaveAttribute('aria-pressed', 'true');
      await expect(dialog).toBeVisible();
      const after = await dialog.boundingBox();
      expect(Math.abs(before!.y - after!.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(before!.height - after!.height)).toBeLessThanOrEqual(2);
      const price = dialog.getByRole('button', { name: 'Price low-high', exact: true });
      await price.tap();
      await expect(price).toHaveAttribute('aria-pressed', 'true');
      await page.screenshot({ path: info.outputPath('store-filter-touch.png'), animations: 'disabled' });
      await dialog.getByRole('button', { name: 'Show results' }).tap();
      await expect(dialog).toBeHidden();
      await trigger.tap();
      await expect(drafts).toHaveAttribute('aria-pressed', 'true');
      await expect(price).toHaveAttribute('aria-pressed', 'true');
      await dialog.getByRole('button', { name: 'Clear all' }).tap();
      await dialog.getByRole('button', { name: 'Show results' }).tap();
      await expect(dialog).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await noHorizontalOverflow(page);
    });
  }
});

for(const width of [320,360,390,430]){
 test(`Studio live product search preserves filter and background geometry at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:850});await installOwnerMocks(page,'loaded',true);
  await page.goto('/studio?tab=store');await dismissConsent(page);
  const background=page.getByTestId('studio-store-first-row');await expect(background).toBeVisible({timeout:25000});
  await background.getByRole('button',{name:/Search, filter and sort/}).click();
  const dialog=page.getByRole('dialog',{name:'Filter products'});const search=dialog.getByRole('combobox',{name:'Search'});await expect(search).toBeVisible();
  const area=dialog.getByTestId('studio-live-search-results');const group=dialog.getByRole('group',{name:'Status',exact:true});
  const targets=[background,dialog,area,group];const before=await Promise.all(targets.map(x=>x.boundingBox()));
  const stable=async()=>{const after=await Promise.all(targets.map(x=>x.boundingBox()));for(let i=0;i<targets.length;i++)for(const axis of ['x','y','width','height'] as const)expect(Math.abs(before[i]![axis]-after[i]![axis])).toBeLessThanOrEqual(2);await noHorizontalOverflow(page);};
  await search.fill('N');await page.waitForTimeout(300);await search.fill('Navy');
  const option=dialog.getByRole('option',{name:/Navy handwoven ceremony garment/});await expect(option).toBeVisible();await stable();
  await page.waitForTimeout(550);await expect(dialog.getByRole('option',{name:'Navy stale response'})).toHaveCount(0);
  const scrollBefore=await page.evaluate(()=>window.scrollY);for(let i=0;i<8;i++)await search.press('ArrowDown');
  await expect(dialog.getByRole('option',{name:/Navy garment 7/})).toHaveAttribute('aria-selected','true');
  expect(await area.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);expect(Math.abs(await page.evaluate(()=>window.scrollY)-scrollBefore)).toBeLessThanOrEqual(2);await stable();
  const text=option.getByText(liveProduct.name,{exact:true});await expect(text).toBeVisible();
  expect(await text.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await search.fill('missing');await expect(dialog.getByText('No matching products.')).toBeVisible();await stable();
  await search.fill('Navy');await expect(option).toBeVisible();
  await group.getByRole('button',{name:'Product Drafts'}).click();await expect(dialog.getByText('No matching products.')).toBeVisible();await stable();
  await group.getByRole('button',{name:'All',exact:true}).click();await expect(option).toBeVisible();await stable();
  await search.focus();await search.press('ArrowDown');await expect(option).toHaveAttribute('aria-selected','true');await search.press('Enter');
  await expect(page).toHaveURL(new RegExp('/studio/store/products/'+liveProductId+'$'));
  await expect(page.getByRole('heading',{name:liveProduct.name,exact:true})).toBeVisible({timeout:15000});
 });
}

test.describe('Desktop Studio neutral navigation',()=> {
  test.use({ serviceWorkers:'block' });
  for (const theme of ['light','dark'] as const) {
    test(`Studio desktop current section is neutral without clipping or route changes (${theme})`,async({page})=>{
      await page.setViewportSize({width:1363,height:936});
      await installOwnerMocks(page,'loaded',false,theme);
      const writes:string[]=[];
      const mockedNoticeClaims:unknown[]=[];
      await page.route('**/*',async route=>{
        const req=route.request(), path=new URL(req.url()).pathname;
        // Existing Studio shell claims its subscription notice on owner boot.
        // Stub only the exact synthetic actor's empty claim, never send it.
        // Dismissal, billing changes and every other mutation remain rejected.
        if(req.method()==='POST'&&path===`/brands/${brandId}/subscription/notice`){
          const payload=req.postDataJSON();
          if(payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.keys(payload).length===0){
            mockedNoticeClaims.push(payload);
            return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,
              'access-control-allow-credentials':'true'},contentType:'application/json',
              body:JSON.stringify({statusCode:200,message:'OK',data:{notice:null}})});
          }
        }
        if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh')){
          writes.push(req.method()+' '+path);return route.abort();
        }
        return route.fallback();
      });
      await page.goto('/studio?tab=analytics');
      await dismissConsent(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
      const nav=page.getByRole('navigation',{name:'Studio sections',exact:true});
      const analytics=nav.getByRole('button',{name:'Analytics',exact:true});
      const orders=nav.getByRole('button',{name:'Orders',exact:true});
      await expect(analytics).toHaveAttribute('aria-current','page');
      await expect(orders).toBeEnabled();
      const offsets=()=>nav.getByRole('button').evaluateAll(nodes=>nodes.map(n=>{
        const e=n as HTMLElement;return [e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight];
      }));
      const baseline=await offsets();
      const verify=async(chosen:typeof analytics,other:typeof analytics)=>{
        await expect(chosen).toHaveAttribute('aria-current','page');
        await expect(other).not.toHaveAttribute('aria-current','page');
        await expect(chosen).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
        await expect(chosen).toHaveCSS('background-image','none');
        await expect(chosen).toHaveCSS('box-shadow','none');
        await expect(chosen).toHaveCSS('scale','1.04');
        await expect.poll(()=>chosen.evaluate(e=>parseFloat(getComputedStyle(e).webkitTextStrokeWidth))).toBeGreaterThan(0);
        await expect.poll(()=>other.evaluate(e=>parseFloat(getComputedStyle(e).webkitTextStrokeWidth))).toBe(0);
        expect(await offsets()).toEqual(baseline);
        const safe=await nav.evaluate(node=>{
          const aside=node.closest('aside');if(!aside)return false;
          const frame=aside.getBoundingClientRect(), rs=[...node.querySelectorAll('button')].map(x=>x.getBoundingClientRect());
          return rs.every((r,i)=>r.left>=frame.left-1&&r.right<=frame.right+1&&r.top>=frame.top-1&&r.bottom<=frame.bottom+1&&(i===0||r.top>=rs[i-1].bottom-1));
        });
        expect(safe).toBe(true);
      };
      await verify(analytics,orders);
      await orders.focus();await expect(orders).toBeFocused();await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/studio\?tab=orders$/);
      await expect(page.getByRole('navigation',{name:'Order types'})).toBeVisible();
      await orders.evaluate(e=>(e as HTMLElement).blur());
      await verify(orders,analytics);
      await analytics.focus();await expect(analytics).toBeFocused();await page.keyboard.press('Space');
      await expect(page).toHaveURL(/\/studio\?tab=analytics$/);
      await expect(page.getByRole('group',{name:'Analytics period'})).toBeVisible();
      await analytics.evaluate(e=>(e as HTMLElement).blur());
      await verify(analytics,orders);
      expect(mockedNoticeClaims.length).toBeGreaterThan(0);
      expect(mockedNoticeClaims.length).toBeLessThanOrEqual(6);
      expect(writes).toEqual([]);
    });
  }
});

test.describe('Selected Studio product controls',()=>{
  test.use({serviceWorkers:'block'});
  for(const theme of ['light','dark'] as const){
    test(`Product actions and active page stay neutral (${theme})`,async({page})=>{
      await page.setViewportSize({width:1363,height:936});
      await installOwnerMocks(page,'loaded',true,theme,true);
      const writes:string[]=[];
      await page.route('**/*',async route=>{
        const req=route.request(), path=new URL(req.url()).pathname;
        if(req.method()==='POST'&&path===`/brands/${brandId}/subscription/notice`){
          const payload=req.postDataJSON();
          if(payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.keys(payload).length===0){
            return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data:{notice:null}})});
          }
        }
        if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh')){
          writes.push(req.method()+' '+path);return route.abort();
        }
        return route.fallback();
      });
      await page.goto('/studio?tab=store&view=products');
      await dismissConsent(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
      await expect(page.getByText('Fixture product 1',{exact:true})).toBeVisible({timeout:25000});
      const actions=page.getByRole('button',{name:'Product actions',exact:true}).first();
      await expect(actions).toHaveAttribute('aria-expanded','false');
      const before=await actions.evaluate(e=>[(e as HTMLElement).offsetWidth,(e as HTMLElement).offsetHeight]);
      await actions.focus(); await page.keyboard.press('Enter');
      await expect(actions).toHaveAttribute('aria-expanded','true');
      await expect(actions).toHaveClass(/\baru-selected\b/);
      await expect(actions).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(actions).toHaveCSS('box-shadow','none');
      expect(await actions.evaluate(e=>[(e as HTMLElement).offsetWidth,(e as HTMLElement).offsetHeight])).toEqual(before);
      const glyphPaint=await actions.locator('svg[data-aru-icon="more-options"]').evaluate(svg=>
        [...svg.querySelectorAll('[fill],[stroke],[stop-color]')].flatMap(n=>['fill','stroke','stop-color'].map(a=>n.getAttribute(a)).filter((v):v is string=>!!v&&/^#[0-9a-f]{6}/i.test(v))));
      expect(glyphPaint.length).toBeGreaterThan(0);
      expect(glyphPaint.every(v=>v.slice(1,3)===v.slice(3,5)&&v.slice(3,5)===v.slice(5,7))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(actions).toHaveAttribute('aria-expanded','false');
      await expect(actions).not.toHaveClass(/\baru-selected\b/);
      const one=page.getByRole('button',{name:'1',exact:true}), two=page.getByRole('button',{name:'2',exact:true});
      await expect(one).toHaveAttribute('aria-current','page');
      await expect(two).not.toHaveAttribute('aria-current','page');
      await expect(one).toHaveClass(/\baru-selected\b/);
      await expect(one).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(one).toHaveCSS('box-shadow','none');
      await two.focus(); await page.keyboard.press('Enter');
      await expect(two).toHaveAttribute('aria-current','page');
      await expect(one).not.toHaveAttribute('aria-current','page');
      await expect(page.getByText('Fixture product 13',{exact:true})).toBeVisible();
      await expect(two).toHaveClass(/\baru-selected\b/);
      await expect(two).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(two).toHaveCSS('box-shadow','none');
      await one.focus(); await page.keyboard.press('Enter');
      await expect(one).toHaveAttribute('aria-current','page');
      await expect(page.getByText('Fixture product 1',{exact:true})).toBeVisible();
      await noHorizontalOverflow(page);
      expect(writes).toEqual([]);
    });
  }
});


test.describe('Owner single-product unpublish selection',()=>{
  test.use({serviceWorkers:'block'});
  const catalog='/studio?tab=store&view=products';
  for(const width of [320,1363]){
    test(`Select exactly one published product and restore draft (${width}px)`,async({page})=>{
      await page.setViewportSize({width,height:936});
      const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
      await installOwnerMocks(page,'loaded',true,'light',true,fixture);
      await page.goto(catalog+'&productStatus=active');await dismissConsent(page);
      const target=page.getByRole('checkbox',{name:'Select Fixture product 1',exact:true});
      const other=page.getByRole('checkbox',{name:'Select Fixture product 2',exact:true});
      const group=page.getByRole('group',{name:'Selected product actions'});
      const unpublish=group.getByRole('button',{name:'Unpublish',exact:true});
      await expect(target).toBeVisible({timeout:25000});await expect(target).not.toBeChecked();
      const initialUrl=page.url();
      const hit=await target.locator('..').boundingBox();
      expect(hit?.width??0).toBeGreaterThanOrEqual(44);expect(hit?.height??0).toBeGreaterThanOrEqual(44);
      const tile=page.getByRole('article').filter({has:target});
      const before=await tile.evaluate(node=>[(node as HTMLElement).offsetWidth,(node as HTMLElement).offsetHeight,(node as HTMLElement).offsetTop,(node as HTMLElement).offsetLeft]);
      await expect(tile).not.toHaveClass(/\bring-2\b/);
      await expect(group).toHaveCount(0);
      await target.focus();await page.keyboard.press('Space');
      await expect(target).toBeChecked();await expect(other).not.toBeChecked();
      await expect(tile).not.toHaveClass(/\bring-2\b/);
      await expect(tile).not.toHaveClass(/ring-\[color:var\(--wiez-action-brand\)\]/);
      expect(await target.evaluate(node=>getComputedStyle(node).accentColor)).toBe('rgb(82, 82, 82)');
      expect(await tile.evaluate(node=>[(node as HTMLElement).offsetWidth,(node as HTMLElement).offsetHeight,(node as HTMLElement).offsetTop,(node as HTMLElement).offsetLeft])).toEqual(before);
      await expect(group.getByText('1 selected',{exact:true})).toBeVisible();
      await expect(group.getByRole('button')).toHaveCount(2);
      expect(page.url()).toBe(initialUrl);await noHorizontalOverflow(page);
      await page.keyboard.press('Space');await expect(target).not.toBeChecked();await expect(group).toHaveCount(0);
      await target.check();await other.check();await expect(target).not.toBeChecked();await expect(other).toBeChecked();
      await target.check();await expect(target).toBeChecked();await expect(other).not.toBeChecked();expect(page.url()).toBe(initialUrl);
      await unpublish.click();
      const dialog=page.getByRole('dialog',{name:'Unpublish selected products?'});
      await expect(dialog.getByText('You selected 1 product. This will move them to draft and remove them from public store listings.',{exact:true})).toBeVisible();
      await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(dialog).toHaveCount(0);expect(fixture.calls).toEqual([]);await expect(target).toBeChecked();
      await unpublish.click();await dialog.getByRole('button',{name:'Unpublish Selected',exact:true}).click();
      await expect(target).toHaveCount(0);await expect(other).toBeVisible();await expect(group).toHaveCount(0);
      expect(fixture.calls).toEqual([{productIds:[liveProductId]}]);expect(fixture.unexpectedWrites).toEqual([]);
      await page.goto(catalog+'&productStatus=draft');await dismissConsent(page);
      await expect(page.getByRole('article').getByRole('heading',{name:'Fixture product 1',exact:true})).toBeVisible({timeout:25000});
      await expect(target).toHaveCount(0);await expect(other).toHaveCount(0);await expect(group).toHaveCount(0);
      expect(fixture.calls).toEqual([{productIds:[liveProductId]}]);expect(fixture.unexpectedWrites).toEqual([]);await noHorizontalOverflow(page);
    });
  }
  test('Reject foreign, missing-brand and draft rows; discard a stale dialog on view change',async({page})=>{
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[],guardRows:true};
    await installOwnerMocks(page,'loaded',true,'light',true,fixture);
    await page.goto(catalog);await dismissConsent(page);
    const target=page.getByRole('checkbox',{name:'Select Fixture product 1',exact:true});
    await expect(target).toBeVisible({timeout:25000});
    for(const n of [2,3,4]){
      await expect(page.getByRole('article').getByRole('heading',{name:'Fixture product '+n,exact:true})).toBeVisible();
      await expect(page.getByRole('checkbox',{name:'Select Fixture product '+n,exact:true})).toHaveCount(0);
    }
    await expect(page.getByRole('heading',{name:'Continue your draft?',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Later',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Continue your draft?',exact:true})).toHaveCount(0);
    await target.check();await page.getByRole('button',{name:'Unpublish',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Unpublish selected products?'});await expect(dialog).toBeVisible();
    // Mimic browser history navigation without reloading the mounted catalog.
    await page.evaluate((url)=>{window.history.pushState(window.history.state,'',url);window.dispatchEvent(new PopStateEvent('popstate',{state:window.history.state}));},catalog+'&productStatus=draft');
    await expect(page).toHaveURL(/productStatus=draft/);await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('group',{name:'Selected product actions'})).toHaveCount(0);
    await page.goBack();await expect(target).toBeVisible();await expect(target).not.toBeChecked();await expect(dialog).toHaveCount(0);
    expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
  });
  test('Actual page change discards the previous confirmed selection',async({page})=>{
    await page.setViewportSize({width:1363,height:936});
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
    await installOwnerMocks(page,'loaded',true,'light',true,fixture);
    await page.goto(catalog);await dismissConsent(page);
    const target=page.getByRole('checkbox',{name:'Select Fixture product 1',exact:true});
    const group=page.getByRole('group',{name:'Selected product actions'});
    const dialog=page.getByRole('dialog',{name:'Unpublish selected products?'});
    await expect(target).toBeVisible({timeout:25000});await target.check();
    await group.getByRole('button',{name:'Unpublish',exact:true}).click();await expect(dialog).toBeVisible();
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(target).toBeChecked();
    await page.getByRole('button',{name:'2',exact:true}).click();
    await expect(page.getByText('Fixture product 13',{exact:true})).toBeVisible();
    await expect(dialog).toHaveCount(0);await expect(group).toHaveCount(0);
    await page.getByRole('button',{name:'1',exact:true}).click();await expect(target).toBeVisible();
    await expect(target).not.toBeChecked();await expect(group).toHaveCount(0);await expect(dialog).toHaveCount(0);
    expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
  });
  test('A nonowner catalog manager never sees selection or unpublish',async({page})=>{
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[],nonowner:true};
    await installOwnerMocks(page,'loaded',true,'light',true,fixture);
    await page.goto(catalog);await dismissConsent(page);
    await expect(page.getByText('Fixture product 1',{exact:true})).toBeVisible({timeout:25000});
    await expect(page.getByRole('checkbox',{name:/^Select Fixture product /})).toHaveCount(0);
    await expect(page.getByRole('group',{name:'Selected product actions'})).toHaveCount(0);
    expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
  });
});

async function assertCollectionMediaGeometry(page:Page,label:string,expected:number){
  const group=page.getByRole('group',{name:label,exact:true});
  await expect(group).toBeVisible();
  const images=group.locator('img');
  await expect(images).toHaveCount(expected);
  await expect.poll(async()=>images.evaluateAll(nodes=>nodes.every(node=>node instanceof HTMLImageElement&&node.complete&&node.naturalWidth>0&&node.naturalHeight>0))).toBe(true);
  const geometry=await images.evaluateAll(nodes=>nodes.map(node=>{
    const frame=node.parentElement;
    if(!frame)throw Error('Missing collection media wrapper');
    const box=node.getBoundingClientRect(),parent=frame.getBoundingClientRect(),style=getComputedStyle(node);
    return {fit:style.objectFit,transform:style.transform,w:box.width,h:box.height,parentW:parent.width,parentH:parent.height};
  }));
  for(const frame of geometry){
    expect(frame.fit).toBe('contain');
    expect(frame.transform).toBe('none');
    expect(frame.w).toBeGreaterThan(32);
    expect(frame.h).toBeGreaterThan(32);
    expect(Math.abs(frame.w-frame.parentW)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.h-frame.parentH)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.w-geometry[0].w)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.h-geometry[0].h)).toBeLessThanOrEqual(2);
  }
  const bounds=await group.boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(665);
  await noHorizontalOverflow(page);
}

for(const width of [390,1440,2072]){
  test(`Studio collection selection and exact browser history at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:880});
    const flow:CollectionFlowFixture={unexpectedWrites:[],requests:[]};
    await installOwnerMocks(page,'loaded',true,'light',false,undefined,flow);
    await page.goto('/studio/store?sort=oldest');await dismissConsent(page);
    const storeRow=page.getByTestId('studio-store-first-row');
    await expect(storeRow).toBeVisible({timeout:25000});
    const originUrl=page.url();
    await expect(page.getByText(flowStoreDistractor.name,{exact:true})).toBeVisible({timeout:25000});
    await expect(page.getByText(liveProduct.name,{exact:true})).toHaveCount(0);
    expect(flow.requests.some(request=>request.brandPath.endsWith('/brands/'+brandId+'/products')&&request.collectionId===null)).toBe(true);
    await expect(page.getByText(flowCollectionNames.many,{exact:true})).toHaveCount(0);
    const quick=page.getByRole('navigation',{name:'Store views'}).getByRole('link',{name:'Collections',exact:true});
    await expect(quick).toBeVisible();await quick.click();
    await expect(page).toHaveURL(/view=collections/);
    await expect(page).not.toHaveURL(/collectionId=/);
    await expect(page.getByRole('heading',{name:'Collections Management',exact:true})).toBeVisible();
    const indexUrl=page.url();
    await assertCollectionMediaGeometry(page,`${flowCollectionNames.many} thumbnails`,3);
    const selection=page.getByRole('button',{name:`View collection ${flowCollectionNames.many}`,exact:true});
    await selection.click();
    await expect(page).toHaveURL(/collectionId=collection-0/);
    await expect(page.getByRole('heading',{name:flowCollectionNames.many,exact:true})).toBeVisible();
    const detailUrl=page.url();
    await assertCollectionMediaGeometry(page,`${flowCollectionNames.many} collection preview`,3);
    const product=page.getByRole('button',{name:`View product ${liveProduct.name}`,exact:true});
    await expect(product).toBeVisible({timeout:25000});
    await expect(page.getByRole('button',{name:`View product ${flowSecondProduct.name}`,exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/^View product /})).toHaveCount(2);
    await expect(page.getByText(flowStoreDistractor.name,{exact:true})).toHaveCount(0);
    expect(flow.requests.some(request=>request.brandPath.endsWith('/brands/'+brandId+'/products')&&request.collectionId==='collection-0')).toBe(true);
    await expect(page.getByRole('button',{name:`Edit product ${liveProduct.name}`,exact:true})).toBeVisible();
    await product.click();
    await expect(page).toHaveURL(new RegExp('/studio/store/products/'+liveProductId+'\\?'));
    await expect(page.getByRole('heading',{name:liveProduct.title,exact:true})).toBeVisible({timeout:25000});
    await expect(page.getByRole('button',{name:'Bag It',exact:true})).toHaveCount(0);
    await noHorizontalOverflow(page);
    const linkedBack=page.getByRole('button',{name:'Back to collection',exact:true});
    await expect(linkedBack).toHaveText('👈');
    await linkedBack.click();
    await expect(page).toHaveURL(detailUrl);
    await expect(product).toBeVisible();
    await product.click();await expect(page.getByRole('heading',{name:liveProduct.title,exact:true})).toBeVisible();
    await page.goBack();await expect(page).toHaveURL(detailUrl);
    await page.goBack();await expect(page).toHaveURL(indexUrl);
    await expect(selection).toBeVisible();
    await page.goBack();await expect(page).toHaveURL(originUrl);
    await expect(storeRow).toBeVisible();
    await quick.click();await expect(page).toHaveURL(indexUrl);
    await selection.click();await expect(page).toHaveURL(detailUrl);
    const collectionBack=page.getByRole('button',{name:'Back to collections',exact:true});
    await expect(collectionBack).toHaveText('👈');
    await collectionBack.click();
    await expect(page).toHaveURL(indexUrl);
    await page.getByRole('button',{name:'Back to Store',exact:true}).click();
    await expect(page).toHaveURL(originUrl);
    expect(flow.requests.every(request=>request.brandPath.endsWith('/brands/'+brandId+'/products'))).toBe(true);
    expect(flow.unexpectedWrites).toEqual([]);
  });
}

test('Studio collection direct fallback, single and empty products, and saved draft editor',async({page})=>{
  await page.setViewportSize({width:1363,height:900});
  const flow:CollectionFlowFixture={unexpectedWrites:[],requests:[]};
  await installOwnerMocks(page,'loaded',true,'light',false,undefined,flow);
  await page.goto('/studio/store?view=collections&collectionId=collection-single&sort=oldest');
  await dismissConsent(page);
  await expect(page.getByRole('heading',{name:flowCollectionNames.single,exact:true})).toBeVisible({timeout:25000});
  await assertCollectionMediaGeometry(page,`${flowCollectionNames.single} collection preview`,1);
  await expect(page.getByRole('button',{name:/^View product /})).toHaveCount(1);
  await expect(page.getByRole('button',{name:`View product ${liveProduct.name}`,exact:true})).toBeVisible();
  await expect(page.getByText(flowStoreDistractor.name,{exact:true})).toHaveCount(0);
  expect(flow.requests.some(request=>request.brandPath.endsWith('/brands/'+brandId+'/products')&&request.collectionId==='collection-single')).toBe(true);
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await expect(page).toHaveURL(/sort=oldest/);await expect(page).not.toHaveURL(/collectionId=/);
  await page.getByRole('button',{name:`View collection ${flowCollectionNames.empty}`,exact:true}).click();
  await expect(page.getByText('No products currently linked to this collection.',{exact:true})).toBeVisible();
  expect(flow.requests.some(request=>request.brandPath.endsWith('/brands/'+brandId+'/products')&&request.collectionId==='collection-empty')).toBe(true);
  await expect(page.getByRole('group',{name:`${flowCollectionNames.empty} collection preview`,exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await page.getByRole('button',{name:`Open draft ${flowCollectionNames.draft}`,exact:true}).click();
  await expect(page).toHaveURL(/\/studio\/store\/collections\/new\?collectionId=collection-1&mode=edit/);
  expect(flow.requests.every(request=>request.brandPath.endsWith('/brands/'+brandId+'/products'))).toBe(true);
  expect(flow.unexpectedWrites).toEqual([]);
  await page.goto('/studio/store/products/'+liveProductId+'?collectionId=collection-single&collectionTitle='+encodeURIComponent(flowCollectionNames.single));
  await expect(page.getByRole('heading',{name:liveProduct.title,exact:true})).toBeVisible({timeout:25000});
  await page.getByRole('button',{name:flowCollectionNames.single,exact:true}).click();
  await expect(page).toHaveURL(/view=collections&collectionId=collection-single/);
  await expect(page.getByRole('heading',{name:flowCollectionNames.single,exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await expect(page).not.toHaveURL(/collectionId=/);
  await page.getByRole('button',{name:'Back to Store',exact:true}).click();
  await expect(page).not.toHaveURL(/view=collections/);
  expect(flow.requests.every(request=>request.brandPath.endsWith('/brands/'+brandId+'/products'))).toBe(true);
  expect(flow.unexpectedWrites).toEqual([]);
});

for (const width of [390,1363]) for (const theme of ['light','dark'] as const) {
  test(`Studio Store full view underline tabs preserve filters, scroll and history at ${width}px (${theme})`, async ({page}) => {
    await page.setViewportSize({width,height:500});
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
    await installOwnerMocks(page,'loaded',true,theme,true,fixture);
    // Exercise both the embedded-compatible Studio alias and canonical Store.
    const route=width===390?'/studio?tab=store&surface=mobile-app&productStatus=all&stock=in_stock':'/studio/store?productStatus=all&stock=in_stock';
    await page.goto(route);
    await dismissConsent(page);
    const views=page.getByRole('navigation',{name:'Store views'});
    const products=views.getByRole('link',{name:'Products',exact:true});
    const collectionsTab=views.getByRole('link',{name:'Collections',exact:true});
    const neutralUnderline = async (selected:typeof products, unselected:typeof products) => {
      await expect.poll(()=>selected.evaluate(el=>{
        const probe=document.createElement('span');probe.style.color='var(--text-primary)';el.append(probe);
        const expected=getComputedStyle(probe).color,actual=getComputedStyle(el);probe.remove();
        return actual.color===expected && actual.borderBottomColor===expected && actual.borderBottomWidth==='2px';
      })).toBe(true);
      await expect.poll(()=>unselected.evaluate(el=>{
        const probe=document.createElement('span');probe.style.color='var(--text-secondary)';el.append(probe);
        const expected=getComputedStyle(probe).color,actual=getComputedStyle(el);probe.remove();
        return actual.color===expected && actual.borderBottomColor==='rgba(0, 0, 0, 0)';
      })).toBe(true);
    };
    await expect(products).toHaveAttribute('aria-current','page');
    await neutralUnderline(products,collectionsTab);
    await expect(page.getByRole('heading',{name:'Fixture product 1',exact:true})).toBeVisible({timeout:25000});
    await expect(page.getByRole('heading',{name:names[0],exact:true})).toHaveCount(0);
    await page.evaluate(()=>window.scrollTo(0,Math.min(300,document.documentElement.scrollHeight-window.innerHeight)));
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(50);
    const productScroll=await page.evaluate(()=>window.scrollY);
    const navBounds=await views.boundingBox();
    await collectionsTab.click();
    await expect(collectionsTab).toHaveAttribute('aria-current','page');
    await expect(products).not.toHaveAttribute('aria-current','page');
    await neutralUnderline(collectionsTab,products);
    await expect(page).toHaveURL(/view=collections/);
    await expect(page).toHaveURL(/stock=in_stock/);
    await expect(page.getByRole('heading',{name:names[0],exact:true})).toBeVisible({timeout:25000});
    await expect(page.getByRole('heading',{name:'Fixture product 1',exact:true})).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(2);
    expect(Math.abs((await views.boundingBox())!.width-navBounds!.width)).toBeLessThanOrEqual(2);
    await page.getByRole('button',{name:/Search, filter and sort/}).click();
    const collectionFilters=page.getByRole('dialog',{name:'Filter collections'});
    await collectionFilters.getByRole('button',{name:'Draft',exact:true}).click();
    await collectionFilters.getByRole('button',{name:'Oldest',exact:true}).click();
    await collectionFilters.getByRole('searchbox',{name:'Search',exact:true}).fill('Indigo');
    await collectionFilters.getByRole('button',{name:'Show results',exact:true}).click();
    await expect(page.getByRole('heading',{name:names[1],exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:names[0],exact:true})).toHaveCount(0);
    await expect(page).toHaveURL(/collectionStatus=draft/);
    await collectionsTab.focus();
    await page.keyboard.press('Tab');
    await expect(products).toBeFocused();
    await expect.poll(()=>products.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.scale='var(--aru-scale-control)';probe.style.filter='var(--aru-focus-lift)';el.append(probe);
      const expected=getComputedStyle(probe),actual=getComputedStyle(el);
      const visible=el.matches(':focus-visible')&&actual.scale===expected.scale&&actual.scale!=='none'&&
        actual.filter===expected.filter&&actual.filter!=='none';
      probe.remove();return visible;
    })).toBe(true);
    await page.keyboard.press('Enter');
    await expect(products).toHaveAttribute('aria-current','page');
    await expect(page).not.toHaveURL(/view=collections/);
    await expect(page).toHaveURL(/stock=in_stock/);
    await expect(page.getByRole('heading',{name:'Fixture product 1',exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:names[1],exact:true})).toHaveCount(0);
    await expect.poll(async()=>Math.abs((await page.evaluate(()=>window.scrollY))-productScroll)).toBeLessThanOrEqual(4);
    await page.getByRole('button',{name:/Search, filter and sort/}).click();
    const productFilters=page.getByRole('dialog',{name:'Filter products'});
    await expect(productFilters.getByRole('button',{name:'In Stock',exact:true})).toHaveAttribute('aria-pressed','true');
    await productFilters.getByRole('button',{name:'Close filters',exact:true}).click();
    await page.goBack();
    await expect(collectionsTab).toHaveAttribute('aria-current','page');
    await expect(page.getByRole('heading',{name:names[1],exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:names[0],exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:/Search, filter and sort/}).click();
    await expect(collectionFilters.getByRole('button',{name:'Draft',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(collectionFilters.getByRole('button',{name:'Oldest',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(collectionFilters.getByRole('searchbox',{name:'Search',exact:true})).toHaveValue('Indigo');
    await collectionFilters.getByRole('button',{name:'Close filters',exact:true}).click();
    await noHorizontalOverflow(page);
    expect(fixture.calls).toEqual([]);
    expect(fixture.unexpectedWrites).toEqual([]);
  });
}

// A card can exceed the viewport. Playwright may align it again before
// dispatching click; sample the actual trusted activation synchronously,
// before the application's navigation handler, not the earlier geometry.
async function activateStoreOpener(page:Page,opener:Locator):Promise<number>{
  await opener.scrollIntoViewIfNeeded();
  await opener.evaluate(element=>{
    type ActivationWindow=Window&{__studioOpenerActivationY?:number};
    const state=window as ActivationWindow;
    delete state.__studioOpenerActivationY;
    element.addEventListener('click',event=>{
      if(event.isTrusted)state.__studioOpenerActivationY=window.scrollY;
    },{capture:true,once:true});
  });
  await opener.click();
  const position=await page.evaluate(()=>(window as Window&{__studioOpenerActivationY?:number}).__studioOpenerActivationY);
  expect(position).toBeDefined();
  return position!;
}

// A real wheel scroll must cancel the previous route's bounded restore.
// Observe its entire existing 750ms window, not merely one frame.
async function verifyDeliberateStoreScroll(page:Page):Promise<void>{
  const viewport=page.viewportSize()!;
  await page.mouse.move(viewport.width/2,Math.min(250,viewport.height-16));
  const maxScroll=await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight);
  expect(maxScroll).toBeGreaterThan(0);
  await page.mouse.wheel(0,maxScroll+viewport.height);
  await expect.poll(async()=>page.evaluate(()=>Math.abs(document.documentElement.scrollHeight-window.innerHeight-window.scrollY))).toBeLessThanOrEqual(1);
  await expect.poll(async()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
  const deliberatePosition=await page.evaluate(()=>{
    type ScrollProbe=Window&{__studioPreactivationScroll?:{positions:number[];controller:AbortController}};
    const probe=window as ScrollProbe,controller=new AbortController(),positions:number[]=[];
    probe.__studioPreactivationScroll={positions,controller};
    window.addEventListener('scroll',()=>positions.push(window.scrollY),{passive:true,signal:controller.signal});
    return window.scrollY;
  });
  await page.waitForTimeout(800);
  const preactivation=await page.evaluate(()=>{
    type ScrollProbe=Window&{__studioPreactivationScroll?:{positions:number[];controller:AbortController}};
    const probe=window as ScrollProbe;
    const samples=probe.__studioPreactivationScroll?.positions;
    probe.__studioPreactivationScroll?.controller.abort();
    delete probe.__studioPreactivationScroll;
    return {y:window.scrollY,samples};
  });
  expect(preactivation.samples).toBeDefined();
  expect(preactivation.samples).not.toContain(0);
  expect(Math.abs(preactivation.y-deliberatePosition)).toBeLessThanOrEqual(4);
}

test('Mobile Studio alias collection Back restores exact filtered index and browser history',async({page})=>{
  await page.setViewportSize({width:390,height:350});
  const flow:CollectionFlowFixture={unexpectedWrites:[],requests:[]};
  await installOwnerMocks(page,'loaded',true,'light',false,undefined,flow);
  await page.goto('/studio?tab=store&surface=mobile-app&view=collections#shop-fixture');
  await dismissConsent(page);
  const target=page.getByRole('button',{name:`View collection ${flowCollectionNames.single}`,exact:true});
  await expect(target).toBeVisible({timeout:25000});
  const filter=page.getByRole('button',{name:/Search, filter and sort/});
  await filter.click();
  const dialog=page.getByRole('dialog',{name:'Filter collections'});
  await dialog.getByRole('button',{name:'Published',exact:true}).click();
  await dialog.getByRole('button',{name:'Oldest',exact:true}).click();
  await dialog.getByRole('searchbox',{name:'Search',exact:true}).fill('collection');
  await dialog.getByRole('button',{name:'Show results',exact:true}).click();
  await expect(page).toHaveURL(/collectionStatus=published/);
  const indexUrl=page.url();
  const assertIndex=async(position:number)=>{
    await expect(page).toHaveURL(indexUrl);
    await expect(page.getByRole('heading',{name:'Collections Management',exact:true})).toBeVisible();
    await expect(target).toBeVisible();
    await expect(target).toBeFocused();
    await expect(page.getByRole('heading',{name:flowCollectionNames.draft,exact:true})).toHaveCount(0);
    await expect.poll(async()=>Math.abs((await page.evaluate(()=>window.scrollY))-position)).toBeLessThanOrEqual(4);
  };
  for(const browserBack of [false,true]){
    const position=await activateStoreOpener(page,target);
    expect(position).toBeGreaterThan(0);
    await expect(page).toHaveURL(/\/studio\?[^#]*tab=store[^#]*collectionId=collection-single/);
    await expect(page.getByRole('heading',{name:flowCollectionNames.single,exact:true})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Store views'})).toHaveCount(0);
    if(browserBack)await page.goBack();
    else{
      const back=page.getByRole('button',{name:'Back to collections',exact:true});
      await expect(back).toHaveText('👈');
      await back.click();
    }
    await assertIndex(position);
  }
  // The linked product uses its canonical separate detail route but must
  // return to the exact mounted Studio alias and its filtered index.
  const indexPosition=await activateStoreOpener(page,target);
  await expect(page).toHaveURL(/\/studio\?[^#]*tab=store[^#]*collectionId=collection-single#shop-fixture/);
  const detailUrl=page.url();
  const linked=page.getByRole('button',{name:`View product ${liveProduct.name}`,exact:true});
  await expect(linked).toBeVisible({timeout:25000});
  await verifyDeliberateStoreScroll(page);
  const detailPosition=await activateStoreOpener(page,linked);
  expect(detailPosition).toBeGreaterThan(0);
  await expect(page.getByRole('heading',{name:liveProduct.title,exact:true})).toBeVisible({timeout:25000});
  const linkedBack=page.getByRole('button',{name:'Back to collection',exact:true});
  await expect(linkedBack).toHaveText('👈');await linkedBack.click();
  await expect(page).toHaveURL(detailUrl);
  await expect(linked).toBeFocused();
  await expect.poll(async()=>Math.abs((await page.evaluate(()=>window.scrollY))-detailPosition)).toBeLessThanOrEqual(4);
  await page.getByRole('button',{name:'Back to collections',exact:true}).click();
  await assertIndex(indexPosition);
  await filter.click();
  await expect(dialog.getByRole('button',{name:'Published',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('button',{name:'Oldest',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('searchbox',{name:'Search',exact:true})).toHaveValue('collection');
  await dialog.getByRole('button',{name:'Close filters',exact:true}).click();
  expect(flow.unexpectedWrites).toEqual([]);
});

test('Switching Store views abandons product selection and delayed confirmation without writes',async({page})=>{
  await page.setViewportSize({width:1363,height:936});
  const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
  await installOwnerMocks(page,'loaded',true,'light',true,fixture);
  await page.goto('/studio/store');await dismissConsent(page);
  const views=page.getByRole('navigation',{name:'Store views'});
  const product=page.getByRole('checkbox',{name:'Select Fixture product 1',exact:true});
  const group=page.getByRole('group',{name:'Selected product actions'});
  const confirmation=page.getByRole('dialog',{name:'Unpublish selected products?'});
  await product.check();await expect(group).toBeVisible();
  await views.getByRole('link',{name:'Collections',exact:true}).click();
  await expect(group).toHaveCount(0);
  await expect(confirmation).toHaveCount(0);
  await views.getByRole('link',{name:'Products',exact:true}).click();
  await expect(product).not.toBeChecked();
  await product.check();
  await group.getByRole('button',{name:'Unpublish',exact:true}).click();
  await expect(confirmation).toBeVisible();
  await page.goBack();
  await expect(views.getByRole('link',{name:'Collections',exact:true})).toHaveAttribute('aria-current','page');
  await expect(group).toHaveCount(0);await expect(confirmation).toHaveCount(0);
  await page.goForward();
  await expect(product).toBeVisible();await expect(product).not.toBeChecked();
  await expect(group).toHaveCount(0);await expect(confirmation).toHaveCount(0);
  expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
});

test('Compact owner collection and linked product Back restores the exact visible opener',async({page})=>{
  await page.setViewportSize({width:1506,height:352});
  const flow:CollectionFlowFixture={unexpectedWrites:[],requests:[]};
  await installOwnerMocks(page,'loaded',true,'light',false,undefined,flow);
  await page.goto('/studio/store?view=collections');await dismissConsent(page);
  const collection=page.getByRole('button',{name:`View collection ${flowCollectionNames.many}`,exact:true});
  await expect(collection).toBeVisible({timeout:25000});
  const indexUrl=page.url();
  const indexScroll=await activateStoreOpener(page,collection);
  await expect(page).toHaveURL(/collectionId=collection-0/);
  const detailUrl=page.url();
  const product=page.getByRole('button',{name:`View product ${liveProduct.name}`,exact:true});
  await expect(product).toBeVisible({timeout:25000});
  await verifyDeliberateStoreScroll(page);
  const detailScroll=await activateStoreOpener(page,product);
  expect(detailScroll).toBeGreaterThan(0);
  await expect(page.getByRole('heading',{name:liveProduct.title,exact:true})).toBeVisible({timeout:25000});
  const linkedBack=page.getByRole('button',{name:'Back to collection',exact:true});
  await expect(linkedBack).toHaveText('👈');await linkedBack.click();
  await expect(page).toHaveURL(detailUrl);
  await expect(product).toBeFocused();
  await expect.poll(()=>product.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.top<window.innerHeight&&rect.bottom>0;})).toBe(true);
  await expect.poll(async()=>Math.abs((await page.evaluate(()=>window.scrollY))-detailScroll)).toBeLessThanOrEqual(4);
  const collectionBack=page.getByRole('button',{name:'Back to collections',exact:true});
  await expect(collectionBack).toHaveText('👈');await collectionBack.click();
  await expect(page).toHaveURL(indexUrl);
  await expect(collection).toBeFocused();
  await expect.poll(()=>collection.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.top<window.innerHeight&&rect.bottom>0;})).toBe(true);
  await expect.poll(async()=>Math.abs((await page.evaluate(()=>window.scrollY))-indexScroll)).toBeLessThanOrEqual(4);
  expect(flow.unexpectedWrites).toEqual([]);
});

test('Store view keyboard focus keeps a system outline in forced colours without animated transitions',async({page})=>{
  await page.setViewportSize({width:390,height:800});
  await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  await installOwnerMocks(page);
  await page.goto('/studio/store');await dismissConsent(page);
  const views=page.getByRole('navigation',{name:'Store views'});
  const collectionsTab=views.getByRole('link',{name:'Collections',exact:true});
  const products=views.getByRole('link',{name:'Products',exact:true});
  await collectionsTab.focus();await page.keyboard.press('Tab');
  await expect(products).toBeFocused();
  await expect.poll(()=>products.evaluate(el=>{
    const style=getComputedStyle(el);
    return matchMedia('(forced-colors: active)').matches&&el.matches(':focus-visible')&&
      style.outlineStyle==='solid'&&parseFloat(style.outlineWidth)>=2&&
      style.transitionDuration.split(',').every(duration=>{
        const value=duration.trim();const milliseconds=parseFloat(value)*(value.endsWith('ms')?1:1000);
        return milliseconds<=0.01+Number.EPSILON;
      });
  })).toBe(true);
  await noHorizontalOverflow(page);
});

for(const width of [390,1363]){
  test(`Studio tabs independently restore both view offsets and respect deliberate Home at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:480});
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
    await installOwnerMocks(page,'loaded',true,'light',true,fixture);
    const collectionRows=Array.from({length:12},(_,i)=>({...collections[0],id:`collection-scroll-${i+1}`,
      title:`Independent collection ${i+1}`,name:`Independent collection ${i+1}`}));
    await page.route(new RegExp('/store-collections/user/'+brandId+'(?:\\?|$)'),route=>{
      if(route.request().method()!=='GET')return route.fallback();
      return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{items:collectionRows,hasNextPage:false}})});
    });
    await page.goto('/studio/store');await dismissConsent(page);
    const views=page.getByRole('navigation',{name:'Store views'});
    const productTab=views.getByRole('link',{name:'Products',exact:true});
    const collectionTab=views.getByRole('link',{name:'Collections',exact:true});
    await expect(page.getByRole('heading',{name:'Fixture product 1',exact:true})).toBeVisible({timeout:25000});
    await page.mouse.move(width/2,370);await page.mouse.wheel(0,300);
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(100);
    const productOffset=await page.evaluate(()=>window.scrollY);
    await collectionTab.click();
    await expect(collectionTab).toHaveAttribute('aria-current','page');
    await expect(page.getByRole('heading',{name:'Independent collection 1',exact:true})).toBeVisible({timeout:25000});
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(2);
    // Actual wheel input must take priority over the short restoration window.
    await page.mouse.move(width/2,370);await page.mouse.wheel(0,150);
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(50);
    const collectionOffset=await page.evaluate(()=>window.scrollY);
    await productTab.click();
    await expect(productTab).toHaveAttribute('aria-current','page');
    await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-productOffset)).toBeLessThanOrEqual(4);
    await collectionTab.click();
    await expect(collectionTab).toHaveAttribute('aria-current','page');
    await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-collectionOffset)).toBeLessThanOrEqual(4);
    // Home is a deliberate keyboard scroll, not a layout-induced zero.
    await page.keyboard.press('Home');
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(2);
    await productTab.click();
    await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-productOffset)).toBeLessThanOrEqual(4);
    await collectionTab.click();
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(2);
    expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
  });
}

for(const theme of ['light','dark'] as const) for(const width of [390,1363]){
  test(`Studio selected product action tray is neutral with unchanged price and Bag It at ${width}px (${theme})`,async({page})=>{
    await page.setViewportSize({width,height:880});
    const fixture:UnpublishFixture={draft:false,calls:[],unexpectedWrites:[]};
    await installOwnerMocks(page,'loaded',true,theme,true,fixture);
    await page.goto('/studio/store');await dismissConsent(page);
    const selection=page.getByRole('checkbox',{name:'Select Fixture product 1',exact:true});
    await expect(selection).toBeVisible({timeout:25000});
    const card=page.getByRole('article').filter({has:selection});
    const footer=card.locator('.aru-studio-product-footer');
    await expect(footer).toBeVisible();
    await expect(footer.getByRole('button',{name:'Bag It',exact:true})).toBeVisible();
    await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
    const footerColours=()=>footer.evaluate(el=>Array.from(el.querySelectorAll('*')).map(child=>{
      const css=getComputedStyle(child);
      return [child.textContent?.trim(),css.color,css.backgroundColor,css.fontWeight];
    }));
    const before=await footerColours();
    await selection.focus();await page.keyboard.press('Space');
    await expect(selection).toBeChecked();
    const tray=page.getByRole('group',{name:'Selected product actions'});
    await expect(tray).toBeVisible();
    await expect(tray.getByText('1 selected',{exact:true})).toBeVisible();
    await expect(tray.getByRole('button',{name:'Unpublish',exact:true})).toBeEnabled();
    await expect.poll(()=>tray.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.color='var(--text-primary)';probe.style.backgroundColor='var(--surface-primary)';
      probe.style.borderColor='var(--border-default)';el.append(probe);
      const expected=getComputedStyle(probe),actual=getComputedStyle(el);
      const neutral=actual.color===expected.color&&actual.backgroundColor===expected.backgroundColor&&
        actual.borderTopColor===expected.borderTopColor&&actual.borderTopStyle==='solid'&&
        Array.from(el.querySelectorAll('button')).every(button=>getComputedStyle(button).color===expected.color);
      probe.remove();return neutral;
    })).toBe(true);
    expect(await footerColours()).toEqual(before);
    await tray.getByRole('button',{name:'Clear',exact:true}).click();
    await expect(tray).toHaveCount(0);
    await expect(selection).not.toBeChecked();
    expect(await footerColours()).toEqual(before);
    expect(fixture.calls).toEqual([]);expect(fixture.unexpectedWrites).toEqual([]);
    await noHorizontalOverflow(page);
  });
}
