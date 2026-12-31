import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4196';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const categoryId='category-1';
const garment='Embroidered festival outerwear with layered sleeves';
const collection='Ceremony collection with a deliberately long full name';
const points=['Chest','Waist','Hip','Shoulder'].map((label,index)=>({id:`point-${index+1}`,key:`UNISEX_${label.toUpperCase()}`,label,description:null,category:'UPPER_BODY',gender:'UNISEX',source:'SYSTEM',status:'APPROVED_GLOBAL',brandId:null,minValueCm:null,maxValueCm:null,sortOrder:index,isActive:true}));
const types=[{id:'type-1',slug:'outerwear',name:garment,categoryId},{id:'type-2',slug:'jackets',name:'Jacket',categoryId}];

async function installOwnerMocks(page:Page, unexpectedWrites:string[]){
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('wiez_tour_design_create','1');
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  },{profile:user,tokenValue:token});
  await page.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());const path=url.pathname;
    if(path==='/fixture-owner-banner.svg'||path==='/fixture-owner-logo.svg'){
      const source=path.includes('banner')?banner:cover;
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(source.slice(source.indexOf(',')+1))});
    }
    if(url.protocol==='data:'||url.protocol==='blob:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(['POST','PATCH','PUT','DELETE'].includes(req.method())&&/(designs|collections|custom-order-configurations|presign|finalize)/i.test(path)){ unexpectedWrites.push(path); return route.fulfill({status:409,headers,body:'Fixture never publishes'}); }
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user,...user});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/categories'))return ok([{id:categoryId,slug:'outerwear',name:'Outerwear',types,subCategories:types,subcategories:types}]);
    if(path.endsWith('/categories/filters'))return ok([{id:'dimension-style',slug:'style',name:'Style',appliesTo:['DESIGN'],isMulti:true,values:[{id:'fixture-style',slug:'statement',name:'Statement'}]}]);
    if(path.includes('/measurement-points'))return ok(points);
    if(path.endsWith('/tags')||path.endsWith('/tags/search'))return ok([{name:'fixtureweave',usageCount:1}]);
    if(path.endsWith('/store-collections/user/'+brandId))return ok({items:[{id:'collection-1',title:collection,categoryId,isAvailableInStore:true}]});
    if(path.endsWith('/store/policies'))return ok({shippingRules:{customOrderSettings:{leadTime:'7 days'}}});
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
async function noHorizontalOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}

const fixturePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jybQAAAAASUVORK5CYII=','base64');
for (const width of [390,1440]) {
  test(`design composer retains commercial draft and derives readiness at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:width===390?840:1000});
    const unexpectedWrites:string[]=[];
    await installOwnerMocks(page,unexpectedWrites);
    await page.goto('/designs/create');
    await dismissConsent(page);
    const title=page.getByPlaceholder("e.g., Summer Breeze '24");
    await expect(title).toBeVisible({timeout:20000});
    await title.fill('Fixture ceremonial jacket');
    await page.locator('input[type="file"]').first().setInputFiles(['front','back','left','right'].map(name=>({name:`${name}.png`,mimeType:'image/png',buffer:fixturePng})));
    await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
    await page.getByRole('button',{name:'What is it?'}).click();
    await page.getByRole('option',{name:/^Outerwear/}).click();
    const type=page.getByRole('button',{name:'Garment type',exact:true});
    await type.click();
    await page.getByRole('option',{name:garment,exact:true}).click();
    await expect(type).toContainText(garment);
    await page.getByRole('button',{name:/Style details/}).click();
    await page.getByRole('button',{name:'Statement',exact:true}).click();
    const tag=page.getByPlaceholder('Search or create a hashtag...');
    await tag.fill('fixtureweave');
    await expect(tag).toHaveCSS('box-shadow','none');
    await expect(tag).toHaveCSS('outline-style','none');
    await expect(tag).toHaveCSS('transform','none');
    const selectedStrip=page.locator('[aria-label="Selected hashtags"]');
    const stripHeight=await selectedStrip.evaluate(el=>(el as HTMLElement).offsetHeight);
    await tag.press('Enter');
    const chosenTag=selectedStrip.getByRole('button',{name:'Remove fixtureweave'});
    await expect(chosenTag).toBeVisible();
    await expect(page.getByText(/Hashtags \(1\/10\)/)).toBeVisible();
    await expect(tag).toHaveValue('');
    await expect(chosenTag).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(chosenTag).toHaveCSS('background-image','none');
    await expect(chosenTag).toHaveCSS('box-shadow','none');
    expect(await chosenTag.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.color='var(--text-primary)';el.append(probe);
      const neutral=getComputedStyle(el).color===getComputedStyle(probe).color;
      probe.remove();return neutral;
    })).toBe(true);
    expect(await selectedStrip.evaluate(el=>(el as HTMLElement).offsetHeight)).toBe(stripHeight);
    await chosenTag.click();
    await expect(chosenTag).toHaveCount(0);
    await expect(page.getByText(/Hashtags \(0\/10\)/)).toBeVisible();
    await expect(title).toHaveValue('Fixture ceremonial jacket');
    await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
    await tag.fill('fixtureweave');
    await tag.press('Enter');
    await expect(chosenTag).toBeVisible();
    await expect(page.getByText(/Hashtags \(1\/10\)/)).toBeVisible();
    await expect(tag).toHaveValue('');

    const commercialTab=page.getByRole('button',{name:/2\. Commercial & Sizing/});
    const designTab=page.getByRole('button',{name:/1\. Design & DNA/});
    await commercialTab.click();
    const instructions=page.getByRole('textbox',{name:/buyer instructions/i});
    const baseCharge=page.getByRole('textbox',{name:/base charge/i});
    const material=page.getByRole('textbox',{name:/material cost per yard/i});
    const production=page.getByRole('textbox',{name:/production lead days/i});
    const min=page.getByRole('textbox',{name:/min delivery/i});
    const max=page.getByRole('textbox',{name:/max delivery/i});
    const submit=page.getByRole('button',{name:'Go live',exact:true});
    await expect(instructions).toBeVisible();
    await expect(page.getByText('Action Required',{exact:true})).toBeVisible();
    await expect(page.getByText('+ Custom-order setup',{exact:true})).toBeVisible();
    for(const label of ['+ Title','+ Category & Garment Type','+ Style Details','+ Hashtags']) {
      await expect(page.getByText(label,{exact:true})).toHaveCount(0);
    }
    await expect(page.getByText(/^\+ Media/)).toHaveCount(0);
    await expect(submit).toBeDisabled();

    await instructions.fill('Bring current measurements and confirm the fabric shade.');
    await baseCharge.fill('95000');
    await material.fill('10000');
    await production.fill('2');
    await min.fill('2');
    await max.fill('4');
    const measurements=page.getByRole('group',{name:'Measurement points'});
    for(const {label} of points) await measurements.getByRole('button',{name:label,exact:true}).click();
    await expect(measurements.getByText('4 in use')).toBeVisible();
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();

    // The inactive controls leave the accessibility tree, but the same draft owner survives.
    await designTab.click();
    await expect(instructions).toHaveCount(0);
    await expect(title).toHaveValue('Fixture ceremonial jacket');
    await commercialTab.click();
    await expect(instructions).toHaveValue('Bring current measurements and confirm the fabric shade.');
    await expect(baseCharge).toHaveValue('95,000');
    await expect(material).toHaveValue('10,000');
    await expect(production).toHaveValue('2');
    await expect(min).toHaveValue('2');
    await expect(max).toHaveValue('4');
    for(const {label} of points) await expect(measurements.getByRole('button',{name:label,exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(measurements.getByText('4 in use')).toBeVisible();
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();

    await material.clear();
    await expect(page.getByText('Action Required',{exact:true})).toBeVisible();
    await expect(submit).toBeDisabled();
    await material.fill('10000');
    await max.fill('1');
    await expect(page.getByText('Minimum delivery days cannot exceed maximum delivery days.').first()).toBeVisible();
    await expect(submit).toBeDisabled();
    await max.fill('4');
    await expect(page.getByText('Ready to Go Live',{exact:true})).toBeVisible();
    await expect(submit).toBeEnabled();
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`ready-${width}.png`),animations:'disabled'});
    await submit.click();
    const review=page.getByRole('dialog',{name:'Review before taking design live'});
    await expect(review).toBeVisible();
    await review.getByRole('button',{name:'Close'}).click();
    expect(unexpectedWrites).toEqual([]);
  });
}

const existingDesignId='44444444-4444-4444-8444-444444444444';
const existingTitle='Synthetic existing private draft';
const requiredViews=['FRONT','BACK','LEFT_SIDE','RIGHT_SIDE'];
const draftConfig={
  id:'fixture-config',brandId,sourceType:'DESIGN',sourceId:existingDesignId,title:existingTitle,
  buyerInstructionText:'Confirm synthetic measurements and fabric.',requiredMeasurementKeys:points.map(point=>point.key),
  requiredFreeformPointIds:[],baseProductionCharge:'95000',fabricCostPerYard:'10000',rushEnabled:false,rushFee:null,
  rushProductionLeadDays:null,productionLeadDays:2,deliveryMinDays:2,deliveryMaxDays:4,deliveryScope:'Nigeria',
  revisionPolicy:'One revision after delivery confirmation.',returnPolicy:'Custom orders are not returnable except where required by policy.',
  defectPolicy:'Defects and material faults are reviewed through support.',fabricSourcingMode:'BRAND_SOURCED',
  notes:null,isActive:true,currentVersion:1,fabricRuleBasis:{id:'fixture-basis',label:'Fixture basis',measurementKeys:points.map(point=>point.key)},
  rules:[{id:'fixture-rule',priority:1,conditionsJson:{},outputYards:'4',isFallback:true}],
};
async function installExistingDraft(page:Page,mode:'retry-save'|'publish'|'revision'|'published'){
  const unexpectedWrites:string[]=[];
  await installOwnerMocks(page,unexpectedWrites);
  let medias:Array<Record<string,unknown>>=mode==='revision'||mode==='published'?requiredViews.map((viewSlot,index)=>({id:'fixture-media-'+index,fileUploadId:'fixture-file-'+index,viewSlot,orderIndex:index,file:{id:'fixture-file-'+index,url:cover}})):[],coverMediaId:string|undefined=mode==='revision'||mode==='published'?'fixture-media-0':undefined,status=mode==='revision'||mode==='published'?'PUBLISHED':'DRAFT',draftVersion=3;
  let description='Existing synthetic commercial description';
  const pendingRevision={submissionId:'fixture-revision-submission',status:'IN_REVIEW',description:'Synthetic proposed description awaiting independent review'};
  const initializations:unknown[]=[],uploads:string[]=[],finalizations:Array<{body:any;key:string}>=[],metadataWrites:unknown[]=[],orderedActions:string[]=[];
  let releaseFirstFinalize!:()=>void;
  const firstFinalizeBarrier=new Promise<void>(resolve=>{releaseFirstFinalize=resolve;});
  const response=(route:import('@playwright/test').Route,data:unknown,statusCode=200)=>route.fulfill({
    status:statusCode,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,PUT,OPTIONS','access-control-allow-headers':route.request().headers()['access-control-request-headers']??'authorization,content-type,idempotency-key'},
    contentType:'application/json',body:JSON.stringify({statusCode,data,message:statusCode>=400?'Synthetic failure':'OK'}),
  });
  const detail=()=>({id:existingDesignId,title:existingTitle,description,minPrice:95000,maxPrice:140000,tags:['fixtureweave'],categoryId,subCategoryId:types[0].id,type:'EVERYBODY',visibility:mode==='revision'||mode==='published'?'PUBLIC':'PRIVATE',status,publicationStatus:status,draftVersion,coverMediaId,medias,filters:[{dimensionId:'dimension-style',valueId:'fixture-style'}],customMeasurementKeys:points.map(point=>point.key)});
  await page.route(new RegExp('/designs/'+existingDesignId+'(?:/|\\?|$)'),async route=>{
    const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
    if(method==='OPTIONS')return route.fallback();
    if(path.endsWith('/designs/'+existingDesignId)&&method==='GET')return response(route,detail());
    if(path.endsWith('/designs/'+existingDesignId)&&method==='PATCH'){
      metadataWrites.push(req.postDataJSON());orderedActions.push('metadata');
      if(mode==='published')description=req.postDataJSON().description;
      return response(route,mode==='revision'?{...detail(),pendingRevision}:detail());
    }
    if(path.endsWith('/custom-order-configuration')&&method==='GET')return response(route,mode!=='retry-save'?draftConfig:null,mode!=='retry-save'?200:404);
    if(path.endsWith('/media/initialize')&&method==='POST'){
      const body=req.postDataJSON();
      initializations.push(body);orderedActions.push('initialize');
      return response(route,{designId:existingDesignId,uploads:body.files.map((file:any,index:number)=>({fileId:'fixture-file-'+index,expectedKey:'fixture-key-'+index,uploadUrl:origin+'/fixture-media-upload/'+index,method:'PUT',viewSlot:file.viewSlot}))});
    }
    if(path.endsWith('/finalize')&&method==='POST'){
      const body=req.postDataJSON(),key=req.headers()['idempotency-key'];
      finalizations.push({body,key});orderedActions.push(body.shouldPublish?'publish':'draft-finalize');
      if(!body.shouldPublish){
        if(finalizations.length===1)await firstFinalizeBarrier;
        medias=body.completions.map((completion:any,index:number)=>({id:'fixture-media-'+index,fileUploadId:completion.fileId,viewSlot:completion.viewSlot,orderIndex:index,file:{id:completion.fileId,url:cover}}));
        // The actual server attaches media before the independent cover/version
        // update. Simulate that partial commit and a lost response.
        if(mode==='retry-save'&&finalizations.length===1)return response(route,null,503);
        coverMediaId=medias[body.coverIndex]?.id as string;draftVersion++;
        // The real finalize response can be metadata-only. GET is authoritative.
        return response(route,{id:existingDesignId,status:'DRAFT',medias:[]});
      }
      if(mode==='revision')return response(route,{...detail(),pendingRevision});
      if(mode==='published')return response(route,detail());
      status='IN_REVIEW';return response(route,{id:existingDesignId,status,publicationStatus:status});
    }
    return route.fallback();
  });
  await page.route('**/fixture-media-upload/*',route=>{
    if(route.request().method()!=='PUT')return route.fallback();
    uploads.push(new URL(route.request().url()).pathname);
    orderedActions.push('upload');
    return route.fulfill({status:200,body:''});
  });
  await page.route(/\/custom-fabric-rule-bases(?:\?|$)/,route=>{
    if(route.request().method()!=='GET')return route.fallback();
    return response(route,mode!=='retry-save'?[draftConfig.fabricRuleBasis]:[]);
  });
  await page.route(/\/custom-order-configurations\/fixture-config(?:\?|$)/,route=>{
    if(route.request().method()!=='PATCH'||mode==='retry-save')return route.fallback();
    return response(route,draftConfig);
  });
  await page.route(/\/legal\/versions(?:\?|$)/,route=>response(route,{documents:['CONTENT_POLICY','COMMUNITY_GUIDELINES','COPYRIGHT_POLICY'].map(key=>({key,version:'fixture'}))}));
  await page.route(/\/store\/content-policy\/acknowledge(?:\?|$)/,route=>response(route,{}));
  return {unexpectedWrites,initializations,uploads,finalizations,metadataWrites,orderedActions,releaseFirstFinalize,getDetail:detail};
}

async function addExistingDraftMedia(page:Page){
  await page.goto('/designs/'+existingDesignId+'/edit');
  await dismissConsent(page);
  await expect(page.getByPlaceholder("e.g., Summer Breeze '24")).toHaveValue(existingTitle,{timeout:30000});
  await expect(page.getByText('Visual Assets (0/6)')).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(['front','back','left','right'].map(name=>({name:`${name}.pre.png`,mimeType:'image/png',buffer:fixturePng})));
  await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
  const left=page.getByRole('img',{name:/^Left side$/i}).locator('xpath=ancestor::button[1]');
  await left.click();
  await page.getByRole('button',{name:'Cover',exact:true}).click();
}

test('existing private draft keeps previews on failure, retries original allocation and saves four exact visual slots',async({page})=>{
  await page.setViewportSize({width:390,height:840});
  const fixture=await installExistingDraft(page,'retry-save');
  await addExistingDraftMedia(page);
  const save=page.getByRole('button',{name:'Save Draft',exact:true});
  await save.click();
  await expect.poll(()=>fixture.finalizations.length).toBe(1);
  await expect(page).toHaveURL(new RegExp('/designs/'+existingDesignId+'/edit$'));
  await expect(page.getByRole('button',{name:'Saving…'})).toBeDisabled();
  expect(fixture.metadataWrites).toEqual([]);
  fixture.releaseFirstFinalize();
  await expect(save).toBeEnabled();
  await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
  await expect(page.getByText(/Failed to save draft/)).toBeVisible();
  expect(fixture.initializations).toHaveLength(1);
  expect(fixture.uploads).toHaveLength(4);
  expect(fixture.getDetail().medias).toHaveLength(4);
  expect(fixture.getDetail().coverMediaId).toBeUndefined();
  expect(fixture.getDetail().draftVersion).toBe(3);
  await save.click();
  await expect(page).toHaveURL(/\/profile\?tab=Content&visibility=Drafts/i,{timeout:30000});
  expect(fixture.initializations).toHaveLength(1);
  expect(fixture.uploads).toHaveLength(4);
  expect(fixture.finalizations).toHaveLength(2);
  expect(fixture.finalizations[0].key).toBeTruthy();
  expect(fixture.finalizations[1]).toEqual(fixture.finalizations[0]);
  expect(fixture.finalizations[0].body).toMatchObject({action:'draft',shouldPublish:false,coverIndex:2,draftVersion:3});
  expect(fixture.finalizations[0].body.completions.map((entry:any)=>entry.viewSlot)).toEqual(requiredViews);
  expect(fixture.getDetail().medias.map(entry=>entry.fileUploadId)).toEqual(['fixture-file-0','fixture-file-1','fixture-file-2','fixture-file-3']);
  expect(fixture.getDetail().coverMediaId).toBe('fixture-media-2');
  expect(fixture.getDetail().draftVersion).toBe(4);
  expect(fixture.getDetail().status).toBe('DRAFT');
  expect(fixture.metadataWrites).toHaveLength(1);
  expect(fixture.unexpectedWrites).toEqual([]);
  await page.goto('/designs/'+existingDesignId+'/edit');
  await expect(page.getByText('Visual Assets (4/6)')).toBeVisible({timeout:30000});
  const left=page.getByRole('img',{name:/^Left side$/i}).locator('xpath=ancestor::button[1]');
  await expect(left.getByText('★ Cover')).toBeVisible();
});

test('existing draft Go live waits for taxonomy hydration and durable media before the separate mock review submission',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});
  const fixture=await installExistingDraft(page,'publish');
  let releaseTaxonomy!:()=>void;
  const taxonomyBarrier=new Promise<void>(resolve=>{releaseTaxonomy=resolve;});
  let taxonomyRequested=false;
  await page.route(/\/categories(?:\?|$)/,async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    taxonomyRequested=true;
    await taxonomyBarrier;
    return route.fallback();
  });
  await addExistingDraftMedia(page);
  await expect.poll(()=>taxonomyRequested).toBe(true);
  await page.getByRole('button',{name:/2\. Commercial & Sizing/}).click();
  const goLive=page.getByRole('button',{name:'Go live',exact:true});
  await expect(goLive).toBeDisabled();
  await expect(page.getByText('Checking garment taxonomy…',{exact:true})).toBeVisible();
  releaseTaxonomy();
  await expect(goLive).toBeEnabled({timeout:30000});
  await goLive.click();
  const confirmation=page.getByRole('dialog',{name:'Review before taking design live'});
  await confirmation.getByRole('button',{name:'Go live',exact:true}).click();
  await expect.poll(()=>fixture.finalizations.length).toBe(1);
  expect(fixture.finalizations[0].body.shouldPublish).toBe(false);
  await expect(page).toHaveURL(new RegExp('/designs/'+existingDesignId+'/edit$'));
  expect(fixture.orderedActions).not.toContain('publish');
  fixture.releaseFirstFinalize();
  await expect.poll(()=>fixture.finalizations.length).toBe(2,{timeout:30000});
  expect(fixture.finalizations[1].body).toMatchObject({action:'publish',shouldPublish:true,completions:[]});
  expect(fixture.orderedActions.indexOf('draft-finalize')).toBeLessThan(fixture.orderedActions.indexOf('publish'));
  expect(fixture.initializations).toHaveLength(1);
  expect(fixture.uploads).toHaveLength(4);
  expect(fixture.getDetail().medias).toHaveLength(4);
  expect(fixture.unexpectedWrites).toEqual([]);
});


test('published pre-review edit reports a staged revision instead of false live success',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});
  const fixture=await installExistingDraft(page,'revision');
  await page.goto('/designs/'+existingDesignId+'/edit');
  await dismissConsent(page);
  await expect(page.getByPlaceholder("e.g., Summer Breeze '24")).toHaveValue(existingTitle,{timeout:30000});
  await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
  await page.getByPlaceholder('Inspired by the warm coastal breeze of Lagos...').fill('Synthetic proposed description awaiting independent review');
  await page.getByRole('button',{name:/2\. Commercial & Sizing/}).click();
  const update=page.getByRole('button',{name:'Update Design',exact:true});
  await expect(update).toBeEnabled({timeout:30000});
  await update.click();
  const confirmation=page.getByRole('dialog',{name:'Review before taking design live'});
  await confirmation.getByRole('button',{name:'Go live',exact:true}).click();
  await expect.poll(()=>fixture.finalizations.length).toBe(1);
  expect(fixture.finalizations[0].body).toMatchObject({action:'publish',shouldPublish:true,completions:[]});
  expect(fixture.metadataWrites).toHaveLength(1);
  expect(fixture.metadataWrites[0]).toMatchObject({description:'Synthetic proposed description awaiting independent review'});
  expect(fixture.initializations).toHaveLength(0);
  expect(fixture.uploads).toHaveLength(0);
  expect(fixture.getDetail().status).toBe('PUBLISHED');
  expect(fixture.unexpectedWrites).toEqual([]);
  // The unchanged public revision remains PUBLISHED; the new revision is
  // IN_REVIEW according to both mocked server mutation responses.
  await expect(page.getByText('Design submitted for review.',{exact:true})).toBeVisible();
  await expect(page.getByText('Design is live.',{exact:true})).toHaveCount(0);
});

test('published direct edit without pending revision retains live success',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});
  const fixture=await installExistingDraft(page,'published');
  await page.goto('/designs/'+existingDesignId+'/edit');
  await dismissConsent(page);
  await expect(page.getByPlaceholder("e.g., Summer Breeze '24")).toHaveValue(existingTitle,{timeout:30000});
  await expect(page.getByText('Visual Assets (4/6)')).toBeVisible();
  await page.getByPlaceholder('Inspired by the warm coastal breeze of Lagos...').fill('Synthetic proposed description awaiting independent review');
  await page.getByRole('button',{name:/2\. Commercial & Sizing/}).click();
  const update=page.getByRole('button',{name:'Update Design',exact:true});
  await expect(update).toBeEnabled({timeout:30000});
  await update.click();
  const confirmation=page.getByRole('dialog',{name:'Review before taking design live'});
  await confirmation.getByRole('button',{name:'Go live',exact:true}).click();
  await expect.poll(()=>fixture.finalizations.length).toBe(1);
  expect(fixture.finalizations[0].body).toMatchObject({action:'publish',shouldPublish:true,completions:[]});
  expect(fixture.metadataWrites).toHaveLength(1);
  expect(fixture.metadataWrites[0]).toMatchObject({description:'Synthetic proposed description awaiting independent review'});
  expect(fixture.initializations).toHaveLength(0);
  expect(fixture.uploads).toHaveLength(0);
  expect(fixture.getDetail().status).toBe('PUBLISHED');
  expect(fixture.getDetail().description).toBe('Synthetic proposed description awaiting independent review');
  expect(fixture.unexpectedWrites).toEqual([]);
  await expect(page.getByText('Design is live.',{exact:true})).toBeVisible();
  await expect(page.getByText('Design submitted for review.',{exact:true})).toHaveCount(0);
});
