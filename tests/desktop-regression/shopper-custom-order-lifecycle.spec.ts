import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4199';
const buyerId='11111111-1111-4111-8111-111111111111';
const brandId='22222222-2222-4222-8222-222222222222';
const productionAt='2020-01-01T00:00:00Z', deliveryAt='2099-01-06T00:00:00Z';
const cases=[
  {status:'COMPLETED',label:'Completed',stage:'READY_FOR_DELIVERY',ended:true,schedule:'DUE_SOON'},
  {status:'DISPUTED',label:'Issue under review',stage:null,ended:true,schedule:'OVERDUE'},
  {status:'DELIVERY_ISSUE_REPORTED',label:'Issue under review',stage:'ORDER_PLACED',ended:true,schedule:'DUE_SOON'},
  {status:'REFUND_IN_PROGRESS',label:'Refund in progress',stage:null,ended:true,schedule:'CLOSED'},
  {status:'IN_PRODUCTION',label:'Design mode',stage:'DESIGN_MODE',ended:false,schedule:'OVERDUE'},
] as const;
const fixtureId=(index:number)=>`33333333-3333-4333-8333-33333333330${index}`;
function orderDetail(index:number){
  const c=cases[index];
  return {id:fixtureId(index),brandId,buyerId,status:c.status,paymentStatus:'PAID',currentProgressStage:c.stage,source:{type:'DESIGN',id:'synthetic-content',title:`Synthetic order ${index+1}`,brandName:'Fixture Atelier',mediaUrls:[]},configurationVersionId:'fixture-config',buyerPriceSummary:{grandTotal:105000,currency:'NGN'},measurementSnapshot:{},promisedProductionAt:productionAt,promisedDeliveryAt:deliveryAt,originalPromisedDeliveryAt:'2020-02-01T00:00:00Z',schedule:{state:c.schedule,expectedProductionAt:productionAt,expectedDeliveryAt:deliveryAt,daysRemaining:1,daysOverdue:8,estimated:false,productionEstimated:false,deliveryEstimated:false,extensionDaysGranted:0},delayDispute:{eligible:!c.ended,basis:'PRODUCTION',reason:c.ended?'NOT_A_LIVE_ORDER':null},progressEvents:[{id:'history-'+index,stage:'DESIGN_MODE',note:'Historical stitching update',changedAt:productionAt}],timelineEvents:[{id:'timeline-'+index,eventType:'ORDER_PLACED',actorType:'BUYER',createdAt:productionAt}],issues:[],extensionRequests:[],disputes:[],createdAt:productionAt};
}

async function installFixture(page:Page,theme:'light'|'dark'){
  const profile={id:buyerId,type:'REGULAR',role:'USER',username:'fixture-shopper',firstName:'Synthetic',lastName:'Shopper',email:'buyer@example.invalid',isEmailVerified:true,gender:'MAN',themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:buyerId,sid:'55555555-5555-4555-8555-555555555555',authVersion:1,role:'USER'})).toString('base64url')+'.sig';
  const forbiddenWrites:string[]=[];
  await page.addInitScript(({profile,theme,token})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',token);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',theme);localStorage.setItem('wiez.theme',theme);
    localStorage.setItem('aru.consent.v1',JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false}));
  },{profile,theme,token});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/profile')||path.endsWith('/auth/me')||path.endsWith('/users/me'))return ok({accessToken:token,user:profile,...profile});
    if(path.endsWith('/custom-orders/messages/summaries')||path.endsWith('/orders/messages/summaries'))return ok({items:[]});
    if(!['GET','HEAD'].includes(req.method())){
      if(/\/(custom-orders|orders|payment|refunds?)(\/|$)/.test(path))forbiddenWrites.push(path);
      return route.abort();
    }
    if(path.endsWith('/custom-orders'))return ok({items:cases.map((_,index)=>{const d=orderDetail(index);return {id:d.id,status:d.status,paymentStatus:d.paymentStatus,currentProgressStage:d.currentProgressStage,sourceType:'DESIGN',sourceId:d.source.id,sourceTitle:d.source.title,brand:{id:brandId,name:'Fixture Atelier'},buyerPriceSummary:d.buyerPriceSummary,createdAt:d.createdAt};}),total:cases.length,page:1,totalPages:1});
    for(let i=0;i<cases.length;i++)if(path.endsWith('/custom-orders/'+fixtureId(i)))return ok(orderDetail(i));
    if(path.endsWith('/store/orders/version'))return ok({version:'fixture'});
    if(path.endsWith('/store/orders'))return ok({items:[],total:0,page:1,totalPages:1});
    if(path.endsWith('/payment-attempts'))return ok([]);
    if(path.includes('/reviews'))return ok({items:[],total:0});
    if(path.includes('/notification'))return ok({items:[],unreadCount:0,total:0});
    if(path.includes('/theme')||path.includes('/preferences'))return ok({theme,themePreference:theme});
    if(path.endsWith('/store/status'))return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
    if(['image','font','media'].includes(req.resourceType()))return route.abort();
    return ok({});
  });
  return forbiddenWrites;
}

for(const [width,theme] of [[390,'dark'],[1440,'light']] as const){
  test(`buyer custom-order canonical states never render inactive production clocks at ${width}px (${theme})`,async({page},info)=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({colorScheme:theme});
    const writes=await installFixture(page,theme);
    for(let index=0;index<cases.length;index++){
      const c=cases[index];
      await page.goto(`/profile?tab=orders&kind=custom&orderId=${fixtureId(index)}`);
      const reject=page.getByRole('button',{name:'Reject optional'});if(await reject.isVisible())await reject.click();
      const hero=page.getByText('Current status',{exact:true}).locator('xpath=..');
      await expect(hero).toContainText(c.label,{timeout:30000});
      const details=page.getByRole('region',{name:'Order progress and details'});
      await expect(details).toBeVisible();
      const promise=details.getByText('Delivery promise',{exact:true}).locator('xpath=..');
      if(c.ended){
        await expect(details.getByRole('heading',{name:'Order status',exact:true}).locator('xpath=..')).toContainText(c.label);
        await expect(details.getByRole('list',{name:'Production stages'})).toHaveCount(0);
        await expect(page.getByText('Production deadline',{exact:true})).toHaveCount(0);
        await expect(page.getByText('Delivery deadline',{exact:true})).toHaveCount(0);
        for(const [label,date] of [['Recorded production promise',productionAt],['Recorded delivery promise',deliveryAt]]){
          const fact=page.getByText(label,{exact:true}).locator('xpath=..');
          const displayed=await page.evaluate(value=>{const d=new Date(value);const m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];return `${d.getDate()} ${m} ${d.getFullYear()}, ${new Intl.DateTimeFormat('en-GB',{hour:'numeric',minute:'2-digit',hour12:true}).format(d)}`;},date);
          await expect(fact).toContainText(displayed);
          await expect(fact).not.toContainText(/Due in|Late by/i);
        }
        await expect(promise).toContainText(c.label);
        await expect(promise).not.toContainText(/days? late|days? left|due today/i);
        await expect(promise).toContainText('Originally');
      }else{
        await expect(details.getByRole('heading',{name:'Production progress',exact:true}).locator('xpath=..')).toContainText('Design mode');
        await expect(details.getByRole('list',{name:'Production stages'}).locator('[aria-current="step"]')).toContainText('Design mode');
        await expect(page.getByText('Production deadline',{exact:true}).locator('xpath=..')).toContainText(/Late by/);
        await expect(page.getByText('Delivery deadline',{exact:true}).locator('xpath=..')).toContainText(/Due in/);
        await expect(promise).toContainText('Production: 8 days late');
        await expect(page.getByRole('button',{name:'Report the delay to ARU'})).toBeVisible();
      }
      const activity=details.getByText('Order activity',{exact:true});await activity.click();
      await expect(details.getByText('Historical stitching update',{exact:true})).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({path:info.outputPath(`order-${index+1}.png`),fullPage:width===1440});
    }
    expect(writes).toEqual([]);
  });
}
