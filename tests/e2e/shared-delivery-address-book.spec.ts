import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4198';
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

const shipping={firstName:'Synthetic',lastName:'Shopper',phone:'+2348030000000',street:'1 Synthetic Road',apartment:'Unit 4',city:'Ikeja',state:'Lagos',country:'Nigeria',postalCode:'100001'};
const configuration={id:'fixture-config',brandId:'brand-1',sourceType:'DESIGN',sourceId:'source-1',title:'Synthetic custom design',requiredMeasurementKeys:['CHEST'],requiredFreeformPointIds:[],requiredMeasurementPoints:[{id:'chest',key:'CHEST',label:'Chest',minValueCm:40,maxValueCm:150}],baseProductionCharge:'8000',fabricCostPerYard:'0',rushEnabled:false,productionLeadDays:2,deliveryMinDays:2,deliveryMaxDays:4,deliveryScope:'NIGERIA',revisionPolicy:'Standard',returnPolicy:'Standard',defectPolicy:'Standard',fabricSourcingMode:'BRAND',isActive:true,currentVersion:1,rules:[],versions:[{id:'version-1'}],brand:{id:'brand-1',name:'Synthetic Atelier'}};
async function installMocks(page:Page, theme:'light'|'dark', blockedWrites:string[], savedWrites:unknown[]) {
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
    if(path.includes('/delivery-addresses')){
      if(req.method()==='PUT'){const body=req.postDataJSON();savedWrites.push(body);return ok({items:body.items});}
      return ok({items:[]});
    }
    if(path.endsWith('/store/orders'))return ok({items:Array.from({length:9},(_,i)=>({id:'old-order-'+i,shippingAddress:shipping})),total:9});
    if(path.endsWith('/custom-order-configurations/fixture-config'))return ok(configuration);
    if(path.includes('/custom-orders/queue/'))return ok({capacity:{tierKey:'FREE',active:2,inDelivery:2,queueJumpAllowed:false},counts:{ACTIVE:0,UP_NEXT:0,IN_DELIVERY:0},intakeAllowed:true,queueJumpAllowed:false,queueJumpEnabled:false,jumpAvailable:false});
    if(path.includes('/preferences/display-chart'))return ok({displayChartFamily:'UK'});
    if(path.includes('/size-fit'))return ok({measurements:{CHEST:90},preferredLengthUnit:'CM',lastUpdatedAt:new Date().toISOString()});
    if(path.endsWith('/custom-orders/price-preview'))return ok({checkoutIntentId:'synthetic-preview',configurationVersionId:'version-1',currency:'NGN',quoteStatus:'READY',priceLockExpiresAt:'2099-01-01T00:00:00Z',buyerPriceSummary:{grandTotal:10000,subtotal:8000,shippingFee:2000,vatAmount:0,queueJumpFee:0}});
    if(req.method()==='POST'&&path.endsWith('/custom-orders')){blockedWrites.push(path);return route.fulfill({status:409,headers,body:'Synthetic test does not place orders'});}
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


for(const width of [390,1440]){
  test('shared address history, selection and quote at '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    const blockedWrites:string[]=[];const savedWrites:unknown[]=[];
    await installMocks(page,'light',blockedWrites,savedWrites);
    await page.goto('/checkout');
    const shippingActions=page.getByRole('button',{name:'Open shipping address actions'});
    await expect(shippingActions).toHaveCount(1);
    await expect(page.getByRole('button',{name:/Synthetic Shopper.*1 Synthetic Road/})).toHaveCount(1);
    await expect.poll(()=>savedWrites.length).toBeGreaterThan(0);
    expect(savedWrites.every((body:any)=>body.items.length===1&&!!body.items[0].id)).toBeTruthy();
    const addressBefore=await page.evaluate(id=>JSON.parse(localStorage.getItem('wiez.deliveryAddresses:'+id)!),buyerId);
    expect(addressBefore[0].contactEmail).toBe('buyer@example.test');
    await page.getByRole('button',{name:/Synthetic Shopper.*1 Synthetic Road/}).click();
    expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('wiez.deliveryAddresses:'+id)!),buyerId)).toEqual(addressBefore);
    await page.goto('/custom-orders/new?configurationId=fixture-config');
    await expect(page.getByRole('heading',{name:'Synthetic custom design'})).toBeVisible({timeout:15000});
    const customActions=page.getByRole('button',{name:'Open address actions'});
    console.log('Synthetic custom route:',page.url(),(await page.locator('body').innerText()).slice(0,1400));
    await expect(customActions).toHaveCount(1);
    await expect(page.getByRole('button',{name:/Synthetic Shopper.*1 Synthetic Road/})).toHaveCount(1);
    await page.getByRole('button',{name:/Synthetic Shopper.*1 Synthetic Road/}).click();
    const confirmation=page.getByRole('checkbox',{name:/I confirm these measurement values/});
    await confirmation.check();
    const preview=page.getByRole('button',{name:'Lock price preview'});
    await preview.click();
    await expect(page.getByText(/Price lock ends/)).toBeVisible();
    await expect(customActions).toHaveCount(1);
    expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('wiez.deliveryAddresses:'+id)!),buyerId)).toEqual(addressBefore);
    expect(blockedWrites).toEqual([]);
  });
}
