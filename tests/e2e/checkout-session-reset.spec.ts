import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:5175';
const fixtureApi = 'https://audit-fixture.invalid';
const buyerId = '11111111-1111-4111-8111-111111111111';
const profile = {
  id: buyerId, type: 'REGULAR', role: 'USER', firstName: 'Synthetic', lastName: 'Shopper',
  email: 'buyer@example.test', phoneNumber: '+2348030000000', username: 'checkout-fixture',
  isEmailVerified: true, gender: 'MAN',
};
const title = 'Synthetic ready-to-wear checkout fixture';
const thumbnail = origin + '/fixture-checkout.svg';
const cart = {
  items: [{
    id: 'fixture-line', productId: 'fixture-product', quantity: 1, selectedSize: 'M',
    selectedColor: 'Indigo', itemTotal: 12000, brand: { id: 'fixture-brand', name: 'Synthetic Atelier', currency: 'NGN' },
    product: { id: 'fixture-product', name: title, price: 12000, isOnSale: false,
      effectivePrice: 12000, sizes: ['M'], colors: ['Indigo'], totalStock: 10, thumbnail },
  }], subtotal: 12000, itemCount: 1, totalQuantity: 1, currency: 'NGN',
};
const address = (id: string, state: string, city: string, street: string, updatedAt: string) => ({
  id, state, city, street, updatedAt, firstName: profile.firstName, lastName: profile.lastName,
  customerName: 'Synthetic Shopper', contactEmail: profile.email, phone: profile.phoneNumber,
  apartment: '', postalCode: '', country: 'Nigeria',
});
const lagos = address('fixture-lagos','Lagos','Ikeja','1 Synthetic Lagos Street','2026-12-01T00:00:00Z');
const fct = address('fixture-fct','FCT','Abuja','2 Synthetic Abuja Street','2026-11-30T00:00:00Z');

type Init = { key: string; header: string; shippingState: string; acceptedFee: boolean; saveCard: boolean; expectedTotalMinor: number };

async function selectPaymentAndConfirm(page: Page) {
  await page.getByRole('button', { name: 'Continue to Payment', exact: true }).click();
  const card = page.getByRole('radio', { name: /Card payment/i });
  await expect(card).toBeVisible();
  if (!(await card.isChecked())) await page.getByText('Card payment',{exact:true}).click();
  await expect(card).toBeChecked();
  const details = page.getByRole('checkbox', { name: /I confirm these payment details are correct/ });
  if (!(await details.isChecked())) await details.check();
  const fee = page.getByRole('checkbox', { name: /I understand the payment processing fee/ });
  await expect(fee).toBeEnabled();
  await expect(fee).not.toBeChecked();
  await fee.check();
  await expect(page.getByRole('checkbox',{name:/Save this card for faster checkout/})).not.toBeChecked();
}

test('TEST-only failed checkout rotates the idempotency key after 409 and an address change', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const inits: Init[] = [];
  const forbiddenWrites: string[] = [];
  const providerTraffic: string[] = [];
  const externalDocuments: string[] = [];
  let addresses = [lagos, fct];
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({sub:buyerId})).toString('base64url') + '.sig';

  await page.addInitScript(({ profile, token }) => {
    const consent = JSON.stringify({version:'2026-04-20', essential:true, analytics:false, personalization:false, thirdPartySignIn:false, updatedAt:'2026-12-01T00:00:00Z'});
    localStorage.setItem('aru.consent.v1', consent);
    localStorage.setItem('wiez.consent', consent);
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
  }, { profile, token });

  // Every external request is blocked; even an unexpected authentication or
  // checkout route must never reach another service. Mock API calls are fulfilled
  // locally and only the exact fixture POST may return a failed TEST attempt.
  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    if (url.origin === origin && path === '/fixture-checkout.svg') {
      return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><rect width="200" height="240" fill="#756183"/></svg>'});
    }
    if (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(req.resourceType()) && ['GET','HEAD'].includes(method)) {
      return route.continue();
    }
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== fixtureApi) {
      if (/paystack|flutterwave|stripe/i.test(url.hostname)) providerTraffic.push(url.hostname);
      if (req.resourceType() === 'document') externalDocuments.push(url.origin);
      return route.abort('blockedbyclient');
    }
    const headers = {'access-control-allow-origin':origin, 'access-control-allow-credentials':'true',
      'access-control-allow-methods':'GET,POST,PUT,OPTIONS', 'access-control-allow-headers':req.headers()['access-control-request-headers'] ?? 'authorization,content-type,idempotency-key'};
    const reply = (status: number, data: unknown) => route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
    const ok = (data: unknown) => reply(200,{success:true,statusCode:200,message:'OK',data});
    if (method === 'OPTIONS') return route.fulfill({status:204,headers});
    if (path.endsWith('/auth/refresh') || path.endsWith('/auth/profile') || path.endsWith('/auth/me') || path.endsWith('/users/me')) {
      if (method !== 'GET' && !(method === 'POST' && path.endsWith('/auth/refresh'))) {
        forbiddenWrites.push(method+' '+path); return reply(403,{message:'Fixture denies unexpected writes'});
      }
      return ok({accessToken:token,user:profile,...profile});
    }
    if (path.endsWith('/users/me/delivery-addresses')) {
      if (method === 'PUT') {
        addresses = req.postDataJSON().items;
        return ok({items:addresses});
      }
      if (method === 'GET') return ok({items:addresses});
    }
    if (method === 'GET') {
      if (path.endsWith('/store/cart') || path.endsWith('/cart')) return ok(cart);
      if (path.endsWith('/bag/count')) return ok({standardQuantity:1,customLineCount:0,combinedCount:1});
      if (path.endsWith('/custom-orders/checkout-bag')) return ok({items:[],total:0});
      if (path.endsWith('/payment/policy')) return ok({paystack:{customCardEntryEnabled:false,cardholderNameMatchMode:'soft',validationSessionRequired:false},savedMethods:{canonicalEnabled:true}});
      if (path.endsWith('/payment/saved-cards')) return ok([]);
      if (path.includes('/legal/')) return ok({documents:[{key:'PAYMENT_POLICY',version:'fixture-test'}]});
      if (path.includes('/orders/my') || path.includes('/sessions')) return ok({items:[],total:0});
      if (path.includes('/notifications')) return ok({items:[],count:0,total:0,unreadCount:0});
      if (path.endsWith('/store/status')) return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
      return ok({});
    }
    if (path.endsWith('/payment/quote-unified') && method === 'POST') {
      const state = req.postDataJSON().shippingState;
      const shippingCost = state === 'FCT' ? 3500 : 2500;
      const grandTotal = cart.subtotal + shippingCost;
      const orderNetMinor = grandTotal * 100;
      const feeMinor = Math.ceil((orderNetMinor + 10000) / 0.985) - orderNetMinor;
      return ok({currency:'NGN',grandTotal,grandTotalMinor:orderNetMinor,standardSubtotal:cart.subtotal,customSubtotal:0,shippingCost,shippingBrandCount:1,discountAmount:0,payable:true,quotedAt:'2026-12-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',paystackCustomerFeePolicyActive:true,paystackLocalFeeEstimate:{orderNetMinor,feeMinor,grossMinor:orderNetMinor+feeMinor}});
    }
    if (path.endsWith('/payment/initialize-unified') && method === 'POST') {
      const body = req.postDataJSON();
      inits.push({
        key: String(body.idempotencyKey ?? ''), header: req.headers()['idempotency-key'] ?? '',
        shippingState: String(body.shippingAddress?.state ?? ''), acceptedFee: body.acceptPaystackProviderFee === true,
        saveCard: body.paymentData?.saveNewCard === true || body.paymentData?.saveNewCardConsent === true,
        expectedTotalMinor: body.expectedTotalMinor,
      });
      if (inits.length === 1) return reply(409,{statusCode:409,message:'Payment attempt was already initialized with a different checkout state.'});
      // 'mock' is the actual providerMode contract; no code, URL, redirect,
      // saved card, gateway call or successful charge exists in this fixture.
      return ok({paymentAttemptId:'test-attempt-'+inits.length,checkoutSessionId:'test-session-'+inits.length,reference:'TEST-ONLY-'+inits.length,gateway:'PAYSTACK',providerMode:'mock',paymentMethod:'PAYSTACK',status:'FAILED',currency:'NGN',settlementCurrency:'NGN',settlementAmount:body.expectedTotalMinor/100});
    }
    // Best-effort UI telemetry may be invoked; acknowledge only the local
    // synthetic sink and continue denying commerce/auth/account writes.
    if (method === 'POST' && /\/(telemetry|market-signals)(\/|$)/.test(path)) return ok({});
    forbiddenWrites.push(method+' '+path);
    return reply(403,{message:'Fixture denies unexpected writes'});
  });

  await page.goto('/checkout', { waitUntil:'domcontentloaded' });
  await expect(page.getByText(title,{exact:true})).toBeVisible();
  const lagosCard = page.getByRole('button',{name:/Synthetic Lagos Street/});
  await expect(lagosCard).toBeVisible();
  await lagosCard.click();
  await selectPaymentAndConfirm(page);
  const start = page.getByRole('button',{name:'Add new card securely',exact:true});
  const conflict = page.getByText('Payment attempt was already initialized with a different checkout state.', { exact:true });
  await Promise.all([expect(conflict).toBeVisible(), start.click()]);
  await expect.poll(() => inits.length).toBe(1);
  await expect(start).toBeEnabled();
  const declined = page.getByText('This payment attempt was already declined. Start a new checkout to try again.',{exact:true}).first();
  await Promise.all([expect(declined).toBeVisible(), start.click()]);
  await expect.poll(() => inits.length).toBe(2);
  await expect(page).toHaveURL(/\/checkout$/);
  expect(inits[1].key).not.toBe(inits[0].key);

  await page.getByRole('button',{name:'Back to shipping'}).click();
  const fctCard = page.getByRole('button',{name:/Synthetic Abuja Street/});
  await expect(fctCard).toBeVisible();
  await fctCard.click();
  await selectPaymentAndConfirm(page);
  await expect(declined).toBeHidden();
  await Promise.all([expect(declined).toBeVisible(), start.click()]);
  await expect.poll(() => inits.length).toBe(3);
  await expect(page).toHaveURL(/\/checkout$/);
  expect(inits).toHaveLength(3);
  expect(new Set(inits.map(init => init.key)).size).toBe(3);
  for (const init of inits) {
    expect(init.key).toBeTruthy();
    expect(init.header).toBe(init.key);
    expect(init.acceptedFee).toBe(true);
    expect(init.saveCard).toBe(false);
  }
  expect(inits.map(init => init.shippingState)).toEqual(['Lagos','Lagos','FCT']);
  expect(inits.map(init => init.expectedTotalMinor)).toEqual([1450000,1450000,1550000]);
  expect(forbiddenWrites).toEqual([]);
  expect(providerTraffic).toEqual([]);
  expect(externalDocuments).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});
