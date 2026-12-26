import { expect,test,type Page } from '@playwright/test';
const origin='http://127.0.0.1:4197';
const key='new-designers-to-watch';
const image='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#8159ab"/></svg>');
const items=Array.from({length:14},(_,i)=>{
  const id=`11111111-1111-4111-8111-${String(i+1).padStart(12,'0')}`;
  return {id,sourceId:id,sourceType:'BRAND',entityType:'BRAND',title:`Fixture Designer ${i+1}`,brand:{id,name:`Fixture Designer ${i+1}`,logoUrl:image},media:{url:image,thumbnailUrl:image,type:'IMAGE',alt:`Fixture Designer ${i+1}`},createdAt:'2026-12-01T12:00:00Z'};
});
const section={key,title:'New Designers to Watch',subtitle:'Newer open stores',template:'RAIL',layout:'BRAND_RAIL',sourceType:'BRAND',items,viewAll:{enabled:true,label:'View all',availableSorts:['newest']}};
const other={...section,key:'other-brands',title:'Other Designers',items:items.slice(0,2)};
async function mocks(page:Page){
  await page.addInitScript(()=>localStorage.setItem('aru.consent.v1',JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,updatedAt:'2026-11-25T00:00:00Z'})));
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname;
    if(url.origin===origin&&['document','script','stylesheet','font','image'].includes(request.resourceType()))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':request.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh'))return route.fulfill({status:401,headers,contentType:'application/json',body:'{"message":"Unauthorized"}'});
    if(path.endsWith('/market/page'))return ok({generatedAt:'2026-12-26T12:00:00Z',epoch:'fixture',metadata:{partial:false},sections:[section,other]});
    if(path.endsWith('/market/catalog'))return ok({items:[],pagination:{hasNextPage:false,nextCursor:null},availableSorts:['newest'],sort:{requested:null,effective:'newest'},meta:{fallbackReason:null},total:0});
    if(path.endsWith('/market/sections/'+key))return ok({section:{...section,pagination:{hasNextPage:false,nextCursor:null}},items,availableSorts:['newest'],sort:{requested:null,effective:'newest'},meta:{fallbackReason:null},total:items.length});
    if(path.endsWith('/market/facets'))return ok({categories:[],audience:[],brands:[],tags:[],colors:[],sizes:[],fulfilment:[],onSale:[],inStockOnly:[],dimensions:{}});
    if(url.origin!==origin&&['image','media','font'].includes(request.resourceType()))return route.abort();
    if(!['GET','HEAD'].includes(request.method()))return route.fulfill({status:204,headers});
    return ok({});
  });
}
for(const width of [320,390,1440]){
  test(`New Designers tail is the only View all and remains keyboard reachable at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:850});await page.emulateMedia({reducedMotion:'reduce'});await mocks(page);await page.goto('/market');
    const banner=page.getByRole('button',{name:'Reject optional'});if(await banner.isVisible())await banner.click();
    const region=page.getByRole('region',{name:'New Designers to Watch'});await expect(region).toBeVisible({timeout:30_000});
    const tail=region.getByRole('link',{name:/View all/i});await expect(tail).toHaveCount(1);await expect(tail).toHaveAttribute('href',`/market/sections/${key}`);
    const rail=region.getByRole('list',{name:'New Designers to Watch'});await expect(rail.getByRole('listitem').last().getByRole('link',{name:/View all/i})).toHaveCount(1);
    await expect(page.getByRole('region',{name:'Other Designers'}).getByRole('link',{name:/View all/i})).toHaveCount(2);
    const cards=rail.locator('[data-market-cell]');const first=cards.first().getByRole('button');const last=cards.last().getByRole('button');
    await first.focus();const before=await region.boundingBox();const docY=await page.evaluate(()=>window.scrollY);
    await first.press('End');await expect(tail).toBeFocused();await expect.poll(()=>rail.evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
    const after=await region.boundingBox();for(const pos of ['x','y','width','height'] as const)expect(Math.abs(after![pos]-before![pos])).toBeLessThanOrEqual(2);
    expect(Math.abs(await page.evaluate(()=>window.scrollY)-docY)).toBeLessThanOrEqual(2);
    await tail.press('ArrowLeft');await expect(last).toBeFocused();await page.keyboard.press('Tab');await expect(tail).toBeFocused();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
    await tail.press('Enter');await expect(page).toHaveURL(new RegExp(`/market/sections/${key}$`));await expect(page.getByRole('heading',{level:1,name:'New Designers to Watch'})).toBeVisible({timeout:20_000});
  });
}
