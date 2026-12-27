import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const landscapeCover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#514668"/></svg>');
const squareCover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="620" height="620"><rect width="620" height="620" fill="#796578"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const design={id:'design-01',entityType:'DESIGN',title:'Owner Design',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:false,ownerId:brandId,coverImage:cover,coverMediaId:'media-01',medias:[{id:'media-01',file:{url:cover}}],postsCount:1,itemCount:1,minPrice:75000,maxPrice:90000,threadsCount:0,commentsCount:0};
const product={id:'product-01',entityType:'PRODUCT',name:'Owner Product',brandId,brand:{id:brandId,name:'Fixture Atelier',currency:'NGN',acceptsOrders:true},thumbnail:cover,images:[{url:cover}],price:95000,effectivePrice:95000,isOnSale:false,totalStock:5,viewsCount:2,isActive:true,publicationStatus:'PUBLISHED',isOutOfStock:false,isLowStock:false,customAvailable:false,category:{id:'cat-1',name:'Outerwear',slug:'outerwear'},categorySlug:'outerwear',sizes:['M'],colors:['Black']};

async function installOwnerMocks(page:Page, visitor=false, ownerStates=false, storeCounts=false, guest=false, theme: "light" | "dark" = "light", naturalFixture=false,searchFixture=false,distinctCatalogScope=false,footerFixture?: "active" | "disabled",upgradeFixture=false){
  const secondProduct={...product,...(naturalFixture ? { thumbnail:landscapeCover, images:[{url:landscapeCover}] } : {}),id:'product-02',name:'Fixture Dress',price:65000,effectivePrice:65000,totalStock:2,isLowStock:true,category:{id:'cat-2',name:'Dresses & Gowns',slug:'dresses'},categorySlug:'dresses'};
  const thirdProduct={...product,id:'product-03',name:'Square fixture garment',thumbnail:squareCover,images:[{url:squareCover}]};
  const collection={id:'collection-01',entityType:'COLLECTION',title:'Fixture Collection',description:'Synthetic collection',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,ownerId:brandId,owner:{id:brandId},coverImage:cover,itemCount:2,products:[{product,orderIndex:0},{product:secondProduct,orderIndex:1}]};
  const pendingDesign={...design,id:'pending-design-01',title:'Owner Pending Design',status:'IN_REVIEW',publicationStatus:'IN_REVIEW'};
  const failedDesign={...design,id:'failed-design-01',title:'Owner Failed Design',status:'FAILED',publicationStatus:'FAILED'};
  const draftDesign={...design,id:'draft-design-01',title:'Owner Draft Design',status:'DRAFT',publicationStatus:'DRAFT',visibility:'PRIVATE'};
  const baseViewer=visitor ? {id:'22222222-2222-4222-8222-222222222222',type:'REGULAR',role:'USER',firstName:'Fixture',lastName:'Shopper',username:'fixtureshopper',isEmailVerified:true,gender:'MAN',email:'synthetic@example.invalid'} : user;
  const viewer={...baseViewer,themePreference:theme,...(footerFixture ? { verificationStatus:footerFixture==='active'?'APPROVED':'NOT_VERIFIED' } : {})};
  const visitorDesign={...design,title:'A deliberately exceptionally long full garment title with details visible in narrow cards',brandName:'Fixture Atelier',username:'fixtureatelier',minPrice:1234567.89,maxPrice:9876543.21,threadsCount:4,commentsCount:8};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:viewer.id,sid:"33333333-3333-4333-8333-333333333333",authVersion:1,role:"USER"})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,isGuest,fixtureTheme})=>{
    if (!isGuest) {
      localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
      localStorage.setItem('ARU_USER',JSON.stringify(profile));
    }
    localStorage.setItem('theme',fixtureTheme);
    localStorage.setItem('wiez.theme',fixtureTheme);
  },{profile:viewer,tokenValue:token,isGuest:guest,fixtureTheme:theme});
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
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:viewer,...viewer});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/public/storefronts/fixtureatelier'))return ok({ownerId:brandId,slug:'fixtureatelier',displayName:'Fixture Atelier'});
    if(path.endsWith('/brands/'+brandId+'/products')||path.endsWith('/store/brands/'+brandId+'/products')){
      const canonicalBrandId=distinctCatalogScope?'44444444-4444-4444-8444-444444444444':brandId;
      const catalogScope={brandId:canonicalBrandId,ownerId:brandId};
      const scopedProduct=(item:typeof product)=>({...item,brandId:canonicalBrandId,brand:{...item.brand,id:canonicalBrandId}});
      const category=url.searchParams.get('category');
      const query=url.searchParams.get('q')?.toLowerCase();
      const extraProducts=searchFixture?Array.from({length:9},(_,i)=>({...product,id:`search-fixture-${i}`,name:`Owner garment ${i+1} with full long label`,price:95000+i})):[];
      let items=naturalFixture?[product,secondProduct,thirdProduct,...extraProducts]:storeCounts?[product,secondProduct,...extraProducts]:[product,...extraProducts];
      if(searchFixture&&query==='ow'){await new Promise(resolve=>setTimeout(resolve,500));return ok({catalogScope,items:[scopedProduct({...product,id:'stale-search-fixture',name:'Owner stale response'})],total:1,hasNextPage:false,nextCursor:null});}
      if(footerFixture) items=[
        {...product,name:'Lagos Teal Woven Tailored Set',price:1000,effectivePrice:1000},
        {...product,id:'footer-long-price',name:'Navy Silver Ceremony Kaftan Product Lifecycle Fixture',thumbnail:landscapeCover,images:[{url:landscapeCover}],price:987654321.25,effectivePrice:987654321.25,...(visitor ? {brand:{...product.brand,acceptsOrders:false}} : {})},
        {...product,id:'footer-sale',name:'Indigo Ivory Jacquard Midi Fixture',thumbnail:squareCover,images:[{url:squareCover}],price:123456789.25,salePrice:87654321.25,effectivePrice:87654321.25,isOnSale:true},
      ];
      if(category) items=items.filter(item=>item.categorySlug===category);
      if(query) items=items.filter(item=>item.name.toLowerCase().includes(query));
      if(url.searchParams.get('sortBy')==='price_asc') items.sort((a,b)=>a.price-b.price);
      const scopedItems=items.map(scopedProduct);
      if(distinctCatalogScope&&query==='owner')scopedItems.push({...product,id:'foreign-product',name:'Owner foreign product'});
      return ok({catalogScope,items:scopedItems,total:scopedItems.length,hasNextPage:false,nextCursor:null});
    }
    if(searchFixture&&path.endsWith('/products/'+product.id))return ok(product);
    if(path.endsWith('/bag/sources/COLLECTION/'+collection.id+'/status'))return ok({
      sourceType:'COLLECTION',sourceId:collection.id,
      collection:{id:collection.id,title:collection.title,priceRange:{min:82000,max:82000,currency:'NGN'}},
      summary:{currency:'NGN',totalPrice:82000},
      products:[{productId:product.id,name:product.name,coverImage:cover,media:[],price:82000,currency:'NGN',
        defaultAction:'OPEN_SELECTOR',availableSizes:['S','M','L'],availableColors:[],canBag:true}],
    });
    if(storeCounts && path.endsWith('/store-collections/user/'+brandId))return ok({items:[collection],hasNextPage:false});
    if(storeCounts && (path.endsWith('/store-collections/'+collection.id)||path.endsWith('/collections/'+collection.id)))return ok(collection);
    if(path.endsWith('/products/categories'))return ok([{id:'cat-1',slug:'outerwear',name:'Outerwear',description:null},...(storeCounts?[{id:'cat-2',slug:'dresses',name:'Dresses & Gowns',description:null}]:[])]);
    if(upgradeFixture&&path.endsWith('/brands/'+brandId+'/customer-settings'))return ok({tierKey:'FREE',canUpgrade:true,canConfigureCustomers:false,customerMinimumOrders:1,effectiveMinimumOrders:1,serverNow:'2026-12-27T00:00:00Z'});
    if(upgradeFixture&&path.endsWith('/brands/'+brandId+'/subscription'))return ok({subscription:null,tiers:[],invoices:[],serverNow:'2026-12-27T00:00:00Z'});
    if(path.endsWith('/brands/'+brandId))return ok(brand);
    if(path.includes('/private-access/my-states'))return ok([]);
    if(path.includes('/designs/user/')||path.includes('/collections/user/')){
      return ok({items:path.includes('/designs/user/')&&!url.searchParams.has('onlyDeleted')?(visitor?[visitorDesign]:ownerStates?[design,pendingDesign,failedDesign]:[design]):[],hasNextPage:false});
    }
    if(path.endsWith('/collections/market') && visitor) return ok({
      items:[{id:'media-01',collectionId:'design-01',designId:'design-01',legacyCollectionId:'design-01',entityType:'DESIGN',coverMediaId:'media-01',mediaType:'POST_IMAGE',mediaUrl:cover,width:400,height:520,createdAt:'2026-11-01T00:00:00Z',collection:{id:'design-01',title:visitorDesign.title,description:'Fixture details',tags:[],minPrice:visitorDesign.minPrice,owner:{id:brandId,brandName:'Fixture Atelier',username:'fixtureatelier'}},commentsCount:8,threadsCount:4}],
      hasNextPage:false,hasMore:false,nextCursor:null,anchorIncluded:true,exhaustedReason:'NONE',
    });
    if(path.endsWith('/comments-unified')) return ok({items:[],hasNextPage:false,endCursor:null});
    if(path.includes('/draft'))return ok({items:ownerStates?[draftDesign]:[],hasNextPage:false});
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

for(const [width,guest,visitor] of [[390,true,true]] as const){
  test(`All Collections geometry diagnostic at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:'reduce'});
    await installOwnerMocks(page,visitor,false,true,guest,'light');
    const publicCollection={id:'collection-01',entityType:'COLLECTION',title:'Fixture Collection',description:'Synthetic collection',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,ownerId:brandId,owner:{id:brandId},coverImage:cover,itemCount:2};
    const listing=[publicCollection,{...publicCollection,id:'private-collection',title:'Private fixture collection',visibility:'PRIVATE'},{...publicCollection,id:'draft-collection',title:'Draft fixture collection',status:'DRAFT',publicationStatus:'DRAFT'}];
    await page.route(new RegExp('/store-collections/user/'+brandId+'(?:\\?|$)'),route=>{
      if(route.request().method()!=='GET')return route.fallback();
      return route.fulfill({status:200,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},contentType:'application/json',body:JSON.stringify({statusCode:200,data:{items:listing,hasNextPage:false}})});
    });
    const collectionReads:string[]=[],writes:string[]=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(req.method()==='GET'&&/\/(?:store-collections|collections)\/(?:collection-01|private-collection|draft-collection)$/.test(path))collectionReads.push(path.split('/').at(-1)!);
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/saved/check/batch')&&/\/(?:bag|cart|orders|checkout|payments|saved|collections|store-collections)(?:\/|$)/.test(path))writes.push(path);
    });
    await page.goto('/profile/'+brandId+'?tab=Store&storeView=collections');
    await dismissConsent(page);
    const main=page.locator('main'),listHeading=main.getByRole('heading',{name:'All Collections',exact:true});
    const card=main.getByRole('button').filter({hasText:'Fixture Collection'}).first();
    await expect(listHeading).toBeVisible({timeout:30000});
    await expect(card).toBeVisible();
    await expect(main.getByText('Private fixture collection',{exact:true})).toHaveCount(0);
    await expect(main.getByText('Draft fixture collection',{exact:true})).toHaveCount(0);
    const url=page.url();
    for(const activation of ['text']){
      // Reveal the exact activation target, not merely a visible portion of
      // the card. A portrait cover can be visible while the title is still
      // below the viewport and the fixed mobile dock.
      const target=activation==='text'?card.getByText('Fixture Collection',{exact:true})
        :activation==='cover'?card.getByRole('img',{name:'Fixture Collection'}):card;
      const usableViewport=async()=>{
        const visibleDock=page.locator('nav[aria-label="Primary navigation"] .island-dock-pill:visible');
        const dock=await visibleDock.count()?await visibleDock.last().boundingBox():null;
        return {top:150,bottom:Math.min(page.viewportSize()!.height-24,dock?dock.y-12:Infinity)};
      };
      const visibleTargetCenter=async()=>{
        const box=await target.boundingBox(),usable=await usableViewport();
        const center=box?box.y+box.height/2:null;
        return {center,usable,visible:center!==null&&center>=usable.top&&center<=usable.bottom};
      };
      await page.mouse.move(width/2,400);
      for(let attempt=0;attempt<8;attempt++){
        const state=await visibleTargetCenter();
        if(state.visible)break;
        const delta=state.center===null?250:Math.round(state.center-(state.usable.top+state.usable.bottom)/2);
        await page.mouse.wheel(0,Math.max(-350,Math.min(350,delta)));
        await page.waitForTimeout(200);
      }
      expect((await visibleTargetCenter()).visible,`Reveal ${activation} within the unobstructed viewport`).toBe(true);

      const stats=await target.evaluate(async node=>{
        const samples:Array<{rect:number[], rounded:number[], hit:string|null, chains:unknown[]}>=[];
        for(let i=0;i<120;i++){
          await new Promise<void>(done=>requestAnimationFrame(()=>done()));
          const r=node.getBoundingClientRect();
          const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          const chains:unknown[]=[];
          for(let p:Element|null=node;p;p=p.parentElement){
            const c=getComputedStyle(p);const b=p.getBoundingClientRect();
            chains.push({name:p.tagName,role:p.getAttribute('role'),rect:[b.x,b.y,b.width,b.height],scroll:[p.scrollTop,p.scrollLeft],transform:c.transform,animation:c.animationName,transition:c.transitionProperty, animations:p.getAnimations().map(a=>({state:a.playState,time:a.currentTime}))});
          }
          const rect=[r.x,r.y,r.width,r.height];
          samples.push({rect,rounded:rect.map(Math.round),hit:hit?.outerHTML.slice(0,200)??null,chains});
        }
        return {uniqueRects:[...new Set(samples.map(s=>JSON.stringify(s.rect)))],rounded:[...new Set(samples.map(s=>JSON.stringify(s.rounded)))],hit:[...new Set(samples.map(s=>s.hit))],first:samples[0],last:samples.at(-1),dpr:devicePixelRatio,zoom:visualViewport?.scale};
      });
      console.log('W560_GEOMETRY',JSON.stringify(stats));
      const upstream=await target.evaluate(async node=>{
        const root=node.closest('main')!;
        const descendants=[root,...root.querySelectorAll('*')].filter(e=>e instanceof HTMLElement||e instanceof SVGElement);
        const snapshots=new Map<Element,Set<string>>();
        const mutations=new Map<string,number>();
        const describe=(e:Element)=>({tag:e.tagName,classes:e.getAttribute('class')?.slice(0,300),text:e.textContent?.trim().slice(0,60),role:e.getAttribute('role')});
        const observer=new MutationObserver(records=>{
          for(const r of records){const key=JSON.stringify({type:r.type,attr:r.attributeName,node:describe(r.target as Element)});mutations.set(key,(mutations.get(key)??0)+1);}
        });
        observer.observe(root,{attributes:true,childList:true,subtree:true,attributeFilter:['style','class']});
        for(let i=0;i<30;i++){
          await new Promise<void>(done=>requestAnimationFrame(()=>done()));
          for(const e of descendants){
            const rect=e.getBoundingClientRect(),c=getComputedStyle(e);
            const key=JSON.stringify({x:rect.x,y:rect.y,w:rect.width,h:rect.height,font:c.fontSize,line:c.lineHeight,padding:c.padding,margin:c.margin,scale:c.scale,width:c.width,height:c.height});
            if(!snapshots.has(e))snapshots.set(e,new Set());
            snapshots.get(e)!.add(key);
          }
        }
        observer.disconnect();
        const changes=[...snapshots.entries()].filter(([el,values])=>values.size>1).map(([el,values])=>({node:describe(el),parent:el.parentElement?describe(el.parentElement):null,values:[...values].slice(0,5)}));
        const heightChanges=changes.filter(({values})=>new Set(values.map(v=>JSON.parse(v).h)).size>1);
        const contentChanges=changes.filter(({values})=>new Set(values.map(v=>{const {y,x,...rest}=JSON.parse(v);return JSON.stringify(rest)})).size>1);
        return {heightChanges:heightChanges.slice(0,70),contentChanges:contentChanges.slice(0,70),mutations:[...mutations.entries()].sort((a,b)=>b[1]-a[1]).slice(0,40),total:changes.length};
      });
      console.log('W560_UPSTREAM',JSON.stringify(upstream));
      const positionHandle=await page.evaluateHandle(()=>({clicks:0,pointerDown:0}));
      await card.evaluate((node,position)=>{
        node.addEventListener('click',()=>{position.clicks++;},{capture:true});
        node.addEventListener('pointerdown',()=>{position.pointerDown++;},{capture:true});
      },positionHandle);
      let clickError:string|null=null;
      try{await target.click({timeout:4000});}catch(e){clickError=String(e);}
      console.log('W560_CLICK',JSON.stringify({clickError,events:await positionHandle.jsonValue(),url:page.url()}));
      await positionHandle.dispose();
    }
    expect(writes).toEqual([]);
  });
}
