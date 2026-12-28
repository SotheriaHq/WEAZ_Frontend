import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4199';
const brandId='11111111-1111-4111-8111-111111111111';
const labels=['Available for payout','Held in escrow','Total earnings','Total paid out'] as const;
const summary={availableForPayout:0,heldInEscrow:123456789.25,totalEarnings:234567890.75,totalPaidOut:98765.25,pendingPayoutTotal:0,pendingPayoutCount:0};
const format=(amount:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(amount);

async function installWalletFixture(page:Page,theme:'light'|'dark',availableForPayout:number){
  const user={id:brandId,type:'BRAND',role:'USER',email:'wallet-fixture@example.invalid',firstName:'Fixture',lastName:'Owner',username:'walletfixture',brandFullName:'Fixture Atelier',brandDescription:'Synthetic atelier',brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,gender:'MAN',themePreference:theme,brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId,sid:'33333333-3333-4333-8333-333333333333',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  const attemptedFinancialWrites:string[]=[];
  await page.addInitScript(({user,theme,token})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(user));
    localStorage.setItem('theme',theme);
    localStorage.setItem('wiez.theme',theme);
    localStorage.setItem('aru.consent.v1',JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false}));
  },{user,theme,token});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/profile')||path.endsWith('/auth/me')||path.endsWith('/users/me'))return ok({accessToken:token,user,...user});
    if(!['GET','HEAD'].includes(req.method())){
      if(/\/(wallet|payouts?|payment-account)(\/|$)/.test(path))attemptedFinancialWrites.push(path);
      return route.abort();
    }
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:['adire']}});
    if(path.endsWith('/store/wallet'))return ok({brandId,currency:'NGN',paymentAccount:null,summary:{...summary,availableForPayout},recentPayouts:[]});
    if(path.endsWith('/store/payment-account/banks'))return ok([]);
    if(path.endsWith('/store/payment-account'))return ok({brandId,provider:'PAYSTACK',isRequiredForStoreOpen:true,suggestedDefaults:{businessName:'Fixture Atelier',primaryContactName:null,primaryContactEmail:null,primaryContactPhone:null},account:null});
    if(path.includes('/notifications'))return ok({items:[],unreadCount:0,total:0});
    if(path.includes('/theme')||path.includes('/preferences'))return ok({theme,themePreference:theme});
    if(['image','font','media'].includes(req.resourceType()))return route.abort();
    return ok({});
  });
  return attemptedFinancialWrites;
}

for(const [width,theme] of [[320,'light'],[390,'dark'],[1440,'light'],[1440,'dark']] as const){
  test(`brand wallet summary uses the system amount purple at ${width}px (${theme})`,async({page},info)=>{
    const availableForPayout=width===320?0:12500.5;
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:theme});
    const writes=await installWalletFixture(page,theme,availableForPayout);
    await page.goto('/settings?tab=billing');
    const reject=page.getByRole('button',{name:'Reject optional'});
    if(await reject.isVisible())await reject.click();
    await expect(page.getByRole('heading',{name:'Brand wallet',exact:true})).toBeVisible({timeout:30000});
    await expect(page.locator('html')).toHaveClass(theme==='dark'?/\bdark\b/:/^(?!.*\bdark\b).*$/);
    const values=[availableForPayout,summary.heldInEscrow,summary.totalEarnings,summary.totalPaidOut];
    for(let i=0;i<labels.length;i++){
      const label=page.getByText(labels[i],{exact:true});
      const card=label.locator('xpath=../..');
      const value=card.getByText(format(values[i]),{exact:true});
      await expect(value).toBeVisible();
      await expect(value).toHaveClass(/aru-price-current/);
      const visual=await value.evaluate(el=>{
        const box=el.getBoundingClientRect(),card=el.parentElement!;
        const label=card.firstElementChild!;
        const probe=document.createElement('span');probe.style.color='var(--aru-price-current)';card.append(probe);
        const expected=getComputedStyle(probe).color;probe.remove();
        const rgb=(color:string)=>color.match(/[\d.]+/g)?.map(Number)??[0,0,0,0];
        const layers:number[][]=[];
        for(let node:Element|null=card;node;node=node.parentElement)layers.push(rgb(getComputedStyle(node).backgroundColor));
        let background=document.documentElement.classList.contains('dark')?[0,0,0]:[255,255,255];
        for(const layer of layers.reverse()){
          const alpha=layer.length===4?layer[3]:1;
          background=background.map((base,index)=>base*(1-alpha)+layer[index]*alpha);
        }
        const luminance=(channels:number[])=>{
          const c=channels.slice(0,3).map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});
          return .2126*c[0]+.7152*c[1]+.0722*c[2];
        };
        const style=getComputedStyle(el),labelStyle=getComputedStyle(label),cardRect=card.getBoundingClientRect();
        const [lower,upper]=[luminance(rgb(style.color)),luminance(background)].sort((a,b)=>a-b);
        return {color:style.color,expected,weight:Number(style.fontWeight),labelColor:labelStyle.color,labelTransform:labelStyle.textTransform,labelClasses:label.className,contrast:(upper+.05)/(lower+.05),inside:box.left>=cardRect.left-1&&box.right<=cardRect.right+1,overflow:el.scrollWidth-el.clientWidth};
      });
      expect(visual.color).toBe(visual.expected);
      expect(visual.weight).toBeGreaterThanOrEqual(700);
      expect(visual.labelColor).not.toBe(visual.expected);
      expect(visual.labelTransform).toBe('uppercase');
      expect(visual.labelClasses).toContain('text-gray-500 dark:text-gray-400');
      expect(visual.contrast).toBeGreaterThanOrEqual(4.5);
      expect(visual.inside&&visual.overflow<=1).toBe(true);
    }
    const payout=page.getByRole('button',{name:'Request payout',exact:true});
    if(availableForPayout===0)await expect(payout).toBeDisabled();else await expect(payout).toBeEnabled();
    await expect(page.getByRole('link',{name:'View payout history'})).toBeVisible();
    expect(writes).toEqual([]);
    await page.screenshot({path:info.outputPath('brand-wallet-amounts.png'),fullPage:true});
  });
}

for (const width of [320,390,760,1024,1440]) {
  test(`brand wallet keeps global and settings navigation independent at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    const writes=await installWalletFixture(page,'light',12500.5);
    await page.goto('/settings?tab=billing');
    const reject=page.getByRole('button',{name:'Reject optional'});
    if(await reject.isVisible()) await reject.click();
    await expect(page.getByRole('heading',{name:'Brand wallet',exact:true})).toBeVisible({timeout:30000});
    const global=page.getByRole('button',{name:'Toggle sidebar',exact:true});
    await expect(global).toBeVisible();
    await expect(global).toHaveAttribute('aria-expanded','false');
    const control=width>=1024 ? page.getByRole('button',{name:'Hide Settings sections',exact:true}) : page.getByRole('button',{name:'Open Settings sections',exact:true});
    await expect(control).toBeVisible();
    const nav=page.getByRole('navigation').first();
    expect(await nav.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    for(const element of [global,control,page.getByRole('button',{name:'Profile menu',exact:true})]) {
      const rect=await element.boundingBox(); expect(rect).not.toBeNull();
      expect(rect!.x).toBeGreaterThanOrEqual(0); expect(rect!.x+rect!.width).toBeLessThanOrEqual(width+1);
    }
    await global.focus(); await page.keyboard.press('Enter');
    const menu=page.getByRole('dialog',{name:'Main navigation',exact:true});
    await expect(menu).toBeVisible();
    await expect(global).toHaveAttribute('aria-expanded','true');
    await expect(menu.getByRole('button',{name:'Close sidebar',exact:true})).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    expect(await menu.evaluate(node=>node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(global).toBeFocused();
    await expect(global).toHaveAttribute('aria-expanded','false');
    if(width>=1024){
      await control.click();
      await expect(page.getByRole('button',{name:'Show Settings sections',exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Show Settings sections',exact:true}).click();
      await expect(control).toBeVisible();
    }else{
      await control.click();
      const sections=page.getByRole('dialog',{name:'Settings sections',exact:true});
      await expect(sections).toBeVisible(); await page.keyboard.press('Escape');
      await expect(sections).not.toBeVisible();
    }
    await expect(page.getByRole('heading',{name:'Brand wallet',exact:true})).toBeVisible();
    await global.click(); await menu.getByRole('button',{name:'Size Charts',exact:true}).click();
    await expect(page).toHaveURL(/\/size-charts$/);
    expect(writes).toEqual([]);
  });
}
