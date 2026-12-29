import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4199';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const design={id:'design-01',entityType:'DESIGN',title:'Owner Design',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:false,ownerId:brandId,coverImage:cover,coverMediaId:'media-01',medias:[{id:'media-01',file:{url:cover}}],postsCount:1,itemCount:1,minPrice:75000,maxPrice:90000,threadsCount:0,commentsCount:0};
const product={id:'product-01',entityType:'PRODUCT',name:'Owner Product',brandId,brand:{id:brandId,name:'Fixture Atelier',currency:'NGN',acceptsOrders:true},thumbnail:cover,images:[{url:cover}],price:95000,effectivePrice:95000,isOnSale:false,totalStock:5,viewsCount:2,isActive:true,publicationStatus:'PUBLISHED',isOutOfStock:false,isLowStock:false,customAvailable:false,category:{id:'cat-1',name:'Outerwear',slug:'outerwear'},categorySlug:'outerwear',sizes:['M'],colors:['Black']};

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
    if(path.endsWith('/brands/'+brandId+'/products')||path.endsWith('/store/brands/'+brandId+'/products'))return ok({items:[product],total:1,hasNextPage:false,nextCursor:null});
    if(path.endsWith('/products/categories'))return ok([{id:'cat-1',slug:'outerwear',name:'Outerwear',description:null}]);
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/designs/user/')||path.includes('/collections/user/')){
      return ok({items:path.includes('/designs/user/')&&!url.searchParams.has('onlyDeleted')?[design]:[],hasNextPage:false});
    }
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

import {sizes,inspect,fenceExternal} from './audit-helper';
for(const viewport of sizes) test('desktop audit Owner-profile-Store '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installOwnerMocks(page); await inspect(page,info,'Owner-profile-Store','/profile?tab=Store',()=>page.getByRole('tab',{name:/Store.*Open/i}).waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Owner-profile-Content '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installOwnerMocks(page); await inspect(page,info,'Owner-profile-Content','/profile?tab=Content',()=>page.getByRole('tab',{name:/Content/i}).waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Owner-profile-Reviews '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installOwnerMocks(page); await inspect(page,info,'Owner-profile-Reviews','/profile?tab=Reviews',()=>page.getByRole('tab',{name:/Reviews/i}).waitFor({state:'visible',timeout:10000})); });
