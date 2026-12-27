import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const origin='http://127.0.0.1:5177';
const fixtureApi='https://audit-fixture.invalid';
const brandId='11111111-1111-4111-8111-111111111111';
const user={
  id:brandId,type:'BRAND',role:'USER',email:'payout-fixture@example.test',firstName:'Synthetic',lastName:'Owner',
  username:'payoutfixture',brandFullName:'Synthetic Atelier',brandDescription:'Synthetic content only',
  brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire'],
  storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,gender:'MAN',
  themePreference:'light',brandMemberships:[{brandId,brandName:'Synthetic Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}],
};
const summary={availableForPayout:20000,heldInEscrow:30000,totalEarnings:50000,totalPaidOut:0,pendingPayoutTotal:0,pendingPayoutCount:0};
const account={status:'ACTIVE',transferRecipientCode:'SYNTHETIC_BLOCKED_FROM_REAL_PROVIDER',transferRecipientActive:true,bankName:'Synthetic Bank',maskedAccountNumber:'******0000'};
const requestPath='/brands/'+brandId+'/payouts/request';
const confirmPath=requestPath+'/confirm';

async function installFixture(context:BrowserContext,expireFirst=false){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId,sid:'33333333-3333-4333-8333-333333333333',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  const requests:number[]=[];
  const confirms:string[]=[];
  const deniedWrites:string[]=[];
  const deniedProviderTraffic:string[]=[];
  const deniedExternalDocs:string[]=[];
  let awaitingApproval=false;
  await context.addInitScript(({user,token})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(user));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
    const consent=JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,thirdPartySignIn:false,updatedAt:'2026-12-01T00:00:00Z'});
    localStorage.setItem('aru.consent.v1',consent);
    localStorage.setItem('wiez.consent',consent);
  },{user,token});
  await context.routeWebSocket(/.*/,socket=>socket.close());
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
    if(url.origin===origin&&['GET','HEAD'].includes(method)&&(['document','script','stylesheet','font','image','media'].includes(req.resourceType())||path==='/version.json'))return route.continue();
    if(url.protocol==='data:'||url.protocol==='blob:')return route.continue();
    if(url.origin!==fixtureApi){
      if(/paystack|flutterwave|stripe/i.test(url.hostname))deniedProviderTraffic.push(url.hostname);
      if(req.resourceType()==='document')deniedExternalDocs.push(url.origin);
      return route.abort('blockedbyclient');
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const reply=(status:number,data:unknown)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
    const ok=(data:unknown)=>reply(200,{statusCode:200,message:'OK',data});
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(['GET','POST'].includes(method)&&/\/auth\/(profile|refresh|me)$/.test(path))return ok({accessToken:token,user,...user});
    if(method==='GET'){
      if(path.endsWith('/users/me'))return ok(user);
      if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Synthetic Atelier',tags:['adire']}});
      if(path.endsWith('/store/wallet'))return ok({brandId,currency:'NGN',paymentAccount:account,summary:{...summary,
        availableForPayout:awaitingApproval?0:summary.availableForPayout,pendingPayoutTotal:awaitingApproval?20000:0,pendingPayoutCount:awaitingApproval?1:0},recentPayouts:[]});
      if(path.endsWith('/store/payment-account/banks'))return ok([]);
      if(path.endsWith('/store/payment-account'))return ok({brandId,provider:'PAYSTACK',account,isRequiredForStoreOpen:true,suggestedDefaults:{businessName:'Synthetic Atelier'}});
      if(path.includes('/notifications'))return ok({items:[],unreadCount:0,total:0});
      if(path.includes('/theme')||path.includes('/preferences'))return ok({theme:'light',themePreference:'light'});
      if(path.endsWith('/bag/count'))return ok({standardQuantity:0,customLineCount:0,combinedCount:0});
      return ok({});
    }
    if(method==='POST'&&path===requestPath){
      const body=req.postDataJSON();
      // A synthetic response only. No email provider, bank lookup,
      // transfer destination, OTP service, refund or payout is contacted.
      requests.push(Number(body.amount));
      if(body.amount!==20000)return reply(400,{message:'Unexpected fixture amount'});
      const first=expireFirst&&requests.length===1;
      return ok({emailHint:'s***@example.test',amount:20000,expiresInSeconds:first?5:60,resendAfterSeconds:first?3:30});
    }
    if(method==='POST'&&path===confirmPath){
      const {code}=req.postDataJSON();
      confirms.push(String(code));
      if(code==='000000')return reply(400,{message:'Synthetic code rejected'});
      if(code!=='111111' || awaitingApproval || requests.length===0)return reply(403,{message:'Unexpected fixture confirmation'});
      awaitingApproval=true;
      return ok({id:'synthetic-payout-request',status:'PENDING_APPROVAL',amount:20000});
    }
    if(method==='POST'&&/\/(telemetry|market-signals)(\/|$)/.test(path))return ok({});
    deniedWrites.push(method+' '+path);
    return reply(403,{message:'Synthetic fixture denies unexpected financial/account writes'});
  });
  return {requests,confirms,isAwaitingApproval:()=>awaitingApproval,assertIsolated:()=>{
    expect(deniedWrites).toEqual([]);
    expect(deniedProviderTraffic).toEqual([]);
    expect(deniedExternalDocs).toEqual([]);
  }};
}

async function openPayoutPreview(page:Page){
  await page.goto('/settings?tab=billing');
  await expect(page.getByRole('heading',{name:'Brand wallet',exact:true})).toBeVisible({timeout:30000});
  await page.getByRole('button',{name:'Request payout',exact:true}).click();
  const amount=page.getByRole('textbox',{name:'Payout amount'});
  const review=page.getByRole('button',{name:'Review payout'});
  await expect(amount).toBeVisible();
  await amount.fill('4000');
  await expect(page.getByRole('alert')).toContainText('The minimum payout is');
  await expect(review).toBeDisabled();
  await amount.fill('25000');
  await expect(page.getByRole('alert')).toContainText('You can pay out up to');
  await expect(review).toBeDisabled();
  await page.getByRole('button',{name:'Max',exact:true}).click();
  await expect(amount).toHaveValue('20000');
  await review.click();
  await expect(page.getByText('You receive',{exact:true})).toBeVisible();
  await expect(page.getByText('Sent to your bank after ARU approves the request',{exact:true})).toBeVisible();
  await expect(page.getByText('Synthetic Bank • ******0000',{exact:true})).toBeVisible();
}

test('synthetic payout preview creates no request, and canceling a mocked confirmation never confirms or pays',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture=await installFixture(context);
  await openPayoutPreview(page);
  expect(fixture.requests).toEqual([]);
  expect(fixture.confirms).toEqual([]);
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Confirm this payout'});
  await expect(dialog).toBeVisible();
  expect(fixture.requests).toEqual([20000]);
  await expect(dialog.getByLabel('Confirmation code')).toHaveValue('');
  await expect(dialog.getByRole('button',{name:'Release payout'})).toBeDisabled();
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading',{name:'Brand wallet',exact:true})).toBeVisible();
  expect(fixture.confirms).toEqual([]);
  expect(fixture.isAwaitingApproval()).toBe(false);
  fixture.assertIsolated();
});

test('synthetic expired challenge requires resend; rejected fixture code is recoverable; valid fixture remains awaiting approval',async({page,context})=>{
  await page.setViewportSize({width:1440,height:900});
  const fixture=await installFixture(context,true);
  await openPayoutPreview(page);
  expect(fixture.requests).toEqual([]);
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Confirm this payout'});
  await expect(dialog).toBeVisible();
  const code=dialog.getByLabel('Confirmation code');
  const release=dialog.getByRole('button',{name:'Release payout'});
  await expect(code).toHaveValue('');
  await expect(release).toBeDisabled();
  await expect(dialog.getByRole('button',{name:/Resend in/})).toBeDisabled();
  await expect(dialog.getByText('This code has expired. Send a new one to continue.',{exact:true})).toBeVisible();
  await expect(release).toBeDisabled();
  expect(fixture.confirms).toEqual([]);
  await dialog.getByRole('button',{name:'Send a new code'}).click();
  await expect.poll(()=>fixture.requests.length).toBe(2);
  await expect(dialog.getByText(/Expires in/)).toBeVisible();
  // Dummy digits only; intercepted locally by the explicit fixture response.
  await code.fill('000000');
  await expect(release).toBeEnabled();
  await release.click();
  await expect(dialog.getByRole('alert')).toHaveText('Synthetic code rejected');
  await expect(code).toHaveValue('');
  await expect(release).toBeDisabled();
  expect(fixture.confirms).toEqual(['000000']);
  expect(fixture.isAwaitingApproval()).toBe(false);

  await code.fill('111111');
  await expect(release).toBeEnabled();
  await release.click();
  await expect(dialog).toBeHidden();
  const result=page.getByRole('dialog',{name:'Request payout'});
  await expect(result.getByText('Payout requested',{exact:true})).toBeVisible();
  await expect(result.getByText(/waiting for ARU.*approval/)).toBeVisible();
  await expect(result.getByRole('link',{name:'View payout history'})).toHaveAttribute('href','/store/payouts');
  await expect(result.getByText(/Payout paid|Payment completed/i)).toHaveCount(0);
  expect(fixture.requests).toEqual([20000,20000]);
  expect(fixture.confirms).toEqual(['000000','111111']);
  expect(fixture.isAwaitingApproval()).toBe(true);
  fixture.assertIsolated();
});
