import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const categoryId='category-1';
const garment='Embroidered festival outerwear with layered sleeves';
const collection='Ceremony collection with a deliberately long full name';
const types=[{id:'type-1',slug:'outerwear',name:garment,categoryId},{id:'type-2',slug:'jackets',name:'Jacket',categoryId}];

async function installOwnerMocks(page:Page,theme:'light'|'dark'='light'){
  const themedUser={...user,themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,themeValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',themeValue);
    localStorage.setItem('wiez.theme',themeValue);
  },{profile:themedUser,tokenValue:token,themeValue:theme});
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
    if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh'))return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:themedUser,...themedUser});
    if(path.endsWith('/users/me/preferences'))return ok({themePreference:theme});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/categories'))return ok([{id:categoryId,slug:'outerwear',name:'Outerwear',types,subCategories:types,subcategories:types}]);
    if(path.endsWith('/categories/filters'))return ok([]);
    if(path.endsWith('/store-collections/user/'+brandId))return ok({items:[{id:'collection-1',title:collection,categoryId,isAvailableInStore:true}]});
    if(path.endsWith('/store/policies'))return ok({});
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
  await reject.waitFor({state:'visible',timeout:5000}).catch(()=>{});
  if(await reject.isVisible()) await reject.click();
}
async function noHorizontalOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}
const path='/studio/store/products/new';

const widths=[320,390,768,820,1024,1363];
for(const width of widths) test(`Expanded product variant rows and controls fit actual Studio content width at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:760});
  await installOwnerMocks(page);
  await page.goto(path);
  await dismissConsent(page);
  const guide=page.getByRole('dialog',{name:/^Guide:/});
  await expect(guide).toBeVisible({timeout:20_000});
  await guide.getByRole('button',{name:'Skip tour'}).click();
  await page.getByRole('button',{name:'2 Operations',exact:true}).click();
  const variants=page.locator('#product-variants-section');
  await expect(variants).toBeVisible();
  const addColor=variants.getByRole('button',{name:'+ Add Color'});
  if(!(await addColor.isVisible())) await variants.getByRole('button',{name:/Variants/}).click();
  await addColor.click();
  const color=variants.getByRole('textbox',{name:'Colorway',exact:true});
  await color.fill('Midnight Indigo / White Adire');
  await variants.getByPlaceholder('e.g. S, M, L, XL').fill('XS,M,XXXXL');
  await variants.getByRole('button',{name:'Add',exact:true}).click();
  const sizes=variants.getByPlaceholder('Size',{exact:true});
  await expect(sizes).toHaveCount(3);
  for(const [i,size] of ['XS','M','XXXXL'].entries()) await expect(sizes.nth(i)).toHaveValue(size);
  const group=color.locator('xpath=ancestor::div[contains(@class,"overflow-hidden")][1]');
  await expect(group).toBeVisible();
  const colorBounds=await color.evaluate(input=>{
    const field=input.closest('.group')!.getBoundingClientRect(),box=input.getBoundingClientRect();
    return {left:box.left,right:box.right,fieldLeft:field.left,fieldRight:field.right};
  });
  expect(colorBounds.left).toBeGreaterThanOrEqual(colorBounds.fieldLeft-1);
  expect(colorBounds.right).toBeLessThanOrEqual(colorBounds.fieldRight+1);
  // Measure actual group/control rectangles, not the outer viewport breakpoint.
  const geometry=await group.evaluate(el=>{
    const groupRect=el.getBoundingClientRect();
    const controls=Array.from(el.querySelectorAll('input,button')).filter(node=>node.getBoundingClientRect().width>0&&node.getBoundingClientRect().height>0);
    return {width:groupRect.width,left:groupRect.left,right:groupRect.right,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,
      controls:controls.map(node=>{const rect=node.getBoundingClientRect();return {label:node.getAttribute('placeholder')||node.getAttribute('title')||node.textContent,left:rect.left,right:rect.right,width:rect.width};})};
  });
  console.log('Product variants actual content width',width,geometry.width);
  expect(geometry.left).toBeGreaterThanOrEqual(-1);
  expect(geometry.right).toBeLessThanOrEqual(width+1);
  expect(geometry.scrollWidth-geometry.clientWidth).toBeLessThanOrEqual(2);
  expect(geometry.controls.length).toBeGreaterThanOrEqual(12);
  for(const control of geometry.controls){
    expect(control.left,control.label??'control').toBeGreaterThanOrEqual(geometry.left-1);
    expect(control.right,control.label??'control').toBeLessThanOrEqual(geometry.right+1);
    expect(control.width,control.label??'control').toBeGreaterThan(10);
  }
  const stock=variants.getByPlaceholder('Stock',{exact:true});
  for(const field of await stock.all()) await field.fill('2');
  await expect(variants).toContainText('Total variant stock: 6');
  await noHorizontalOverflow(page);
  await variants.getByRole('button',{name:/Variants/}).click();
  await expect(sizes).toHaveCount(0);
  await variants.getByRole('button',{name:/Variants/}).click();
  await expect(sizes).toHaveCount(3);
  for(const [i,size] of ['XS','M','XXXXL'].entries()) await expect(sizes.nth(i)).toHaveValue(size);
  for(const field of await stock.all()) await expect(field).toHaveValue('2');
  await noHorizontalOverflow(page);
});
