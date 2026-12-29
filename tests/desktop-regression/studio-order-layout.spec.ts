import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4199';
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
const namesForOrders=Array.from({length:10},(_,i)=>'Synthetic customer with a deliberately long family name '+(i+1));
const orderRows=namesForOrders.map((customerName,i)=>({id:'synthetic-order-'+i,customerName,customerEmail:'customer@example.test',createdAt:'2026-12-20T08:00:00Z',totalAmount:150000+i*28000,currency:'NGN',status:['PENDING','PROCESSING','SHIPPED','DELIVERED'][i%4],paymentStatus:'PAID',orderItems:[{id:'line-'+i,quantity:1,name:'Handwoven ceremonial apparel made to fit with a complete long product title '+(i+1),unitPrice:150000+i*28000,totalPrice:150000+i*28000,selectedSize:'M',selectedColor:'Indigo',thumbnail:cover}]}));
async function installOwnerMocks(page:Page, initialMode: "loaded" | "empty" | "failed" = "loaded", theme: "light" | "dark" = "light"){
  let mode = initialMode;
  const ownerProfile = {...user, themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,theme})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',theme);
    localStorage.setItem('wiez.theme',theme);
  },{profile:ownerProfile,tokenValue:token,theme});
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
    if(path.endsWith('/messages/summaries')&&req.method()==='POST')return ok({items:[]});
    if(!['GET','HEAD'].includes(req.method())&&!path.endsWith('/auth/refresh'))return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:ownerProfile,...ownerProfile});
    if(path.endsWith('/users/me/preferences'))return ok({themePreference:theme});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/verification'))return ok({verificationStatus:'APPROVED'});
    if(path.endsWith('/store-collections/user/'+brandId)){
      if(mode==='failed')return route.fulfill({status:500,headers,contentType:'application/json',body:'{"message":"Fixture failure"}'});
      return ok({items:mode==='empty'?[]:collections,hasNextPage:false});
    }
    if(path.includes('/custom-orders/queue/brands/')) return ok({brandId,counts:{PENDING:0,UP_NEXT:0,ACTIVE:0,IN_DELIVERY:0},capacity:{tierKey:'STANDARD',active:1,inDelivery:1,queueJumpAllowed:false},queueJumpEnabled:false,intakeBlocked:false,intakeAllowed:true,jumpAvailable:false,openOrderCount:0,serverNow:'2026-12-24T10:00:00Z'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.endsWith('/dashboard/analytics'))return ok({currency:'NGN',salesChart:Array.from({length:14},(_,i)=>({date:'2026-12-'+String(i+1).padStart(2,'0'),amount:[12000,35000,1000,80000,11500,0,56000][i%7]})),topProducts:[],recentOrders:[]});
    if(path.endsWith('/dashboard/overview'))return ok({currency:'NGN',totalRevenue:0,totalOrders:0,actionRequired:[]});
    if(path.endsWith('/brands/'+brandId+'/orders')){
      const status=url.searchParams.get('status');
      const items=status?orderRows.filter(row=>row.status===status):orderRows;
      return ok({items,total:items.length,totalPages:items.length?1:0,summary:{totalOrders:10,totalRevenue:2760000,pendingCount:3,processingCount:3,shippedCount:2,deliveredCount:2,cancelledCount:0,returnedCount:0}});
    }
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


import { sizes, fenceExternal, dismiss, withinViewport } from './regression-helper';
for(const viewport of sizes) test('complete Studio order identity and Details at '+viewport.width, async ({page})=>{
  await page.setViewportSize(viewport);
  await fenceExternal(page);
  await installOwnerMocks(page);
  await page.goto('/studio?tab=orders');
  await dismiss(page);
  const detail=page.getByRole('button',{name:'View order synthetic-order-0',exact:true});
  await expect(detail).toHaveCount(1,{timeout:15000});
  await expect(detail).toBeVisible();
  await withinViewport(detail,viewport.width);
  const visible=page.locator('p:visible').filter({hasText:namesForOrders[0]});
  await expect(visible.first()).toBeVisible();
  await expect(visible.first()).toContainText(namesForOrders[0]);
  const row=detail.locator('xpath=ancestor::*[self::tr or contains(@class,"aru-studio-order-compact-row")][1]');
  const renderedText=await row.innerText();
  expect(renderedText).toContain('Handwoven ceremonial apparel made to fit with a complete long product title 1');
  const table=page.getByTestId('studio-standard-orders-table');
  const wrapper=await page.locator('.aru-studio-order-list').evaluate(el=>el.clientWidth);
  if(wrapper>=1180) await expect(table).toBeVisible(); else await expect(table).toBeHidden();
  const list=page.getByRole('region',{name:'Standard order list'});
  const categories=page.getByRole('navigation',{name:'Standard order categories'});
  const initialHeight=(await list.boundingBox())!.height;
  await categories.getByRole('button',{name:'Pending',exact:true}).click();
  await expect(categories.getByRole('button',{name:'Pending',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(list.getByRole('button',{name:'View order synthetic-order-0',exact:true})).toBeVisible();
  expect(Math.abs((await list.boundingBox())!.height-initialHeight)).toBeLessThanOrEqual(1);
  await categories.getByRole('button',{name:'Returns',exact:true}).click();
  await expect(list.getByText('No orders found matching your criteria.').and(page.locator(':visible'))).toBeVisible();
  expect(Math.abs((await list.boundingBox())!.height-initialHeight)).toBeLessThanOrEqual(1);
  expect(await list.evaluate(el=>el.scrollTop)).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
});


for (const fixture of [{ width: 620, height: 583, theme: 'dark' }, { width: 1280, height: 800, theme: 'light' }] as const) {
  test('standard Orders neutral category and borderless keyboard search at '+fixture.width+' '+fixture.theme, async ({page}) => {
    await page.setViewportSize({width:fixture.width,height:fixture.height});
    await fenceExternal(page);
    await installOwnerMocks(page, 'loaded', fixture.theme);
    await page.goto('/studio?tab=orders');
    await dismiss(page);
    await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(fixture.theme==='dark');
    const categories = page.getByRole('navigation',{name:'Standard order categories'});
    const active = categories.getByRole('button',{pressed:true});
    const pending = categories.getByRole('button',{name:'Pending',exact:true});
    await expect(active).toHaveCount(1);
    await expect(active).toBeVisible();
    const readStyle = (el: Element, selected: boolean) => {
      const css = getComputedStyle(el);
      const marker = document.createElement('span');
      marker.style.color = selected ? 'var(--text-primary)' : 'var(--text-secondary)';
      el.append(marker);
      const expectedColor = getComputedStyle(marker).color;
      marker.remove();
      const child = el.firstElementChild!;
      const transform = getComputedStyle(child).transform;
      const scale = transform === 'none' ? 1 : new DOMMatrix(transform).a;
      return { color: css.color, expectedColor, borders: [css.borderTopWidth,css.borderRightWidth,css.borderBottomWidth,css.borderLeftWidth],
        scale, buttonTransform: css.transform };
    };
    await expect.poll(async () => {
      const result = await active.evaluate(readStyle,true);
      return { neutral: result.color===result.expectedColor, borders:result.borders, scale:Math.round(result.scale*100), buttonTransform:result.buttonTransform };
    }).toEqual({neutral:true,borders:['0px','0px','0px','0px'],scale:108,buttonTransform:'none'});
    const inactive = await pending.evaluate(readStyle,false);
    expect(inactive.color).toBe(inactive.expectedColor);
    expect(inactive.scale).toBeCloseTo(1,2);
    expect(inactive.borders).toEqual(['0px','0px','0px','0px']);
    expect(await categories.evaluate(el=>getComputedStyle(el).borderBottomWidth)).toBe('0px');
    await pending.click();
    await expect(pending).toHaveAttribute('aria-pressed','true');
    await expect.poll(async () => Math.round((await pending.evaluate(readStyle,true)).scale*100)).toBe(108);
    expect((await pending.evaluate(readStyle,true)).color).toBe((await pending.evaluate(readStyle,true)).expectedColor);
    const search = page.getByRole('textbox',{name:'Search order ID or customer'});
    const normal = await search.evaluate(el=>{const c=getComputedStyle(el);return {borders:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth],shadow:c.boxShadow,filter:c.filter,scale:c.scale};});
    expect(normal.borders).toEqual(['0px','0px','0px','0px']);
    await search.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(search).toBeFocused();
    const expected = await search.evaluate(el=>{
      const marker=document.createElement('span');
      marker.style.filter='var(--aru-focus-lift)';
      marker.style.scale='var(--aru-scale-field)';
      el.parentElement!.append(marker);
      const c=getComputedStyle(marker);
      const values={filter:c.filter,scale:c.scale};
      marker.remove();
      return values;
    });
    expect(expected.filter).not.toBe('none');
    expect(parseFloat(expected.scale)).toBeGreaterThan(1);
    await expect.poll(async()=>search.evaluate(el=>{
      const c=getComputedStyle(el);
      return {visible:el.matches(':focus-visible'),filter:c.filter,scale:c.scale};
    })).toEqual({visible:true,...expected});
    const focused = await search.evaluate(el=>{const c=getComputedStyle(el);return {filter:c.filter,scale:c.scale,shadow:c.boxShadow,borders:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth]};});
    expect(focused.filter).not.toBe(normal.filter);
    expect(focused.scale).not.toBe(normal.scale);
    expect(focused.shadow).toBe('none');
    expect(focused.borders).toEqual(['0px','0px','0px','0px']);
    await noHorizontalOverflow(page);
  });
}
