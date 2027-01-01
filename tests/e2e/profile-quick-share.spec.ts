import { expect, test, type Page, type Locator } from '@playwright/test';

const origin = 'http://127.0.0.1:4192';
const user = { id: '22222222-2222-4222-8222-222222222222', type: 'REGULAR', role: 'USER', firstName: 'Fixture', lastName: 'Shopper', username: 'fixturequickshare', isEmailVerified: true, gender: 'MAN', email: 'synthetic@example.invalid' };
const fit = { id:'fixture-fit', userId:user.id, visibility:'PRIVATE', sharePolicy:'REQUIRE_PERMISSION', notifyOnShare:true, requireUpdateEveryDays:14, version:1, preferredLengthUnit:'CM', preferredWeightUnit:'KG', fitPreference:'REGULAR', label:'Default', measurements:{}, baselineMeasurementPoints:[], notes:'', lastUpdatedAt:null, nextReminderAt:null, isUpdateDue:false };

async function installMocks(page: Page, theme: "light" | "dark" = "light", updateDue = false, populatedOrders = false, focusCustom = false) {
  const viewer = {...user, themePreference: theme};
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub:user.id, sid:'33333333-3333-4333-8333-333333333333', authVersion:1, role:'USER' })).toString('base64url') + '.sig';
  const writes: string[] = [];
  await page.addInitScript(({ profile, tokenValue, fixtureTheme }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', tokenValue);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', fixtureTheme);
    localStorage.setItem('wiez.theme', fixtureTheme);
  }, { profile:viewer, tokenValue:token, fixtureTheme:theme });
  await page.route('**/*', async route => {
    const request = route.request(); const url = new URL(request.url()); const path = url.pathname;
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(request.resourceType()))) return route.continue();
    const headers = { 'access-control-allow-origin':origin, 'access-control-allow-credentials':'true', 'access-control-allow-methods':'GET,POST,PATCH,PUT,OPTIONS', 'access-control-allow-headers':request.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data:unknown) => route.fulfill({ status:200, headers, contentType:'application/json', body:JSON.stringify({statusCode:200,message:'OK',data}) });
    if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    if (path.includes('/size-fit') && !['GET','HEAD'].includes(request.method())) { writes.push(`${request.method()} ${path}`); return route.fulfill({status:409,headers}); }
    if (path.endsWith('/auth/profile') || path.endsWith('/auth/refresh') || path.endsWith('/auth/me')) return ok({accessToken:token,user:viewer,...viewer});
    if (path.endsWith('/users/me/profile')) return ok(viewer);
    if (path.endsWith('/users/me/size-fit/shares')) return ok({incoming:[],outgoing:[],sharesGiven:[],sharesReceived:[]});
    if (path.endsWith('/users/me/size-fit/computed')) return ok({categoryBreakdown:{},missingBaselineMeasurements:[],measurementProblems:[]});
    if (path.endsWith('/users/me/size-fit')) return ok({...fit,isUpdateDue:updateDue});
    if (path.endsWith('/store/cart')) return ok({items:[],itemCount:0,totalQuantity:0,subtotal:0,currency:'NGN'});
    // Both bulk summary POSTs are read-only; the mounted detail tests still
    // fail closed for any actual standard or custom order mutation.
    const summaryRead = request.method() === 'POST' &&
      (path.endsWith('/orders/messages/summaries') || path.endsWith('/custom-orders/messages/summaries'));
    if (populatedOrders && (path.includes('/orders') || path.includes('/custom-orders')) &&
      !['GET','HEAD','OPTIONS'].includes(request.method()) && !summaryRead) {
      writes.push(request.method() + ' ' + path); return route.fulfill({status:409,headers});
    }
    if (summaryRead) return ok({items:[]});
    if (path.endsWith('/store/orders/version')) return ok({version:'fixture',count:populatedOrders?1:0,lastUpdated:null});
    const standardFixture={id:'11111111-1111-4111-8111-111111111111',status:'SHIPPED',currency:'NGN',totalAmount:72500,createdAt:'2026-12-01T12:00:00Z',items:[{name:'Synthetic shipped garment',thumbnail:null}]};
    if (populatedOrders && path.endsWith('/store/orders/'+standardFixture.id)) return ok({...standardFixture,paymentStatus:'UNPAID',updatedAt:standardFixture.createdAt,items:[{...standardFixture.items[0],quantity:1,price:72500}]});
    if (path.endsWith('/store/orders')) {
      const items=populatedOrders?[standardFixture]:[];
      return ok({items,total:items.length,totalPages:items.length?1:0,page:1,limit:50});
    }
    const customFixture={id:'44444444-4444-4444-8444-444444444444',status:'COMPLETED',paymentStatus:'REFUNDED',sourceType:'DESIGN',sourceId:'fixture-design',sourceTitle:'Synthetic custom focus garment',brand:{name:'Fixture Brand'},buyerPriceSummary:{grandTotal:72500,currency:'NGN'},createdAt:'2026-12-01T12:00:00Z'};
    if(focusCustom && path.endsWith('/custom-orders/'+customFixture.id)) return ok({...customFixture,source:{title:customFixture.sourceTitle,brandName:'Fixture Brand',mediaUrls:[]},extensionRequests:[],disputes:[],progressEvents:[],timelineEvents:[],measurementSnapshot:{}});
    if (path.endsWith('/custom-orders') || path.endsWith('/custom-orders/checkout-bag')) { const items=focusCustom && path.endsWith('/custom-orders')?[customFixture]:[];return ok({items,total:items.length,totalPages:items.length?1:0,page:1,limit:50}); }
    if (path.includes('/notification')) return ok({items:[],unreadCount:0,total:0});
    if (path.includes('/saved') || path.includes('/designs/user/') || path.includes('/collections/user/')) return ok({items:[],hasNextPage:false});
    if (['image','font','media'].includes(request.resourceType())) return route.abort();
    return ok({});
  });
  return writes;
}

for (const width of [320, 390, 1363]) {
  test(`actual shopper Quick Share focus and dismissal at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:850});
    const writes = await installMocks(page);
    await page.goto('/profile');
    const consent = page.getByRole('button',{name:'Reject optional'});
    if (await consent.isVisible()) await consent.click();
    const opener = page.getByRole('button',{name:'Quick Share',exact:true});
    await expect(opener).toBeVisible({timeout:20000});
    await opener.click();
    const modal = page.getByRole('dialog',{name:'Quick Share',exact:true});
    const close = modal.getByRole('button',{name:'Close',exact:true});
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('aria-modal','true');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(modal.getByRole('checkbox')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    const target = modal.getByPlaceholder('Username or email');
    await target.click();
    await expect(target).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(close).toBeFocused();
    await close.click();
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page).toHaveURL(/\/profile(?:\?.*)?$/);
    expect(writes).toEqual([]);
  });
}

async function primaryAppearance(button: Locator) {
  await expect(button).toBeVisible({timeout:20000});
  await expect(button).toBeEnabled();
  await expect(button).toHaveClass(/btn-frost-primary/);
  return button.evaluate(el => {
    const c=getComputedStyle(el);
    return {backgroundImage:c.backgroundImage,color:c.color,borderColor:c.borderColor,borderWidth:c.borderWidth,borderRadius:c.borderRadius,fontSize:c.fontSize,fontWeight:c.fontWeight};
  });
}

for (const theme of ['light','dark'] as const) {
  for (const width of [390,1363]) {
    test(`shopper primary profile actions match actual Bag Start Shopping at ${width}px (${theme})`, async ({page}) => {
      await page.setViewportSize({width,height:850});
      const writes=await installMocks(page,theme,true);
      await page.goto('/bag');
      const consent=page.getByRole('button',{name:'Reject optional'});
      if(await consent.isVisible()) await consent.click();
      const start=page.getByRole('button',{name:'Start Shopping',exact:true});
      const reference=await primaryAppearance(start);
      expect(reference.backgroundImage).not.toBe('none');
      await page.goto('/profile');
      const opener=page.getByRole('button',{name:'Update Fittings',exact:true});
      await expect(opener).toBeVisible({timeout:20000});
      await opener.click();
      const modal=page.getByRole('dialog',{name:'Custom Size/Fits'});
      const save=modal.getByRole('button',{name:'Save changes',exact:true});
      expect(await primaryAppearance(save)).toEqual(reference);
      expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(modal.locator('[data-fittings-close]')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(save).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
      await expect(opener).toBeFocused();

      for(const label of ['Standard','Custom']){
        await page.goto('/profile?tab=orders');
        const region=page.getByRole('region',{name:'Your order list'});
        await expect(region).toBeVisible({timeout:20000});
        await page.getByRole('button',{name:label,exact:true}).click();
        await expect(region.getByRole('heading',{name:`No ${label.toLowerCase()} orders yet`})).toBeVisible({timeout:20000});
        const browse=region.getByRole('button',{name:'Start Browsing',exact:true});
        expect(await primaryAppearance(browse)).toEqual(reference);
        expect((await browse.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await browse.click();
        await expect(page).toHaveURL(/\/runway(?:\?.*)?$/);
      }
      expect(writes).toEqual([]);
    });
  }
}

for (const width of [711,760,800]) {
  test(`populated shopper Recent Orders filters and Upgrade remain readable at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:850});
    const writes=await installMocks(page,'light',false,true);
    await page.goto('/profile');
    const consent=page.getByRole('button',{name:'Reject optional'});
    if(await consent.isVisible()) await consent.click();
    const heading=page.getByRole('heading',{name:'Recent Orders',exact:true});
    await expect(heading).toBeVisible({timeout:20000});
    const section=heading.locator('xpath=ancestor::section[1]');
    const standard=section.getByRole('button',{name:'Standard',exact:true});
    const custom=section.getByRole('button',{name:'Custom',exact:true});
    await expect(standard).toHaveAttribute('aria-pressed','true');
    await expect(custom).toHaveAttribute('aria-pressed','false');
    await custom.focus();
    await page.keyboard.press('Enter');
    await expect(custom).toHaveAttribute('aria-pressed','true');
    await expect(standard).toHaveAttribute('aria-pressed','false');
    await standard.focus();
    await page.keyboard.press('Enter');
    await expect(standard).toHaveAttribute('aria-pressed','true');
    await expect(custom).toHaveAttribute('aria-pressed','false');
    await expect(section.getByText('Synthetic shipped garment',{exact:true})).toBeVisible({timeout:20000});
    const assertContained=async(label:string)=>{
      const button=section.getByRole('button',{name:label,exact:true});
      await expect(button).toBeVisible();
      const clipped=await button.locator('span').evaluate(el=>{
        const rect=el.getBoundingClientRect();
        let left=Math.max(0,rect.left), right=Math.min(innerWidth,rect.right);
        for(let parent=el.parentElement;parent;parent=parent.parentElement){
          if(/hidden|clip|scroll|auto/.test(getComputedStyle(parent).overflowX)){
            const bounds=parent.getBoundingClientRect();
            left=Math.max(left,bounds.left);right=Math.min(right,bounds.right);
          }
        }
        return rect.width-Math.max(0,right-left);
      });
      expect(clipped, label+' filter clipping').toBeLessThanOrEqual(1);
    };
    for(const label of ['All','Pending','Processing','Shipped','Completed']) {
      await assertContained(label);
      await expect(section.getByRole('button',{name:label,exact:true})).toHaveAttribute('aria-pressed',String(label==='All'));
    }
    await section.getByRole('button',{name:'Shipped',exact:true}).click();
    await expect(section.getByText('Synthetic shipped garment',{exact:true})).toBeVisible();
    await expect(section.getByRole('button',{name:'Shipped',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(section.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','false');
    await section.getByRole('button',{name:'Pending',exact:true}).click();
    await expect(section.getByRole('button',{name:'Pending',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(section.getByRole('button',{name:'Shipped',exact:true})).toHaveAttribute('aria-pressed','false');
    await expect(section.getByText('Synthetic shipped garment',{exact:true})).toHaveCount(0);
    await section.getByRole('button',{name:'All',exact:true}).click();
    await expect(section.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(section.getByRole('button',{name:'Pending',exact:true})).toHaveAttribute('aria-pressed','false');
    await expect(section.getByText('Synthetic shipped garment',{exact:true})).toBeVisible();
    const upgrade=page.getByRole('button',{name:'Upgrade Now',exact:true});
    await expect(upgrade).toBeVisible();
    for(const block of ['end','center','start'] as const) {
      await upgrade.evaluate((el,block)=>el.scrollIntoView({block,behavior:'instant'}),block);
      await expect.poll(()=>upgrade.evaluate(el=>{
        const r=el.getBoundingClientRect(),x=r.left+r.width/2;
        const hit=[r.top+3,r.top+r.height/2,r.bottom-3].map(y=>{const target=document.elementFromPoint(x,y);return el.contains(target) ? 'button' : target?.tagName ?? 'outside-viewport';});
        return hit;
      }),{message:'Upgrade hit-test after '+block+' alignment'}).toEqual(['button','button','button']);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(writes).toEqual([]);
  });
}

for (const theme of ['light','dark'] as const) {
  for (const width of [390,1363]) {
    test(`owner profile tabs preserve stable selected geometry and panel identity at ${width}px (${theme})`, async ({page}) => {
      await page.setViewportSize({width,height:850});
      const writes=await installMocks(page,theme);
      // The original synthetic fixture intercepts every HTTP request. Add a
      // stronger sentinel for any attempted mutation of saved or patch state.
      const tabWrites:string[]=[];
      await page.route('**/*',async route=>{
        const req=route.request(), path=new URL(req.url()).pathname;
        if(/\/(?:saved|patches)(?:\/|$)/.test(path)&&!['GET','HEAD','OPTIONS'].includes(req.method())){
          tabWrites.push(req.method()+' '+path);
          return route.abort();
        }
        return route.fallback();
      });
      await page.goto('/profile');
      const consent=page.getByRole('button',{name:'Reject optional'});
      if(await consent.isVisible()) await consent.click();
      const controls=['Clips','Patches','Orders'].map(name=>page.getByRole('button',{name,exact:true}));
      const [clips,patches,orders]=controls;
      await expect(clips).toBeVisible({timeout:20000});
      await expect(page.getByText('Nothing clipped yet',{exact:true})).toBeVisible();
      const layout=async()=>Promise.all(controls.map(control=>control.evaluate(el=>{
        const node=el as HTMLElement;
        return {width:node.offsetWidth,height:node.offsetHeight,left:node.offsetLeft,top:node.offsetTop};
      })));
      const style=async(control:Locator)=>control.evaluate(el=>{
        const css=getComputedStyle(el);
        return {selected:el.classList.contains('aru-selected'),scale:parseFloat(css.scale)||1,
          stroke:parseFloat(css.webkitTextStrokeWidth)||0,background:css.backgroundColor,
          border:css.borderWidth,shadow:css.boxShadow};
      });
      const stable=await layout();
      const expectSelection=async(active:Locator,inactive:Locator[])=>{
        await expect(active).toHaveClass(/\baru-selected\b/);
        await expect.poll(async()=>{const a=await style(active);return [a.scale,a.stroke>0,a.background,a.border,a.shadow];})
          .toEqual([1.04,true,'rgba(0, 0, 0, 0)','0px','none']);
        for(const control of inactive){
          await expect(control).not.toHaveClass(/\baru-selected\b/);
          await expect.poll(async()=>{const x=await style(control);return [x.scale,x.stroke];}).toEqual([1,0]);
        }
        expect(await layout()).toEqual(stable);
      };
      await expectSelection(clips,[patches,orders]);
      await patches.click();
      await expect(patches).toBeFocused();
      await expect(page.getByText('No Patches Yet',{exact:true})).toBeVisible();
      await expect(page.getByText('Nothing clipped yet',{exact:true})).toHaveCount(0);
      await expectSelection(patches,[clips,orders]);
      await clips.click();
      await expect(clips).toBeFocused();
      await expect(page.getByText('Nothing clipped yet',{exact:true})).toBeVisible();
      await expect(page.getByText('No Patches Yet',{exact:true})).toHaveCount(0);
      await expectSelection(clips,[patches,orders]);
      await expect(page).toHaveURL(/\/profile(?:\?.*)?$/);
      expect(writes).toEqual([]);
      expect(tabWrites).toEqual([]);
    });
  }
}

for (const theme of ['light','dark'] as const) {
  for (const width of [390,1363]) {
    test(`owner shopper Settings section selection remains neutral and stable at ${width}px (${theme})`, async ({page}) => {
      await page.setViewportSize({width,height:850});
      const writes=await installMocks(page,theme);
      const preferenceWrites:string[]=[];
      // This is the existing disposable shopper. All requests remain intercepted
      // by installMocks; override only the exact email preference read and reject
      // any Settings mutations, without exercising a toggle or password control.
      await page.route('**/*',async route=>{
        const req=route.request(), path=new URL(req.url()).pathname, method=req.method();
        if(!['GET','HEAD','OPTIONS'].includes(method)&&/\/(?:notifications\/(?:email-settings|settings)|users\/me\/preferences|auth\/(?:change|password|security|account))/.test(path)){
          preferenceWrites.push(method+' '+path);return route.abort();
        }
        if(method==='GET'&&path.endsWith('/notifications/email-settings')){
          return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},body:JSON.stringify({statusCode:200,message:'OK',data:{globalEnabled:true,securityCriticalEnabled:true,scenarios:{ORDER_DELIVERED:true},securityCriticalScenarios:[]}})});
        }
        return route.fallback();
      });
      await page.goto('/settings?tab=currency');
      const consent=page.getByRole('button',{name:'Reject optional'});
      if(await consent.isVisible())await consent.click();
      await expect(page.getByRole('heading',{name:'Currency',exact:true})).toBeVisible({timeout:20000});
      const nav=page.getByRole('navigation',{name:'Settings sections',exact:true});
      const launcher=page.getByRole('button',{name:'Open Settings sections',exact:true});
      const showNavigation=async()=>{
        if(width<1024){
          await expect(launcher).toBeVisible();
          await expect(launcher).toHaveAttribute('aria-expanded','false');
          await launcher.click();
        }
        await expect(nav).toBeVisible();
      };
      const labels=['Account Security','Email Preferences','Currency'];
      const controls=labels.map(name=>nav.getByRole('button',{name,exact:true}));
      const [account,email,currency]=controls;
      const layout=async()=>Promise.all(controls.map(control=>control.evaluate(el=>{
        const node=el as HTMLElement;
        return {width:node.offsetWidth,height:node.offsetHeight,left:node.offsetLeft,top:node.offsetTop};
      })));
      const style=async(control:Locator)=>control.evaluate(el=>{
        const css=getComputedStyle(el);
        return {scale:parseFloat(css.scale)||1,stroke:parseFloat(css.webkitTextStrokeWidth)||0,
          background:css.backgroundColor,border:css.borderTopColor,shadow:css.boxShadow};
      });
      await showNavigation();
      const initial=await layout();
      const check=async(active:Locator,inactive:Locator[])=>{
        await expect(active).toHaveAttribute('aria-current','page');
        await expect(active).toHaveClass(/\baru-selected\b/);
        await expect(nav.locator('button[aria-current="page"]')).toHaveCount(1);
        await expect.poll(async()=>{const s=await style(active);return [s.scale,s.stroke>0,s.background,s.border,s.shadow];})
          .toEqual([1.04,true,'rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','none']);
        const neutralInk=await active.evaluate(el=>{
          const css=getComputedStyle(el), ink=document.createElement('canvas').getContext('2d');
          if(!ink)return false;
          ink.fillStyle=css.getPropertyValue('--text-primary').trim();const expected=ink.fillStyle;
          ink.fillStyle=css.color;return ink.fillStyle===expected;
        });
        expect(neutralInk).toBe(true);
        for(const control of inactive){
          await expect(control).not.toHaveClass(/\baru-selected\b/);
          await expect(control).not.toHaveAttribute('aria-current','page');
          await expect.poll(async()=>{const s=await style(control);return [s.scale,s.stroke];}).toEqual([1,0]);
        }
        expect(await layout()).toEqual(initial);
        const overflow=await nav.evaluate(el=>({nav:el.scrollWidth-el.clientWidth,page:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
        expect(overflow.nav).toBeLessThanOrEqual(1);expect(overflow.page).toBeLessThanOrEqual(1);
      };
      await check(currency,[account,email]);
      await email.click();
      await expect(page).toHaveURL(/\/settings\?tab=email-preferences$/);
      await expect(page.getByRole('heading',{name:'Email notifications',exact:true})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Currency',exact:true})).toHaveCount(0);
      await showNavigation();
      await check(email,[account,currency]);
      await currency.click();
      await expect(page).toHaveURL(/\/settings\?tab=currency$/);
      await expect(page.getByRole('heading',{name:'Currency',exact:true})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Email notifications',exact:true})).toHaveCount(0);
      await showNavigation();
      await check(currency,[account,email]);
      if(width<1024)await page.getByRole('button',{name:'Close Settings sections',exact:true}).click();
      expect(writes).toEqual([]);expect(preferenceWrites).toEqual([]);
    });
  }
}

for (const width of [390,1363]) {
  test(`shopper detail Back restores exact keyboard opener at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:850});
    const writes=await installMocks(page,'light',false,true,true);
    await page.goto('/profile?tab=orders');
    const consent=page.getByRole('button',{name:'Reject optional'});
    if(await consent.isVisible()) await consent.click();
    const card=page.getByRole('region',{name:'Your order list'}).getByRole('button',{name:/Synthetic shipped garment/});
    await expect(card).toBeVisible({timeout:20000});
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/orderId=11111111-1111-4111-8111-111111111111/);
    const back=page.getByRole('button',{name:'Orders',exact:true}).filter({hasText:/^\s*←\s*Orders\s*$/});
    await expect(back).toBeVisible({timeout:20000});
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(card).toBeVisible();
    await expect(card).toBeFocused();
    expect(new URL(page.url()).searchParams.has('orderId')).toBe(false);
    await page.getByRole('button',{name:'Custom',exact:true}).click();
    const custom=page.getByRole('region',{name:'Your order list'}).getByRole('button',{name:/Synthetic custom focus garment/});
    await expect(custom).toBeVisible();
    await custom.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/orderId=44444444-4444-4444-8444-444444444444/);
    await expect(back).toBeVisible({timeout:20000});
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(custom).toBeVisible();
    await expect(custom).toBeFocused();
    expect(new URL(page.url()).searchParams.has('orderId')).toBe(false);
    expect(writes).toEqual([]);
  });
}

async function switchMountedOrderRoute(page: Page, kind: 'standard' | 'custom', id: string, status?: string) {
  await page.evaluate(({kind,id,status}) => {
    const next = new URL(location.href);
    next.searchParams.set('kind', kind);
    next.searchParams.set('orderId', id);
    if (status) next.searchParams.set('status', status);
    history.replaceState(history.state, '', next);
    dispatchEvent(new PopStateEvent('popstate', {state: history.state}));
  }, {kind,id,status});
}

test('shopper detail Back discards stale opener on mounted route switch and deep link', async ({page}) => {
  const writes = await installMocks(page,'light',false,true,true);
  await page.goto('/profile?tab=orders');
  const consent = page.getByRole('button',{name:'Reject optional'});
  if (await consent.isVisible()) await consent.click();
  const card = page.getByRole('region',{name:'Your order list'}).getByRole('button',{name:/Synthetic shipped garment/});
  await expect(card).toBeVisible({timeout:20000});
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('#11111111',{exact:true})).toBeVisible({timeout:20000});
  await switchMountedOrderRoute(page,'custom','44444444-4444-4444-8444-444444444444');
  await expect(page.getByText('Synthetic custom focus garment',{exact:true}).first()).toBeVisible({timeout:20000});
  await switchMountedOrderRoute(page,'standard','11111111-1111-4111-8111-111111111111');
  await expect(page.getByText('#11111111',{exact:true})).toBeVisible({timeout:20000});
  const back = page.getByRole('button',{name:'Orders',exact:true}).filter({hasText:/^\s*←\s*Orders\s*$/});
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(card).toBeVisible();
  await expect(card).not.toBeFocused();
  expect(new URL(page.url()).searchParams.has('orderId')).toBe(false);

  // A direct in-app deep link, without a list activation, must not restore a stale opener.
  await switchMountedOrderRoute(page,'standard','11111111-1111-4111-8111-111111111111');
  await expect(back).toBeVisible();
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(card).toBeVisible();
  await expect(card).not.toBeFocused();
  expect(writes).toEqual([]);
});

test('shopper detail Back uses list fallback when originating card becomes filtered out', async ({page}) => {
  const writes = await installMocks(page,'light',false,true,true);
  await page.goto('/profile?tab=orders');
  const consent = page.getByRole('button',{name:'Reject optional'});
  if (await consent.isVisible()) await consent.click();
  const region = page.getByRole('region',{name:'Your order list'});
  const card = region.getByRole('button',{name:/Synthetic shipped garment/});
  await expect(card).toBeVisible({timeout:20000});
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('#11111111',{exact:true})).toBeVisible({timeout:20000});
  // Existing route filter changes while the same order detail remains mounted.
  await switchMountedOrderRoute(page,'standard','11111111-1111-4111-8111-111111111111','completed');
  await expect(page).toHaveURL(/status=completed/);
  const back = page.getByRole('button',{name:'Orders',exact:true}).filter({hasText:/^\s*←\s*Orders\s*$/});
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(region).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(region).toBeFocused();
  expect(writes).toEqual([]);
});
