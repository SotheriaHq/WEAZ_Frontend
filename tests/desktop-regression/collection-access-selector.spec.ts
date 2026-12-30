import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const brandId = '22222222-2222-4222-8222-222222222222';
const actorId = '11111111-1111-4111-8111-111111111111';
const shopper = {id:'33333333-3333-4333-8333-333333333333', username:'fixture-shopper'};

for (const brandRole of [false,true]) {
  for (const theme of ['light','dark'] as const) {
    for (const width of [390,1363]) {
      test(`Collections access tabs remain neutral and preserve role data (${brandRole?'brand':'shopper'}, ${width}, ${theme})`, async ({page})=>{
        await page.setViewportSize({width,height:936});
        const profile = {id:actorId, type:brandRole?'BRAND':'REGULAR', role:'User', firstName:'Fixture',lastName:'Owner',username:'fixture-owner',isEmailVerified:true, gender:'MAN', themePreference:theme,
          ...(brandRole?{storeId:brandId,activeBrandId:brandId,brandFullName:'Fixture Brand',brandMemberships:[{brandId,brandName:'Fixture Brand',role:'OWNER',status:'ACTIVE',isOwner:true}]}:{})};
        const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:actorId,sid:'44444444-4444-4444-8444-444444444444',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
        await page.addInitScript(({profile,token,theme})=>{
          localStorage.setItem('ARU_ACCESS_TOKEN',token);
          localStorage.setItem('ARU_USER',JSON.stringify(profile));
          localStorage.setItem('theme',theme);
          localStorage.setItem('wiez.theme',theme);
          localStorage.setItem('aru.consent',JSON.stringify({version:1,decidedAt:new Date().toISOString(),analytics:false,thirdPartySignIn:false}));
        },{profile,token,theme});
        const writes:string[]=[],reads:string[]=[],foreignReads:string[]=[];
        const pendingTitle='Pending fixture', approvedTitle='Approved fixture';
        await page.route('**/*',async route=>{
          const req=route.request(), url=new URL(req.url()), path=url.pathname;
          if(url.protocol==='data:'||(url.origin===origin&&['GET','HEAD'].includes(req.method())&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
          const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
          const ok=(data:unknown,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify({statusCode:status,message:'Fixture',data})});
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
          if(req.method()==='POST'&&path.endsWith('/auth/refresh'))return ok({accessToken:token,user:profile});
          if(!['GET','HEAD'].includes(req.method())){writes.push(req.method()+' '+path);return route.abort();}
          if(path.endsWith('/auth/profile')||path.endsWith('/auth/me')||path.endsWith('/users/me'))return ok({user:profile,...profile});
          if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[]});
          if(path.endsWith('/notifications/unread-count'))return ok({count:0});
          if(path.includes('/private-access/')){
            const isBrandPath=path.endsWith('/brands/'+brandId+'/private-access/requests');
            const isShopperPending=path.endsWith('/users/me/private-access/requests');
            const isShopperApproved=path.endsWith('/users/me/private-access/granted');
            const status=url.searchParams.get('status');
            if((brandRole&&isBrandPath&&(status==='pending'||status==='approved'))||(!brandRole&&(isShopperPending||isShopperApproved))){
              const pending=brandRole?status==='pending':isShopperPending;
              const title=pending?pendingTitle:approvedTitle;
              reads.push(pending?'pending':'approved');
              return ok({items:[{id:pending?'fixture-pending':'fixture-approved',collectionId:pending?'collection-pending':'collection-approved',title,
                collection:{title},viewer:shopper,brand:{id:brandId,name:'Fixture Brand'},state:pending?'PENDING':'APPROVED'}],totalCount:1,page:1,pageSize:20,totalPages:1,hasNextPage:false});
            }
            foreignReads.push(path);
            return ok({},403);
          }
          return ok({});
        });
        await page.goto('/settings/collections');
        await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
        await expect(page.getByRole('heading',{name:'Collections Access',exact:true})).toBeVisible({timeout:30000});
        const nav=page.getByRole('tablist',{name:'Collections access tabs',exact:true});
        const first=nav.getByRole('tab',{name:brandRole?'Pending Requests':'My Requests',exact:true});
        const second=nav.getByRole('tab',{name:brandRole?'Approved':'My Access',exact:true});
        const list=page.getByRole('list',{name:'Access items',exact:true});
        await expect.poll(()=>reads.includes('pending')).toBe(true);
        const assertExactPanel=async(pending:boolean)=>{
          const item=list.getByRole('listitem');
          await expect(item).toHaveCount(1);
          await expect(item).toBeVisible();
          // A shopper request appends its status badge within the title div;
          // the exact direct text is the collection name, not title + badge.
          await expect.poll(()=>item.evaluate(el=>{
            const title=el.querySelector('div.text-sm.font-semibold');
            return title?Array.from(title.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim():null;
          })).toBe(pending?pendingTitle:approvedTitle);
          if(!brandRole&&pending)await expect(item.getByText('PENDING',{exact:true})).toBeVisible();
          else await expect(item.getByText('PENDING',{exact:true})).toHaveCount(0);
        };
        await assertExactPanel(true);
        const layout=()=>nav.getByRole('tab').evaluateAll(nodes=>nodes.map(el=>{const n=el as HTMLElement;return [n.offsetWidth,n.offsetHeight,n.offsetLeft,n.offsetTop]}));
        const baseline=await layout();
        const verify=async(active:typeof first,inactive:typeof first,pending:boolean)=>{
          await expect(active).toHaveAttribute('aria-selected','true');
          await expect(active).toHaveClass(/\baru-selected\b/);
          await expect(inactive).toHaveAttribute('aria-selected','false');
          await expect(inactive).not.toHaveClass(/\baru-selected\b/);
          await expect(nav.getByRole('tab',{selected:true})).toHaveCount(1);
          await expect.poll(()=>active.evaluate(el=>{const css=getComputedStyle(el);return [parseFloat(css.scale)||1,parseFloat(css.webkitTextStrokeWidth)>0,css.backgroundColor,css.backgroundImage,css.boxShadow];})).toEqual([1.04,true,'rgba(0, 0, 0, 0)','none','none']);
          const neutralInk=await active.evaluate(el=>{const css=getComputedStyle(el),ink=document.createElement('canvas').getContext('2d');if(!ink)return false;ink.fillStyle=css.getPropertyValue('--text-primary').trim();const expected=ink.fillStyle;ink.fillStyle=css.color;return ink.fillStyle===expected;});
          expect(neutralInk).toBe(true);
          await expect.poll(()=>inactive.evaluate(el=>{const css=getComputedStyle(el);return [parseFloat(css.scale)||1,parseFloat(css.webkitTextStrokeWidth)||0,css.backgroundImage];})).toEqual([1,0,'none']);
          expect(await layout()).toEqual(baseline);
          await assertExactPanel(pending);
          if(pending){
            await expect(list.getByRole('button',{name:brandRole?'Approve':'Cancel',exact:true})).toBeVisible();
            if(brandRole)await expect(list.getByRole('button',{name:'Reject',exact:true})).toBeVisible();
            await expect(list.getByRole('button',{name:'Revoke',exact:true})).toHaveCount(0);
          }else{
            await expect(list.getByRole('button',{name:'Revoke',exact:true})).toBeVisible();
            await expect(list.getByRole('button',{name:brandRole?'Approve':'Cancel',exact:true})).toHaveCount(0);
          }
          expect(await nav.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
          expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
        };
        await verify(first,second,true);
        await second.focus(); await page.keyboard.press('Enter');
        await second.evaluate(el=>(el as HTMLElement).blur());
        await verify(second,first,false);
        await expect(page.locator('[aria-labelledby="gender-prompt-title"]')).toHaveCount(0);
        await first.click({timeout:10000}); await first.evaluate(el=>(el as HTMLElement).blur());
        await verify(first,second,true);
        expect(reads[0]).toBe('pending');
        expect(reads).toContain('approved');
        // The exact returned pending panel was checked above. The shared HTTP
        // GET adapter legitimately reuses a settled read for 3 seconds, so
        // returning immediately need not issue a redundant pending request.
        expect(reads.indexOf('approved')).toBeGreaterThan(0);
        expect(foreignReads).toEqual([]);
        expect(writes).toEqual([]);
      });
    }
  }
}
