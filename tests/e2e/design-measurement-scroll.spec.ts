import { expectSecondaryTone } from '../helpers/secondaryTone';
import { expect, test, type Page, type Locator } from '@playwright/test';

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
  test('public chart fixed reference and independent point scroll at '+width+'px',async({page})=>{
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
    await guide.getByRole('button',{name:'2D reference'}).click();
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
      const view=node.querySelector('.aru-guide-svg')!.getAttribute('aria-label')?.match(/, (front|side|back) view/)?.[1]??'unknown';
      return {board:rect('.aru-guide-board'),figure:rect('.aru-guide-svg'),anatomy:rect('.aru-guide-svg .anatomy'),view,
        caption:rect('.aru-guide-caption'),legend:rect('.aru-guide-legend'),details:rect('.aru-guide-details')};
    });
    const baseline=await measureBody();
    const anatomyByView=new Map([[baseline.view,baseline.anatomy]]);
    const stationary=async()=>{
      const current=await measureBody();
      for(const key of ['board','figure','caption','legend','details'] as const)
        current[key].forEach((value,index)=>expect(Math.abs(value-baseline[key][index]),`${key} dimension ${index}`).toBeLessThanOrEqual(1));
      // Different canonical silhouettes have distinct shape. On repeated
      // measurements in the same view, preserve the exact body reference;
      // the bent-elbow pose may change side width, not its vertical anchors.
      const previous=anatomyByView.get(current.view);
      if(previous){
        for(const index of current.view==='side'?[1,3]:[0,1,2,3])
          expect(Math.abs(current.anatomy[index]-previous[index]),`anatomy ${current.view} dimension ${index}`).toBeLessThanOrEqual(1);
      }else anatomyByView.set(current.view,current.anatomy);
    };
    const ankle=list.getByRole('option',{name:'Ankle Circumference',exact:true});
    const waistToKnee=list.getByRole('option',{name:'Waist to Knee Length',exact:true});
    await ankle.click();
    await expect(ankle).toHaveAttribute('aria-selected','true');
    await stationary();
    await waistToKnee.click();
    await expect(waistToKnee).toHaveAttribute('aria-selected','true');
    await expect(guide.getByRole('img',{name:/Waist to Knee Length.*side view/})).toBeVisible();
    await stationary();
    await guide.getByRole('button',{name:'Front',exact:true}).click();
    await expect(guide.getByText(/Measured from the side/)).toBeVisible();
    await stationary();
    await guide.getByRole('button',{name:'Measuring view'}).click();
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
    const searchStyle=()=>guideSearch.evaluate(el=>{const css=getComputedStyle(el);return {bottom:css.borderBottomWidth,outline:css.outlineWidth,outlineStyle:css.outlineStyle,shadow:css.boxShadow,scale:css.scale};});
    expect((await searchStyle()).bottom).toBe('0px');
    await finder.focus();
    await page.keyboard.press('Tab');
    await expect(guideSearch).toBeFocused();
    const focusedSearch=await searchStyle();
    expect(focusedSearch.bottom).toBe('0px');
    expect(focusedSearch.shadow).toBe('none');
    expect(focusedSearch.outlineStyle).toBe('none');
    await expect.poll(async()=> (await searchStyle()).scale).toBe('1.015');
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
    await expect(guide.getByRole('img',{name:/Total Crotch.*side view/})).toBeVisible();
    await expect(guide.getByRole('button',{name:'Side',exact:true})).toHaveAttribute('aria-pressed','true');
    await guide.getByRole('button',{name:'Front',exact:true}).click();
    await expect(guide.getByRole('img',{name:/Total Crotch.*front view.*side measurement instructions/})).toBeVisible();
    await expect(guide.getByText(/Measured from the side/)).toBeVisible();
    await guide.getByRole('button',{name:'Measuring view'}).click();
    await expect(guide.getByRole('img',{name:/Total Crotch.*side view/})).toBeVisible();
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


async function expectPaintedTape(svg:Locator) {
  await expect(svg).toBeVisible();
  const strokes=await svg.locator('.aru-guide-tape').evaluateAll(elements=>elements.map(node=>{
    const path=node as SVGGeometryElement,style=getComputedStyle(path),box=path.getBoundingClientRect();
    return {length:path.getTotalLength(),size:Math.max(box.width,box.height),stroke:style.stroke,width:parseFloat(style.strokeWidth),opacity:parseFloat(style.opacity),visibility:style.visibility,display:style.display};
  }));
  expect(strokes.length).toBeGreaterThan(0);
  for(const stroke of strokes){
    // A vertical SVG line has a zero-width geometric bounding box even when
    // its nonzero stroke is painted. Assert length, screen span and actual
    // contrasting stroke instead of mistaking zero-width line geometry for
    // CSS visibility.
    expect(stroke.length).toBeGreaterThan(0);
    expect(stroke.size).toBeGreaterThan(0);
    expect(stroke.stroke).not.toBe('none');
    expect(stroke.stroke).not.toBe('rgba(0, 0, 0, 0)');
    expect(stroke.width).toBeGreaterThan(0);
    expect(stroke.opacity).toBeGreaterThan(0);
    expect(stroke.visibility).toBe('visible');
    expect(stroke.display).not.toBe('none');
  }
}

async function openInteractiveChart(page:Page,width:number,height=820) {
  await page.setViewportSize({width,height});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({status:url.pathname.includes('/auth/')?401:200,headers,contentType:'application/json',body:JSON.stringify({data:{displayChartFamily:'UK'}})});
  });
  await page.goto('/size-charts');
  await dismissConsent(page);
  return page.getByRole('region',{name:'Interactive measurement guide'});
}
for(const {width,height} of [{width:320,height:820},{width:390,height:820},{width:820,height:820},{width:1363,height:820},
  {width:390,height:600},{width:640,height:360},{width:820,height:500}]){
  test(`actual 3D rotation and canonical measuring landmarks at ${width}×${height}px`,async({page},info)=>{
    const guide=await openInteractiveChart(page,width,height);
    const canvas=guide.locator('canvas.aru-guide-mannequin');
    const tape=guide.locator('.aru-guide-tape-overlay');
    await expect(canvas).toBeVisible();
    await expect(guide.getByRole('button',{name:'3D model'})).toHaveAttribute('aria-pressed','true');
    const pixels=()=>canvas.evaluate((el:HTMLCanvasElement)=>{
      const data=el.getContext('2d')!.getImageData(0,0,el.width,el.height).data;
      let hash=2166136261,painted=0;
      for(let i=0;i<data.length;i+=44){hash=Math.imul(hash^data[i],16777619);if(data[i+3])painted++;}
      return {hash,painted};
    });
    await expect.poll(async()=>(await pixels()).painted).toBeGreaterThan(100);
    const modelBounds=()=>guide.evaluate(el=>{
      const rect=(sel:string)=>{const r=el.querySelector(sel)!.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height];};
      return {board:rect('.aru-guide-board'),canvas:rect('.aru-guide-model-frame'),caption:rect('.aru-guide-caption'),details:rect('.aru-guide-details')};
    });
    const original=await modelBounds();
    // Toolbar receives its own fixed height; it must not shrink the body
    // compared with the dedicated geometry-only reference.
    expect(original.board[3]).toBeGreaterThanOrEqual(height>=820?440:290);
    const stable=async()=>{
      const current=await modelBounds();
      for(const key of ['board','canvas','caption','details'] as const)current[key].forEach((v,i)=>expect(Math.abs(v-original[key][i]),`${key} document bounds ${i}`).toBeLessThanOrEqual(1));
      // A hidden horizontal overflow on #root can still be scrolled by the
      // browser when focusing controls obscured by the mobile navigation.
      // Measure the actual root, not only the document element, and ensure
      // the useful horizontal scrolling remains in the size table itself.
      const root=await page.evaluate(()=>{
        const host=document.getElementById('root')!;
        return {left:host.scrollLeft,overflow:host.scrollWidth-host.clientWidth};
      });
      expect(root.left,'application root must not shift sideways').toBe(0);
      expect(root.overflow,'page content must fit the root').toBeLessThanOrEqual(3);
    };
    await stable();
    const frontPixels=await pixels();
    await expectPaintedTape(tape);
    const slider=guide.getByRole('slider',{name:'Rotate body'});
    await slider.focus();
    await slider.press('PageUp');
    await expect(slider).toHaveAttribute('aria-valuetext',/degrees/);
    await expect.poll(async()=>(await pixels()).hash).not.toBe(frontPixels.hash);
    await expect(tape).toHaveCount(0);
    await expect(guide.getByText(/Choose Measuring view/)).toBeVisible();
    await stable();
    await guide.getByRole('button',{name:'Measuring view'}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','front view');
    await expect(tape).toBeVisible();
    await expect.poll(async()=>(await pixels()).hash).toBe(frontPixels.hash);
    await guide.getByRole('button',{name:'Side',exact:true}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','side view');
    const sidePixels=await pixels();
    expect(sidePixels.hash).not.toBe(frontPixels.hash);
    await stable();
    await guide.getByRole('button',{name:'Back',exact:true}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','back view');
    const backPixels=await pixels();
    expect(backPixels.hash).not.toBe(sidePixels.hash);
    await stable();
    const list=guide.getByRole('listbox',{name:'Measurement points'});
    await list.getByRole('option',{name:'Ankle Circumference',exact:true}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','front view');
    await expectPaintedTape(tape);
    await stable();
    await list.getByRole('option',{name:'Waist to Knee Length',exact:true}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','side view');
    await expectPaintedTape(tape);
    await stable();
    if(width===1363){
      for(const option of await list.getByRole('option').all()){
        await option.click();
        await expect(option).toHaveAttribute('aria-selected','true');
        await expectPaintedTape(tape);
        await stable();
      }
    }
    await guide.getByRole('tab',{name:'Instructions'}).click();
    await expect(guide.getByText('How to measure',{exact:true})).toBeVisible();
    await stable();
    await guide.getByRole('button',{name:'2D reference'}).click();
    await expect(canvas).toHaveCount(0);
    await expect(guide.locator('svg.aru-guide-svg .anatomy')).toBeVisible();
    await expectPaintedTape(guide.locator('svg.aru-guide-svg'));
    await expect(slider).toBeDisabled();
    await guide.locator('.aru-guide-board').screenshot({path:info.outputPath('static-reference.png')});
    await guide.getByRole('button',{name:'3D model'}).click();
    await expect(canvas).toBeVisible();
    await stable();
    await guide.locator('.aru-guide-board').screenshot({path:info.outputPath('interactive-mannequin.png')});
    if(width<=390){
      const tableScroller=page.getByRole('heading',{name:'Women Alpha Size Conversion Chart'}).locator('xpath=ancestor::section[1]').locator('.overflow-x-auto');
      await tableScroller.scrollIntoViewIfNeeded();
      const horizontal=await tableScroller.evaluate(el=>{
        const max=el.scrollWidth-el.clientWidth;
        el.scrollLeft=max;
        return {max,left:el.scrollLeft,width:el.clientWidth};
      });
      expect(horizontal.width).toBeLessThanOrEqual(width);
      expect(horizontal.max).toBeGreaterThan(0);
      expect(horizontal.left).toBeGreaterThan(0);
      await tableScroller.evaluate(el=>{el.scrollLeft=0;});
      await stable();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
  });
}
test('falls back to complete static measurement guidance if 3D canvas is unavailable',async({page})=>{
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args:Parameters<typeof original>){
      if(this.classList.contains('aru-guide-mannequin'))return null;
      return Reflect.apply(original,this,args);
    } as typeof original;
  });
  const guide=await openInteractiveChart(page,390);
  await expect(guide.getByRole('button',{name:'3D model'})).toBeDisabled();
  await expect(guide.getByRole('button',{name:'2D reference'})).toHaveAttribute('aria-pressed','true');
  await expect(guide.getByRole('img',{name:/Chest.*front view/})).toBeVisible();
  await expect(guide.getByRole('listbox').getByRole('option')).toHaveCount(38);
  await guide.getByRole('listbox').getByRole('option',{name:'Waist to Knee Length',exact:true}).click();
  await expect(guide.getByRole('img',{name:/Waist to Knee Length.*side view/})).toBeVisible();
  await guide.getByRole('tab',{name:'Instructions'}).click();
  await expect(guide.getByText('How to measure',{exact:true})).toBeVisible();
});

test.describe('3D touch rotation',()=>{
  test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
  test('horizontal touch rotates without resizing the model camera at 390px',async({page})=>{
    const guide=await openInteractiveChart(page,390);
    const canvas=guide.locator('canvas.aru-guide-mannequin');
    await expect(canvas).toBeVisible();
    await canvas.scrollIntoViewIfNeeded();
    const before=await canvas.boundingBox();
    if(!before)throw new Error('3D canvas has no bounds');
    const x=before.x+before.width*.35,y=before.y+before.height*.45;
    expect(await canvas.evaluate(el=>getComputedStyle(el).touchAction)).toBe('pan-y');
    const touch=await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    try {
      for(const dx of [15,30,45,60]){
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y}]});
        await page.waitForTimeout(35);
      }
    }finally{await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    await touch.detach();
    const slider=guide.getByRole('slider',{name:'Rotate body'});
    await expect(slider).toHaveAttribute('aria-valuetext',/degrees/);
    await expect(guide.locator('.aru-guide-tape-overlay')).toHaveCount(0);
    expect(await canvas.boundingBox()).toEqual(before);
    await guide.getByRole('button',{name:'Measuring view'}).click();
    await expect(slider).toHaveAttribute('aria-valuetext','front view');
    await expect(guide.locator('.aru-guide-tape-overlay')).toBeVisible();
  });
});

 test('Measurement Guide secondary reference and instructional cues use lagoon text, without recolouring the selected controls',async({page})=>{
  const guide=await openInteractiveChart(page,820);
  await expectSecondaryTone(guide.getByRole('link',{name:'Size charts & preferences'}),'--aru-link','--guide-surface');
  await expectSecondaryTone(guide.locator('.aru-guide-section-title span'),'--aru-calm-text','--guide-surface');
  const tab=guide.getByRole('tab',{name:'Instructions'});
  await tab.click();
  await expectSecondaryTone(guide.locator('.aru-guide-eyebrow'),'--aru-calm-text','--guide-surface');
  await expectSecondaryTone(guide.getByText('Tailor’s tip',{exact:true}),'--aru-calm-text','--guide-surface');
  const selected=await tab.evaluate(node=>{
    const probe=document.createElement('span');probe.style.color='var(--guide-ink)';node.append(probe);
    const expected=getComputedStyle(probe).color;probe.remove();const style=getComputedStyle(node);
    return {color:style.color,expected,weight:Number(style.fontWeight),background:style.backgroundColor,underline:getComputedStyle(node,'::after').content};
  });
  expect(selected.color).toBe(selected.expected);
  expect(selected.weight).toBeGreaterThanOrEqual(700);
  expect(selected.background).toBe('rgba(0, 0, 0, 0)');
  expect(selected.underline).toMatch(/^(none|normal)$/);
});
