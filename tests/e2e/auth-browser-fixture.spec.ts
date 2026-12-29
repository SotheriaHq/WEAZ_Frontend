import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:5176';
const fixtureApi = 'https://audit-fixture.invalid';
const ordinary = 'ordinary@example.test';
const unknown = 'unknown@example.test';
const googleOnly = 'google-only@example.test';
const signedInProfile = {
  id: '11111111-1111-4111-8111-111111111111', type: 'REGULAR', role: 'USER',
  firstName: 'Synthetic', lastName: 'Observer', email: 'observer@example.test',
  username: 'synthetic-observer', gender: 'MAN', isEmailVerified: true,
};
const sessionToken = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({sub:signedInProfile.id})).toString('base64url') + '.sig';
const uniformMethods = { password:true, google:true, passwordSetupAvailable:false };
const googleMethods = { password:false, google:true, passwordSetupAvailable:true };
const neutralReset = 'If the account is eligible, we’ll send a password reset link. Check your inbox.';

type TraceEntry = { path:string; body:Record<string,unknown>; credentialsPresent:boolean; referrerPresent:boolean };
type FetchPolicy = { credentials?: RequestCredentials; referrerPolicy?: ReferrerPolicy };
type FixtureWindow = Window & {
  fixtureTokenFetchPolicies?: FetchPolicy[];
  fixtureAuth12Events?: { removedSessionKeys: number; expiredEvents: number };
};
type ProfileFault = { page: Page; enabled: boolean; failures: number; recoveries: number };
type EmailChangeRevocation = { revoked: boolean; rejectedReads: number };

async function installFixture(context: BrowserContext, signedIn = false, profileFault?: ProfileFault, uniformPublicPreflight = false, emailChangeRevocation?: EmailChangeRevocation, signupConflict = false, passwordResetRevocation?: EmailChangeRevocation) {
  const requests: TraceEntry[] = [];
  const deniedWrites: string[] = [];
  const deniedExternalDocuments: string[] = [];
  const deniedProviders: string[] = [];
  let rejectedProtectedReads = 0;
  await context.addInitScript(({ profile, token, signedIn }) => {
    const consent = JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,thirdPartySignIn:false,updatedAt:'2026-12-01T00:00:00Z'});
    localStorage.setItem('aru.consent.v1',consent);
    localStorage.setItem('wiez.consent',consent);
    if (signedIn && !localStorage.getItem('fixture-observer-initialized')) {
      localStorage.setItem('ARU_ACCESS_TOKEN',token);
      localStorage.setItem('ARU_USER',JSON.stringify(profile));
      localStorage.setItem('fixture-observer-initialized','yes');
    }
    const nativeFetch = window.fetch.bind(window);
    (window as FixtureWindow).fixtureTokenFetchPolicies = [];
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (/\/auth\/(password-reset\/(request|check|confirm)|verify-email\/confirm|change-email\/confirm)$/.test(url)) {
        // Observe policy options only, never a token, email or password.
        (window as FixtureWindow).fixtureTokenFetchPolicies!.push({
          credentials:init?.credentials,
          referrerPolicy:init?.referrerPolicy,
        });
      }
      return nativeFetch(input,init);
    };
  }, {profile:signedInProfile,token:sessionToken,signedIn});
  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route('**/*',async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    if (url.origin === origin && ['GET','HEAD'].includes(method) &&
        (['document','script','stylesheet','font','image','media'].includes(req.resourceType()) || path === '/version.json')) return route.continue();
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== fixtureApi) {
      if (/google|appleid|paystack|stripe/i.test(url.hostname)) deniedProviders.push(url.hostname);
      if (req.resourceType() === 'document') deniedExternalDocuments.push(url.origin);
      return route.abort('blockedbyclient');
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':req.headers()['access-control-request-headers'] ?? 'authorization,content-type'};
    const reply=(status:number,data:unknown)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
    const ok=(data:unknown)=>reply(200,{success:true,statusCode:200,message:'OK',data});
    if (method === 'OPTIONS') return route.fulfill({status:204,headers});
    if (['GET','POST'].includes(method) && /\/auth\/(profile|refresh|me)$/.test(path)) {
      const revoked = emailChangeRevocation?.revoked ? emailChangeRevocation : passwordResetRevocation?.revoked ? passwordResetRevocation : undefined;
      if (revoked) { revoked.rejectedReads++; rejectedProtectedReads++; return reply(401,{message:'Session expired'}); }
      if (method === 'GET' && path.endsWith('/auth/profile') && profileFault && req.frame().page() === profileFault.page) {
        if (profileFault.enabled) {
          profileFault.failures++;
          return reply(503,{message:'Synthetic temporary profile error'});
        }
        if (profileFault.failures) profileFault.recoveries++;
      }
      return signedIn ? ok({accessToken:sessionToken,user:signedInProfile,...signedInProfile}) : reply(401,{message:'Unauthorized'});
    }
    if (method === 'GET') {
      if (signupConflict && path.endsWith('/legal/versions')) return ok({documents:[
        {key:'TERMS_OF_SERVICE',version:'synthetic-terms-v1'},
        {key:'PRIVACY_POLICY',version:'synthetic-privacy-v1'},
      ],required:{signup:['TERMS_OF_SERVICE','PRIVACY_POLICY']}});
      if (path.includes('/notifications')) return ok({items:[],total:0,count:0,unreadCount:0});
      if (path.endsWith('/bag/count')) return ok({standardQuantity:0,customLineCount:0,combinedCount:0});
      if (path.endsWith('/store/status')) return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
      if (path.endsWith('/users/me')) return signedIn && !emailChangeRevocation?.revoked && !passwordResetRevocation?.revoked ? ok(signedInProfile) : reply(401,{message:'Unauthorized'});
      return ok({});
    }
    if (signupConflict && method==='POST' && path.endsWith('/auth/signup')) {
      const body=req.postDataJSON() as Record<string,unknown>;
      if(body.email!=='Duplicate@Example.Test' || !['REGULAR','BRAND'].includes(String(body.type))){
        deniedWrites.push('unexpected synthetic signup');
        return reply(403,{message:'Synthetic signup fixture denies unexpected payload'});
      }
      const allHeaders=await req.allHeaders();
      // Record role and legal contract only; never copy the fixture password.
      requests.push({path,body:{email:body.email,type:body.type,brandFullName:body.brandFullName,legalAcceptances:body.legalAcceptances},credentialsPresent:Boolean(allHeaders.authorization || allHeaders.cookie),referrerPresent:Boolean(allHeaders.referer)});
      return reply(409,{code:'EMAIL_ALREADY_EXISTS',message:'Email already exists. Log in with the same email to access your ARU.'});
    }
    if (method === 'POST' && /\/auth\/(login-options|email-login-code\/request|password-reset\/(request|check|confirm)|verify-email\/confirm|change-email\/confirm)$/.test(path)) {
      const body = req.postDataJSON() as Record<string,unknown>;
      const allHeaders = await req.allHeaders();
      requests.push({path,body,credentialsPresent:Boolean(allHeaders.authorization || allHeaders.cookie),referrerPresent:Boolean(allHeaders.referer)});
      if (path.endsWith('/login-options')) return ok({requestId:'synthetic-options',methods:!uniformPublicPreflight && body.email === googleOnly ? googleMethods : uniformMethods,message:'Available login methods retrieved'});
      if (path.endsWith('/email-login-code/request')) return ok({message:'If eligible, a code has been sent.'});
      if (path.endsWith('/password-reset/request')) return ok({message:'If eligible, a reset link has been sent.'});
      if (path.endsWith('/password-reset/check')) return ok({usable: !passwordResetRevocation?.revoked});
      if (path.endsWith('/password-reset/confirm')) {
        if(passwordResetRevocation && !passwordResetRevocation.revoked && body.token==='synthetic-reset-authority'){
          passwordResetRevocation.revoked=true;
          return ok({message:'Password reset successful'});
        }
        return reply(400,{message:'Invalid or expired reset link'});
      }
      if (path.endsWith('/verify-email/confirm')) return reply(200,{verified:true});
      if (path.endsWith('/change-email/confirm')) {
        if(emailChangeRevocation){
          if(body.token!=='synthetic-authority-revocation')return reply(400,{message:'Invalid or expired email change link'});
          emailChangeRevocation.revoked=true;
        }
        return reply(200,{message:'Synthetic email update accepted'});
      }
    }
    if (method === 'POST' && /\/(telemetry|market-signals)(\/|$)/.test(path)) return ok({});
    deniedWrites.push(method+' '+path);
    return reply(403,{message:'Synthetic auth fixture denies unexpected writes'});
  });
  const assertIsolated = () => {
    expect(deniedWrites).toEqual([]);
    expect(deniedExternalDocuments).toEqual([]);
    expect(deniedProviders).toEqual([]);
  };
  return {requests,assertIsolated,rejectedProtectedReads:()=>rejectedProtectedReads};
}

function authRequests(fixture: Awaited<ReturnType<typeof installFixture>>, suffix: string) {
  return fixture.requests.filter(request=>request.path.endsWith(suffix));
}
async function assertTokenPolicy(page:Page, count = 1) {
  const policy=await page.evaluate(()=>(window as FixtureWindow).fixtureTokenFetchPolicies);
  expect(policy).toEqual(Array.from({length:count},()=>({credentials:'omit',referrerPolicy:'no-referrer'})));
}

test('email-first choices are neutral; conditional Google-only mock opens code only explicitly',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture = await installFixture(context);
  await page.goto('/login');
  const email = page.getByLabel('Email Address',{exact:true});
  const next = page.getByRole('button',{name:'Continue',exact:true});
  const password = page.locator('input[autocomplete="current-password"]');
  await expect(email).toBeVisible();
  await expect(password).toHaveCount(0);
  await expect(page.getByLabel('Sign-in code',{exact:true})).toHaveCount(0);
  for (const candidate of [ordinary,unknown]) {
    await email.fill(candidate);
    await expect(next).toBeVisible();
    await expect(password).toHaveCount(0);
    expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
    await next.click();
    const usePassword=page.getByRole('button',{name:'Use password',exact:true});
    await expect(usePassword).toBeVisible();
    await expect(password).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Email me a sign-in code',exact:true})).toBeVisible();
    expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
    await usePassword.click();
    await expect(password).toBeVisible();
    await expect(password).toHaveValue('');
    await expect(page.getByRole('button',{name:'Email me a sign-in code instead'})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Account recovery'}).getByRole('link')).toHaveCount(1);
    await expect(page.getByRole('link',{name:'Forgot password?'})).toBeVisible();
    await expect(page.getByRole('button',{name:/Use a different email/i})).toHaveCount(0);
    await expect(page.getByLabel('Sign-in code',{exact:true})).toHaveCount(0);
  }
  expect(authRequests(fixture,'/login-options').map(request=>request.body.email)).toEqual([ordinary,unknown]);
  expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
  await email.fill(googleOnly);
  await expect(next).toBeVisible();
  await next.click();
  await expect(page.getByRole('button',{name:'Use password',exact:true})).toBeVisible();
  await expect(password).toHaveCount(0);
  expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
  await page.getByRole('button',{name:'Email me a sign-in code',exact:true}).click();
  const code = page.getByLabel('Sign-in code',{exact:true});
  await expect(code).toBeVisible();
  await expect(code).toHaveAttribute('type','password');
  await expect(code).toHaveValue('');
  await expect(password).toHaveCount(0);
  await expect(page.getByText(/If there’s an account for this email, we’ll send a sign-in code/)).toBeVisible();
  expect(authRequests(fixture,'/email-login-code/request').map(request=>request.body)).toEqual([{email:googleOnly,purpose:'DIRECT_LOGIN',requestId:'synthetic-options'}]);
  await email.fill(unknown);
  await expect(code).toHaveCount(0);
  await expect(next).toBeVisible();
  expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(1);
  expect(fixture.requests.filter(request=>request.credentialsPresent)).toHaveLength(0);
  fixture.assertIsolated();
});

test('forgot-password confirmation is identical for two synthetic addresses without session credentials',async({page,context})=>{
  const fixture=await installFixture(context);
  for (const candidate of [ordinary,unknown]) {
    await page.goto('/forgot-password');
    await page.getByPlaceholder('name@example.com').fill(candidate);
    await page.getByRole('button',{name:'Send Reset Link'}).click();
    await expect(page.getByRole('heading',{name:'Check your inbox'})).toBeVisible();
    await expect(page.getByText(neutralReset,{exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:/Back to Sign In/})).toBeVisible();
    await expect(page.getByText(/Try another email/i)).toHaveCount(0);
    await assertTokenPolicy(page);
  }
  const resets=authRequests(fixture,'/password-reset/request');
  expect(resets.map(request=>request.body)).toEqual([{email:ordinary},{email:unknown}]);
  expect(resets.every(request=>!request.credentialsPresent && !request.referrerPresent)).toBe(true);
  fixture.assertIsolated();
});

test('signed-in synthetic observer retains identity through token-scrubbed reset and expired mock response',async({page,context})=>{
  await page.setViewportSize({width:1440,height:900});
  const fixture=await installFixture(context,true);
  await page.goto('/size-charts');
  await expect(page.getByRole('button',{name:/Profile menu/})).toBeVisible();
  const observer=await context.newPage();
  await observer.goto('/size-charts');
  await expect(observer.getByRole('button',{name:/Profile menu/})).toBeVisible();

  const fragmentToken='fragment-reset-fixture';
  await page.goto('/email/reset?source=fixture#token='+fragmentToken+'&view=reset');
  await expect(page).toHaveURL(origin+'/email/reset?source=fixture#view=reset');
  await expect(page.getByRole('heading',{name:'Set your new password'})).toBeVisible();
  const newPass=page.getByLabel('New Password',{exact:true});
  const confirm=page.getByLabel('Confirm Password',{exact:true});
  const submit=page.getByRole('button',{name:'Reset Password',exact:true});
  await expect(page.getByText('At least 12 characters required.',{exact:true})).toHaveCount(1);
  await expect(page.getByText(/Retype the same password to confirm/i)).toHaveCount(0);
  await expect(confirm).toHaveValue('');
  await expect(submit).toBeDisabled();
  expect(authRequests(fixture,'/password-reset/confirm')).toHaveLength(0);
  expect(await page.evaluate(token=>[location.href,JSON.stringify(history.state),...Object.values(localStorage),...Object.values(sessionStorage)].some(value=>String(value).includes(token)),fragmentToken)).toBe(false);

  // No real credentials: these are fixture literals sent only to the intercepted
  // expired-link response. The browser never contacts a real authentication API.
  const syntheticPassword='Fixture-only-rejected-password-123';
  await newPass.fill(syntheticPassword);
  await confirm.fill('Fixture-only-mismatch-123');
  await expect(page.getByText('Passwords do not match.',{exact:true})).toBeVisible();
  await expect(submit).toBeDisabled();
  await confirm.fill(syntheticPassword);
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText('Invalid or expired reset link',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Request new link'})).toHaveAttribute('href','/forgot-password');
  const confirmed=authRequests(fixture,'/password-reset/confirm');
  expect(confirmed.map(request=>request.body)).toEqual([{token:fragmentToken,newPassword:syntheticPassword}]);
  expect(confirmed.every(request=>!request.credentialsPresent && !request.referrerPresent)).toBe(true);
  await assertTokenPolicy(page,2);

  await page.goto('/reset-password?token=legacy-query-fixture&source=fixture');
  await expect(page).toHaveURL(origin+'/reset-password?source=fixture');
  await expect(page.getByRole('heading',{name:'Set your new password'})).toBeVisible();
  await expect(newPass).toHaveValue('');
  await expect(confirm).toHaveValue('');
  await page.reload();
  await expect(page.getByRole('heading',{name:'Invalid Reset Link'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Request New Link'})).toBeVisible();
  expect(authRequests(fixture,'/password-reset/confirm')).toHaveLength(1);
  const checks=authRequests(fixture,'/password-reset/check');
  expect(checks.map(request=>request.body)).toEqual([{token:fragmentToken},{token:'legacy-query-fixture'}]);
  expect(checks.every(request=>!request.credentialsPresent && !request.referrerPresent)).toBe(true);
  expect(await observer.evaluate(id=>JSON.parse(localStorage.getItem('ARU_USER') ?? '{}').id===id,signedInProfile.id)).toBe(true);
  await expect(observer.getByRole('button',{name:/Profile menu/})).toBeVisible();
  fixture.assertIsolated();
  await observer.close();
});

test('visible signed-out email verification posts once, scrubs token and offers tokenless browser sign-in', async ({page,context})=>{
  const fixture=await installFixture(context);
  const verificationToken='verification-fragment-fixture';
  await page.goto('/email/verify#token='+verificationToken);
  await expect(page).toHaveURL(origin+'/email/verify');
  await expect(page.getByText('Email verified',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in',exact:true})).toHaveAttribute('href','/email/sign-in');
  const verified=authRequests(fixture,'/verify-email/confirm');
  expect(verified.map(request=>request.body)).toEqual([{token:verificationToken}]);
  expect(verified.every(request=>!request.credentialsPresent && !request.referrerPresent)).toBe(true);
  await assertTokenPolicy(page);
  expect(await page.evaluate(token=>[location.href,JSON.stringify(history.state),...Object.values(localStorage),...Object.values(sessionStorage)].some(value=>String(value).includes(token)),verificationToken)).toBe(false);
  fixture.assertIsolated();
});

test('AUTH12 keeps a healthy tab signed in during a transient profile failure in another tab', async ({page,context})=>{
  await page.setViewportSize({width:1440,height:900});
  const fault:ProfileFault={page,enabled:false,failures:0,recoveries:0};
  const fixture=await installFixture(context,true,fault);
  await page.goto('/size-charts');
  await expect(page.getByRole('button',{name:/Profile menu/})).toBeVisible();
  const observer=await context.newPage();
  await observer.setViewportSize({width:1440,height:900});
  await observer.goto('/size-charts');
  await expect(observer.getByRole('button',{name:/Profile menu/})).toBeVisible();
  await observer.evaluate(()=>{
    const observed = {removedSessionKeys:0,expiredEvents:0};
    (window as FixtureWindow).fixtureAuth12Events=observed;
    window.addEventListener('storage',event=>{
      if(event.storageArea===localStorage && event.newValue===null && /^(?:ARU|WIEZ|THREADLY)_(?:USER|ACCESS_TOKEN)$/.test(event.key ?? '')) observed.removedSessionKeys++;
    });
    window.addEventListener('auth:expired',()=>{observed.expiredEvents++;});
  });

  const healthy=async()=>{
    await expect(observer.getByRole('button',{name:/Profile menu/})).toBeVisible();
    await expect(observer.getByRole('button',{name:'Reconnect',exact:true})).toHaveCount(0);
    expect(await observer.evaluate(id=>Boolean(localStorage.getItem('ARU_ACCESS_TOKEN')) && JSON.parse(localStorage.getItem('ARU_USER') ?? '{}').id===id,signedInProfile.id)).toBe(true);
    expect(await observer.evaluate(()=>(window as FixtureWindow).fixtureAuth12Events)).toEqual({removedSessionKeys:0,expiredEvents:0});
  };

  fault.enabled=true;
  const failure=page.waitForResponse(response=>new URL(response.url()).origin===fixtureApi && new URL(response.url()).pathname.endsWith('/auth/profile') && response.status()===503);
  await page.reload();
  await failure;
  await expect(page.getByRole('button',{name:'Reconnect',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Profile menu/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Sign In',exact:true})).toHaveCount(0);
  expect(fault.failures).toBeGreaterThan(0);
  await healthy();

  fault.enabled=false;
  await page.getByRole('button',{name:'Reconnect',exact:true}).click();
  await expect.poll(()=>fault.recoveries).toBeGreaterThan(0);
  await expect(page.getByRole('button',{name:/Profile menu/})).toBeVisible();
  await expect(page.getByRole('button',{name:'Reconnect',exact:true})).toHaveCount(0);
  await healthy();
  fixture.assertIsolated();
  await observer.close();
});

test('AUTH09 generated email-change fragment and legacy link require explicit cookie-free confirmation', async ({page,context})=>{
  const fixture=await installFixture(context,true);
  const tokens=['synthetic-email-fragment','synthetic-email-legacy'];
  const links=['/change-email/confirm?source=fixture#token='+tokens[0],'/change-email/confirm?source=fixture&token='+tokens[1]];
  for(let i=0;i<links.length;i++){
    await page.goto(links[i]);
    await expect(page).toHaveURL(origin+'/change-email/confirm?source=fixture');
    const confirm=page.getByRole('button',{name:'Confirm email change',exact:true});
    await expect(confirm).toBeVisible();
    expect(authRequests(fixture,'/change-email/confirm')).toHaveLength(i);
    expect(await page.evaluate(token=>[location.href,JSON.stringify(history.state),...Object.values(localStorage),...Object.values(sessionStorage)].some(value=>String(value).includes(token)),tokens[i])).toBe(false);
    // Confirmation must be an explicit gesture; the route never consumes a token on load.
    await confirm.click();
    await expect(page.getByRole('heading',{name:'Email updated',exact:true})).toBeVisible();
    await expect(confirm).toHaveCount(0);
    const actual=authRequests(fixture,'/change-email/confirm');
    expect(actual).toHaveLength(i+1);
    expect(actual[i].body).toEqual({token:tokens[i]});
    expect(actual[i].credentialsPresent).toBe(false);
    expect(actual[i].referrerPresent).toBe(false);
    await assertTokenPolicy(page);
  }
  await page.goto('/change-email/confirm?token=conflicting-fixture#token=other-fixture');
  await expect(page).toHaveURL(origin+'/change-email/confirm');
  await expect(page.getByRole('heading',{name:'Email change unavailable',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Confirm email change',exact:true})).toHaveCount(0);
  expect(authRequests(fixture,'/change-email/confirm')).toHaveLength(2);
  fixture.assertIsolated();
});

test('AUTH14 actual neutral public preflight gives the same choices for every synthetic address class',async({page,context})=>{
  // This mock reproduces the current backend public contract (always neutral)
  // separately from the existing conditional Google-only response fixture.
  const fixture=await installFixture(context,false,undefined,true);
  await page.goto('/login');
  const email=page.getByLabel('Email Address',{exact:true});
  const next=page.getByRole('button',{name:'Continue',exact:true});
  const password=page.locator('input[autocomplete="current-password"]');
  const usePassword=page.getByRole('button',{name:'Use password',exact:true});
  const fallback=page.getByRole('button',{name:'Email me a sign-in code',exact:true});
  const addresses=['known-password@example.test','unknown@example.test','inactive@example.test',googleOnly];
  for(const candidate of addresses){
    await email.fill(candidate);
    await expect(next).toBeVisible();
    await expect(password).toHaveCount(0);
    await expect(page.getByLabel('Sign-in code',{exact:true})).toHaveCount(0);
    await next.click();
    await expect(usePassword).toBeVisible();
    await expect(password).toHaveCount(0);
    await expect(fallback).toBeVisible();
    await expect(page.getByTestId('login-google-button')).toBeVisible();
    await expect(page.getByRole('button',{name:/Create a password with email code/i})).toHaveCount(0);
    expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
    await usePassword.click();
    await expect(password).toBeVisible();
    await expect(password).toHaveValue('');
    await expect(page.getByRole('link',{name:'Forgot password?'})).toBeVisible();
    await expect(page.getByLabel('Sign-in code',{exact:true})).toHaveCount(0);
  }
  expect(authRequests(fixture,'/login-options').map(request=>request.body)).toEqual(addresses.map(email=>({email})));
  expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
  expect(fixture.requests.every(request=>!request.credentialsPresent)).toBe(true);
  fixture.assertIsolated();
});


test('AUTH05 old synthetic account tabs require sign-in after confirmed email change',async({page,context})=>{
  // All traffic stays inside the existing loopback fixture. Model the server
  // authority revocation verified separately in disposable PostgreSQL.
  const revocation:EmailChangeRevocation={revoked:false,rejectedReads:0};
  const fixture=await installFixture(context,true,undefined,false,revocation);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/size-charts');
  await expect(page.getByRole('button',{name:/Profile menu/})).toBeVisible();
  const otherTab=await context.newPage();
  await otherTab.setViewportSize({width:1440,height:900});
  await otherTab.goto('/settings?tab=account-security');
  await expect(otherTab.getByRole('button',{name:/Profile menu/})).toBeVisible();
  await page.goto('/change-email/confirm#token=synthetic-authority-revocation');
  const confirm=page.getByRole('button',{name:'Confirm email change',exact:true});
  await expect(confirm).toBeVisible();
  expect(revocation.revoked).toBe(false);
  expect(authRequests(fixture,'/change-email/confirm')).toHaveLength(0);
  await confirm.click();
  await expect(page.getByRole('heading',{name:'Email updated',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign In',exact:true})).toHaveAttribute('href','/login');
  expect(revocation.revoked).toBe(true);
  await otherTab.reload();
  await expect(otherTab).toHaveURL(/\/login(?:\?|$)/,{timeout:20000});
  await expect(otherTab.getByRole('button',{name:/Profile menu/})).toHaveCount(0);
  await expect(otherTab.getByLabel('Email Address',{exact:true})).toBeVisible();
  await page.goto('/settings?tab=account-security');
  await expect(page).toHaveURL(/\/login(?:\?|$)/,{timeout:20000});
  await expect(page.getByLabel('Email Address',{exact:true})).toBeVisible();
  expect(revocation.rejectedReads).toBeGreaterThan(0);
  expect(authRequests(fixture,'/change-email/confirm')).toHaveLength(1);
  fixture.assertIsolated();
  await otherTab.close();
});


test('AUTH01 duplicate signup stays in the selected account type without creating a session',async({page,context})=>{
  // Existing backend tests cover normalized cross-role uniqueness. This
  // fixture checks both real Web signup presentations against that 409.
  const fixture=await installFixture(context,false,undefined,false,undefined,true);
  const duplicate='Duplicate@Example.Test';
  const password='SyntheticFixtureOnly-123';
  const message='Email already exists. Log in with the same email to access your ARU.';
  for(const [index,role] of ['REGULAR','BRAND'].entries()){
    await page.goto('/signup');
    const choice=page.getByRole('button',{name:role==='REGULAR'?'Fashion Lover':'Fashion Brand',exact:true});
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed','true');
    await page.getByLabel('First Name',{exact:true}).fill('Synthetic');
    await page.getByLabel('Last Name',{exact:true}).fill('Observer');
    if(role==='BRAND')await page.getByLabel('Brand Full Name',{exact:true}).fill('Synthetic Boutique');
    const email=page.getByLabel('Email Address',{exact:true});
    await email.fill(duplicate);
    await page.getByLabel('Password',{exact:true}).fill(password);
    await page.getByLabel('Confirm Password',{exact:true}).fill(password);
    const submit=page.locator('form').getByRole('button',{name:'Continue',exact:true});
    await submit.click();
    await expect(page.locator('#signup-terms-feedback')).toContainText('You must agree to the terms');
    expect(authRequests(fixture,'/signup')).toHaveLength(index);
    await page.locator('#agree-terms').check();
    await submit.click();
    await expect(page.locator('#signup-email-feedback')).toContainText(message);
    await expect(email).toHaveValue(duplicate);
    await expect(choice).toHaveAttribute('aria-pressed','true');
    await expect(page).toHaveURL(origin+'/signup');
    await expect(submit).toBeEnabled();
    expect(authRequests(fixture,'/signup')).toHaveLength(index+1);
    expect(await page.evaluate(()=>!localStorage.getItem('ARU_ACCESS_TOKEN')&&!localStorage.getItem('ARU_USER'))).toBe(true);
  }
  const attempts=authRequests(fixture,'/signup');
  expect(attempts.map(({body})=>body)).toEqual([
    {email:duplicate,type:'REGULAR',brandFullName:undefined,legalAcceptances:[{documentKey:'TERMS_OF_SERVICE',version:'synthetic-terms-v1'},{documentKey:'PRIVACY_POLICY',version:'synthetic-privacy-v1'}]},
    {email:duplicate,type:'BRAND',brandFullName:'Synthetic Boutique',legalAcceptances:[{documentKey:'TERMS_OF_SERVICE',version:'synthetic-terms-v1'},{documentKey:'PRIVACY_POLICY',version:'synthetic-privacy-v1'}]},
  ]);
  expect(attempts.every(request=>!request.credentialsPresent)).toBe(true);
  expect(authRequests(fixture,'/email-login-code/request')).toHaveLength(0);
  fixture.assertIsolated();
});


test('AUTH01 signed-out successful reset invalidates two independent synthetic browser contexts', async ({browser,page,context})=>{
  // Mock the server response separately established by the disposable PG
  // authority fixture. This is not real password reset or a physical device.
  const revocation:EmailChangeRevocation={revoked:false,rejectedReads:0};
  const resetFixture=await installFixture(context,false,undefined,false,undefined,false,revocation);
  const firstContext=await browser.newContext({baseURL:origin,viewport:{width:1440,height:900},serviceWorkers:'block'});
  const secondContext=await browser.newContext({baseURL:origin,viewport:{width:1440,height:900},serviceWorkers:'block'});
  try{
    const firstFixture=await installFixture(firstContext,true,undefined,false,undefined,false,revocation);
    const secondFixture=await installFixture(secondContext,true,undefined,false,undefined,false,revocation);
    const first=await firstContext.newPage();
    const second=await secondContext.newPage();
    for(const old of [first,second]){
      await old.goto('/settings?tab=account-security');
      await expect(old.getByRole('button',{name:/Profile menu/})).toBeVisible();
    }
    await page.goto('/email/reset#token=synthetic-reset-authority');
    await expect(page).toHaveURL(origin+'/email/reset');
    await expect(page.getByRole('heading',{name:'Set your new password'})).toBeVisible();
    expect(revocation.revoked).toBe(false);
    expect(authRequests(resetFixture,'/password-reset/confirm')).toHaveLength(0);
    const simulatedPassword='Fixture-only-new-password-123';
    await page.getByLabel('New Password',{exact:true}).fill(simulatedPassword);
    await page.getByLabel('Confirm Password',{exact:true}).fill(simulatedPassword);
    await page.getByRole('button',{name:'Reset Password',exact:true}).click();
    await expect.poll(()=>revocation.revoked).toBe(true);
    const confirmations=authRequests(resetFixture,'/password-reset/confirm');
    expect(confirmations.map(request=>request.body)).toEqual([{token:'synthetic-reset-authority',newPassword:simulatedPassword}]);
    expect(confirmations[0].credentialsPresent).toBe(false);
    expect(confirmations[0].referrerPresent).toBe(false);
    await assertTokenPolicy(page,2);
    for(const old of [first,second]){
      await old.reload();
      await expect(old).toHaveURL(/\/login(?:\?|$)/,{timeout:20000});
      await expect(old.getByRole('button',{name:/Profile menu/})).toHaveCount(0);
      await expect(old.getByLabel('Email Address',{exact:true})).toBeVisible();
    }
    expect(firstFixture.rejectedProtectedReads()).toBeGreaterThan(0);
    expect(secondFixture.rejectedProtectedReads()).toBeGreaterThan(0);
    for(const fixture of [resetFixture,firstFixture,secondFixture]) fixture.assertIsolated();
  }finally{
    await firstContext.close();
    await secondContext.close();
  }
});
