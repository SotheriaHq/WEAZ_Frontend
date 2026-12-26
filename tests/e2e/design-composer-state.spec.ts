import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4196';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const categoryId='category-1';
const garment='Embroidered festival outerwear with layered sleeves';
const collection='Ceremony collection with a deliberately long full name';
const points=['Chest','Waist','Hip','Shoulder'].map((label,index)=>({id:`point-${index+1}`,key:`UNISEX_${label.toUpperCase()}`,label,description:null,category:'UPPER_BODY',gender:'UNISEX',source:'SYSTEM',status:'APPROVED_GLOBAL',brandId:null,minValueCm:null,maxValueCm:null,sortOrder:index,isActive:true}));
const types=[{id:'type-1',slug:'outerwear',name:garment,categoryId},{id:'type-2',slug:'jackets',name:'Jacket',categoryId}];

async function installOwnerMocks(page:Page, unexpectedWrites:string[]){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('wiez_tour_design_create','1');
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  },{profile:user,tokenValue:token});
  await page.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());const path=url.pathname;
    if(path==='/fixture-owner-banner.svg'||path==='/fixture-owner-logo.svg'){
      const source=path.includes('banner')?banner:cover;
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(source.slice(source.indexOf(',')+1))});
    }
    if(url.protocol==='data:'||url.protocol==='blob:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(['POST','PATCH','PUT','DELETE'].includes(req.method())&&/(designs|collections|custom-order-configurations|presign|finalize)/i.test(path)){ unexpectedWrites.push(path); return route.fulfill({status:409,headers,body:'Fixture never publishes'}); }
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/categories'))return ok([{id:categoryId,slug:'outerwear',name:'Outerwear',types,subCategories:types,subcategories:types}]);
    if(path.endsWith('/categories/filters'))return ok([{id:'dimension-style',slug:'style',name:'Style',appliesTo:['DESIGN'],isMulti:true,values:[{id:'fixture-style',slug:'statement',name:'Statement'}]}]);
    if(path.includes('/measurement-points'))return ok(points);
    if(path.endsWith('/tags')||path.endsWith('/tags/search'))return ok([{name:'fixtureweave',usageCount:1}]);
    if(path.endsWith('/store-collections/user/'+brandId))return ok({items:[{id:'collection-1',title:collection,categoryId,isAvailableInStore:true}]});
    if(path.endsWith('/store/policies'))return ok({shippingRules:{customOrderSettings:{leadTime:'7 days'}}});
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

const fixturePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jybQAAAAASUVORK5CYII=','base64');
for (const width of [390,1440]) {
  test(`design composer retains commercial draft and derives readiness at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:width===390?840:1000});
    const unexpectedWrites:string[]=[];
    await installOwnerMocks(page,unexpectedWrites);
    await page.goto('/designs/create');
    await dismissConsent(page);
    const title=page.getByPlaceholder("e.g., Summer Breeze '24");
    await expect(title).toBeVisible({timeout:20000});
    await title.fill('Fixture ceremonial jacket');
    await page.locator('input[type="file"]').first().setInputFiles(['front','back','left','right'].map(name=>({name:`${name}.png`,mimeType:'image/png',buffer:fixturePng})));
    await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
    await page.getByRole('button',{name:'What is it?'}).click();
    await page.getByRole('option',{name:/^Outerwear/}).click();
    const type=page.getByRole('button',{name:'Garment type',exact:true});
    await type.click();
    await page.getByRole('option',{name:garment,exact:true}).click();
    await expect(type).toContainText(garment);
    await page.getByRole('button',{name:/Style details/}).click();
    await page.getByRole('button',{name:'Statement',exact:true}).click();
    const tag=page.getByPlaceholder('Search or create a hashtag...');
    await tag.fill('fixtureweave');
    await expect(tag).toHaveCSS('box-shadow','none');
    await expect(tag).toHaveCSS('outline-style','solid');
    await expect(tag).toHaveCSS('transform','none');
    await tag.press('Enter');
    await expect(page.getByRole('button',{name:'Remove fixtureweave'})).toBeVisible();

    const commercialTab=page.getByRole('button',{name:/2\. Commercial & Sizing/});
    const designTab=page.getByRole('button',{name:/1\. Design & DNA/});
    await commercialTab.click();
    const instructions=page.getByRole('textbox',{name:/buyer instructions/i});
    const baseCharge=page.getByRole('textbox',{name:/base charge/i});
    const material=page.getByRole('textbox',{name:/material cost per yard/i});
    const production=page.getByRole('textbox',{name:/production lead days/i});
    const min=page.getByRole('textbox',{name:/min delivery/i});
    const max=page.getByRole('textbox',{name:/max delivery/i});
    const submit=page.getByRole('button',{name:'Go live',exact:true});
    await expect(instructions).toBeVisible();
    await expect(page.getByText('Action Required',{exact:true})).toBeVisible();
    await expect(page.getByText('+ Custom-order setup',{exact:true})).toBeVisible();
    for(const label of ['+ Title','+ Category & Garment Type','+ Style Details','+ Hashtags']) {
      await expect(page.getByText(label,{exact:true})).toHaveCount(0);
    }
    await expect(page.getByText(/^\+ Media/)).toHaveCount(0);
    await expect(submit).toBeDisabled();

    await instructions.fill('Bring current measurements and confirm the fabric shade.');
    await baseCharge.fill('95000');
    await material.fill('10000');
    await production.fill('2');
    await min.fill('2');
    await max.fill('4');
    const measurements=page.getByRole('group',{name:'Measurement points'});
    for(const {label} of points) await measurements.getByRole('button',{name:label,exact:true}).click();
    await expect(measurements.getByText('4 in use')).toBeVisible();
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();

    // The inactive controls leave the accessibility tree, but the same draft owner survives.
    await designTab.click();
    await expect(instructions).toHaveCount(0);
    await expect(title).toHaveValue('Fixture ceremonial jacket');
    await commercialTab.click();
    await expect(instructions).toHaveValue('Bring current measurements and confirm the fabric shade.');
    await expect(baseCharge).toHaveValue('95,000');
    await expect(material).toHaveValue('10,000');
    await expect(production).toHaveValue('2');
    await expect(min).toHaveValue('2');
    await expect(max).toHaveValue('4');
    for(const {label} of points) await expect(measurements.getByRole('button',{name:label,exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(measurements.getByText('4 in use')).toBeVisible();
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();

    await material.clear();
    await expect(page.getByText('Action Required',{exact:true})).toBeVisible();
    await expect(submit).toBeDisabled();
    await material.fill('10000');
    await max.fill('1');
    await expect(page.getByText('Minimum delivery days cannot exceed maximum delivery days.').first()).toBeVisible();
    await expect(submit).toBeDisabled();
    await max.fill('4');
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`ready-${width}.png`),animations:'disabled'});
    await submit.click();
    const review=page.getByRole('dialog',{name:'Review before taking design live'});
    await expect(review).toBeVisible();
    await review.getByRole('button',{name:'Close'}).click();
    expect(unexpectedWrites).toEqual([]);
  });
}
