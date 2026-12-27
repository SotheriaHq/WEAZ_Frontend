import { expect, test, type Page } from '@playwright/test';
import { expectSecondaryTone } from '../helpers/secondaryTone';

const origin = 'http://127.0.0.1:4199';
const title = 'SIT Refund QA – Midnight Plum Bronze Ceremony Set';
const otherTitle = 'A second synthetic made-to-measure embroidered look';
const buyerId = '11111111-1111-4111-8111-111111111111';
const thumbnail = origin + '/fixture-checkout.svg';
const line = (sourceTitle: string, i: number) => ({
  sessionId: 'line-' + i, sourceId: 'source-' + i, sourceType:'DESIGN', sourceTitle, sourceBrandName: 'Synthetic Atelier',
  sourcePrimaryMediaUrl: thumbnail, measurementCount: 5, rushSelected: false, canProceedToPayment: true,
  priceLockExpiresAt: '2099-01-01T00:00:00Z', isPriceLockExpired: false,
  buyerPriceSummary:{grandTotal:105000,subtotal:101000,shippingFee:4000,queueJumpFee:0,vatAmount:0,currency:'NGN'}
});
const custom = [line(title,1), line(otherTitle,2)];
const profile = {id:buyerId,type:'REGULAR',role:'USER',firstName:'Synthetic',lastName:'Shopper',email:'buyer@example.test',phoneNumber:'+2348030000000',username:'synthetic-shopper',isEmailVerified:true,gender:'MAN'};
const cart = {items:[{id:'regular-1',productId:'product-1',quantity:2,selectedSize:'M',selectedColor:'Ivory',itemTotal:20000,product:{id:'product-1',name:'Synthetic Long Ready To Wear Product',price:10000,effectivePrice:10000,thumbnail,isOnSale:false,sizes:['M'],colors:['Ivory'],totalStock:5},brand:{id:'brand-1',name:'Synthetic Atelier',currency:'NGN'}}],subtotal:20000,itemCount:1,totalQuantity:2,currency:'NGN'};

const longOrderName='Synthetic handwoven ceremonial garment with an intentionally long complete product title';
const standardOrders=Array.from({length:8},(_,i)=>{const item={id:'item-'+i,productId:'product-'+i,name:longOrderName+' '+(i+1),thumbnail,price:14500,unitPrice:14500,quantity:1,selectedSize:'M',selectedColor:'Ivory',reviewState:'NOT_DELIVERED'};return {id:'order-'+i,brandId:'brand-1',buyerId,customerName:'Synthetic Shopper',items:[item],orderItems:[item],totalAmount:17000+i*1900,shippingCost:2500,currency:'NGN',status:['PENDING','PROCESSING','SHIPPED','DELIVERED'][i%4],paymentStatus:'PAID',createdAt:'2026-12-21T09:00:00Z',updatedAt:'2026-12-22T10:00:00Z',brand:{id:'brand-1',name:'Synthetic Atelier',currency:'NGN'}};});
const history=Array.from({length:12},(_,i)=>({reference:'SYNTHETIC-AUDIT-REFERENCE-ONLY-'+String(i).padStart(3,'0'),gateway:'PAYSTACK',subjectType:'STANDARD_ORDER',status:'SUCCESS',state:['ORDER_READY','REVIEW','CHECKING','REFUNDED'][i%4],amount:105000+i*5000,currency:'NGN',createdAt:'2026-12-20T08:00:00Z',updatedAt:'2026-12-21T08:30:00Z',orderCount:i%4===0?1:0,paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:10500000+i*500000,processingFeeMinor:170000,totalDebitedMinor:10670000+i*500000,differenceMinor:0,evidence:'VERIFIED'}}));
const notifications=Array.from({length:25},(_,i)=>({id:'notice-'+i,type:'PAYMENT_STATUS_UPDATED',version:1,message:'Synthetic notification with a longer descriptive payment status update '+(i+1),createdAt:new Date(Date.now()-(i+1)*3600000).toISOString(),isRead:i>2}));
async function installMocks(page:Page, theme:'light'|'dark', blockedWrites:string[], emptyBag=false) {
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:buyerId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,token,theme})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',theme);
    localStorage.setItem('wiez.theme',theme);
    localStorage.setItem('aru.consent',JSON.stringify({version:1,decidedAt:new Date().toISOString(),analytics:false,thirdPartySignIn:false}));
  },{profile:{...profile,themePreference:theme},token,theme});
  await page.route('**/*',async route=>{
    const req=route.request(); const url=new URL(req.url()); const path=url.pathname;
    if(path==='/fixture-checkout.svg') return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><rect width="200" height="240" fill="#92657d"/></svg>'});
    if(url.origin===origin && !['xhr','fetch'].includes(req.resourceType()))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({success:true,statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.includes('/auth/refresh'))return ok({accessToken:token,user:{...profile,themePreference:theme}});
    if(path.includes('/auth/profile') || path.endsWith('/users/me'))return ok({user:{...profile,themePreference:theme},...profile,themePreference:theme});
    if(path.includes('/store/cart'))return ok(emptyBag ? {...cart,items:[],subtotal:0,itemCount:0,totalQuantity:0} : cart);
    if(path.includes('/bag/count'))return ok(emptyBag ? {standardQuantity:0,customLineCount:0,combinedCount:0} : {standardQuantity:2,customLineCount:2,combinedCount:4});
    if(path.includes('/custom-orders/checkout-bag'))return ok(emptyBag ? {items:[],total:0} : {items:custom,total:2});
    if(path.includes('/delivery-addresses'))return ok({items:[]});
    if(path.includes('/payment/policy'))return ok({paystack:{customCardEntryEnabled:false}});
    if(path.includes('/payment/saved-cards'))return ok([]);
    if(path.includes('/payment/quote-unified'))return ok({currency:'NGN',grandTotal:232500,grandTotalMinor:23250000,standardSubtotal:20000,customSubtotal:210000,shippingCost:2500,shippingBrandCount:1,discountAmount:0,payable:true,quotedAt:'2026-12-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z'});
    if(path.includes('/store/status'))return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
    if(path.includes('/legal/'))return ok({documents:[{key:'PAYMENT_POLICY',version:'fixture'}]});
    if(path.endsWith('/notifications/unread-count'))return ok({count:3});
    if(path.endsWith('/notifications'))return ok({items:notifications,hasNextPage:false,endCursor:null});
    if(path.endsWith('/payment/attempts'))return ok({items:history,nextCursor:null});
    if(path.endsWith('/store/orders/version'))return ok({version:1});
    if(path.endsWith('/store/orders'))return ok({items:standardOrders,total:standardOrders.length,page:1,totalPages:1});
    if(path.endsWith('/custom-orders'))return ok({items:[{id:'synthetic-custom-01',status:'ACTIVE',paymentStatus:'PAID',sourceType:'DESIGN',sourceId:'synthetic-design',sourceTitle:'Synthetic custom garment with a full descriptive title',brand:{id:'brand-1',name:'Synthetic Atelier'},buyerPriceSummary:{grandTotal:105000,currency:'NGN'},currentProgressStage:'PRODUCTION',createdAt:'2026-12-21T09:00:00Z'}],total:1,page:1,totalPages:1});
    if(path.endsWith('/messages/summaries'))return ok({items:[]});
    if(path.includes('/orders/my') || path.includes('/sessions'))return ok({items:[],total:0});
    if(path.includes('/theme') || path.includes('/preferences'))return ok({theme,themePreference:theme});
    if(/\/(initialize|verify|refund|relock)/.test(path))blockedWrites.push(path);
    if(!['GET','HEAD'].includes(req.method())&&!path.endsWith('/payment/quote-unified'))return route.abort();
    return ok({});
  });
}



import { sizes, fenceExternal, dismiss, withinViewport } from './regression-helper';
for(const viewport of sizes) test('password toggle labels and shopper totals at '+viewport.width, async ({page})=>{
  await page.setViewportSize(viewport);
  await fenceExternal(page);
  await installMocks(page,'light',[]);
  await page.goto('/settings');
  await dismiss(page);
  const show=page.getByRole('button',{name:'Show',exact:true});
  await expect(show).toHaveCount(3,{timeout:15000});
  for(let i=0;i<3;i++){
    const toggle=show.first();
    await expect(toggle).toBeVisible();
    const layout=await toggle.evaluate(el=>{
      const range=document.createRange();range.selectNodeContents(el);
      const button=el.getBoundingClientRect(),parent=el.parentElement!.getBoundingClientRect(), input=el.parentElement!.querySelector('input')!.getBoundingClientRect();
      return {lines:range.getClientRects().length,contained:button.right<=parent.right+1&&button.left>=input.right-1,whiteSpace:getComputedStyle(el).whiteSpace};
    });
    expect(layout).toEqual({lines:1,contained:true,whiteSpace:'nowrap'});
    await withinViewport(toggle,viewport.width);
    await toggle.click();
  }
  await expect(page.getByRole('button',{name:'Hide',exact:true})).toHaveCount(3);
  await page.goto('/orders');
  await dismiss(page);
  const standard=page.getByText('₦17,000.00',{exact:true}).first();
  await expect(standard).toBeVisible({timeout:15000});
  const brandColor=async()=>page.evaluate(()=>{
    const e=document.createElement('span');e.style.color='var(--wiez-action-brand)';document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;
  });
  expect(await standard.evaluate(e=>getComputedStyle(e).color)).toEqual(await brandColor());
  const resultList=page.getByRole('region',{name:'Shopper order results'});
  const progress=page.getByRole('group',{name:'Order progress'});
  await progress.scrollIntoViewIfNeeded();
  const initialHeight=(await resultList.boundingBox())!.height;
  await resultList.evaluate(el=>{el.scrollTop=100;});
  await progress.getByRole('button',{name:'Cancelled',exact:true}).click();
  await expect(resultList.getByText('No orders match your current filters.')).toBeVisible();
  expect(Math.abs((await resultList.boundingBox())!.height-initialHeight)).toBeLessThanOrEqual(1);
  expect(await resultList.evaluate(el=>el.scrollTop)).toBe(0);
  await progress.getByRole('button',{name:'All Orders',exact:true}).click();
  await expect(resultList.getByText('₦17,000.00',{exact:true}).first()).toBeVisible();
  expect(Math.abs((await resultList.boundingBox())!.height-initialHeight)).toBeLessThanOrEqual(1);
  await page.getByRole('button',{name:/Custom Orders/i}).first().click();
  const custom=page.getByText('₦105,000.00',{exact:true}).first();
  await expect(custom).toBeVisible({timeout:15000});
  expect(await custom.evaluate(e=>getComputedStyle(e).color)).toEqual(await brandColor());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
});

 test('Settings secondary navigation and empty Bag guidance use lagoon text without changing the primary action',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  await fenceExternal(page);
  await installMocks(page,'light',[],true);
  await page.goto('/settings');
  await dismiss(page);
  const nav=page.getByRole('navigation',{name:'Settings sections'}).filter({visible:true});
  await expectSecondaryTone(nav.getByRole('button',{name:'Privacy Controls'}));
  const active=nav.getByRole('button',{name:'Account Security'});
  await expect(active).toHaveAttribute('aria-current','page');
  await expect(active).toHaveClass(/aru-selected/);
  await page.goto('/bag');
  await dismiss(page);
  await expect(page.getByText('Your bag is empty')).toBeVisible();
  await expectSecondaryTone(page.getByText(/Discover amazing fashion from African designers/),'--aru-calm-text');
  await expect(page.getByRole('button',{name:'Start Shopping'})).toHaveClass(/btn-frost-primary/);
});
