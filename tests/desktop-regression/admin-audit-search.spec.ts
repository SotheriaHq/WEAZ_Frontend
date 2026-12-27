import {expect,test} from '@playwright/test';
const origin='http://127.0.0.1:4199', api='https://audit-fixture.invalid';
const profile={id:'11111111-1111-4111-8111-111111111111',type:'REGULAR',role:'SuperAdmin',firstName:'Synthetic',lastName:'Admin',username:'fixture-admin',email:'admin@example.test',isEmailVerified:true};
const visibleLabels: Record<string,string>={ADMIN_DISPUTE_RESOLVE:'Dispute Resolved',ADMIN_BRAND_VERIFY:'Brand Verified'};
const rows=[{id:'fixture-log-1',actorUserId:profile.id,action:'ADMIN_DISPUTE_RESOLVE',targetType:'Order',targetId:'67789266-0000-4000-8000-000000000001',createdAt:'2026-12-01T00:00:00Z'}, {id:'fixture-log-2',actorUserId:profile.id,action:'ADMIN_BRAND_VERIFY',targetType:'Brand',targetId:'dddddddd-0000-4000-8000-000000000001',createdAt:'2026-12-01T00:00:00Z'}];
for(const width of [390,1440]) test(`Audit Log free text finds action and displayed reference without enum errors at ${width}px`,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const queries:string[]=[],writes:string[]=[];const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:profile.id})).toString('base64url')+'.sig';
  await context.addInitScript(({profile,token})=>{localStorage.setItem('ARU_ACCESS_TOKEN',token);localStorage.setItem('ARU_USER',JSON.stringify(profile));localStorage.setItem('theme','light');localStorage.setItem('wiez.theme','light');localStorage.setItem('aru.consent.v1',JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false}));},{profile,token});
  await context.routeWebSocket(/.*/,socket=>socket.close());
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
    if(url.origin===origin&&['GET','HEAD'].includes(method)&&['document','script','stylesheet','font','image','media'].includes(req.resourceType()))return route.continue();
    if(url.protocol==='data:'||url.protocol==='blob:')return route.continue();
    if(url.origin!==api&&url.origin!==origin)return route.abort('blockedbyclient');
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const reply=(status:number,data:unknown)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
    const ok=(data:unknown)=>reply(200,{statusCode:200,message:'OK',data});
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(path.endsWith('/auth/refresh')||path.endsWith('/auth/profile')||path.endsWith('/users/me'))return ok({accessToken:token,user:profile,...profile});
    if(!['GET','HEAD'].includes(method)){if(path.includes('/telemetry'))return ok({});writes.push(path);return reply(403,{message:'Synthetic fixture denies write'});}
    if(path.endsWith('/admin/audit-logs')){
      if(url.searchParams.has('action'))return reply(400,{message:'Validation failed (enum string is expected)'});
      const q=url.searchParams.get('q')??'';queries.push(q);
      if(q==='invalid fixture')return reply(400,{message:'Validation failed (enum string is expected)'});
      return ok({items:rows.filter(row=>!q||row.action.toLowerCase().includes(q.toLowerCase())||visibleLabels[row.action].toLowerCase().includes(q.toLowerCase())||row.targetId.includes(q)),nextCursor:undefined});
    }
    if(path.includes('/notifications'))return ok({items:[],count:0,unreadCount:0});
    return ok({});
  });
  await page.goto('/admin/audit');const reject=page.getByRole('button',{name:'Reject optional'});if(await reject.isVisible())await reject.click();
  const search=page.getByRole('textbox',{name:'Search audit logs'});
  await expect(page.getByText('Dispute Resolved',{exact:true})).toBeVisible({timeout:30000});
  await expect(page.getByText('Brand Verified',{exact:true})).toBeVisible();
  for(const q of ['dispute','Dispute Resolved','ADMIN_DISPUTE_RESOLVE','67789266']){await search.fill(q);await expect.poll(()=>queries.at(-1)).toBe(q);await expect(page.getByText('Dispute Resolved',{exact:true})).toBeVisible();await expect(page.getByText('Brand Verified',{exact:true})).toHaveCount(0);}
  await search.fill('Brand Verified');await expect.poll(()=>queries.at(-1)).toBe('Brand Verified');await expect(page.getByText('Brand Verified',{exact:true})).toBeVisible();await expect(page.getByText('Dispute Resolved',{exact:true})).toHaveCount(0);
  await search.fill('missing');await expect(page.getByText('No audit logs found')).toBeVisible();
  await page.getByRole('button',{name:'Clear filter'}).click();await expect(page.getByText('Brand Verified',{exact:true})).toBeVisible();
  await search.fill('invalid fixture');await expect(page.getByRole('alert')).toHaveText('Check your search and try again.');
  await expect(page.getByText(/Validation failed|enum string/i)).toHaveCount(0);await expect(page.getByText('Dispute Resolved',{exact:true})).toHaveCount(0);
  expect(writes).toEqual([]);
});
