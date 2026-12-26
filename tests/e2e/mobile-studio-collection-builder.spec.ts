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
async function installOwnerMocks(page:Page){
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
    await expect(hashtag).toHaveCSS('outline-style','solid');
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
    await actions.getByRole('button',{name:'Back',exact:true}).click({trial:true});
    await expect(actions.getByRole('button',{name:/go live|submit/i})).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`details-${width}.png`),fullPage:true,animations:'disabled'});
    await actions.getByRole('button',{name:'Back',exact:true}).click();
    await expect(existing).toBeVisible();
    await expect(page.getByRole('button',{name:'Back to collections',exact:true})).toBeVisible();
  });
}
