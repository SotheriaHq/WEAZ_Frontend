import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4199';
const brandId='11111111-1111-4111-8111-111111111111';
const shopperId='22222222-2222-4222-8222-222222222222';
const secondId='33333333-3333-4333-8333-333333333333';
const hiddenId='44444444-4444-4444-8444-444444444444';
const owner={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',brandDescription:'Synthetic brand profile for Studio Customers visual fixtures.',brandTags:['adire'],brandCountry:'Nigeria',brandState:'Lagos',storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const customer={id:shopperId,name:'Maya Rivers',username:'maya_rivers_with_a_very_long_username',orderCount:6,lastOrderAt:'2026-12-21T10:00:00Z'};
const second={id:secondId,name:'Maya Doe',username:'maya_doe',orderCount:4,lastOrderAt:'2026-12-20T10:00:00Z'};
const hidden={id:hiddenId,name:'Shopper',username:null,orderCount:3,lastOrderAt:'2026-12-19T10:00:00Z'};
const gate={tierKey:'PRO',canUpgrade:false,canConfigureCustomers:true,customerMinimumOrders:3,effectiveMinimumOrders:3,serverNow:'2026-12-23T10:00:00Z',entitlementExpiresAt:'2027-01-01T00:00:00Z'};

async function installMocks(page:Page, profile = owner){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:profile.id})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  },{profile,tokenValue:token});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:profile,...profile});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,isEmailVerified:true,isProfileComplete:true,profileMissingFields:[],missingFields:[],profile:{name:'Fixture Atelier'}});
    if(path.endsWith('/brands/'+brandId+'/customer-settings'))return ok(gate);
    if(path.endsWith('/brands/'+brandId+'/customers')){
      const term=url.searchParams.get('search')?.toLowerCase().trim()??'', p=Number(url.searchParams.get('page')||1);
      const all=term==='maya'?[customer,second]:term?[]:[customer,hidden,second];
      const items=term==='maya'?(p===1?[customer]:p===2?[second]:[]):p===1?all:[];
      return ok({items,total:all.length,page:p,limit:term==='maya'?1:25,hasNextPage:term==='maya'&&p===1,settings:{effectiveMinimumOrders:3}});
    }
    if(path=== '/users/'+shopperId+'/profile/public')return ok({id:shopperId,type:'REGULAR',role:'User',firstName:'Maya',lastName:'Rivers',username:customer.username,profileVisibility:'UNLOCKED'});
    if(path=== '/users/'+secondId+'/profile/public')return ok({id:secondId,type:'REGULAR',role:'User',firstName:'Maya',lastName:'Doe',username:second.username,profileVisibility:'UNLOCKED'});
    if(path.endsWith('/brands/'+brandId))return ok({id:brandId,brandFullName:'Fixture Atelier',username:owner.username,storeStatus:'OPEN',isStoreOpen:true});
    if(path.includes('/notification'))return ok({items:[],unreadCount:2,total:0});
    if(path.includes('/patches')||path.includes('/saved')||path.includes('/clips'))return ok({items:[],data:[],hasNextPage:false});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
}


import {sizes,inspect,fenceExternal} from './audit-helper';
for(const viewport of sizes) test('desktop audit Studio-Customers '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Studio-Customers','/studio?tab=customers',()=>page.getByRole('region',{name:'Customer list'}).waitFor({state:'visible',timeout:10000})); });
