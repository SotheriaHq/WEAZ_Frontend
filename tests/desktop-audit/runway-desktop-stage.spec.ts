import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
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
  collection:{id:'col-'+(index+1),title,description:index===1?'A longer detailed description of the handwoven textile and tailoring, shown without shifting the stage.':'Editorial fixture.',tags:[tags[index]],minPrice:75000+index*10000,owner:{id:'brand-1',brandName:'Fixture Atelier',username:'fixtureatelier'}},
  commentsCount:index,threadsCount:0,
}));

async function installMocks(page:Page, longDescription = false) {
  await page.addInitScript(() => {
    const consent = JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,updatedAt:'2026-11-25T00:00:00Z'});
    localStorage.setItem('aru.consent.v1',consent);
    localStorage.setItem('wiez.consent',consent);
    localStorage.setItem('theme','light');
    localStorage.setItem('wiez.theme','light');
  });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(req.resourceType()))) return route.continue();
    const headers = {'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers'] ?? 'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS') return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/profile')) return route.fulfill({status:401,headers,contentType:'application/json',body:JSON.stringify({message:'Unauthorized'})});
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
      const visible=longDescription ? items.map(item => item.designId === 'col-1' ? {...item,collection:{...item.collection,description:'A detailed construction note. '.repeat(70)+'The final full sentence.'}} : item) : items;
      return ok({items:visible,hasNextPage:false,hasMore:false,nextCursor:null,anchorIncluded:Boolean(anchor&&items.length),exhaustedReason:'NONE'});
    }
    const detail=path.match(/\/(?:designs|collections)\/(col-\d+)$/);
    if(detail){
      const index=raw.findIndex(item=>item.collectionId===detail[1]);
      if(index>=0)return ok({id:detail[1],domain:'DESIGN',title:titles[index],medias:[{id:raw[index].id,mediaType:'POST_IMAGE',file:{url:image(index)}},...(index===0?[{id:'media-1-angle',mediaType:'POST_IMAGE',file:{url:image(1)}}]:[])]});
    }
    if(path.endsWith('/comments-unified')){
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
}

async function dismissFixtureConsent(page:Page) {
  const reject=page.getByRole('button',{name:'Reject optional'});
  if(await reject.isVisible()) await reject.click();
  await expect(reject).not.toBeVisible();
}


import {sizes,inspect,fenceExternal} from './audit-helper';
for(const viewport of sizes) test('desktop audit Runway '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Runway','/runway',()=>page.getByRole('complementary',{name:'Design information'}).getByRole('heading',{name:'Adire Coat'}).waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Login '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Login','/login',()=>page.getByRole('textbox',{name:/email/i}).first().waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Signup '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Signup','/signup',()=>page.getByText(/Create an account/i).first().waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Forgot-password '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Forgot-password','/forgot-password',()=>page.getByText(/Reset password|Forgot password/i).first().waitFor({state:'visible',timeout:10000})); });
for(const viewport of sizes) test('desktop audit Measurement-guide '+viewport.width,async({page},info)=>{ await page.setViewportSize(viewport); await fenceExternal(page); await installMocks(page); await inspect(page,info,'Measurement-guide','/size-charts',()=>page.getByText(/Measurement|Size Chart/i).first().waitFor({state:'visible',timeout:10000})); });
