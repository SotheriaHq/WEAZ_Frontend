import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4179';
const brandId='22222222-2222-4222-8222-222222222222';
const viewerId='11111111-1111-4111-8111-111111111111';
const threadId='33333333-3333-4333-8333-333333333333';
const covers = ['#59352f','#426766','#78395d'];
const titles = ['Adire Coat','Buba Set','Kaftan'];
const tags = ['adire','lace','linen'];
const shapes = [{width:560,height:800},{width:780,height:480},{width:560,height:560}];
const image = (index:number) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${shapes[index].width}" height="${shapes[index].height}" viewBox="0 0 560 800" preserveAspectRatio="none"><defs><linearGradient id="wall" x2="1" y2="1"><stop stop-color="#eee5d8"/><stop offset="1" stop-color="#b9a999"/></linearGradient><linearGradient id="fabric" x2="1" y2="0.7"><stop stop-color="#201f28"/><stop offset=".48" stop-color="${covers[index]}"/><stop offset=".66" stop-color="${covers[index]}"/><stop offset="1" stop-color="#322529"/></linearGradient><pattern id="motif" width="22" height="26" patternUnits="userSpaceOnUse"><path d="M2 13L11 3L20 13L11 23Z" fill="none" stroke="#eddaab" stroke-opacity=".36"/></pattern><path id="coat" d="M199 206 Q227 177 255 171 L280 195 L305 171 Q342 181 365 205 L442 357 L398 380 L356 308 L394 644 Q281 684 166 645 L205 311 L161 387 L118 358Z"/></defs><rect width="560" height="800" fill="url(#wall)"/><path d="M0 682H560V800H0Z" fill="#ad9b89"/><ellipse cx="280" cy="704" rx="160" ry="23" fill="#46382d" opacity=".23"/><ellipse cx="280" cy="134" rx="25" ry="45" fill="#a89076"/><path d="M269 160H291L306 199H253Z" fill="#bba38b"/><use href="#coat" fill="url(#fabric)"/><use href="#coat" fill="url(#motif)"/><path d="M255 174L282 225L307 174M282 224V653M216 325L198 583M344 321L359 583" stroke="#e7c88a" opacity=".8" stroke-width="3" fill="none"/><path d="M161 384L180 352M398 380L378 350M176 630Q275 665 382 630" stroke="#f0dec2" opacity=".6" stroke-width="6" fill="none"/><text x="280" y="720" text-anchor="middle" font-size="32" fill="#ffffff">${titles[index]}</text></svg>`
);
const raw = titles.map((title,index) => ({
  id:'media-'+(index+1), collectionId:'col-'+(index+1), designId:'col-'+(index+1), legacyCollectionId:'col-'+(index+1),
  entityType:'DESIGN', coverMediaId:'media-'+(index+1), mediaType:'POST_IMAGE',
  mediaUrl:image(index), ...shapes[index],createdAt:`2026-11-0${index+1}T12:00:00Z`,
  collection:{id:'col-'+(index+1),title,description:index===1?'A longer detailed description of the handwoven textile and tailoring, shown without shifting the stage.':'Editorial fixture.',tags:[tags[index]],minPrice:75000+index*10000,owner:{id:brandId,brandName:'Fixture Atelier',username:'fixtureatelier'}},
  commentsCount:index,threadsCount:0,
}));

type CategoryProbe = { profileRequests: number; profileResolved: number; patchReads: number; invalidPatchReads: number; actorId?: string; actorToken?: string; lastResolvedActor?: string; lastResolvedToken?: string; omitPersistedProfile?: boolean; profileGate?: Promise<void> };
const categoryProbe = (): CategoryProbe => ({ profileRequests: 0, profileResolved: 0, patchReads: 0, invalidPatchReads: 0 });

async function installMocks(page:Page, longDescription = false, commentScenario = false, auth?:{type:"REGULAR"|"BRAND"; existing:boolean; sendScenario?:"retry"|"success"}, mobileRail = false, theme: 'light'|'dark' = 'light', guideState?: { seen: boolean; requests: number; unavailable?: boolean }, hydration?: { detailGate: Promise<void>; mediaGate: Promise<void>; detailRequested: number; mediaRequested: number }, categoryCheck?: CategoryProbe) {
  const themedImage = (index:number) => theme==='dark' ? 'data:image/svg+xml;utf8,'+encodeURIComponent(decodeURIComponent(image(index).split(',')[1]).replaceAll('#eee5d8','#10131b').replaceAll('#b9a999','#202736')) : image(index);
  let oldRequested = false;
  let releaseOld = () => {};
  const oldGate = new Promise<void>(resolve => { releaseOld = resolve; });
  let currentRequests = 0;
  const conversationReads:string[]=[];
  const attemptedSends:string[]=[];
  const messageWrites:Array<{ path:string; payload:Record<string,unknown>; idempotencyKey:string|null }>=[];
  const profile=auth?{id:viewerId,type:auth.type,role:'USER',firstName:'Synthetic',lastName:'Viewer',email:'viewer@example.test',username:'fixture-viewer',isEmailVerified:true,gender:'MAN',themePreference:theme}:null;
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:viewerId,sid:'44444444-4444-4444-8444-444444444444',authVersion:0,role:'User'})).toString('base64url')+'.sig';
  if(profile) await page.addInitScript(({profile,token,omitProfile})=>{localStorage.setItem('ARU_ACCESS_TOKEN',token);if(!omitProfile)localStorage.setItem('ARU_USER',JSON.stringify(profile));},{profile,token,omitProfile:Boolean(categoryCheck?.omitPersistedProfile)});

  await page.addInitScript((theme) => {
    const consent = JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,updatedAt:'2026-11-25T00:00:00Z'});
    localStorage.setItem('aru.consent.v1',consent);
    localStorage.setItem('wiez.consent',consent);
    localStorage.setItem('theme',theme);
    localStorage.setItem('wiez.theme',theme);
  }, theme);
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (hydration && url.origin === origin && path.startsWith('/__runway_fixture_media/')) {
      hydration.mediaRequested++;
      await hydration.mediaGate;
      const index = Number(path.split('/').pop()?.replace('.svg',''));
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(image(index).split(',')[1])});
    }
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(req.resourceType()))) return route.continue();
    const headers = {'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers'] ?? 'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS') return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/profile')||path.endsWith('/auth/me')||path.endsWith('/users/me')||path.endsWith('/users/me/profile')) {
      let resolvedProfile=profile;
      let resolvedToken=token;
      if(categoryCheck&&profile){
        if(path.endsWith('/auth/profile')){
          categoryCheck.profileRequests++;
          if(categoryCheck.profileGate)await categoryCheck.profileGate;
          categoryCheck.profileResolved++;
        }
        if(categoryCheck.actorId)resolvedProfile={...profile,id:categoryCheck.actorId};
        if(categoryCheck.actorToken)resolvedToken=categoryCheck.actorToken;
        if(path.endsWith('/auth/profile')){categoryCheck.lastResolvedActor=resolvedProfile?.id;categoryCheck.lastResolvedToken=resolvedToken;}
      }
      return resolvedProfile?ok({accessToken:resolvedToken,user:resolvedProfile,...resolvedProfile}):route.fulfill({status:401,headers,contentType:'application/json',body:JSON.stringify({message:'Unauthorized'})});
    }
    // Current Backend PatchingService.checkPatchBatch only reads exact
    // requester/target connections. Validate the synthetic actor/IDs rather
    // than treating arbitrary POST calls as harmless.
    if(categoryCheck&&path==='/brands/patches/check/batch'&&req.method()==='POST'){
      let targets:unknown;
      try{targets=req.postDataJSON()?.targetIds;}catch{/* invalid fixture request */}
      if(profile?.type!=='REGULAR'||req.headers()['authorization']!==`Bearer ${categoryCheck.lastResolvedToken??token}`||
          !Array.isArray(targets)||targets.length!==1||targets[0]!==brandId){
        categoryCheck.invalidPatchReads++;
        return route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({message:'Unexpected synthetic patch read'})});
      }
      categoryCheck.patchReads++;
      return ok({items:[{targetId:brandId,isPatched:false}]});
    }
    if(path.endsWith('/users/me/runway-guide/mark') && req.method()==='POST') {
      if (!profile || !guideState) return ok({});
      guideState.requests += 1;
      if (guideState.unavailable) return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic guide unavailable'})});
      const claimed = !guideState.seen;
      guideState.seen = true;
      return ok({seen:true,claimed});
    }
    if(path.endsWith('/custom-order-configuration')) return auth?ok({id:'fixture-configuration'}):ok({});
    if(path.endsWith('/messaging/conversations/resolve')) {
      conversationReads.push(url.searchParams.get('brandId')??'');
      if(auth?.existing)return ok({brandId,threadId,contextType:'INQUIRY',targetUrl:`/messages?threadId=${threadId}`});
      return route.fulfill({status:404,headers,contentType:'application/json',body:JSON.stringify({message:'No conversation'})});
    }
    if(path.endsWith(`/messaging/threads/${threadId}/resolve`))return ok({brandId,threadId,contextType:'INQUIRY',targetUrl:`/messages?threadId=${threadId}`});
    if(path.includes('/messaging/')&&req.method()==='POST'&&(/\/messages$|\/conversations\/start$/.test(path))){
      attemptedSends.push(path);
      if(auth?.sendScenario && path.endsWith(`/messaging/brands/${brandId}/messages`)) {
        messageWrites.push({path,payload:req.postDataJSON(),idempotencyKey:req.headers()['idempotency-key']??null});
        if(auth.sendScenario==='retry' && messageWrites.length===1)
          return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic uncertain send'})});
        return ok({threadId});
      }
    }
    if(path.endsWith('/messaging/inbox'))return ok({items:[],hasNextPage:false});
    if(path.endsWith('/store/status'))return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});

    if(path.endsWith('/feed/categories')) return ok({categories:[{key:'explore',label:'Explore'},{key:'discover',label:'Discover'},{key:'adire',label:'Adire'}],defaults:{guest:'explore',authenticatedReturningUser:'discover'}});
    if(path.endsWith('/collections/runway-discovery')){
      const anchor=url.searchParams.get('anchorDesignId'), query=url.searchParams.get('query')?.toLowerCase(), tag=url.searchParams.get('tag');
      const items=raw.filter(item => item.designId!==anchor && (!query || item.collection.title.toLowerCase().includes(query)) && (!tag || item.collection.tags.includes(tag)));
      if(url.searchParams.get('sort')==='newest')items.reverse();
      return ok({items,hasNextPage:false,nextCursor:null,metadata:{ranking:'runway-discovery-v1',sort:url.searchParams.get('sort'),anchorDesignId:anchor}});
    }
    if(path.endsWith('/collections/market')){
      const anchor=url.searchParams.get('anchorDesignId');
      const pinned=url.searchParams.get('feedMode')==='searchPinned';
      const tag=url.searchParams.get('tag');
      const items=pinned&&anchor ? raw.filter(item=>item.collectionId===anchor) : tag==='adire' ? raw.slice(0,1) : raw;
      const delayed = hydration ? items.map(item => ({...item,mediaUrl:origin+'/__runway_fixture_media/'+raw.indexOf(item)+'.svg'})) : theme==='dark' ? items.map(item => ({...item,mediaUrl:themedImage(raw.indexOf(item))})) : items;
      const visible=longDescription ? delayed.map(item => item.designId === 'col-1' ? {...item,collection:{...item.collection,description:'A detailed construction note. '.repeat(70)+'The final full sentence.'}} : item) : delayed;
      return ok({items:mobileRail ? visible.map(item=>({...item,customAvailable:true,acceptsOrders:true,threadsCount:3,commentsCount:5})) : visible,hasNextPage:false,hasMore:false,nextCursor:null,anchorIncluded:Boolean(anchor&&items.length),exhaustedReason:'NONE'});
    }
    const detail=path.match(/\/(?:designs|collections)\/(col-\d+)$/);
    if(detail){
      const index=raw.findIndex(item=>item.collectionId===detail[1]);
      if (index >= 0) {
        if (hydration) { hydration.detailRequested++; await hydration.detailGate; }
        const mediaUrl = (i:number) => hydration ? origin+'/__runway_fixture_media/'+i+'.svg' : themedImage(i);
        return ok({id:detail[1],domain:'DESIGN',title:titles[index],medias:[{id:raw[index].id,mediaType:'POST_IMAGE',file:{url:mediaUrl(index)}},...(index===0?[{id:'media-1-angle',mediaType:'POST_IMAGE',file:{url:mediaUrl(1)}}]:[])]});
      }
    }
    if(path.endsWith('/comments-unified')){
      if(commentScenario && path.includes('/col-1/')){
        oldRequested = true;
        await oldGate;
        return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic outgoing error'})}).catch(()=>{});
      }
      if(commentScenario && path.includes('/col-2/')){
        currentRequests++;
        if(currentRequests <= 2) return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic current error'})});
        return ok({items:[{id:'fresh-comment',targetType:'COLLECTION',targetId:'col-2',userId:'fixture-author',depth:0,contentSanitized:'Current look recovered comment',createdAt:'2026-01-01T00:00:00Z',user:{id:'fixture-author',username:'fixture'},updatedAt:'2026-01-01T00:00:00Z',threadCount:0,replyCount:0}],hasNextPage:false,endCursor:null});
      }
      const cursor=url.searchParams.get('cursor');
      const comments=(start:number,count:number)=>Array.from({length:count},(_,i)=>({
        id:`comment-${start+i}`, targetType:'COLLECTION', targetId:'col-1', userId:'fixture-author', depth:0,
        contentSanitized:`Fixture comment ${start+i}`,
        createdAt:new Date(Date.UTC(2026,0,1,0,59-start-i)).toISOString(),
        user:{id:'fixture-author',username:'fixture'},updatedAt:'2026-01-01T00:00:00Z',threadCount:0,replyCount:0
      }));
      const start=Number(cursor ?? 0), count=Math.min(20,104-start);
      const next=start+count;
      return ok({items:comments(start,count),hasNextPage:next<104,endCursor:next<104?String(next):null});
    }
    if(path.includes('/comments'))return ok({items:[],data:[],hasMore:false,hasNextPage:false,nextCursor:null,total:0});
    if(req.resourceType()==='image'||req.resourceType()==='font'||req.resourceType()==='media')return route.abort();
    return ok({});
  });
  return {oldRequested:()=>oldRequested,releaseOld,conversationReads,attemptedSends,messageWrites};
}

async function dismissFixtureConsent(page:Page) {
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible()) await reject.click();
  await expect(reject).not.toBeVisible();
}

for (const viewport of [{width:1024,height:768},{width:1280,height:800},{width:1440,height:900},{width:1918,height:874}]) {
  test(`fixed desktop stage is stable at ${viewport.width}×${viewport.height}`,async({page},info)=>{
    await page.setViewportSize(viewport);
    await installMocks(page);
    await page.goto('/runway');
    const meta=page.getByRole('complementary',{name:'Design information'});
    const rail=page.getByRole('complementary',{name:'Discover more designs'});
    const stage=page.getByRole('region',{name:'Scroll through designs'});
    await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
    await dismissFixtureConsent(page);
    await expect(stage).toBeVisible();
    const guide=page.getByRole('region',{name:'Runway guide'});
    if(await guide.isVisible()) await guide.getByRole('button',{name:'Skip tour'}).click();
    await expect(page.getByRole('region',{name:'How to browse Runway'})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Got it'})).toHaveCount(0);
    const before=await meta.boundingBox();
    const stageBefore=await stage.boundingBox();
    expect(before).not.toBeNull();
    expect(stageBefore).not.toBeNull();
    if(viewport.width >= 1600){
      expect(before!.width).toBeGreaterThanOrEqual(360);
      const railBounds=await rail.boundingBox();
      expect(railBounds!.width).toBeGreaterThanOrEqual(325);
      expect(railBounds!.width).toBeLessThanOrEqual(401);
      const columns=await rail.locator('.desktop-runway-rail-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
      expect(columns).toBe(2);
    }

    if(viewport.width >= 1280){
      const columns=await rail.locator('.desktop-runway-rail-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
      expect(columns).toBe(2);
    }
    const bag = meta.getByRole('button',{name:'Bag It'});
    const actions = meta.locator('.desktop-runway-action-grid');
    const secondary = actions.locator(':scope > button');
    const [bagBounds,actionBounds]=await Promise.all([bag.boundingBox(),actions.boundingBox()]);
    expect(bagBounds!.width/actionBounds!.width).toBeGreaterThan(.55);
    expect(bagBounds!.width/actionBounds!.width).toBeLessThan(.65);
    // Clip moved onto the media with threads, as on mobile.
    expect(await secondary.count()).toBe(3);
    const mediaRail=stage.locator('.desktop-runway-media-rail');
    await expect(mediaRail).toBeVisible();
    await expect(mediaRail.getByRole('button',{name:/^Clip/})).toBeVisible();
    await expect(page.locator('.desktop-runway-progress')).toHaveCount(0);
    const actionRows=await secondary.evaluateAll(els=>els.map(el=>Math.round(el.getBoundingClientRect().y)));
    expect(new Set(actionRows).size).toBe(1);
    const message=meta.getByRole('button',{name:'Message Brand',exact:true});
    const messageBounds=await message.boundingBox();
    expect(messageBounds!.y).toBeCloseTo(bagBounds!.y,0);
    expect(messageBounds!.width/actionBounds!.width).toBeGreaterThan(.35);
    expect(messageBounds!.width/actionBounds!.width).toBeLessThan(.45);
    const label=message.getByText('Message Brand',{exact:true});
    expect(await label.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,ellipsis:getComputedStyle(el).textOverflow}))).toEqual({overflow:0,ellipsis:'clip'});
    const bagLabel=bag.getByText('Bag It',{exact:true});
    expect(await bagLabel.evaluate(el=>el.getBoundingClientRect().width)).toBeLessThan(bagBounds!.width*.7);
    expect(await bag.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    expect(before!.x + before!.width).toBeLessThan((stageBefore?.x ?? 0) + 2);
    const post=await meta.getByRole('button',{name:'Post comment'}).boundingBox();
    expect(post).not.toBeNull();
    expect(post!.x + post!.width).toBeLessThanOrEqual(before!.x + before!.width - 2);
    const reportSize=await meta.getByRole('button',{name:'Report'}).evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
    expect(reportSize).toBeLessThanOrEqual(11);
    const emoji=meta.getByRole('button',{name:'Insert emoji'});
    await emoji.click();
    const picker=meta.locator('.EmojiPickerReact');
    await expect(picker).toBeVisible();
    const pickerBounds=await picker.boundingBox();
    expect(pickerBounds).not.toBeNull();
    expect(pickerBounds!.x).toBeGreaterThanOrEqual(before!.x);
    expect(pickerBounds!.x+pickerBounds!.width).toBeLessThanOrEqual(before!.x+before!.width);
    await emoji.click();
    await expect(picker).toHaveCount(0);
    const docHeight=await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight);
    expect(docHeight).toBeLessThanOrEqual(3);
    expect((await stage.evaluate(el=>el.scrollHeight-el.clientHeight))).toBeLessThanOrEqual(1);
    await expect(stage.locator('[data-active-design]')).toHaveCount(1);
    const priorRail=await rail.locator('.desktop-runway-rail-card').allTextContents();
    let nextRailRequests=0;
    page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/collections/runway-discovery'))nextRailRequests++;});
    await expect(page.getByText('Scroll to explore',{exact:false})).toBeVisible();
    await stage.focus();
    await stage.press('ArrowDown');
    await expect(page.getByText('Scroll to explore',{exact:false})).toHaveCount(0);
    await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
    const description=meta.locator('p:visible').filter({hasText:/A longer detailed description/});
    await expect(description).toHaveCSS('overflow','visible');
    const discoveryImage=rail.locator('img').first();
    await expect(discoveryImage).toHaveCSS('object-fit','contain');
    await expect(discoveryImage).toHaveCSS('border-top-left-radius','11px');
    await expect(rail.locator('.desktop-runway-rail-card').first()).toHaveCSS('border-top-left-radius','12px');
    await expect(stage.locator('.desktop-runway-slide')).toHaveCSS('border-top-left-radius','14px');
    const ratio=await discoveryImage.evaluate((image:HTMLImageElement)=>{const rect=image.getBoundingClientRect();return Math.abs(rect.width/rect.height-image.naturalWidth/image.naturalHeight);});
    expect(ratio).toBeLessThan(.03);
    expect(await rail.locator('.desktop-runway-rail-card').allTextContents()).toEqual(priorRail);
    expect(nextRailRequests).toBe(0);
    const after=await meta.boundingBox();
    const stageAfter=await stage.boundingBox();
    for(const key of ['x','y','width','height'] as const){
      expect(Math.abs(after![key]-before![key])).toBeLessThanOrEqual(2);
      expect(Math.abs(stageAfter![key]-stageBefore![key])).toBeLessThanOrEqual(2);
    }
    await expect(rail.getByRole('searchbox')).toHaveCount(0);
    await rail.getByRole('button',{name:'Search designs'}).click();
    await rail.getByRole('searchbox').fill('Kaftan');
    await rail.getByRole('button',{name:'Apply filters'}).click();
    await expect(rail.getByRole('button',{name:'Adire Coat'})).toHaveCount(0);
    await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
    await rail.getByRole('button',{name:'Kaftan'}).click();
    await expect(meta.getByRole('heading',{name:'Kaftan'})).toBeVisible();
    await rail.getByRole('searchbox').clear();
    await rail.getByRole('button',{name:'Apply filters'}).click();
    await rail.getByRole('button',{name:'Filter by tag'}).click();
    await rail.getByRole('textbox',{name:'Filter discovery by tag'}).fill('adire');
    await rail.getByRole('button',{name:'Apply filters'}).click();
    // A new search re-anchors on Kaftan, the design now on stage, so the
    // opening design Adire Coat is a fair result for its own tag.
    await expect(rail.getByRole('button',{name:'Adire Coat'})).toHaveCount(1);
    await expect(rail.getByRole('button',{name:'Buba Set'})).toHaveCount(0);
    await rail.getByRole('textbox',{name:'Filter discovery by tag'}).clear();
    await rail.getByRole('button',{name:'Apply filters'}).click();
    await rail.getByRole('button',{name:'Sort designs'}).click();
    await rail.getByRole('combobox',{name:'Sort discovery'}).selectOption('newest');
    await page.screenshot({path:info.outputPath(`stage-${viewport.width}.png`),animations:'disabled'});
    await expect(page.getByRole('button',{name:'Hide details'})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Hide discovery'})).toHaveCount(0);
    await expect(meta.getByRole('button',{name:'Details',exact:true})).toHaveCount(0);
    await expect(meta.locator('.desktop-runway-details')).toHaveCSS('overflow','visible');
    await expect(page.locator('nav').getByRole('button',{name:'Gallery view'})).toBeVisible();
    await page.getByRole('button',{name:'Gallery view'}).click();
    await expect(meta).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Stage view'})).toBeVisible();
    await page.screenshot({path:info.outputPath(`gallery-${viewport.width}.png`),animations:'disabled'});
    await page.goBack();
    await expect(meta.getByRole('heading',{name:'Kaftan'})).toBeVisible();
  });
}
test('exact public focus opens a recommendation and Back restores the original design',async({page},info)=>{
  await page.setViewportSize({width:1280,height:800});
  await installMocks(page);
  await page.goto('/runway?feedMode=designFocus&anchorDesignId=col-1&anchorMediaId=media-1');
  const meta=page.getByRole('complementary',{name:'Design information'});
  const rail=page.getByRole('complementary',{name:'Discover more designs'});
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  await dismissFixtureConsent(page);
  // The guide opens on first visit; its card now sits by the on-media
  // controls, beside the Discover rail, so close it before using the rail.
  const guide=page.getByRole('region',{name:'Runway guide'});
  if(await guide.isVisible()) await guide.getByRole('button',{name:'Skip tour'}).click();
  await rail.getByRole('button',{name:'Buba Set'}).click();
  await expect(page).toHaveURL(/anchorDesignId=col-2/);
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await page.screenshot({path:info.outputPath('focused-recommendation.png'),animations:'disabled'});
  await page.goBack();
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
});

test('contains portrait, landscape and square, and keeps paging inside the comment rail', async ({page},info) => {
  await page.setViewportSize({width:1024,height:768});
  await installMocks(page);
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const meta=page.getByRole('complementary',{name:'Design information'});
  const composer=meta.getByRole('button',{name:'Post comment'});
  const bounds=await composer.boundingBox();
  await expect(meta.getByText('Fixture comment 0',{exact:true})).toBeVisible();
  await meta.getByRole('button',{name:'Load more comments'}).click();
  await expect(meta.getByText('Fixture comment 23',{exact:true})).toHaveCount(1);
  for(const index of [59,79,99]){
    await meta.getByRole('button',{name:'Load more comments'}).click();
    await expect(meta.getByText(`Fixture comment ${index}`,{exact:true})).toHaveCount(1);
  }
  await meta.getByRole('button',{name:'Load more comments'}).click();
  await expect(meta.getByRole('button',{name:'Older comments'})).toBeEnabled();
  expect(await meta.getByText(/^Fixture comment \d+$/).count()).toBeLessThanOrEqual(100);
  await meta.getByRole('button',{name:'Older comments'}).click();
  await expect(meta.getByText('Fixture comment 103',{exact:true})).toBeVisible();
  await meta.getByRole('button',{name:'Newer comments'}).click();
  await expect(meta.getByText('Fixture comment 0',{exact:true})).toHaveCount(1);
  expect((await composer.boundingBox())?.y).toBeCloseTo(bounds!.y,0);
  expect(await stage.evaluate(el=>el.scrollTop)).toBe(0);
  for(const [i,title] of titles.entries()){
    await expect(meta.getByRole('heading',{name:title})).toBeVisible();
    const image=stage.locator('[data-runway-content] img').first();
    await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(shapes[i].width);
    const style=await image.evaluate(el=>({
      fit:getComputedStyle(el).objectFit,
      natural:(el as HTMLImageElement).naturalWidth/(el as HTMLImageElement).naturalHeight,
      actual:el.getBoundingClientRect().width/el.getBoundingClientRect().height
    }));
    expect(style.natural).toBeCloseTo(shapes[i].width/shapes[i].height,4);
    expect(style.fit).toBe('contain');
    expect(style.actual).toBeCloseTo(style.natural,1);
    await expect(image).toHaveCSS('border-top-left-radius','11px');
    await page.screenshot({path:info.outputPath(`media-shape-${i+1}.png`),animations:'disabled'});
    if(i<titles.length-1){await stage.focus();await stage.press('ArrowDown');}
  }
});

test('the rare long description opens in a layer without displacing comments or actions',async({page})=>{
  await page.setViewportSize({width:1024,height:768});
  await installMocks(page,true);
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const meta=page.getByRole('complementary',{name:'Design information'});
  await expect(meta.getByRole('button',{name:'Read full description'})).toBeVisible();
  await expect(meta.getByRole('button',{name:'Store',exact:true})).toBeVisible();
  await expect(meta.getByRole('button',{name:'Post comment'})).toBeVisible();
  await meta.getByRole('button',{name:'Read full description'}).click();
  const dialog=page.getByRole('dialog',{name:'Adire Coat'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/The final full sentence/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(meta.getByRole('button',{name:'Read full description'})).toBeFocused();
});

test('1918 × 874 viewport has one design during wheel momentum, keyboard and swipes; horizontal keys retain the current design', async ({page}, info) => {
  await page.setViewportSize({width:1918,height:874});
  await page.emulateMedia({reducedMotion:'reduce'});
  await installMocks(page);
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const meta=page.getByRole('complementary',{name:'Design information'});
  const rail=page.getByRole('complementary',{name:'Discover more designs'});
  const assertActive=async (i:number)=>{
    await expect(meta.getByRole('heading',{name:titles[i]})).toBeVisible();
    await expect(stage.locator('[data-active-design]')).toHaveCount(1);
    await expect(stage.locator('[data-active-design]')).toHaveAttribute('data-active-design','col-'+(i+1));
    await expect(stage.locator('[data-runway-content] img').first()).toHaveCSS('object-fit','contain');
    expect(await stage.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  };
  await assertActive(0);
  const primary=await stage.boundingBox();
  const metadata=await meta.boundingBox();
  const railBefore=await rail.locator('.desktop-runway-rail-card').allTextContents();
  const viewportColor=await stage.evaluate(el=>getComputedStyle(el.closest('.desktop-runway-stage')!).backgroundColor);
  const navColor=await page.locator('nav').first().evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(viewportColor).toBe(navColor);
  await stage.evaluate(el=>{
    const host=el as HTMLElement & {__maxStages?:number;__activeObserver?:MutationObserver};
    host.__maxStages=1;
    host.__activeObserver=new MutationObserver(()=>{host.__maxStages=Math.max(host.__maxStages!,host.querySelectorAll('[data-active-design]').length);});
    host.__activeObserver.observe(host,{childList:true,subtree:true});
  });
  await stage.hover();
  await page.mouse.wheel(0,125);
  await page.mouse.wheel(0,90);
  await page.mouse.wheel(0,90);
  await assertActive(1);
  await stage.focus();
  await stage.press('ArrowDown');
  await assertActive(2);
  await stage.evaluate(el=>{
    const start=new Touch({identifier:1,target:el,clientX:110,clientY:150});
    const end=new Touch({identifier:1,target:el,clientX:115,clientY:285});
    el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[start]}));
    el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[end]}));
  });
  await assertActive(1);
  await stage.focus();
  await stage.press('Home');
  await assertActive(0);
  const photo=stage.locator('[data-runway-content]');
  await expect(photo.getByRole('button',{name:'Next image'})).toBeVisible();
  const gallery = photo.getByLabel('Design gallery');
  await expect(gallery.getByRole('button',{name:'View image 1'})).toHaveAttribute('aria-current','true');
  await expect(gallery.getByRole('button',{name:'View image 2'}).locator('img')).toBeVisible();
  await stage.focus();
  await stage.press('ArrowRight');
  await expect.poll(()=>photo.locator('img').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(shapes[1].width);
  await assertActive(0);
  await expect(gallery.getByRole('button',{name:'View image 2'})).toHaveAttribute('aria-current','true');
  await photo.press('ArrowLeft');
  expect(await photo.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('none');
  await expect.poll(()=>photo.locator('img').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(shapes[0].width);
  expect(await stage.evaluate(el=>(el as HTMLElement & {__maxStages?:number}).__maxStages)).toBe(1);
  expect(await stage.locator('.desktop-runway-slide').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  expect(await rail.locator('.desktop-runway-rail-card').allTextContents()).toEqual(railBefore);
  expect(await stage.boundingBox()).toEqual(primary);
  expect(await meta.boundingBox()).toEqual(metadata);
  await page.screenshot({path:info.outputPath('one-content-1918x874.png')});
});

test('real Runway current comments recover and an outgoing failure cannot replace the current look', async ({page}, info) => {
  await page.setViewportSize({width:1440,height:900});
  const control = await installMocks(page,false,true);
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const meta=page.getByRole('complementary',{name:'Design information'});
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  await expect.poll(control.oldRequested).toBeTruthy();
  await stage.focus();
  await stage.press('ArrowDown');
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await expect(meta.getByText('Could not load comments.')).toBeVisible({timeout:15000});
  await expect(meta.getByText('No comments yet')).toHaveCount(0);
  await meta.getByRole('button',{name:'Retry comments'}).click();
  await expect(meta.getByText('Current look recovered comment')).toBeVisible({timeout:15000});
  control.releaseOld();
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await expect(meta.getByText('Current look recovered comment')).toBeVisible();
  await expect(meta.getByText('Could not load comments.')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('comment-retry-current-look.png'),animations:'disabled'});
});


for (const theme of ['light','dark'] as const) test(`homepage desktop Gallery and skippable guide are available without removing stage interaction (${theme})`, async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  await installMocks(page,false,false,theme==='dark'?{type:'REGULAR',existing:true}:undefined,false,theme,theme==='dark'?{seen:false,requests:0}:undefined);
  await page.goto('/');
  await dismissFixtureConsent(page);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const guide=page.getByRole('region',{name:'Runway guide'});
  await expect(guide).toBeVisible();
  await expect(page.getByRole('button',{name:'Runway help'})).toHaveCount(0);
  await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
  await expect(page.locator('.desktop-runway-stage-controls')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  const controls = page.locator('.desktop-runway-media-rail');
  await expect(controls).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  const railLabels=controls.locator('.thread-runway-count,.desktop-runway-media-rail-label');
  await expect(railLabels).toHaveCount(2);
  for(const label of await railLabels.all()) {
    await expect(label).toBeVisible();
    const style=await label.evaluate(el=>{const c=getComputedStyle(el);return {color:c.color,background:c.backgroundColor,shadow:c.textShadow};});
    expect(style.color).toBe('rgb(255, 255, 255)');
    expect(style.background).toBe('rgba(0, 0, 0, 0)');
    expect(style.shadow).not.toBe('none');
  }
  const stageWithGuide=await stage.boundingBox();
  expect(stageWithGuide).not.toBeNull();
  await expect(guide).toHaveCSS('position','fixed');
  await guide.getByRole('button',{name:'Next'}).click();
  expect(await stage.boundingBox()).toEqual(stageWithGuide);
  await guide.getByRole('button',{name:'Back'}).click();
  expect(await stage.boundingBox()).toEqual(stageWithGuide);
  await stage.focus();
  const samples = await stage.evaluate(async element => {
    const before = element.getBoundingClientRect();
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const snapshots: { stageY: number; stageH: number; slideY: number; slideH: number; transform: string; scroll: number }[] = [];
    for (let i = 0; i < 25; i++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const slide = element.querySelector<HTMLElement>('.desktop-runway-slide');
      if (!slide) continue;
      const next = element.getBoundingClientRect();
      const rect = slide.getBoundingClientRect();
      snapshots.push({ stageY: next.y-before.y, stageH: next.height-before.height, slideY: rect.y-next.y, slideH: rect.height-next.height, transform: getComputedStyle(slide).transform, scroll: window.scrollY });
    }
    return snapshots;
  });
  expect(samples.length).toBeGreaterThan(0);
  for(const frame of samples) {
    expect(Math.abs(frame.stageY)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.stageH)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.slideY)).toBeLessThanOrEqual(2);
    expect(Math.abs(frame.slideH)).toBeLessThanOrEqual(2);
    expect(frame.transform).toBe('none');
    expect(frame.scroll).toBe(0);
  }
  await expect(page.getByRole('complementary',{name:'Design information'}).getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await guide.getByRole('button',{name:'Skip tour'}).click();
  await expect(guide).toHaveCount(0);
  expect(await stage.boundingBox()).toEqual(stageWithGuide);
  const meta=page.getByRole('complementary',{name:'Design information'});
  await expect(meta.locator('.runway-brand-name')).toHaveCSS('font-weight','750');
  const composer=meta.locator('.desktop-runway-comment-composer');
  await expect(composer).toHaveCSS('border-bottom-width','0px');
  const input=meta.getByRole('textbox',{name:'Add a comment'});
  const unfocused=await input.evaluate(element=>getComputedStyle(element).backgroundColor);
  await input.focus();
  await expect(input).toHaveCSS('border-bottom-width','0px');
  await expect(input).toHaveCSS('box-shadow','none');
  await expect(composer).toHaveCSS('outline-style','none');
  expect(await input.evaluate(element=>getComputedStyle(element).backgroundColor)).not.toEqual(unfocused);
  // Text inputs can be :focus-visible on pointer focus too. No ring and no
  // inset underline either way, and never submit a comment here.
  await stage.focus();
  await input.click();
  await expect(input).toHaveCSS('box-shadow','none');
  await expect(input).toHaveCSS('border-bottom-width','0px');
  await expect(composer).toHaveCSS('outline-style','none');
  await page.reload();
  await expect(page.getByRole('region',{name:'Scroll through designs'})).toBeVisible();
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Runway help'})).toHaveCount(0);
  await page.locator('nav').getByRole('button',{name:'Gallery view'}).click();
  await expect(page).toHaveURL(/runwayView=gallery/);
  await expect(page.locator('nav').getByRole('button',{name:'Stage view'})).toBeVisible();
});

for (const actor of ['REGULAR','BRAND'] as const) test(`paired Runway actions preserve ${actor} commerce eligibility and do not send on Message Brand`, async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  const fixture=await installMocks(page,false,false,{type:actor,existing:true});
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const meta=page.getByRole('complementary',{name:'Design information'});
  const bag=meta.getByRole('button',{name:'Bag It'});
  const message=meta.getByRole('button',{name:'Message Brand'});
  await expect(message).toHaveCount(1);
  if(actor==='BRAND'){
    await expect(bag).toBeDisabled();
    await expect(bag).not.toHaveClass(/aru-bag-action-pulse/);
  }else{
    await expect(bag).toBeEnabled();
    await expect(bag).toHaveClass(/aru-bag-action-pulse/);
    await expect(bag).toHaveCSS('animation-name','aru-bag-action-breathe');
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(bag).toHaveCSS('animation-name','none');
  }
  await message.click();
  await expect(page).toHaveURL(new RegExp(`/messages\\?threadId=${threadId}`));
  expect(fixture.conversationReads).toEqual([brandId]);
  expect(fixture.attemptedSends).toEqual([]);
});
test('a missing brand conversation opens the existing composer but sends nothing automatically', async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  const fixture=await installMocks(page,false,false,{type:'REGULAR',existing:false});
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const meta=page.getByRole('complementary',{name:'Design information'});
  await meta.getByRole('button',{name:'Message Brand'}).click();
  await expect(meta.getByRole('textbox',{name:'Message this brand'})).toBeVisible();
  await expect(meta.getByRole('button',{name:'Send',exact:true})).toBeDisabled();
  expect(fixture.conversationReads).toEqual([brandId]);
  expect(fixture.attemptedSends).toEqual([]);
});


test('Runway explicit Send retry retains one idempotency key and identical payload without automatic writes', async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  const fixture=await installMocks(page,false,false,{type:'REGULAR',existing:false,sendScenario:'retry'});
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const meta=page.getByRole('complementary',{name:'Design information'});
  await meta.getByRole('button',{name:'Message Brand'}).click();
  const input=meta.getByRole('textbox',{name:'Message this brand'});
  const send=meta.getByRole('button',{name:'Send',exact:true});
  await expect(input).toBeVisible();
  await expect(send).toBeDisabled();
  expect(fixture.messageWrites).toEqual([]);
  await input.fill('Synthetic isolated question');
  expect(fixture.messageWrites).toEqual([]);
  await send.click();
  await expect.poll(()=>fixture.messageWrites.length).toBe(1);
  await expect(page.getByText('Message delivery could not be confirmed. Check your inbox, then retry the same message in this view if needed. If you leave and return, check your inbox before starting another message.')).toBeVisible();
  await expect(input).toHaveValue('Synthetic isolated question');
  const first=fixture.messageWrites[0];
  expect(first.payload.bodyText).toBe('Synthetic isolated question');
  expect(first.idempotencyKey).toBe(first.payload.clientMessageId);
  expect(first.idempotencyKey).toBeTruthy();
  await input.fill('Different synthetic question');
  await send.click();
  await expect(page.getByText('Check your inbox before sending a different message.')).toBeVisible();
  expect(fixture.messageWrites).toHaveLength(1);
  await input.fill('Synthetic isolated question');
  await send.click();
  await expect.poll(()=>fixture.messageWrites.length).toBe(2);
  expect(fixture.messageWrites[1]).toEqual(first);
  await expect(input).toHaveCount(0);
  await expect(page.getByText('Message sent — the reply lands in your inbox.')).toBeVisible();
  expect(fixture.attemptedSends).toHaveLength(2);
  expect(fixture.conversationReads).toEqual([brandId]);
});

test.describe('Mobile Runway tap keeps the photo stationary', () => {
  test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
  for (const {width,height,reducedMotion} of [
    {width:320,height:640,reducedMotion:'no-preference'},
    {width:390,height:844,reducedMotion:'no-preference'},
    {width:430,height:932,reducedMotion:'no-preference'},
    {width:390,height:844,reducedMotion:'reduce'},
  ] as const) {
    test(`unchanged photo and transparent rail at ${width} × ${height} (${reducedMotion})`, async ({page}, info) => {
      await page.setViewportSize({width,height});
      await page.emulateMedia({reducedMotion});
      await installMocks(page,false,false,undefined,true);
      await page.goto('/runway');
      await dismissFixtureConsent(page);
      const stage=page.locator('.runway-reel-stage').first();
      const slide=stage.getByRole('button',{name:'Adire Coat — view 1 of 2'});
      await expect(slide).toBeVisible();
      const img=slide.locator('img');
      await expect(img).toBeVisible();
      await expect.poll(()=>img.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
      const price=stage.getByTestId('runway-always-price');
      await expect(price).toBeVisible();
      await expect(slide).toHaveAttribute('aria-expanded','false');
      const sample=()=>stage.evaluate((el)=>{
        const photo=el.querySelector<HTMLImageElement>('button[data-runway-content="true"] img')!;
        const media=el.querySelector<HTMLElement>('button[data-runway-content="true"]')!;
        const carousel=el.querySelector<HTMLElement>('.runway-reels-hcarousel')!;
        const feed=el.closest<HTMLElement>('.runway-reels-scroller')!;
        const price=el.querySelector<HTMLElement>('[data-testid="runway-always-price"]')!;
        const rect=(node:HTMLElement)=>{
          const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
        };
        return {stage:rect(el),photo:rect(photo),media:rect(media),carousel:rect(carousel),price:rect(price),
          scroll:[window.scrollX,window.scrollY,feed.scrollTop,carousel.scrollLeft],
          viewport:[innerWidth,innerHeight,visualViewport?.width??0,visualViewport?.height??0,visualViewport?.offsetLeft??0,visualViewport?.offsetTop??0],
          transform:getComputedStyle(media).transform,src:photo.currentSrc};
      });
      const baseline=await sample();
      const stationary=async()=>{
        const measured=await sample();
        for (const key of ['stage','photo','media','carousel','price','scroll','viewport'] as const) {
          measured[key].forEach((n,index)=>expect(Math.abs(n-baseline[key][index]),`${key} geometry ${index}`).toBeLessThanOrEqual(.5));
        }
        expect(measured.src).toBe(baseline.src);
        expect(measured.transform).toBe('none');
      };
      const bounds=await slide.boundingBox();
      if(!bounds) throw new Error('No mobile photo bounds');
      const x=Math.round(bounds.x+bounds.width*.48),y=Math.round(bounds.y+bounds.height*.43);
      await page.mouse.move(x,y);
      await page.mouse.down();
      try {
        await page.waitForTimeout(120);
        await stationary();
      } finally { await page.mouse.up(); }
      await expect(slide).toHaveAttribute('aria-expanded','true');
      await stationary();
      await page.waitForTimeout(150);
      await stationary();
      await page.waitForTimeout(200);
      await stationary();
      await expect(stage.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
      const touch=await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      try {
        await page.waitForTimeout(120);
        await stationary();
      } finally { await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
      await touch.detach();
      await expect(slide).toHaveAttribute('aria-expanded','false');
      await stationary();
      await page.waitForTimeout(150);
      await stationary();
      await page.waitForTimeout(200);
      await stationary();
      await page.touchscreen.tap(x,y);
      await expect(slide).toHaveAttribute('aria-expanded','true');
      await stationary();
      await expect(slide).toHaveAttribute('aria-expanded','false',{timeout:6000});
      await stationary();
      await page.waitForTimeout(350);
      await stationary();
      await expect(price).toBeVisible();
      const labels=stage.locator('.runway-reel-rail-label,.thread-runway-count');
      await expect(labels).toHaveCount(4);
      await expect(stage.getByRole('button',{name:'Clip',exact:true})).toBeVisible();
      const clipBounds = await stage.getByRole('button',{name:'Clip',exact:true}).boundingBox();
      expect(clipBounds).not.toBeNull();
      expect(clipBounds!.y).toBeGreaterThanOrEqual(0);
      expect(clipBounds!.y + clipBounds!.height).toBeLessThanOrEqual(height);
      await expect(stage.getByText('Bag It',{exact:true})).toBeVisible();
      await expect(stage.getByText('5 Comments',{exact:true})).toBeVisible();
      for(const label of await labels.all()) {
        const style=await label.evaluate(el=>{
          const css=getComputedStyle(el);return {background:css.backgroundColor,shadow:css.boxShadow,contrast:css.textShadow};
        });
        expect(style.background).toBe('rgba(0, 0, 0, 0)');
        expect(style.shadow).toBe('none');
        expect(style.contrast).not.toBe('none');
      }
      await page.screenshot({path:info.outputPath('stationary-mobile-rail.png')});
    });
  }
});

// The public design's own Back action must restore the selected image, not
// merely the original recommendation anchor.
test('desktop Runway recommendation Back retains the original selected image', async ({page}) => {
  await page.setViewportSize({width:1363,height:936});
  await page.emulateMedia({reducedMotion:'reduce'});
  await installMocks(page);
  await page.goto('/runway?feedMode=designFocus&anchorDesignId=col-1');
  await dismissFixtureConsent(page);
  const guide=page.getByRole('region',{name:'Runway guide'});
  if(await guide.isVisible()) await guide.getByRole('button',{name:'Skip tour'}).click();
  const originURL=page.url();
  const meta=page.getByRole('complementary',{name:'Design information'});
  const rail=page.getByRole('complementary',{name:'Discover more designs'});
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const photo=stage.locator('[data-runway-content]');
  const gallery=photo.getByLabel('Design gallery');
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  await expect(stage.locator('[data-active-design]')).toHaveAttribute('data-active-design','col-1');
  await expect(gallery.getByRole('button',{name:'View image 1'})).toHaveAttribute('aria-current','true');
  await gallery.getByRole('button',{name:'View image 2'}).click();
  await expect(gallery.getByRole('button',{name:'View image 2'})).toHaveAttribute('aria-current','true');
  await expect.poll(()=>photo.locator('img').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(shapes[1].width);
  const recommendation=rail.getByRole('button',{name:'Buba Set',exact:true});
  await expect(recommendation).toBeVisible();
  await recommendation.focus();
  await expect(recommendation).toBeFocused();
  await recommendation.press('Enter');
  await expect(page).toHaveURL(/anchorDesignId=col-2/);
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  const back=page.getByRole('button',{name:/Back$/});
  await expect(back).toBeVisible();
  await back.focus();
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(page).toHaveURL(originURL);
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  await expect(stage.locator('[data-active-design]')).toHaveAttribute('data-active-design','col-1');
  await expect(gallery.getByRole('button',{name:'View image 2'})).toHaveAttribute('aria-current','true');
  await expect(gallery.getByRole('button',{name:'View image 1'})).not.toHaveAttribute('aria-current','true');
  await expect.poll(()=>photo.locator('img').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(shapes[1].width);
});

test('the Stage view control restores the selected design and panel geometry after Gallery', async ({page}) => {
  await page.setViewportSize({width:1363,height:936});
  await installMocks(page);
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  const meta=page.getByRole('complementary',{name:'Design information'});
  const rail=page.getByRole('complementary',{name:'Discover more designs'});
  const nav=page.locator('nav');
  const guide=page.getByRole('region',{name:'Runway guide'});
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  if(await guide.isVisible()) await guide.getByRole('button',{name:'Skip tour'}).click();

  // Explicit next-design control, not another wheel or browser-history test.
  await page.getByRole('button',{name:'Next design',exact:true}).click();
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await expect(stage.locator('[data-active-design]')).toHaveCount(1);
  await expect(stage.locator('[data-active-design]')).toHaveAttribute('data-active-design','col-2');
  await expect.poll(()=>new URL(page.url()).searchParams.get('runwayDesign')).toBe('col-2');

  const panels=[stage,meta,rail];
  const original=await Promise.all(panels.map(panel=>panel.boundingBox()));
  for(const bounds of original) expect(bounds).not.toBeNull();

  await nav.getByRole('button',{name:'Gallery view'}).click();
  await expect.poll(()=>new URL(page.url()).searchParams.get('runwayView')).toBe('gallery');
  await expect(stage).toHaveCount(0);
  await expect(meta).toHaveCount(0);
  await expect(nav.getByRole('button',{name:'Stage view'})).toBeVisible();
  await nav.getByRole('button',{name:'Stage view'}).click();

  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await expect(stage.locator('[data-active-design]')).toHaveCount(1);
  await expect(stage.locator('[data-active-design]')).toHaveAttribute('data-active-design','col-2');
  await expect(nav.getByRole('button',{name:'Gallery view'})).toBeVisible();
  await expect.poll(()=>new URL(page.url()).searchParams.get('runwayView')).not.toBe('gallery');
  await expect.poll(()=>new URL(page.url()).searchParams.get('runwayDesign')).toBe('col-2');
  await expect.poll(async()=>{
    const restored=await Promise.all(panels.map(panel=>panel.boundingBox()));
    if(restored.some(bounds=>!bounds)) return Infinity;
    return Math.max(...restored.flatMap((bounds,index)=>
      (['x','y','width','height'] as const).map(key=>Math.abs(bounds![key]-original[index]![key]))));
  }).toBeLessThanOrEqual(2);
  expect(await stage.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight)).toBeLessThanOrEqual(3);
});

test('signed-in Runway guide is claimed once across separate browser storage', async ({browser}) => {
  const state = { seen:false, requests:0 };
  const first = await browser.newContext({ baseURL:origin, serviceWorkers:'block', viewport:{width:1363,height:850} });
  const other = await browser.newContext({ baseURL:origin, serviceWorkers:'block', viewport:{width:1363,height:850} });
  try {
    const a = await first.newPage(), b = await other.newPage();
    await installMocks(a,false,false,{type:'REGULAR',existing:true},false,'light',state);
    await installMocks(b,false,false,{type:'REGULAR',existing:true},false,'light',state);
    await a.goto('/runway');
    await dismissFixtureConsent(a);
    const guideA = a.getByRole('region',{name:'Runway guide'});
    await expect(guideA).toBeVisible();
    await guideA.getByRole('button',{name:'Skip tour'}).click();
    await b.goto('/runway');
    await dismissFixtureConsent(b);
    await expect.poll(()=>state.requests).toBeGreaterThanOrEqual(2);
    await expect(b.getByRole('region',{name:'Scroll through designs'})).toBeVisible();
    await expect(b.getByRole('region',{name:'Runway guide'})).toHaveCount(0);
    await expect(b.getByRole('button',{name:'Runway help'})).toHaveCount(0);
  } finally { await first.close(); await other.close(); }
});


test('first Runway stage frame stays fixed while detail and media hydrate', async ({page}) => {
  await page.setViewportSize({width:1363,height:850});
  let releaseDetail!:()=>void, releaseMedia!:()=>void;
  const hydration={detailGate:new Promise<void>(resolve=>{releaseDetail=resolve;}),mediaGate:new Promise<void>(resolve=>{releaseMedia=resolve;}),detailRequested:0,mediaRequested:0};
  await installMocks(page,false,false,undefined,false,'light',undefined,hydration);
  await page.addInitScript(()=>{
    type Frame = {stage:number[];slide:number[];scroll:number;overflow:number};
    const target=window as typeof window & {runwayMountFrames?:Frame[]};
    target.runwayMountFrames=[];
    const sample=()=>{
      const stage=document.querySelector('.desktop-runway-viewport');
      const slide=stage?.querySelector('.desktop-runway-slide');
      if(stage && slide){
        const box=(el:Element)=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
        const bounds=box(stage);
        if(bounds[2]>0&&bounds[3]>0)target.runwayMountFrames!.push({stage:bounds,slide:box(slide),scroll:window.scrollY,overflow:document.documentElement.scrollHeight-window.innerHeight});
      }
      if(target.runwayMountFrames!.length<240)requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  try {
    await page.goto('/runway',{waitUntil:'domcontentloaded'});
    const stage=page.getByRole('region',{name:'Scroll through designs'});
    await expect(stage).toBeVisible();
    await expect.poll(()=>hydration.detailRequested).toBeGreaterThan(0);
    const frames=()=>page.evaluate(()=> (window as typeof window & {runwayMountFrames?:{stage:number[];slide:number[];scroll:number;overflow:number}[]}).runwayMountFrames??[]);
    await expect.poll(async()=>(await frames()).length).toBeGreaterThanOrEqual(5);
    const before=await frames();
    releaseDetail();
    await expect.poll(()=>hydration.mediaRequested).toBeGreaterThan(0);
    await expect.poll(async()=>(await frames()).length).toBeGreaterThan(before.length+5);
    const beforeMedia=await frames();
    releaseMedia();
    await expect(stage.locator('.desktop-runway-gallery-frame img').first()).toBeVisible();
    await expect.poll(()=>stage.locator('.desktop-runway-gallery-frame img').first().evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
    await expect.poll(async()=>(await frames()).length).toBeGreaterThan(beforeMedia.length+5);
    const all=await frames();
    for (const frame of all) {
      for(const key of ['stage','slide'] as const) frame[key].forEach((value,index)=>expect(Math.abs(value-all[0][key][index])).toBeLessThanOrEqual(2));
      expect(frame.scroll).toBe(0); expect(frame.overflow).toBeLessThanOrEqual(3);
    }
  } finally { releaseDetail(); releaseMedia(); }
});

/** UI-17: initial selected-vs-inactive category styling without clicking.
 * Real mounted Runway in a disposable browser; existing fixture intercepts
 * domain writes and all API calls. Mobile width is emulated, not physical.
 */
for(const theme of ['light','dark'] as const){
  for(const width of [390,1363]){
    test(`Runway initial category selection has neutral ink and no coloured highlight (${width}, ${theme})`,async({page})=>{
      await page.setViewportSize({width,height:850});
      const auth=theme==='dark'?{type:'REGULAR' as const,existing:true}:undefined;
      const currentProbe=categoryProbe();
      await installMocks(page,false,false,auth,width===390,theme,auth?{seen:true,requests:0}:undefined,undefined,currentProbe);
      // The guest already saw the guide in this disposable fixture. No app
      // control is clicked and no real browser/profile storage is touched.
      await page.addInitScript(()=>localStorage.setItem('wiez_tour_runway_web:guest','1'));
      const domainWrites:string[]=[];
      page.on('request',req=>{
        const path=new URL(req.url()).pathname;
        if(req.method()==='POST'&&path==='/brands/patches/check/batch')return; // separately asserted exact actor and payload by currentProbe
        if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:saved|patches|orders|checkout|payments|messaging)(?:\/|$)/.test(path))domainWrites.push(req.method()+' '+path);
      });
      await page.goto('/runway');
      await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
      if(auth){
        await expect.poll(()=>currentProbe.profileResolved).toBeGreaterThan(0);
        if(width===1363)await expect(page.getByRole('button',{name:'Profile menu',exact:true})).toBeVisible();
      }
      const activeName=auth?'Discover':'Explore',inactiveName=auth?'Explore':'Discover';
      const active=page.getByRole('button',{name:activeName,exact:true});
      const inactive=page.getByRole('button',{name:inactiveName,exact:true});
      await expect(active).toBeVisible();await expect(inactive).toBeVisible();
      await expect(active).toHaveAttribute('aria-pressed','true');
      await expect(inactive).toHaveAttribute('aria-pressed','false');
      await expect.poll(()=>active.evaluate(el=>parseFloat(getComputedStyle(el).scale)||1)).toBe(1.04);
      const read=async(control:typeof active)=>control.evaluate(async el=>{
        const s=getComputedStyle(el),n=el as HTMLElement,r=n.getBoundingClientRect();
        const neutral=(value:string)=>{
          if(value==='none'||value==='transparent')return true;
          const colors=[...value.matchAll(/rgba?\(([^)]+)\)/g)];
          if(!colors.length)return false;
          return colors.every(m=>{const v=m[1].match(/-?\d*\.?\d+/g)?.map(Number)??[];return v.length>=3&&(v[3]===0||Math.max(...v.slice(0,3))-Math.min(...v.slice(0,3))<=1);});
        };
        const background=s.backgroundColor,image=s.backgroundImage,shadow=s.boxShadow;
        const neutralTexture=async(value:string)=>{
          if(value==='none'||value==='transparent')return true;
          if(!value.startsWith('url('))return neutral(value);
          // The stage's generated lens is a small grayscale PNG, not an
          // arbitrary URL or any coloured image. Decode every visible pixel.
          const match=value.match(/^url\("?((?:data:image\/png;base64,)[A-Za-z0-9+/=]+)"?\)$/);
          if(!match)return false;
          const texture=new Image();texture.src=match[1];
          try{await texture.decode();}catch{return false;}
          if(texture.naturalWidth<1||texture.naturalHeight<1||texture.naturalWidth*texture.naturalHeight>65536)return false;
          const canvas=document.createElement('canvas');
          canvas.width=texture.naturalWidth;canvas.height=texture.naturalHeight;
          const ctx=canvas.getContext('2d');if(!ctx)return false;
          ctx.drawImage(texture,0,0);
          const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
          let visible=0;
          for(let i=0;i<data.length;i+=4){
            if(data[i+3]===0)continue;
            visible++;
            if(Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2])>1)return false;
          }
          return visible>0;
        };
        const context=document.createElement('canvas').getContext('2d');
        let canonicalInk=false;
        if(context){context.fillStyle=s.getPropertyValue('--text-primary').trim();const want=context.fillStyle;context.fillStyle=s.color;canonicalInk=context.fillStyle===want;}
        return {offset:[n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight],rect:[r.left,r.top,r.width,r.height],scale:parseFloat(s.scale)||1,stroke:parseFloat(s.webkitTextStrokeWidth)||0,weight:Number(s.fontWeight),color:s.color,canonicalInk,neutralInk:neutral(s.color),background,image,shadow,borderWidth:s.borderTopWidth,neutralPaint:neutral(background)&&await neutralTexture(image)&&neutral(shadow),hit:(()=>{const top=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!top&&el.contains(top);})()};
      });
      const first=await Promise.all([read(active),read(inactive)]);
      await page.waitForTimeout(300);
      const second=await Promise.all([read(active),read(inactive)]);
      const [a,b]=second;
      expect(a.offset).toEqual(first[0].offset);expect(b.offset).toEqual(first[1].offset);
      for(let i=0;i<2;i++)second[i].rect.forEach((v,j)=>expect(Math.abs(v-first[i].rect[j])).toBeLessThanOrEqual(2));
      expect(a.scale).toBe(1.04);expect(a.stroke).toBeGreaterThan(0);expect(a.weight).toBeGreaterThanOrEqual(b.weight);
      expect(b.scale).toBe(1);expect(b.stroke).toBe(0);
      expect(a.borderWidth).toBe('0px');expect(a.hit&&b.hit).toBe(true);
      if(width===1363){
        expect(a.canonicalInk).toBe(true);expect(a.background).toBe('rgba(0, 0, 0, 0)');
        expect(a.image).toBe('none');expect(a.shadow).toBe('none');
      }else{
        // Photo-stage glass may remain as a neutral readable surface, not a
        // purple/teal selected accent. This checks actual fallback paint too.
        expect(a.neutralInk).toBe(true);
        expect(a.neutralPaint,`actual stage selection paint: ${a.background}; ${a.image}; ${a.shadow}`).toBe(true);
      }
      expect(currentProbe.invalidPatchReads).toBe(0);
      if(auth&&width===1363)await expect.poll(()=>currentProbe.patchReads).toBeGreaterThan(0);
      if(!auth)expect(currentProbe.patchReads).toBe(0);
      expect(domainWrites).toEqual([]);
    });
  }
}


// Force direct-route hydration from a real token-only fixture. No user account,
// credentials, device or provider is involved; every API stays intercepted.
for(const explicitChoice of [false,true]){
  test(`Runway confirmed actor hydration ${explicitChoice?'preserves an explicit valid category':'applies the authenticated default once'}`,async({page})=>{
    await page.setViewportSize({width:1363,height:850});
    let releaseProfile!:()=>void;
    const probe=categoryProbe();
    probe.omitPersistedProfile=true;
    probe.profileGate=new Promise<void>(resolve=>{releaseProfile=resolve;});
    await installMocks(page,false,false,{type:'REGULAR',existing:true},false,'dark',{seen:true,requests:0},undefined,probe);
    await page.addInitScript(()=>localStorage.setItem('wiez_tour_runway_web:guest','1'));
    const writes:string[]=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(req.method()==='POST'&&path==='/brands/patches/check/batch')return;
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:saved|patches|orders|checkout|payments|messaging)(?:\/|$)/.test(path))writes.push(req.method()+' '+path);
    });
    try{
      await page.goto('/runway');
      await expect.poll(()=>probe.profileRequests).toBeGreaterThan(0);
      await expect(page.getByRole('button',{name:'Explore',exact:true})).toHaveAttribute('aria-pressed','true');
      if(explicitChoice){
        const choice=page.getByRole('button',{name:'Adire',exact:true});
        await choice.click();
        await expect(choice).toHaveAttribute('aria-pressed','true');
      }
      expect(probe.profileResolved).toBe(0);
      releaseProfile();
      await expect.poll(()=>probe.profileResolved).toBeGreaterThan(0);
      await expect(page.getByRole('button',{name:'Profile menu',exact:true})).toBeVisible();
      await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(true);
      const selected=page.getByRole('button',{name:explicitChoice?'Adire':'Discover',exact:true});
      await expect(selected).toHaveAttribute('aria-pressed','true');
      await expect(page.getByRole('button',{name:'Explore',exact:true})).toHaveAttribute('aria-pressed','false');
      await page.setViewportSize({width:1280,height:850});
      await expect(selected).toHaveAttribute('aria-pressed','true');
      expect(probe.invalidPatchReads).toBe(0);
      expect(writes).toEqual([]);
    }finally{releaseProfile();}
  });
}


test('Runway does not inherit an explicit category across confirmed actor switch or sign-out',async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  const probe=categoryProbe();
  await installMocks(page,false,false,{type:'REGULAR',existing:true},false,'dark',{seen:true,requests:0},undefined,probe);
  await page.addInitScript(()=>localStorage.setItem('wiez_tour_runway_web:guest','1'));
  const writes:string[]=[];
  page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(req.method()==='POST'&&path==='/brands/patches/check/batch')return;
    if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:saved|patches|orders|checkout|payments|messaging)(?:\/|$)/.test(path))writes.push(req.method()+' '+path);
  });
  await page.goto('/runway');
  const profileMenu=page.getByRole('button',{name:'Profile menu',exact:true});
  const discover=page.getByRole('button',{name:'Discover',exact:true});
  const explore=page.getByRole('button',{name:'Explore',exact:true});
  const adire=page.getByRole('button',{name:'Adire',exact:true});
  await expect(profileMenu).toBeVisible();
  await expect(discover).toHaveAttribute('aria-pressed','true');
  await adire.click();
  await expect(adire).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>probe.patchReads).toBeGreaterThan(0);
  const initialReads=probe.profileResolved;
  await page.evaluate(()=>{
    const key='ARU_USER',value=localStorage.getItem(key);
    if(!value)throw Error('Synthetic profile not persisted');
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue:value,newValue:value,storageArea:localStorage}));
  });
  await expect.poll(()=>probe.profileResolved).toBeGreaterThan(initialReads);
  await expect(profileMenu).toBeVisible();
  await expect(adire).toHaveAttribute('aria-pressed','true');
  // Synthetic storage event exercises the real AuthContext same-mounted
  // actor transition without touching any actual account or profile.
  const laterViewer='55555555-5555-4555-8555-555555555555';
  const laterToken='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:laterViewer,sid:'66666666-6666-4666-8666-666666666666',authVersion:0,role:'User'})).toString('base64url')+'.sig';
  probe.actorId=laterViewer;probe.actorToken=laterToken;
  await page.evaluate(({id,token})=>{
    const key='ARU_USER',old=localStorage.getItem(key);
    const next=JSON.stringify({id,type:'REGULAR',role:'USER',firstName:'Synthetic',lastName:'Second',email:'second@example.test',username:'second-fixture',isEmailVerified:true,gender:'MAN',themePreference:'dark'});
    localStorage.setItem('ARU_ACCESS_TOKEN',token);localStorage.setItem(key,next);
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue:old,newValue:next,storageArea:localStorage}));
  },{id:laterViewer,token:laterToken});
  await expect.poll(()=>probe.lastResolvedActor).toBe(laterViewer);
  await expect(profileMenu).toBeVisible();
  await expect(discover).toHaveAttribute('aria-pressed','true');
  await expect(adire).toHaveAttribute('aria-pressed','false');
  await adire.click();
  await expect(adire).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>{
    const key='ARU_USER',old=localStorage.getItem(key);
    localStorage.removeItem('ARU_ACCESS_TOKEN');localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue:old,newValue:null,storageArea:localStorage}));
  });
  await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
  await expect(explore).toHaveAttribute('aria-pressed','true');
  await expect(adire).toHaveAttribute('aria-pressed','false');
  expect(probe.invalidPatchReads).toBe(0);
  expect(writes).toEqual([]);
});

// UI-18: the actual selected discovery recommendation uses neutral border ink.
for(const theme of ['light','dark'] as const) test(`desktop Runway discovery current border is neutral and keyboard navigation restores the prior design (${theme})`,async({page})=>{
  await page.setViewportSize({width:1363,height:850});
  const auth=theme==='dark'?{type:'REGULAR' as const,existing:true}:undefined;
  await installMocks(page,false,false,auth,false,theme,auth?{seen:true,requests:0}:undefined);
  await page.addInitScript(()=>localStorage.setItem('wiez_tour_runway_web:guest','1'));
  const writes:string[]=[];
  page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(req.method()==='POST'&&path==='/brands/patches/check/batch')return;
    if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:saved|patches|orders|checkout|payments|messaging)(?:\/|$)/.test(path))writes.push(path);
  });
  await page.goto('/runway');
  await dismissFixtureConsent(page);
  await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
  const meta=page.getByRole('complementary',{name:'Design information'});
  const rail=page.getByRole('complementary',{name:'Discover more designs'});
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  const guide=page.getByRole('region',{name:'Runway guide'});
  if(await guide.isVisible())await guide.getByRole('button',{name:'Skip tour'}).click();
  const selected=rail.getByRole('button',{name:'Buba Set',exact:true});
  await expect(selected).toBeVisible();
  await selected.click();
  await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
  await expect(selected).toHaveAttribute('aria-current','true');
  await expect.poll(()=>selected.evaluate(el=>{
    const probe=document.createElement('span');probe.style.color='var(--text-primary)';el.append(probe);
    const matches=getComputedStyle(el).borderTopColor===getComputedStyle(probe).color;
    probe.remove();return matches;
  })).toBe(true);
  await expect(rail.locator('[aria-current=true]')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
  const stage=page.getByRole('region',{name:'Scroll through designs'});
  await stage.focus();await stage.press('ArrowUp');
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  await expect(selected).not.toHaveAttribute('aria-current','true');
  expect(writes).toEqual([]);
});

// UI-18: selected photo thumbnail uses the same neutral ink as the discovery rail.
for (const theme of ['light','dark'] as const) test(`desktop Runway photo selection has a neutral border without changing image navigation (${theme})`,async({page})=>{
  await page.setViewportSize({width:1363,height:936});
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:theme});
  const auth=theme==='dark'?{type:'REGULAR' as const,existing:true}:undefined;
  await installMocks(page,false,false,auth,false,theme,auth?{seen:true,requests:0}:undefined);
  await page.addInitScript(()=>localStorage.setItem('wiez_tour_runway_web:guest','1'));
  const writes:string[]=[];
  page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(req.method()==='POST'&&path==='/brands/patches/check/batch')return;
    if(!['GET','HEAD','OPTIONS'].includes(req.method())&&/\/(?:saved|patches|orders|checkout|payments|messaging)(?:\/|$)/.test(path))writes.push(path);
  });
  await page.goto('/runway?feedMode=designFocus&anchorDesignId=col-1');
  await dismissFixtureConsent(page);
  await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
  const guide=page.getByRole('region',{name:'Runway guide'});
  if(await guide.isVisible())await guide.getByRole('button',{name:'Skip tour'}).click();
  const meta=page.getByRole('complementary',{name:'Design information'});
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  const photo=page.getByRole('region',{name:'Scroll through designs'}).locator('[data-runway-content]');
  const gallery=photo.getByLabel('Design gallery');
  const first=gallery.getByRole('button',{name:'View image 1',exact:true});
  const second=gallery.getByRole('button',{name:'View image 2',exact:true});
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const geometry=async(control:typeof first)=>control.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height};});
  const originalGeometry=await Promise.all([geometry(first),geometry(second)]);
  const checkSelected=async(selected:typeof first,inactive:typeof first,imageWidth:number)=>{
    await expect(selected).toHaveAttribute('aria-current','true');
    await expect(inactive).not.toHaveAttribute('aria-current','true');
    await expect(gallery.locator('button[aria-current=true]')).toHaveCount(1);
    const readSelectedBorder=()=>selected.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.setProperty('color','var(--text-primary)','important');el.append(probe);
      const style=getComputedStyle(el),want=getComputedStyle(probe).color;
      // Resolve the canonical brand colour directly, not the legacy alias
      // expression whose computed value was neutral in the mounted fixture.
      probe.style.setProperty('color','var(--brand-primary)','important');
      const brand=getComputedStyle(probe).color;
      const borderColor=style.borderTopColor,borderWidth=style.borderTopWidth,borderStyle=style.borderTopStyle;
      probe.remove();
      // Verify the actual built CSS rule as well. An old brand-token rule
      // must fail even in a theme/fixture where the legacy alias resolves to ink.
      const selectedRules:string[]=[];
      const visit=(rules:CSSRuleList)=>{
        for(const rule of Array.from(rules)){
          if(rule instanceof CSSStyleRule&&rule.selectorText.replace(/["']/g,'').trim()==='.desktop-runway-media-strip-items button[aria-current=true]'){
            selectedRules.push(rule.style.getPropertyValue('border'));
          }
          if('cssRules' in rule)visit((rule as CSSGroupingRule).cssRules);
        }
      };
      for(const sheet of Array.from(document.styleSheets)){
        try{visit(sheet.cssRules);}catch{/* Unreadable external stylesheet is not evidence. */}
      }
      const neutralRule=selectedRules.length>0&&selectedRules.every(border=>/\bvar\(\s*--text-primary\s*\)/.test(border)&&!/--(?:color|brand)-primary/.test(border));
      return {borderColor,want,brand,borderWidth,borderStyle,selectedRules,
        matchesNeutral:borderColor===want,distinctFromBrand:want!==brand,brandIsCanonical:brand==='rgb(147, 51, 234)',exactWidth:borderWidth==='2px',neutralRule};
    });
    try{
      // Brand probe fields are diagnostic only: the mounted fixture resolves them to ink.
      // The loaded rule must reject the legacy purple-token declaration itself.
      await expect.poll(readSelectedBorder).toMatchObject({matchesNeutral:true,exactWidth:true,neutralRule:true});
    }catch(error){
      // Stable CSS-only diagnostic for a real mounted control. No account or media data.
      try{console.log('Runway selected thumbnail border',JSON.stringify(await readSelectedBorder()));}catch{console.log('Runway selected thumbnail border diagnostic unavailable');}
      throw error;
    }
    await expect.poll(()=>photo.locator('img').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(imageWidth);
    const currentGeometry=await Promise.all([geometry(first),geometry(second)]);
    currentGeometry.forEach((rect,i)=>{
      expect(Math.abs(rect.width-originalGeometry[i].width)).toBeLessThanOrEqual(2);
      expect(Math.abs(rect.height-originalGeometry[i].height)).toBeLessThanOrEqual(2);
    });
  };
  await checkSelected(first,second,shapes[0].width);
  await second.click();
  await checkSelected(second,first,shapes[1].width);
  await expect(second).toBeFocused();
  // ARU intentionally suppresses normal-theme outlines and uses a neutral
  // scale + soft lift for keyboard focus (interaction.css). Capture the
  // unfocused same control, then use genuine reverse keyboard traversal.
  const readFocus=()=>first.evaluate(el=>{
    const probe=document.createElement('span');
    probe.style.setProperty('scale','var(--aru-scale-control)','important');
    probe.style.setProperty('filter','var(--aru-focus-lift)','important');
    probe.style.setProperty('forced-color-adjust','none');
    probe.style.setProperty('color','Highlight','important');
    el.append(probe);
    const style=getComputedStyle(el),reference=getComputedStyle(probe);
    const scale=style.scale==='none'?1:parseFloat(style.scale);
    const expectedScale=reference.scale==='none'?1:parseFloat(reference.scale);
    const filter=style.filter,expectedFilter=reference.filter;
    const shadowColor=expectedFilter.match(/rgba?\(\s*(\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)[, ]+\s*(\d+(?:\.\d+)?)/);
    const neutralLift=!!shadowColor&&Number(shadowColor[1])===Number(shadowColor[2])&&Number(shadowColor[2])===Number(shadowColor[3]);
    const outlineStyle=style.outlineStyle,outlineWidth=style.outlineWidth;
    const result={focused:document.activeElement===el,focusVisible:el.matches(':focus-visible'),
      scale,expectedScale,filter,expectedFilter,outlineStyle,outlineWidth,
      outlineColor:style.outlineColor,outlineOffset:style.outlineOffset,highlight:reference.color,
      scaleMatches:Math.abs(scale-expectedScale)<0.005&&expectedScale>1,
      liftMatches:filter===expectedFilter&&expectedFilter.startsWith('drop-shadow(')&&neutralLift,
      outlined:outlineStyle!=='none'&&parseFloat(outlineWidth)>0,
      highlightOutline:outlineStyle==='solid'&&parseFloat(outlineWidth)>=2&&style.outlineColor===reference.color};
    probe.remove();return result;
  });
  await expect.poll(readFocus).toMatchObject({focused:false,focusVisible:false,scale:1,filter:'none'});
  const unfocused=await readFocus();
  await page.keyboard.press('Shift+Tab');
  const assertFirstKeyboardFocus=async()=>{
    try{
      await expect(first).toBeFocused();
      await expect.poll(async()=>{
        const current=await readFocus();
        return {...current,changedScale:current.scale>unfocused.scale,changedLift:current.filter!==unfocused.filter};
      }).toMatchObject({focused:true,focusVisible:true,scaleMatches:true,liftMatches:true,changedScale:true,changedLift:true});
    }catch(error){
      try{console.log('Runway thumbnail keyboard focus',JSON.stringify({unfocused,current:await readFocus()}));}catch{console.log('Runway thumbnail keyboard focus diagnostic unavailable');}
      throw error;
    }
  };
  await assertFirstKeyboardFocus();
  await first.press('Enter');
  await assertFirstKeyboardFocus();
  await checkSelected(first,second,shapes[0].width);
  await assertFirstKeyboardFocus();
  // Forced-colours users retain the real system Highlight outline instead
  // of relying on a scale/shadow cue that may be unavailable in that mode.
  await page.emulateMedia({forcedColors:'active'});
  if(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
    await page.keyboard.press('Tab');
    await expect(second).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    try{
      await expect(first).toBeFocused();
      await expect.poll(readFocus).toMatchObject({focused:true,focusVisible:true,outlined:true,highlightOutline:true});
    }catch(error){
      try{console.log('Runway thumbnail forced-colours focus',JSON.stringify(await readFocus()));}catch{console.log('Runway thumbnail forced-colours diagnostic unavailable');}
      throw error;
    }
  }else{
    test.info().annotations.push({type:'forced-colours',description:'Browser does not support active forced-colours emulation'});
  }
  await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
  expect(writes).toEqual([]);
});

for (const { theme, width } of [{theme:'light',width:1363},{theme:'dark',width:1024}] as const) {
  test(`Runway emoji category selection matches settled visible section (${theme}, ${width})`,async({page})=>{
    await page.setViewportSize({width,height:936});
    await page.emulateMedia({colorScheme:theme});
    await installMocks(page,false,false,undefined,false,theme);
    await page.goto('/runway?feedMode=designFocus&anchorDesignId=col-1&anchorMediaId=media-1');
    const meta=page.getByRole('complementary',{name:'Design information'});
    await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
    await dismissFixtureConsent(page);
    const guide=page.getByRole('region',{name:'Runway guide'});
    if(await guide.isVisible())await guide.getByRole('button',{name:'Skip tour'}).click();
    const originRoute=page.url();
    const writes:string[]=[];
    page.on('request',request=>{
      const method=request.method();
      if(!['GET','HEAD','OPTIONS'].includes(method))writes.push(method+' '+new URL(request.url()).pathname);
    });
    const trigger=meta.getByRole('button',{name:'Insert emoji'});
    const input=meta.getByRole('textbox',{name:'Add a comment'});
    const post=meta.getByRole('button',{name:'Post comment'});
    const picker=meta.locator('.EmojiPickerReact');
    await trigger.click();
    await expect(picker).toBeVisible();
    // Search is disabled: opening does not transfer focus into the picker.
    await expect(trigger).toBeFocused();
    await trigger.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(originRoute);
    await trigger.click();
    await expect(picker).toBeVisible();
    const nav=picker.getByRole('tablist',{name:'Category navigation'});
    const body=picker.locator('.epr-body');
    await expect(body).toBeVisible();
    const categories=[
      ['Animals & Nature','animals_nature'],
      ['Food & Drink','food_drink'],
      ['Travel & Places','travel_places'],
      ['Activities','activities'],
      ['Objects','objects'],
      ['Symbols','symbols'],
      ['Flags','flags'],
      ['Smileys & People','smileys_people'],
    ] as const;
    async function assertSettled(label:string,key:string) {
      const tab=nav.getByRole('tab',{name:label,exact:true});
      await expect(tab).toHaveAttribute('aria-selected','true');
      await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise<void>(r=>requestAnimationFrame(()=>r()));});
      await expect(tab).toHaveAttribute('aria-selected','true');
      await expect(nav.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
      await expect.poll(()=>body.evaluate((el,category)=>{
        const section=Array.from(el.querySelectorAll<HTMLElement>('.epr-emoji-category[data-name]')).find(n=>n.getAttribute('data-name')===category);
        if(!section)return false;
        const viewport=el.getBoundingClientRect();
        return Array.from(section.querySelectorAll<HTMLElement>('button.epr-emoji, button[aria-label]')).some(button=>{
          const rect=button.getBoundingClientRect();
          return rect.width>0&&rect.height>0&&rect.bottom>viewport.top+1&&rect.top<viewport.bottom-1;
        });
      },key)).toBe(true);
      await expect(tab).toHaveAttribute('aria-selected','true');
    }
    for(const [label,key] of categories){
      const tab=nav.getByRole('tab',{name:label,exact:true});
      await tab.click();
      await assertSettled(label,key);
    }
    const animals=nav.getByRole('tab',{name:'Animals & Nature',exact:true});
    await animals.focus();await animals.press('Enter');await assertSettled('Animals & Nature','animals_nature');
    const food=nav.getByRole('tab',{name:'Food & Drink',exact:true});
    await food.focus();await food.press('Space');await assertSettled('Food & Drink','food_drink');
    // Use a real browser wheel, not a programmatic scrollTop assignment.
    const delta=await body.evaluate(el=>{
      const target=el.querySelector<HTMLElement>('[data-name="animals_nature"]');
      if(!target)throw Error('Animals category missing');
      return Math.round(target.getBoundingClientRect().top-el.getBoundingClientRect().top+4);
    });
    expect(delta).toBeLessThan(0);
    await body.hover();await page.mouse.wheel(0,delta);
    await assertSettled('Animals & Nature','animals_nature');
    await expect(input).toHaveValue('');
    await expect(post).toBeDisabled();
    await animals.focus();await animals.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(originRoute);
    const rail=page.getByRole('complementary',{name:'Discover more designs'});
    await rail.getByRole('button',{name:'Buba Set'}).click();
    await expect(meta.getByRole('heading',{name:'Buba Set'})).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(originRoute);
    await expect(meta.getByRole('heading',{name:'Adire Coat'})).toBeVisible();
    await expect(picker).toHaveCount(0);
    await expect(input).toHaveValue('');
    await expect(post).toBeDisabled();
    expect(writes).toEqual([]);
  });
}
