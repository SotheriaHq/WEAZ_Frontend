import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4188';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const categoryId='category-1';
const garment='Embroidered festival outerwear with layered sleeves';
const collection='Ceremony collection with a deliberately long full name';
const points=Array.from({length:38},(_,index)=>({id:'fixture-point-'+index,key:'POINT_'+String(index+1).padStart(2,'0'),label:index===1?'Fixture Shoulder to Floor with Heels':'Fixture Measurement '+String(index+1).padStart(2,'0'),category:'UPPER_BODY',gender:'UNISEX',sortOrder:index,isActive:true}));
const types=[{id:'type-1',slug:'outerwear',name:garment,categoryId},{id:'type-2',slug:'jackets',name:'Jacket',categoryId}];

async function installOwnerMocks(page:Page){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
    // Returning creator: the one-time tour is already dismissed. Otherwise its
    // delayed 800ms auto-start intentionally scrolls the document independently.
    localStorage.setItem('wiez_tour_design_create:'+profile.id,'1');
  },{profile:user,tokenValue:token});
  await page.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());const path=url.pathname;
    if(path==='/fixture-owner-banner.svg'||path==='/fixture-owner-logo.svg'){
      const source=path.includes('banner')?banner:cover;
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(source.slice(source.indexOf(',')+1))});
    }
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.includes('/measurement-points'))return ok(points);
    if(path.endsWith('/categories'))return ok([{id:categoryId,slug:'outerwear',name:'Outerwear',types,subCategories:types,subcategories:types}]);
    if(path.endsWith('/categories/filters'))return ok([]);
    if(path.endsWith('/store-collections/user/'+brandId))return ok({items:[{id:'collection-1',title:collection,categoryId,isAvailableInStore:true}]});
    if(path.endsWith('/store/policies'))return ok({});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/draft'))return ok({items:[],data:[],hasNextPage:false});
    if(path.includes('/saved'))return ok({});
    if(path.includes('/notification'))return ok({items:[],unreadCount:2,total:0});
    if(path.includes('/reviews'))return ok({items:[],reviews:[],total:0,averageRating:0});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
}
async function dismissConsent(page:Page){
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible()) await reject.click();
}

async function settleDocumentScroll(page:Page){
  // Real browser smooth scrolling can outlive scrollIntoViewIfNeeded; establish a
  // stationary page before a new interaction, and compare again after it settles.
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    let previous=[window.scrollY,document.documentElement.scrollHeight],still=0,frames=0;
    const frame=()=>{
      const current=[window.scrollY,document.documentElement.scrollHeight];
      still=current.every((value,index)=>Math.abs(value-previous[index])<0.5)?still+1:0;
      previous=current;
      if(still>=8)return resolve();
      if(++frames>180)return reject(Error('Document scroll did not settle'));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }));
}

for(const width of [390,557,986,1440]){
  test('design commercial measurement picker inline scroll at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:820});
    await installOwnerMocks(page);
    await page.goto('/designs/create');
    await dismissConsent(page);
    await expect(page.getByRole('dialog',{name:/^Guide:/})).toHaveCount(0);
    await page.getByRole('button',{name:/2\. Commercial & Sizing/}).click();
    const group=page.getByRole('group',{name:'Measurement points',exact:true});
    const region=group.getByRole('region',{name:'Available measurement points'});
    const trigger=group.getByRole('button',{name:'Show all 38 points'});
    await expect(trigger).toBeVisible({timeout:20000});
    await expect(region.getByRole('button')).toHaveCount(14);
    await trigger.scrollIntoViewIfNeeded();
    await settleDocumentScroll(page);
    const metrics=async()=>page.evaluate(()=>{
      const group=document.querySelector('[role="group"][aria-label="Measurement points"]')!;
      const r=group.querySelector('[role="region"]')!;
      return {groupHeight:group.getBoundingClientRect().height,height:r.getBoundingClientRect().height,documentHeight:document.documentElement.scrollHeight,scroll:window.scrollY,internalScroll:r.scrollTop,scrollHeight:r.scrollHeight};
    });
    const geometry=async()=>page.evaluate(()=>{
      let node=document.querySelector('[role="group"][aria-label="Measurement points"]') as HTMLElement|null;
      const boxes=[];
      for(let depth=0;node&&depth<7;depth++,node=node.parentElement){
        const bounds=node.getBoundingClientRect();
        boxes.push({depth,tag:node.tagName,role:node.getAttribute('role'),height:bounds.height,width:bounds.width,
          children:Array.from(node.children).map(child=>({tag:child.tagName,role:child.getAttribute('role'),height:child.getBoundingClientRect().height,width:child.getBoundingClientRect().width}))});
      }
      return boxes;
    });
    const before=await metrics();
    const beforeGeometry=await geometry();
    const first=await region.getByRole('button').first().elementHandle();
    await trigger.click();
    await expect(region.getByRole('button')).toHaveCount(38);
    await expect(region).toHaveAttribute('tabindex','0');
    await settleDocumentScroll(page);
    const expanded=await metrics();
    console.log('measurement geometry',JSON.stringify({width,before,expanded,beforeGeometry,expandedGeometry:await geometry()}));
    expect(Math.abs(expanded.height-before.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(expanded.groupHeight-before.groupHeight)).toBeLessThanOrEqual(1);
    expect(Math.abs(expanded.documentHeight-before.documentHeight)).toBeLessThanOrEqual(2);
    expect(Math.abs(expanded.scroll-before.scroll)).toBeLessThanOrEqual(2);
    expect(expanded.scrollHeight).toBeGreaterThan(expanded.height);
    await group.getByRole('button',{name:'Show less'}).click();
    await expect(region.getByRole('button')).toHaveCount(14);
    await settleDocumentScroll(page);
    const pureCollapsed=await metrics();
    console.log('pure collapse geometry',JSON.stringify({width,pureCollapsed,collapsedGeometry:await geometry()}));
    expect(Math.abs(pureCollapsed.documentHeight-before.documentHeight)).toBeLessThanOrEqual(2);
    expect(Math.abs(pureCollapsed.groupHeight-before.groupHeight)).toBeLessThanOrEqual(1);
    await trigger.click();
    await expect(region.getByRole('button')).toHaveCount(38);
    expect(await region.getByRole('button').first().evaluate((node, previous)=>node===previous,first)).toBe(true);
    await region.evaluate(element=>{(element as HTMLElement).focus({preventScroll:true})});
    await expect(region).toBeFocused();
    await settleDocumentScroll(page);
    const focused=await metrics();
    await page.evaluate(()=>{
      document.documentElement.removeAttribute('data-measurement-end-contained');
      window.addEventListener('keydown',event=>{
        if(event.key==='End')document.documentElement.setAttribute('data-measurement-end-contained',String(event.defaultPrevented));
      },{once:true});
    });
    await page.keyboard.press('End');
    await expect(page.locator('html')).toHaveAttribute('data-measurement-end-contained','true');
    await expect.poll(async()=>(await metrics()).internalScroll).toBeGreaterThan(0);
    await settleDocumentScroll(page);
    expect(Math.abs((await metrics()).scroll-focused.scroll)).toBeLessThanOrEqual(2);
    const last=region.getByRole('button',{name:'Fixture Measurement 38'});
    await last.click();
    await expect(last).toHaveAttribute('aria-pressed','true');
    expect(await region.getByRole('button').first().evaluate((node, previous)=>node===previous,first)).toBe(true);
    const collapse=group.getByRole('button',{name:'Show less'});
    await collapse.click();
    await expect(region.getByRole('button')).toHaveCount(14);
    const collapsed=await metrics();
    console.log('selection collapse geometry',JSON.stringify({width,collapsed,collapsedGeometry:await geometry()}));
    expect(collapsed.internalScroll).toBe(0);
    expect(Math.abs(collapsed.height-before.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(collapsed.documentHeight-before.documentHeight)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
    if(width===986||width===1440){
      await page.setViewportSize({width:557,height:820});
      await settleDocumentScroll(page);
      const narrowCollapsed=await metrics();
      await page.setViewportSize({width,height:820});
      await settleDocumentScroll(page);
      await trigger.click();
      await expect(region.getByRole('button')).toHaveCount(38);
      await page.setViewportSize({width:557,height:820});
      await settleDocumentScroll(page);
      const resizedExpanded=await metrics();
      console.log('resize expanded geometry',JSON.stringify({narrowCollapsed,resizedExpanded}));
      expect(Math.abs(resizedExpanded.height-narrowCollapsed.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(resizedExpanded.groupHeight-narrowCollapsed.groupHeight)).toBeLessThanOrEqual(1);
      expect(Math.abs(resizedExpanded.documentHeight-narrowCollapsed.documentHeight)).toBeLessThanOrEqual(2);
      await group.getByRole('button',{name:'Show less'}).click();
      await expect(region.getByRole('button')).toHaveCount(14);
      await settleDocumentScroll(page);
      expect(Math.abs((await metrics()).documentHeight-resizedExpanded.documentHeight)).toBeLessThanOrEqual(2);
    }
    expect(await region.getByRole('button').first().evaluate((node, previous)=>node===previous,first)).toBe(true);
  });
}

for(const width of [320,360,390,430,768,820,1363,1440]){
  test('public chart fixed front and independent point scroll at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:820});
    await page.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.protocol==='data:' || (url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
      const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      return route.fulfill({status:url.pathname.includes('/auth/')?401:200,headers,contentType:'application/json',body:JSON.stringify({data:{displayChartFamily:'UK'}})});
    });
    await page.goto('/size-charts');
    await dismissConsent(page);
    const guide=page.getByRole('region',{name:'Interactive measurement guide'});
    const list=guide.getByRole('listbox',{name:'Measurement points'});
    await expect(list.getByRole('option')).toHaveCount(38);
    await expect(guide.getByRole('img',{name:/front view/})).toBeVisible();
    const geometry=await guide.evaluate(node=>{
      const diagram=node.querySelector('.aru-guide-diagram')!.getBoundingClientRect(),details=node.querySelector('.aru-guide-details')!.getBoundingClientRect();
      const points=node.querySelector('.aru-guide-point-list')! as HTMLElement;
      return {diagram:diagram.left,diagramRight:diagram.right,diagramWidth:diagram.width,diagramHeight:diagram.height,details:details.left,detailsWidth:details.width,detailsHeight:details.height,diagramRelativeTop:diagram.top-node.querySelector('.aru-guide-grid')!.getBoundingClientRect().top,pointsHeight:points.clientHeight,pointsScroll:points.scrollHeight}
    });
    if(width<=600) {
      expect(Math.abs(geometry.diagramWidth-geometry.detailsWidth)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.diagram-geometry.details)).toBeLessThanOrEqual(1);
      const stacked=await guide.evaluate(node=>{
        const body=node.querySelector('.aru-guide-diagram')!.getBoundingClientRect(),detail=node.querySelector('.aru-guide-details')!.getBoundingClientRect();
        return detail.top>=body.bottom;
      });
      expect(stacked).toBe(true);
    } else {
      expect(geometry.diagramRight).toBeLessThanOrEqual(geometry.details+1);
      expect(Math.abs(geometry.diagramWidth-geometry.detailsWidth)).toBeLessThanOrEqual(1);
    }
    expect(geometry.pointsHeight).toBeGreaterThan(65);expect(geometry.pointsScroll).toBeGreaterThan(geometry.pointsHeight);
    const measureBody=()=>guide.evaluate(node=>{
      const rect=(selector:string)=>{
        const box=node.querySelector(selector)!.getBoundingClientRect();
        return [box.x+scrollX,box.y+scrollY,box.width,box.height];
      };
      return {board:rect('.aru-guide-board'),figure:rect('.aru-guide-svg'),anatomy:rect('.aru-guide-svg .anatomy'),
        caption:rect('.aru-guide-caption'),legend:rect('.aru-guide-legend'),details:rect('.aru-guide-details')};
    });
    const baseline=await measureBody();
    const stationary=async()=>{
      const current=await measureBody();
      for(const key of ['board','figure','anatomy','caption','legend','details'] as const)
        current[key].forEach((value,index)=>expect(Math.abs(value-baseline[key][index]),`${key} dimension ${index}`).toBeLessThanOrEqual(1));
    };
    // The two reported points differ in label length and front/side note.
    // Follow with every registered point on desktop, including all notes.
    const ankle=list.getByRole('option',{name:'Ankle Circumference',exact:true});
    const waistToKnee=list.getByRole('option',{name:'Waist to Knee Length',exact:true});
    await ankle.click();
    await expect(ankle).toHaveAttribute('aria-selected','true');
    await stationary();
    await waistToKnee.click();
    await expect(waistToKnee).toHaveAttribute('aria-selected','true');
    await expect(guide.getByText(/Measured from the side/)).toBeVisible();
    await stationary();
    if(width===1363) {
      for(const option of await list.getByRole('option').all()) {
        await option.click();
        await expect(option).toHaveAttribute('aria-selected','true');
        await stationary();
      }
    }
    const caption=guide.getByRole('region',{name:'Measurement illustration note'});
    const captionStyle=await caption.evaluate(el=>({overflow:getComputedStyle(el).overflowY,height:el.clientHeight,scrollHeight:el.scrollHeight}));
    expect(captionStyle.overflow).toBe('auto');
    expect(captionStyle.height).toBeGreaterThan(70);
    const finder=guide.getByRole('tab',{name:'Find point'});
    const instructions=guide.getByRole('tab',{name:'Instructions'});
    await expect(finder).toHaveAttribute('aria-selected','true');
    await expect(instructions).toHaveAttribute('aria-selected','false');
    await expect(guide.getByRole('tabpanel',{name:'Instructions'})).toHaveCount(0);
    const guideSearch=guide.getByRole('searchbox',{name:'Search measurement points'});
    const searchStyle=()=>guideSearch.evaluate(el=>{const css=getComputedStyle(el);return {bottom:css.borderBottomWidth,outline:css.outlineWidth,outlineStyle:css.outlineStyle,shadow:css.boxShadow};});
    expect((await searchStyle()).bottom).toBe('0px');
    await finder.focus();
    await page.keyboard.press('Tab');
    await expect(guideSearch).toBeFocused();
    const focusedSearch=await searchStyle();
    expect(focusedSearch.bottom).toBe('0px');
    expect(focusedSearch.shadow).toBe('none');
    expect(focusedSearch.outlineStyle).toBe('solid');
    expect(parseFloat(focusedSearch.outline)).toBeGreaterThanOrEqual(2);
    for(const tab of [finder,instructions]){
      const tabGeometry=await tab.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,textOverflow:getComputedStyle(el).textOverflow,height:el.getBoundingClientRect().height}));
      expect(tabGeometry.overflow).toBeLessThanOrEqual(1);
      expect(tabGeometry.textOverflow).not.toBe('ellipsis');
      expect(tabGeometry.height).toBeGreaterThanOrEqual(40);
    }
    await list.focus();await settleDocumentScroll(page);
    const before=await page.evaluate(()=>window.scrollY);
    await page.keyboard.press('End');
    await expect(list.getByRole('option').last()).toBeFocused();
    expect(await list.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    await settleDocumentScroll(page);expect(Math.abs(await page.evaluate(()=>window.scrollY)-before)).toBeLessThanOrEqual(2);
    await guide.getByRole('searchbox').fill('crotch');
    // Search matches labels and summaries (e.g. Thigh and Inseam), so explicitly select the intended side-only measurement.
    const crotch=list.getByRole('option',{name:/Total Crotch \/ Rise/i});
    await expect(crotch).toBeVisible();
    await crotch.click();
    await expect(crotch).toHaveAttribute('aria-selected','true');
    await expect(guide.getByRole('img',{name:/Total Crotch.*front view.*side measurement instructions/})).toBeVisible();
    await expect(guide.getByText(/Measured from the side/)).toBeVisible();
    await expect(guide.getByRole('button',{name:'Side',exact:true})).toHaveCount(0);
    await finder.focus();
    await page.keyboard.press('ArrowRight');
    await expect(instructions).toBeFocused();
    await expect(instructions).toHaveAttribute('aria-selected','true');
    await expect(list).toHaveCount(0);
    await expect(guide.getByRole('tabpanel',{name:'Instructions'})).toBeVisible();
    await stationary();
    for(const text of ['What to measure','How to measure','Tailor’s tip','Common mistake'])
      await expect(guide.getByText(text,{exact:true})).toBeVisible();
    const after=await guide.evaluate(node=>{
      const diagram=node.querySelector('.aru-guide-diagram')!.getBoundingClientRect(),details=node.querySelector('.aru-guide-details')!.getBoundingClientRect();
      const panel=node.querySelector('.aru-guide-instructions-body')! as HTMLElement;
      return {diagram:diagram.left,diagramRight:diagram.right,diagramWidth:diagram.width,diagramHeight:diagram.height,details:details.left,detailsWidth:details.width,detailsHeight:details.height,diagramRelativeTop:diagram.top-node.querySelector('.aru-guide-grid')!.getBoundingClientRect().top,instructionsHeight:panel.clientHeight};
    });
    expect(after.instructionsHeight).toBeGreaterThan(70);
    for(const key of ['diagram','diagramRight','diagramWidth','diagramHeight','details','detailsWidth','detailsHeight','diagramRelativeTop'] as const)
      expect(Math.abs(after[key]-geometry[key])).toBeLessThanOrEqual(1);
    await guide.getByRole('button',{name:'in',exact:true}).click();
    await expect(guide.getByRole('button',{name:'in',exact:true})).toHaveAttribute('aria-pressed','true');
    await finder.click();
    await expect(guide.getByRole('searchbox')).toHaveValue('crotch');
    await expect(list.getByRole('option',{name:/Total Crotch \/ Rise/i})).toHaveAttribute('aria-selected','true');
    await expect(guide.getByRole('tabpanel',{name:'Instructions'})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
  });
}
