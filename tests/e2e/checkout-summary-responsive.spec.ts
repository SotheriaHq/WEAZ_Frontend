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

const variantId = '22222222-2222-4222-8222-222222222222';
const variantTitle = 'Synthetic Petroleum Teal ready-to-wear';
const variant = {
  id: variantId, sourceId: variantId, sourceType: 'PRODUCT', entityType: 'PRODUCT', title: variantTitle,
  brand: { id: 'brand-2', name: 'Synthetic Atelier', acceptsOrders: true },
  media: { fileId: null, url: thumbnail, thumbnailUrl: thumbnail, type: 'IMAGE', alt: variantTitle },
  price: { amount: 60000, effectiveAmount: 60000, currency: 'NGN' },
  availability: { totalStock: 5, customOrderEnabled: false, standardCheckoutEnabled: true, isOnSale: false },
  category: { id: 'outerwear', slug: 'outerwear', name: 'Outerwear' }, tags: [],
};
const variantStatus = {
  productId: variantId, canBag: true, bagMode: 'STANDARD', stockState: 'IN_STOCK',
  standard: { available: true, alreadyBagged: false, requiresSize: true, requiresColor: true,
    selectedSize: null, selectedColor: null, sizes: ['M', 'L'], colors: ['Petroleum Teal', 'Black'], quantity: 1, stock: 5 },
  custom: { available: false, alreadyBagged: false, fittingState: 'COMPLETE', freshnessState: 'FRESH',
    requiredMeasurementKeys: [], requiredFreeformPointIds: [], missingMeasurementKeys: [] },
  userState: { authenticated: true, isOwner: false, hasPreviouslyBaggedOrOrdered: false },
  ui: { defaultAction: 'OPEN_SELECTOR', heartbeatState: 'ENABLED' },
};
const facets = { audience: [], categories: [], categoryTypes: [], brands: [], tags: [],
  colors: [], sizes: [], fulfilment: [], onSale: [], inStockOnly: [], dimensions: {}, price: null };

async function installMocks(page:Page, theme:'light'|'dark', blockedWrites:string[], figureFixture = false, queueFixture?: { waitingCount: number }) {
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:buyerId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,token,theme})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',theme);
    localStorage.setItem('wiez.theme',theme);
    localStorage.setItem('aru.consent',JSON.stringify({version:1,decidedAt:new Date().toISOString(),analytics:false,thirdPartySignIn:false}));
  },{profile:{...profile,themePreference:theme},token,theme});
  if (figureFixture || queueFixture) await page.addInitScript(() => {
    const record={ version:'2026-04-20', essential:true, analytics:false, personalization:false, thirdPartySignIn:false, updatedAt:'2026-11-25T00:00:00.000Z' };
    localStorage.setItem('aru.consent.v1',JSON.stringify(record));
    localStorage.setItem('wiez.consent',JSON.stringify(record));
  });
  await page.route('**/*',async route=>{
    const req=route.request(); const url=new URL(req.url()); const path=url.pathname;
    if(path==='/fixture-checkout.svg') return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><rect width="200" height="240" fill="#92657d"/></svg>'});
    if(url.origin===origin && !['xhr','fetch'].includes(req.resourceType()))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({success:true,statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.includes('/auth/refresh'))return ok({accessToken:token,user:{...profile,themePreference:theme}});
    if(path.includes('/auth/profile') || path.endsWith('/users/me'))return ok({user:{...profile,themePreference:theme},...profile,themePreference:theme});
    if ((figureFixture || queueFixture) && req.method() !== 'GET' && /\/(store\/cart|custom-orders\/checkout-bag|bag\/standard|payment\/(?:initialize|verify|refund|relock))/.test(path)) {
      blockedWrites.push(req.method()+' '+path);
      return route.fulfill({status:403,headers,contentType:'application/json',body:'{"message":"Synthetic read-only bag fixture"}'});
    }
    if(path.includes('/store/cart'))return ok(queueFixture ? {items:[],subtotal:0,itemCount:0,totalQuantity:0,currency:'NGN'} : figureFixture ? { ...cart, items: cart.items.map(item => ({
      ...item, product: {...item.product, price:12000, salePrice:10000, effectivePrice:10000, isOnSale:true},
    })) } : cart);
    if (figureFixture && path.endsWith('/market/page')) return ok({
      generatedAt:'2026-12-01T00:00:00Z',epoch:'synthetic-bag',metadata:{partial:false},sections:[{
        key:'fresh-drops',title:'Fresh Drops',template:'RAIL',layout:'HORIZONTAL_RAIL',items:[variant],
        viewAll:{enabled:false,label:'View all',availableSorts:['newest']},
      }],
    });
    if (figureFixture && path.endsWith('/market/catalog')) return ok({
      items:[variant],pagination:{hasNextPage:false,nextCursor:null},availableSorts:['newest'],
      sort:{requested:'newest',effective:'newest'},total:1,meta:{fallbackReason:null,notice:null},facets,
    });
    if (figureFixture && path.endsWith('/market/facets')) return ok(facets);
    if (figureFixture && path.endsWith('/store/products/'+variantId+'/bag-status')) return ok(variantStatus);
    if (figureFixture && path.endsWith('/products/'+variantId)) return ok({
      id:variantId,title:variantTitle,trackInventory:true,allowBackorders:false,totalStock:5,
      variants:[{size:'M',color:'Petroleum Teal',stock:1},{size:'M',color:'Black',stock:2},{size:'L',color:'Petroleum Teal',stock:1},{size:'L',color:'Black',stock:1}]
    });
    if(path.includes('/bag/count'))return ok({standardQuantity:2,customLineCount:2,combinedCount:4});
    if(path.includes('/custom-orders/checkout-bag'))return ok(queueFixture ? {items:[custom[0]],total:1} : {items:custom,total:2});
    if(path.includes('/delivery-addresses'))return ok({items:queueFixture ? [{id:'queue-address',customerName:'Synthetic Shopper',firstName:'Synthetic',lastName:'Shopper',street:'1 Synthetic Street',apartment:'',city:'Ikeja',state:'Lagos',postalCode:'100001',country:'Nigeria',phone:'+2348030000000',contactEmail:'buyer@example.test',updatedAt:'2026-12-31T00:00:00Z'}] : []});
    if(path.includes('/payment/policy'))return ok({paystack:{customCardEntryEnabled:false}});
    if(path.includes('/payment/saved-cards'))return ok([]);
    if(queueFixture && path.includes('/payment/quote-unified')){
      const quotedAt=new Date(Date.now()-1000).toISOString(),expiresAt=new Date(Date.now()+900000).toISOString();
      const item={lineType:'CUSTOM_ORDER',lineId:'line-1',quantity:1,brandId:'brand-1',brandName:'Synthetic Atelier',lineTotal:105000,lineTotalMinor:10500000,queueJumpFeeMinor:0,prioritySelected:false};
      return ok({currency:'NGN',grandTotal:105000,grandTotalMinor:10500000,standardSubtotal:0,customSubtotal:105000,shippingCost:0,shippingBrandCount:0,discountAmount:0,payable:true,quotedAt,expiresAt,items:[item],
        paystackCustomerFeePolicyActive:true,paystackLocalFeeEstimate:{orderNetMinor:10500000,feeMinor:170051,grossMinor:10670051},
        customQueueDisclosure:{status:'AVAILABLE',required:false,quoteId:'00000000-0000-4000-8000-000000000001',version:'CUSTOM_QUEUE_WAIT_V1',paymentPolicyVersion:'fixture',digest:'a'.repeat(64),quotedAt,expiresAt,
          terms:{waitingDays:42,retainOpensHoursBeforeExpiry:48,retainClosesHoursBeforeExpiry:12,cancellationVatWithheld:true,garmentDeductionPercent:10,jumpDeductionPercent:10,deliveryRefundedInFull:true,paidPriorityPercent:20,maxConsecutivePriorityPromotions:2,capturedBeforeActive:true,laneAndDatesNotGuaranteed:true,paidJumpOptional:true,shopperCancellationProcessingFeeRefunded:false,companyCausedPaymentRecoverySeparatePolicy:true},
          lines:[{lineId:'line-1',brandId:'brand-1',brandName:'Synthetic Atelier',advisory:'WAIT_EXPECTED',waitingCount:queueFixture.waitingCount,protectedUpNext:false,prioritySelected:false,priorityAvailable:true,jumpFeeMinor:0,lineTotalMinor:10500000,currency:'NGN'}]}});
    }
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

// Entirely synthetic shopper and products, all API/third-party requests intercepted.
// No add, quantity-write or payment action is submitted by this test.
for (const {theme,width} of [
  {theme:'light',width:320},{theme:'dark',width:390},{theme:'light',width:1440},
] as const) {
  test(`Bag numeric theme and text option selection ${theme} ${width}`, async ({page}, info) => {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    const blockedWrites:string[]=[];
    await installMocks(page,theme,blockedWrites,true);
    await page.goto(width >= 1024 ? '/market' : '/bag');
    if (width >= 1024) await page.getByRole('button',{name:'My Bag',exact:true}).click();
    const bag = width >= 1024
      ? page.getByRole('dialog',{name:'My Bag',exact:true})
      : page.getByRole('region',{name:'My Bag',exact:true});
    await expect(bag.getByRole('button',{name:'Open '+title})).toBeVisible();
    const priceColor = theme === 'dark' ? 'rgb(192, 132, 252)' : 'rgb(78, 17, 184)';
    const summary = bag.getByText('Total',{exact:true}).locator('../..');
    for (const [label,amount] of [['Store items','₦20,000'],['Custom requests','₦210,000'],['Total','₦230,000']]) {
      const caption=summary.getByText(label,{exact:true});
      const figure=caption.locator('xpath=following-sibling::span[1]');
      await expect(figure).toHaveText(amount);
      await expect(figure).toHaveCSS('color',priceColor);
      await expect(figure).toHaveCSS('font-weight','700');
      await expect(caption).toHaveCSS('font-weight','400');
      expect(await caption.evaluate(el=>getComputedStyle(el).color)).not.toBe(priceColor);
    }
    const standardQuantity=bag.getByRole('button',{name:'Decrease quantity for Synthetic Long Ready To Wear Product'}).locator('xpath=following-sibling::span[1]');
    await expect(standardQuantity).toHaveText('2');
    await expect(standardQuantity).toHaveCSS('color',priceColor);
    await expect(standardQuantity).toHaveCSS('font-weight','700');
    const former=bag.getByText('₦24,000',{exact:true});
    await expect(former).toHaveCSS('text-decoration-line','line-through');
    expect(await former.evaluate(el=>getComputedStyle(el).color)).not.toBe(priceColor);
    await expect(bag.getByRole('button',{name:'Open '+title}).getByText('₦105,000',{exact:true})).toHaveCSS('color',priceColor);
    await expect(bag.locator('.aru-price-current').first()).toBeVisible();
    expect(await bag.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await bag.screenshot({path:info.outputPath(`bag-figures-${theme}-${width}.png`)});
    if (width >= 1024) await bag.getByRole('button',{name:'Close bag'}).click();
    else await page.goto('/market');

    const merchandisingCard=page.locator('[data-card-branch="product"]').filter({hasText:variantTitle}).first();
    await expect(merchandisingCard).toBeVisible();
    await merchandisingCard.getByRole('button',{name:'Bag It',exact:true}).click();
    const selector=page.getByRole('dialog',{name:'Select options for '+variantTitle});
    await expect(selector).toBeVisible();
    const size=selector.getByRole('button',{name:'M',exact:true});
    const teal=selector.getByRole('button',{name:'Petroleum Teal',exact:true});
    const black=selector.getByRole('button',{name:'Black',exact:true});
    // Selected options show bold text and a slight scale with no fill.
    const noFill='rgba(0, 0, 0, 0)';
    const isSelectedLook=(el:Element)=>{const cs=getComputedStyle(el);return cs.backgroundColor==='rgba(0, 0, 0, 0)'&&Number(cs.scale)>1;};
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed','true');
    await expect(size).toHaveCSS('background-color',noFill);
    await expect.poll(()=>size.evaluate(isSelectedLook)).toBe(true);
    await teal.click();
    await expect(teal).toHaveAttribute('aria-pressed','true');
    await expect(teal).toHaveCSS('background-color',noFill);
    await expect.poll(()=>teal.evaluate(isSelectedLook)).toBe(true);
    await expect(black).toHaveAttribute('aria-pressed','false');
    await expect.poll(()=>black.evaluate(isSelectedLook)).toBe(false);
    await black.click();
    await expect(black).toHaveAttribute('aria-pressed','true');
    await expect(black).toHaveCSS('background-color',noFill);
    await expect(teal).toHaveAttribute('aria-pressed','false');
    await expect.poll(()=>teal.evaluate(isSelectedLook)).toBe(false);
    const quantity=selector.getByRole('button',{name:'Decrease quantity'}).locator('xpath=following-sibling::span[1]');
    await expect(quantity).toHaveText('1');
    await expect(quantity).toHaveCSS('font-weight','700');
    await expect(quantity).toHaveCSS('color',priceColor);
    await selector.getByRole('button',{name:'Increase quantity'}).click();
    await expect(quantity).toHaveText('2');
    await expect(selector.getByRole('button',{name:'Increase quantity'})).toBeDisabled();
    await teal.click();
    await expect(quantity).toHaveText('1');
    await expect(selector.getByRole('button',{name:'Increase quantity'})).toBeDisabled();
    expect(await selector.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await selector.screenshot({path:info.outputPath(`bag-selector-${theme}-${width}.png`)});
    await selector.getByRole('button',{name:/Cancel/}).click();
    await expect(selector).toBeHidden();
    expect(blockedWrites).toEqual([]);
  });
}

for(const {theme,width,waitingCount} of [{theme:'light',width:390,waitingCount:0},{theme:'dark',width:1440,waitingCount:2}] as const){
  test(`Custom queue reason and Read more keyboard focus ${theme} ${width}`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    const blockedWrites:string[]=[];
    await installMocks(page,theme,blockedWrites,false,{waitingCount});
    await page.goto('/checkout');
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    await expect(page.getByRole('article',{name:title,exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Continue to Payment'}).click();
    const cardPayment=page.getByRole('radio',{name:/Card payment/i});
    const cardPaymentLabel=page.locator('label').filter({has:cardPayment});
    await expect(cardPaymentLabel).toBeVisible();
    await cardPaymentLabel.click({timeout:10000});
    await expect(cardPayment).toBeChecked();
    const panel=page.getByRole('region',{name:'Custom order payment terms'});
    await expect(panel.getByText('Expected status: Waiting',{exact:true})).toBeVisible();
    if(!waitingCount){
      await expect(panel.getByText(/does not currently have an available production slot/)).toBeVisible();
      await expect(panel.getByText(/0 currently waiting|orders ahead of yours/)).toHaveCount(0);
    }else{
      await expect(panel.getByText('2 orders',{exact:true})).toBeVisible();
      await expect(panel.getByText(/waiting\. Your queue position is not guaranteed/)).toBeVisible();
      await expect(panel.getByText(/ahead of yours/)).toHaveCount(0);
    }
    const queue=panel.getByRole('checkbox',{name:/I understand the current custom-order queue/});
    const fee=page.getByRole('checkbox',{name:/I understand the payment processing fee/});
    await expect(queue).toBeVisible();await expect(queue).not.toBeChecked();await expect(fee).toBeVisible();await expect(fee).not.toBeChecked();
    for(const value of ['10% of the garment subtotal','10% of any paid priority fee','100% of the delivery fee','20% of the garment subtotal']){
      const figure=panel.getByText(value,{exact:true});await expect(figure).toBeVisible();expect(await figure.evaluate(el=>el.tagName)).toBe('STRONG');
    }
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    const opener=panel.getByRole('button',{name:/Read more — How the queue works/});await opener.focus();await opener.press('Enter');
    const dialog=page.getByRole('dialog',{name:'How the queue works'});await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('list',{name:'Waiting queue steps'})).toHaveText(/Pending:.*Up Next:.*Active:/s);
    await expect(dialog).toContainText(/may enter Active directly/);
    await expect(dialog.getByRole('button',{name:/Read more/})).toHaveCount(0);
    await expect(dialog.getByText(/possible stages, not a guaranteed queue position/i)).toBeVisible();
    for(const value of ['42-day','48 and 12 hours','42 days'])await expect(dialog.getByText(value,{exact:true})).toBeVisible();
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await expect(dialog.getByRole('button',{name:'Close modal'})).toBeFocused();
    await page.keyboard.press('Shift+Tab');await expect(dialog.getByRole('button',{name:'Close',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');await expect(dialog).toBeHidden();await expect(opener).toBeFocused();
    await expect(queue).not.toBeChecked();await expect(fee).not.toBeChecked();expect(blockedWrites).toEqual([]);
  });
}
