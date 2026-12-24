import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4197';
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

async function installMocks(page:Page, theme:'light'|'dark', blockedWrites:string[]) {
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
    if(path.includes('/store/cart'))return ok(cart);
    if(path.includes('/bag/count'))return ok({standardQuantity:2,customLineCount:2,combinedCount:4});
    if(path.includes('/custom-orders/checkout-bag'))return ok({items:custom,total:2});
    if(path.includes('/delivery-addresses'))return ok({items:[]});
    if(path.includes('/payment/policy'))return ok({paystack:{customCardEntryEnabled:false}});
    if(path.includes('/payment/saved-cards'))return ok([]);
    if(path.includes('/payment/quote-unified'))return ok({currency:'NGN',grandTotal:232500,grandTotalMinor:23250000,standardSubtotal:20000,customSubtotal:210000,shippingCost:2500,shippingBrandCount:1,discountAmount:0,payable:true,quotedAt:'2026-12-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z'});
    if(path.includes('/store/status'))return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
    if(path.includes('/legal/'))return ok({documents:[{key:'PAYMENT_POLICY',version:'fixture'}]});
    if(path.includes('/notifications'))return ok({count:0,items:[]});
    if(path.includes('/orders/my') || path.includes('/sessions'))return ok({items:[],total:0});
    if(path.includes('/theme') || path.includes('/preferences'))return ok({theme,themePreference:theme});
    if(/\/(initialize|verify|refund|relock)/.test(path))blockedWrites.push(path);
    return ok({});
  });
}

for(const theme of ['light','dark'] as const)for(const width of [390,997,1069,1440]){
  test(`compact checkout & Bag ${theme} ${width}`,async({page},info)=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:theme});
    const blockedWrites:string[]=[];
    await installMocks(page,theme,blockedWrites);
    await page.goto('/checkout');
    const titleCard=page.getByRole('article',{name:title,exact:true});
    await expect(titleCard).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    await expect(page.getByRole('article',{name:otherTitle,exact:true})).toBeVisible();
    await expect(titleCard.getByText('VAT',{exact:true})).toBeVisible();
    await expect(titleCard.getByText('₦0.00',{exact:true})).toHaveCount(2);
    const cardBox=(await titleCard.boundingBox())!;
    const titleBox=(await titleCard.getByText(title,{exact:true}).boundingBox())!;
    const breakdownBox=(await titleCard.locator('dl').boundingBox())!;
    expect(titleBox.width).toBeGreaterThan(cardBox.width*0.5);
    expect(breakdownBox.width).toBeGreaterThan(cardBox.width*0.75);
    expect(await titleCard.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    expect(await titleCard.locator('details').getAttribute('open')).toBeNull();
    await expect(titleCard.getByText(/Custom-order payment is captured at placement/)).toBeHidden();
    await titleCard.getByText('Payment policy details',{exact:true}).click();
    await expect(titleCard.getByText(/Custom-order payment is captured at placement/)).toBeVisible();
    await titleCard.getByText('Payment policy details',{exact:true}).click();
    await titleCard.screenshot({path:info.outputPath(`checkout-summary-${theme}-${width}.png`)});
    await page.goto('/bag');
    await expect(page.getByRole('button',{name:'Open '+title})).toBeVisible();
    await expect(page.getByRole('button',{name:'Open '+otherTitle})).toBeVisible();
    const details=page.getByText('View price and policy details',{exact:true});
    await expect(details).toHaveCount(2);
    await expect(details.first().locator('..')).not.toHaveAttribute('open','');
    await details.first().click();
    await expect(details.first().locator('..').getByText('VAT',{exact:true})).toBeVisible();
    await expect(details.last().locator('..').getByText('VAT',{exact:true})).toBeHidden();
    expect(page.url()).toContain('/bag');
    await details.first().click();
    const bagCard=page.getByRole('button',{name:'Open '+title}).locator('..');
    expect(await bagCard.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await bagCard.screenshot({path:info.outputPath(`bag-summary-${theme}-${width}.png`)});
    expect(blockedWrites).toEqual([]);
  });
}
