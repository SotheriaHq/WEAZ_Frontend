import { expect, test, type Page } from '@playwright/test';

const origin='http://127.0.0.1:4181';
const brandId='11111111-1111-4111-8111-111111111111';
const story='Fixture Atelier creates bespoke Nigerian garments using careful weaving and hand finishing. This is a synthetic brand story used for layout verification.';
const cover='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/><path d="M80 140 L160 80 L200 130 L240 80 L320 140 L280 400 L120 400 Z" fill="#65465e"/></svg>');
const banner='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="280"><rect width="1000" height="280" fill="#fdfdfd"/></svg>');
const user={id:brandId,type:'BRAND',role:'USER',email:'private-fixture@example.com',firstName:'Fixture',lastName:'Owner',username:'fixtureatelier',brandFullName:'Fixture Atelier',bannerImage:`${origin}/fixture-owner-banner.svg`,profileImage:`${origin}/fixture-owner-logo.svg`,brandDescription:story,brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['adire','a-long-specialty-without-spaces'],storeId:brandId,activeBrandId:brandId,isEmailVerified:true,isVerifiedBrand:true,verificationBadgeVisible:true,gender:'MAN',brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}]};
const brand={id:brandId,brandFullName:'Fixture Atelier',brandName:'Fixture Atelier',username:'fixtureatelier',description:story,tags:user.brandTags,country:'Nigeria',state:'Lagos',city:'Lagos',storeStatus:'OPEN',isStoreOpen:true,verified:true,verificationBadgeVisible:true,bannerImage:`${origin}/fixture-owner-banner.svg`,logoImage:`${origin}/fixture-owner-logo.svg`,socialLinks:{website:'https://example.com'},contactInfo:{phone:'+2348000000000',businessType:'Designer'}};
const categoryId='category-1';
const garment='Embroidered festival outerwear with layered sleeves';
const collection='Ceremony collection with a deliberately long full name';
const types=[{id:'type-1',slug:'outerwear',name:garment,categoryId},{id:'type-2',slug:'jackets',name:'Jacket',categoryId}];

type ReplacementFixture = { mode:'failure'|'success'|'lost'|'append'|'stale'|'concurrent'|'pendingCover', coverWrites:number, releaseCover?:()=>void, reorderMode?:'success'|'conflict', reorders?:Array<{mediaIds:string[];expectedMediaIds:string[]}>, posts:string[], deletes:string[], otherWrites:string[], reads:number, media:Array<{id:string;fileUploadId:string;url:string;viewSlot:string;isPrimary:boolean}> };
const replacementProduct='11111111-1111-4111-8111-111111111181';
const oldFront='11111111-1111-4111-8111-111111111182';
const oldBack='11111111-1111-4111-8111-111111111183';
const newFront='11111111-1111-4111-8111-111111111184';
const otherFront='11111111-1111-4111-8111-111111111185';
const frontUrl=origin+'/fixture-owner-front.svg',backUrl=origin+'/fixture-owner-back.svg',newUrl=origin+'/fixture-owner-new.svg';
function replacementFixture(mode:ReplacementFixture['mode']):ReplacementFixture{
  return {mode,coverWrites:0,posts:[],deletes:[],otherWrites:[],reads:0,media:[
    {id:oldFront,fileUploadId:oldFront,url:frontUrl,viewSlot:'FRONT',isPrimary:true},
    {id:oldBack,fileUploadId:oldBack,url:backUrl,viewSlot:'BACK',isPrimary:false},
  ]};
}
async function installOwnerMocks(page:Page,theme:'light'|'dark'='light',textileFixture=false,replacement?:ReplacementFixture){
  const themedUser={...user,themePreference:theme};
  const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({sub:brandId})).toString('base64url')+'.sig';
  await page.addInitScript(({profile,tokenValue,themeValue})=>{
    localStorage.setItem('ARU_ACCESS_TOKEN',tokenValue);
    localStorage.setItem('ARU_USER',JSON.stringify(profile));
    localStorage.setItem('theme',themeValue);
    localStorage.setItem('wiez.theme',themeValue);
  },{profile:themedUser,tokenValue:token,themeValue:theme});
  await page.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());const path=url.pathname;
    if(path==='/fixture-owner-banner.svg'||path==='/fixture-owner-logo.svg'||['/fixture-owner-front.svg','/fixture-owner-back.svg','/fixture-owner-new.svg'].includes(path)){
      const source=path.includes('banner')?banner:cover;
      return route.fulfill({status:200,contentType:'image/svg+xml',body:decodeURIComponent(source.slice(source.indexOf(',')+1))});
    }
    if(url.protocol==='data:'||(url.origin===origin&&['document','script','stylesheet','font','image','media'].includes(req.resourceType())))return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':replacement?'GET,POST,DELETE,PATCH,OPTIONS':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok=(data:unknown)=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(replacement && path.endsWith('/products/'+replacementProduct) && req.method()==='GET'){
      replacement.reads++;
      return ok({id:replacementProduct,title:'Synthetic persisted media test',name:'Synthetic persisted media test',status:'DRAFT',publicationStatus:'DRAFT',brandId,price:10000,currency:'NGN',stock:1,gender:'EVERYBODY',categoryId,categoryTypeId:'type-1',media:replacement.media,mediaIds:replacement.media.map(m=>m.id),images:replacement.media.map(m=>m.url),thumbnail:replacement.media.find(m=>m.isPrimary)?.url});
    }
    if(replacement && path.endsWith('/products/'+replacementProduct+'/media') && req.method()==='POST'){
      const body=req.postData()??'';
      replacement.posts.push(body);
      if(replacement.mode==='failure')return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic upload unavailable'})});
      if(replacement.mode==='append'){
        if(!body.includes('name="replaceMediaId"') && /name="viewSlot"\r?\n\r?\nLEFT_SIDE/.test(body)){
          replacement.media.push({id:newFront,fileUploadId:newFront,url:newUrl,viewSlot:'LEFT_SIDE',isPrimary:false});
        }
        return ok({id:newFront,url:newUrl,viewSlot:'LEFT_SIDE'});
      }
      if(replacement.mode==='stale'){
        replacement.media=replacement.media.map(m=>m.id===oldFront?{...m,id:otherFront,fileUploadId:otherFront,url:newUrl}:m);
        return route.fulfill({status:409,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic CAS conflict'})});
      }
      const old=replacement.media.find(m=>m.id===oldFront);
      if(old && /name="replaceMediaId"\r?\n\r?\n11111111-1111-4111-8111-111111111182/.test(body)){
        replacement.media=replacement.media.map(m=>m.id===oldFront?{...m,id:newFront,fileUploadId:newFront,url:newUrl}:m);
      }
      if(replacement.mode==='lost')return route.abort('connectionreset');
      if(replacement.mode==='concurrent'){
        replacement.media=[...replacement.media].reverse().map(m=>({...m,isPrimary:m.id===oldBack}));
      }
      return ok({id:newFront,url:newUrl,viewSlot:'FRONT'});
    }
    if(replacement?.reorderMode && path.endsWith('/products/'+replacementProduct+'/media/reorder') && req.method()==='PATCH'){
      const body=req.postDataJSON() as {mediaIds:string[];expectedMediaIds:string[]};
      replacement.reorders!.push(body);
      if(replacement.reorderMode==='conflict')return route.fulfill({status:409,headers,contentType:'application/json',body:JSON.stringify({message:'Synthetic reorder conflict'})});
      const current=replacement.media.map(m=>m.id);
      if(JSON.stringify(current)!==JSON.stringify(body.expectedMediaIds) || body.mediaIds.length!==current.length ||
        new Set(body.mediaIds).size!==current.length || body.mediaIds.some(id=>!current.includes(id)) ||
        body.mediaIds[0]!==replacement.media.find(m=>m.isPrimary)?.id)
        return route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({message:'Invalid reorder'})});
      replacement.media=body.mediaIds.map(id=>replacement.media.find(m=>m.id===id)!);
      return ok({success:true});
    }
    if(replacement?.mode==='pendingCover' && path.endsWith('/products/'+replacementProduct+'/media/'+oldBack+'/primary') && req.method()==='PATCH'){
      replacement.coverWrites++;
      await new Promise<void>(resolve=>{replacement.releaseCover=resolve;});
      replacement.media=replacement.media.map(m=>({...m,isPrimary:m.id===oldBack}));
      return ok({});
    }
    if(replacement && path.endsWith('/products/'+replacementProduct+'/media/'+oldFront) && req.method()==='DELETE'){
      replacement.deletes.push(path);
      replacement.media=replacement.media.filter(m=>m.id!==oldFront).map((m,i)=>({...m,isPrimary:i===0}));
      return ok({});
    }
    if(replacement && !['GET','HEAD','OPTIONS'].includes(req.method())&&!path.endsWith('/auth/refresh')){
      if(path.includes('/products/'+replacementProduct))replacement.otherWrites.push(req.method()+' '+path);
      return route.abort();
    }
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me'))return ok({accessToken:token,user:themedUser,...themedUser});
    if(path.endsWith('/users/me/preferences'))return ok({themePreference:theme});
    if(path.endsWith('/store/status'))return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/categories'))return ok([{id:categoryId,slug:'outerwear',name:'Outerwear',types,subCategories:types,subcategories:types}]);
    if(path.endsWith('/categories/filters'))return ok(textileFixture?[{id:'dim-fabric',slug:'fabric',name:'Fabric',isMulti:true,appliesTo:['PRODUCT'],values:[{id:'fabric-adire',slug:'adire',name:'Adire'}]},{id:'dim-color',slug:'color-family',name:'Color Family',isMulti:true,appliesTo:['PRODUCT'],values:[{id:'color-blue',slug:'blue',name:'Blue'},{id:'color-white',slug:'white',name:'White'},{id:'color-multi',slug:'multicolor',name:'Multicolor'}]}]:[]);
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
async function noHorizontalOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(3);
}
const path='/studio/store/products/new';
const steps=['Upload product media','What is it? and garment type','Pricing & go-live status'];
for(const width of [320,360,390]){
  test(`product guide fits and skips at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:740});
    await installOwnerMocks(page);
    await page.goto(path);
    await dismissConsent(page);
    for(const [index,step] of steps.entries()){
      const dialog=page.getByRole('dialog',{name:`Guide: ${step}`});
      const skip=dialog.getByRole('button',{name:'Skip tour'});
      await expect(skip).toBeVisible({timeout:20000});
      const bounds=(await skip.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.y+bounds.height).toBeLessThanOrEqual(740);
      await skip.click({trial:true});
      await noHorizontalOverflow(page);
      await page.screenshot({path:info.outputPath(`step-${index+1}-${width}.png`),animations:'disabled'});
      if(index < steps.length-1) await dialog.getByRole('button',{name:/^Next/}).click();
      else await skip.click();
    }
    await expect(page.getByRole('dialog',{name:/^Guide:/})).toHaveCount(0);
    const footer=page.locator('footer[aria-label="Product form actions"]');
    await expect(footer.getByRole('button',{name:/Continue to Review/})).toBeVisible();
    const surface=await footer.evaluate(element=>{
      const computed=getComputedStyle(element);
      return {background:computed.backgroundColor,image:computed.backgroundImage,shadow:computed.boxShadow,border:computed.borderTopWidth,blur:computed.backdropFilter};
    });
    expect(surface.background).toBe('rgba(0, 0, 0, 0)');
    expect(surface.image).toContain('rgb(248, 250, 252)');
    expect(surface.shadow).toBe('none');
    expect(surface.border).toBe('0px');
    expect(surface.blur).toBe('none');
    const cancel=footer.getByRole('button',{name:'Cancel'});
    await cancel.click({trial:true});
    const box=(await cancel.boundingBox())!;
    expect(box.y+box.height).toBeLessThanOrEqual(740-75);
    const draft=(await footer.getByRole('button',{name:'Save as Draft',exact:true}).boundingBox())!;
    const next=(await footer.getByRole('button',{name:'Continue to Review',exact:true}).boundingBox())!;
    expect(Math.abs(draft.y-next.y)).toBeLessThanOrEqual(2);
    await page.screenshot({path:info.outputPath(`footer-${width}.png`),animations:'disabled'});
  });
  test(`product fields preserve full choice and do not overflow at ${width}px`,async({page},info)=>{
    await page.setViewportSize({width,height:740});
    await installOwnerMocks(page);
    await page.goto(path);
    await dismissConsent(page);
    await page.getByRole('dialog',{name:`Guide: ${steps[0]}`}).getByRole('button',{name:'Skip tour'}).click();
    const audience=page.getByRole('button',{name:'Who is it for?'});
    await audience.click();
    const option=page.getByRole('listbox',{name:'Who is it for?'}).locator('[role=option][aria-selected=false]').first();
    const audienceText=await option.innerText();
    await option.click();
    await expect(audience).toContainText(audienceText.trim().replace(/✓/g,'').trim());
    await expect(audience).toContainText('✓');
    await page.getByRole('button',{name:'What is it?'}).click();
    await page.getByRole('option',{name:/^Outerwear/}).click();
    const type=page.getByRole('button',{name:'Garment type'});
    await type.click();
    await page.getByRole('option',{name:garment}).click();
    await expect(type).toContainText(garment);
    await expect(type).toContainText('✓');
    const group=page.getByRole('button',{name:'Collection (optional)'});
    await group.click();
    await page.getByRole('option',{name:collection}).click();
    await expect(group).toContainText(collection);
    await expect(group).toContainText('✓');
    const hashtag=page.getByPlaceholder('Add hashtag...');
    await expect(hashtag).toBeVisible();
    await hashtag.fill('fixtureweave');
    await expect(hashtag).toHaveCSS('box-shadow','none');
    await expect(hashtag).toHaveCSS('border-bottom-width','0px');
    await expect(hashtag).toHaveCSS('outline-style','none');
    await expect(hashtag).toHaveCSS('transform','none');
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`selected-${width}.png`),animations:'disabled'});
  });
}

for(const {width,theme,embedded} of [{width:390,theme:'light' as const,embedded:false},{width:390,theme:'dark' as const,embedded:false},{width:1440,theme:'light' as const,embedded:false},{width:1440,theme:'dark' as const,embedded:false},{width:390,theme:'light' as const,embedded:true}]){
  test(`product action footer blends with ${theme} page at ${width}px embedded=${embedded}`,async({page},info)=>{
    await page.setViewportSize({width,height:820});
    await page.emulateMedia({colorScheme:theme});
    await installOwnerMocks(page,theme);
    await page.goto(embedded ? path+'?surface=mobile-app&theme='+theme : path);
    await dismissConsent(page);
    const guide=page.getByRole('dialog',{name:/^Guide:/});
    await expect(guide).toBeVisible({timeout:20000});
    await guide.getByRole('button',{name:'Skip tour'}).click();
    const footer=page.locator('footer[aria-label="Product form actions"]');
    await expect(footer).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    await footer.scrollIntoViewIfNeeded();
    const css=await footer.evaluate(element=>{
      const style=getComputedStyle(element);
      const token=style.getPropertyValue('--surface-primary').trim();
      const sample=document.createElement('span');sample.style.backgroundColor=token;element.append(sample);
      const surface=getComputedStyle(sample).backgroundColor;sample.remove();
      return {background:style.backgroundColor,image:style.backgroundImage,shadow:style.boxShadow,border:style.borderTopWidth,blur:style.backdropFilter,surface};
    });
    expect(css.background).toBe('rgba(0, 0, 0, 0)');
    expect(css.surface).toBe(theme==='dark'?'rgb(0, 0, 0)':'rgb(248, 250, 252)');
    expect(css.image).toContain(css.surface);
    expect(css.shadow).toBe('none');
    expect(css.border).toBe('0px');
    expect(css.blur).toBe('none');
    const cancel=footer.getByRole('button',{name:'Cancel'});
    await cancel.click({trial:true});
    await cancel.focus();
    await expect(cancel).toBeFocused();
    const controls=await footer.getByRole('button').all();
    for(const control of controls){
      const geometry=await control.evaluate(el=>({contentFits:el.scrollWidth<=el.clientWidth+1,box:el.getBoundingClientRect().toJSON(),textOverflow:getComputedStyle(el).textOverflow}));
      expect(geometry.contentFits).toBeTruthy();
      expect(geometry.box.x).toBeGreaterThanOrEqual(0);
      expect(geometry.box.x+geometry.box.width).toBeLessThanOrEqual(width+1);
      expect(geometry.textOverflow).not.toBe('ellipsis');
    }
    await noHorizontalOverflow(page);
    await page.screenshot({path:info.outputPath(`blended-footer-${theme}-${width}.png`),animations:'disabled'});
  });
}

test('bulk sizes replace the untouched Add Colorway seed and readiness counts only completed unique options', async ({page}) => {
  await page.setViewportSize({width:390,height:820});
  await installOwnerMocks(page);
  await page.goto(path);
  await dismissConsent(page);
  await page.getByRole('dialog',{name:/^Guide:/}).getByRole('button',{name:'Skip tour'}).click();
  await page.getByRole('button',{name:'2 Operations',exact:true}).click();
  const variants = page.locator('#product-variants-section');
  await expect(variants).toBeVisible();
  const addColor = variants.getByRole('button',{name:'+ Add Colorway'});
  if (!(await addColor.isVisible())) await variants.getByRole('button',{name:/Variants/}).click();
  await addColor.click();
  await variants.getByRole('textbox',{name:'Colorway'}).fill('Ink');
  const sizeInputs = variants.getByPlaceholder('Size',{exact:true});
  await expect(sizeInputs).toHaveCount(1);
  await expect(variants).toContainText('0 completed size variants');
  await variants.getByPlaceholder('e.g. S, M, L, XL').fill('XS,S,M,L,XL,XS');
  await variants.getByRole('button',{name:'Add',exact:true}).click();
  await expect(sizeInputs).toHaveCount(5);
  await expect(variants).toContainText('Ready: 5 size variants.');
  await expect(variants).not.toContainText('6 size variants');
  for (const [i,size] of ['XS','S','M','L','XL'].entries()) await expect(sizeInputs.nth(i)).toHaveValue(size);
  const stocks = variants.getByPlaceholder('Stock',{exact:true});
  await expect(stocks).toHaveCount(5);
  for (const input of await stocks.all()) await input.fill('1');
  await expect(variants).toContainText('Total variant stock: 5');
  await sizeInputs.nth(4).fill('');
  await expect(variants).toContainText('4 completed size variants');
  await expect(variants).not.toContainText('Ready:');
  await sizeInputs.nth(4).fill('XS');
  await expect(variants).toContainText('Duplicate variants detected');
  await expect(variants).toContainText('4 completed size variants');
  await sizeInputs.nth(4).fill('XL');
  await expect(variants).toContainText('Ready: 5 size variants.');
});

for(const width of [320,390,1440]){
 test(`complete Adire colorway remains readable and one stock option per size at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:850});await installOwnerMocks(page,'light',true);await page.goto(path);await dismissConsent(page);
  await page.getByRole('dialog',{name:/^Guide:/}).getByRole('button',{name:'Skip tour'}).click();
  await page.getByTestId('product-title-input').fill('Adire Ceremony Garment');
  const details=page.locator('#product-style-details-field');await details.getByText('Color family',{exact:true}).click();
  for(const name of ['Blue','White','Multicolor'])await details.getByText(name,{exact:true}).click();
  await details.getByText('Fabric',{exact:true}).click();await details.getByText('Adire',{exact:true}).click();
  await expect(details).toContainText('Adire');
  await page.getByRole('button',{name:'2 Operations',exact:true}).click();const variants=page.locator('#product-variants-section');
  const add=variants.getByRole('button',{name:'+ Add Colorway'});if(!(await add.isVisible()))await variants.getByRole('button',{name:/Variants/}).click();await add.click();
  const colorway=variants.getByRole('textbox',{name:'Colorway',exact:true});const label='Indigo / White Adire hand-dyed';await colorway.fill(label);await expect(colorway).toHaveValue(label);
  expect((await colorway.boundingBox())!.width).toBeGreaterThan(145);await noHorizontalOverflow(page);
  await colorway.fill('A'.repeat(41));await expect(colorway).toHaveValue('A'.repeat(41));await expect(variants.getByText('Keep each colorway to 40 characters or fewer.',{exact:true})).toBeVisible();await colorway.fill(label);
  const quickSizes=variants.getByPlaceholder('e.g. S, M, L, XL');const addSizes=variants.getByRole('button',{name:'Add',exact:true});
  await quickSizes.fill('M,M');await addSizes.click();
  const sizes=variants.getByPlaceholder('Size',{exact:true});await expect(sizes).toHaveCount(1);await expect(sizes.first()).toHaveValue('M');
  await variants.getByPlaceholder('Stock',{exact:true}).first().fill('1');await expect(variants).toContainText('Total variant stock: 1');await expect(variants).toContainText('Ready: 1 size variant.');
  await quickSizes.fill('XS,M');await addSizes.click();await expect(sizes).toHaveCount(2);await expect(variants).toContainText('Ready: 2 size variants.');
  await quickSizes.fill('S,L,XL,M');await addSizes.click();await expect(sizes).toHaveCount(5);await expect(colorway).toHaveCount(1);await expect(colorway).toHaveValue(label);await expect(variants).toContainText('Ready: 5 size variants.');
  for(const field of await variants.getByPlaceholder('Stock',{exact:true}).all())await field.fill('1');await expect(variants).toContainText('Total variant stock: 5');
  await add.click();const colors=variants.getByRole('textbox',{name:'Colorway',exact:true});await expect(colors).toHaveCount(2);await colors.nth(1).fill('Indigo / Gold Adire');
  await variants.getByPlaceholder('e.g. S, M, L, XL').nth(1).fill('M');await variants.getByRole('button',{name:'Add',exact:true}).nth(1).click();await expect(sizes).toHaveCount(6);
  await expect.poll(async()=>{const values=await variants.locator('[data-product-variant-sku]').allTextContents();return values.length===6&&new Set(values).size===6&&!values.includes('auto-SKU');}).toBe(true);
  await noHorizontalOverflow(page);
 });
}

async function openReplacementEditor(page:Page,fixture:ReplacementFixture){
  await page.setViewportSize({width:1363,height:900});
  await installOwnerMocks(page,'light',false,fixture);
  await page.goto('/studio/store/products/'+replacementProduct+'/edit');
  await dismissConsent(page);
  const guide=page.getByRole('dialog',{name:/^Guide:/});
  if(await guide.isVisible())await guide.getByRole('button',{name:'Skip tour'}).click();
  const front=page.locator('[data-slot="FRONT"]');
  await expect(front.getByRole('img',{name:'Front media'})).toBeVisible({timeout:30000});
  await expect(front).toContainText('Cover');
  return front;
}
async function dropReplacementImage(page:Page,slot='FRONT'){
  const transfer=await page.evaluateHandle(async()=>{
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;
    const ctx=canvas.getContext('2d')!;ctx.fillStyle='#63496d';ctx.fillRect(0,0,80,80);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG fixture failed')),'image/png'));
    const data=new DataTransfer();data.items.add(new File([blob],'synthetic-replacement.png',{type:'image/png'}));return data;
  });
  await page.locator('[data-slot="'+slot+'"]').dispatchEvent('drop',{dataTransfer:transfer});
  await transfer.dispose();
}
test('occupied persisted product slot retains old image and cover when replacement upload fails',async({page})=>{
  const fixture=replacementFixture('failure');
  const front=await openReplacementEditor(page,fixture);
  await dropReplacementImage(page);
  await expect.poll(()=>fixture.posts.length+fixture.deletes.length,{timeout:30000}).toBeGreaterThan(0);
  expect(fixture.deletes).toEqual([]);
  await expect.poll(()=>fixture.posts.length,{timeout:30000}).toBe(1);
  await expect(page.getByText('Preparing and uploading images…')).toHaveCount(0,{timeout:30000});
  expect(fixture.otherWrites).toEqual([]);
  expect(fixture.posts[0]).toMatch(/name="replaceMediaId"\r?\n\r?\n11111111-1111-4111-8111-111111111182/);
  expect(fixture.media.map(m=>m.id)).toEqual([oldFront,oldBack]);
  await expect(front.getByRole('img',{name:'Front media'})).toBeVisible();
  await expect(front).toContainText('Cover');
  await expect(page.locator('p[role="alert"]').filter({hasText:'The original image is still saved'})).toBeVisible();
  await page.reload();
  await expect(front.getByRole('img',{name:'Front media'})).toBeVisible({timeout:30000});
  await expect(front).toContainText('Cover');
});

test('occupied persisted product slot swaps once through CAS and preserves order and cover',async({page})=>{
  const fixture=replacementFixture('success');
  const front=await openReplacementEditor(page,fixture);
  await dropReplacementImage(page);
  await expect.poll(()=>fixture.posts.length,{timeout:30000}).toBe(1);
  await expect(page.getByText('Preparing and uploading images…')).toHaveCount(0,{timeout:30000});
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
  expect(fixture.posts[0]).toMatch(/name="replaceMediaId"\r?\n\r?\n11111111-1111-4111-8111-111111111182/);
  expect(fixture.posts[0]).toMatch(/name="viewSlot"\r?\n\r?\nFRONT/);
  expect(fixture.posts[0]).toMatch(/name="isPrimary"\r?\n\r?\ntrue/);
  expect(fixture.media.map(m=>[m.id,m.isPrimary])).toEqual([[newFront,true],[oldBack,false]]);
  await expect(front.getByRole('img',{name:'Front media'})).toHaveAttribute('src',newUrl);
  await expect(front).toContainText('Cover');
  await page.reload();
  await expect(front.getByRole('img',{name:'Front media'})).toHaveAttribute('src',newUrl,{timeout:30000});
  await expect(front).toContainText('Cover');
});
test('lost persisted replacement response refetches and blocks repeated writes until reopen',async({page})=>{
  const fixture=replacementFixture('lost');
  const front=await openReplacementEditor(page,fixture);
  const reads=fixture.reads;
  await dropReplacementImage(page);
  await expect(page.locator('p[role="alert"]').filter({hasText:'The replacement could not be confirmed'})).toBeVisible({timeout:30000});
  expect(fixture.reads).toBeGreaterThan(reads);
  expect(fixture.posts).toHaveLength(1);
  expect(fixture.media.map(m=>[m.id,m.isPrimary])).toEqual([[newFront,true],[oldBack,false]]);
  await dropReplacementImage(page);
  await expect(page.getByText('Preparing and uploading images…')).toHaveCount(0);
  expect(fixture.posts).toHaveLength(1);
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
  await page.reload();
  await expect(front.getByRole('img',{name:'Front media'})).toHaveAttribute('src',newUrl,{timeout:30000});
  await expect(front).toContainText('Cover');
});

test('ordinary empty product slot upload omits replacement ID and retains existing cover',async({page})=>{
  const fixture=replacementFixture('append');
  const front=await openReplacementEditor(page,fixture);
  await dropReplacementImage(page,'LEFT_SIDE');
  await expect.poll(()=>fixture.posts.length,{timeout:30000}).toBe(1);
  await expect(page.getByText('Preparing and uploading images…')).toHaveCount(0,{timeout:30000});
  expect(fixture.posts[0]).not.toContain('name="replaceMediaId"');
  expect(fixture.posts[0]).toMatch(/name="viewSlot"\r?\n\r?\nLEFT_SIDE/);
  expect(fixture.media.map(m=>[m.id,m.isPrimary])).toEqual([[oldFront,true],[oldBack,false],[newFront,false]]);
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
  await expect(page.locator('[data-slot="LEFT_SIDE"]').getByRole('img',{name:'Left Side media'})).toBeVisible();
  await expect(front).toContainText('Cover');
});

for(const mode of ['stale','concurrent'] as const) test(`persisted replacement ${mode} media change fails closed without another write`,async({page})=>{
  const fixture=replacementFixture(mode);
  await openReplacementEditor(page,fixture);
  const reads=fixture.reads;
  await dropReplacementImage(page);
  await expect(page.locator('p[role="alert"]').filter({hasText:'The replacement could not be confirmed'})).toBeVisible({timeout:30000});
  expect(fixture.reads).toBeGreaterThan(reads+1);
  expect(fixture.posts).toHaveLength(1);
  expect(fixture.posts[0]).toMatch(/name="replaceMediaId"\r?\n\r?\n11111111-1111-4111-8111-111111111182/);
  expect(fixture.media.map(m=>[m.id,m.isPrimary])).toEqual(mode==='stale'?[[otherFront,true],[oldBack,false]]:[[oldBack,true],[newFront,false]]);
  await dropReplacementImage(page);
  const save=page.getByRole('button',{name:'Save Changes',exact:true});
  await expect(save).toBeVisible();
  await save.click();
  await expect(page.getByText('Reopen the product to verify its images before saving.',{exact:true})).toBeVisible();
  expect(fixture.posts).toHaveLength(1);
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
});

test('replacement is refused while an earlier persisted cover write is unresolved',async({page})=>{
  const fixture=replacementFixture('pendingCover');
  await openReplacementEditor(page,fixture);
  const back=page.locator('[data-slot="BACK"]');
  await back.hover();
  await back.getByRole('button',{name:'Set Back as cover'}).click();
  try{
    await expect.poll(()=>Boolean(fixture.releaseCover)).toBe(true);
    await dropReplacementImage(page);
    await expect(page.getByText('Wait for the existing image changes to finish before replacing an image.',{exact:true})).toBeVisible();
    expect(fixture.posts).toEqual([]);
    expect(fixture.deletes).toEqual([]);
    expect(fixture.otherWrites).toEqual([]);
  }finally{
    fixture.releaseCover?.();
  }
  await expect(back).toContainText('Cover');
  expect(fixture.coverWrites).toBe(1);
});

for(const mode of ['success','conflict'] as const) test(`persisted sequence reorder ${mode} keeps four identities, slots and cover`,async({page})=>{
  const fixture=replacementFixture('success');
  fixture.reorderMode=mode;
  fixture.reorders=[];
  const left='11111111-1111-4111-8111-111111111186',right='11111111-1111-4111-8111-111111111187';
  fixture.media.push({id:left,fileUploadId:left,url:newUrl+'?left',viewSlot:'LEFT_SIDE',isPrimary:false},{id:right,fileUploadId:right,url:newUrl+'?right',viewSlot:'RIGHT_SIDE',isPrimary:false});
  const original=fixture.media.map(m=>({...m}));
  const front=await openReplacementEditor(page,fixture);
  const order=page.getByRole('region',{name:'Saved image order'});
  await expect(order.getByRole('listitem')).toHaveCount(4);
  await expect(order.getByRole('button',{name:'Move image 1 later'})).toBeDisabled();
  await order.getByRole('button',{name:'Move image 2 later'}).click();
  await expect.poll(()=>fixture.reorders!.length).toBe(1);
  expect(fixture.reorders![0]).toEqual({expectedMediaIds:[oldFront,oldBack,left,right],mediaIds:[oldFront,left,oldBack,right]});
  if(mode==='success'){
    await expect(order.getByRole('listitem').nth(1)).toContainText('LEFT SIDE');
    expect(fixture.media).toEqual([original[0],original[2],original[1],original[3]]);
    await page.reload();
    await expect(order.getByRole('listitem').nth(1)).toContainText('LEFT SIDE');
    await expect(front).toContainText('Cover');
  }else{
    await expect(page.getByRole('alert').filter({hasText:'Image order could not be confirmed.'})).toBeVisible();
    await expect(order.getByRole('listitem').nth(1)).toContainText('BACK');
    await expect(order.getByRole('button',{name:'Move image 2 later'})).toBeDisabled();
    expect(fixture.media).toEqual(original);
  }
  expect(fixture.posts).toEqual([]);
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
  expect(fixture.coverWrites).toBe(0);
});

test('unsaved view-slot swap defers sequence reorder without blocking Save',async({page})=>{
  const fixture=replacementFixture('success');
  fixture.reorderMode='success';
  fixture.reorders=[];
  const left='11111111-1111-4111-8111-111111111186',right='11111111-1111-4111-8111-111111111187';
  fixture.media.push({id:left,fileUploadId:left,url:newUrl+'?left',viewSlot:'LEFT_SIDE',isPrimary:false},{id:right,fileUploadId:right,url:newUrl+'?right',viewSlot:'RIGHT_SIDE',isPrimary:false});
  await openReplacementEditor(page,fixture);
  const order=page.getByRole('region',{name:'Saved image order'});
  await expect(order.getByRole('button',{name:'Move image 2 later'})).toBeEnabled();
  const leftTile=page.locator('[data-slot="LEFT_SIDE"]');
  const rightTile=page.locator('[data-slot="RIGHT_SIDE"]');
  await leftTile.dragTo(rightTile);
  await expect(leftTile.getByRole('img',{name:'Left Side media'})).toHaveAttribute('src',newUrl+'?right');
  await expect(rightTile.getByRole('img',{name:'Right Side media'})).toHaveAttribute('src',newUrl+'?left');
  await expect(order.getByText('Save your view-slot changes before reordering.')).toBeVisible();
  await expect(order.getByRole('button',{name:'Move image 2 later'})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Save Changes',exact:true})).toBeEnabled();
  expect(fixture.reorders).toEqual([]);
  expect(fixture.posts).toEqual([]);
  expect(fixture.deletes).toEqual([]);
  expect(fixture.otherWrites).toEqual([]);
  expect(fixture.coverWrites).toBe(0);
});

for(const theme of ['light','dark'] as const) test(`Persisted media preview selection is neutral without writes (${theme})`,async({page})=>{
  const fixture=replacementFixture('success');fixture.reorders=[];
  const original=fixture.media.map(row=>({...row}));
  await page.setViewportSize({width:1363,height:900});await installOwnerMocks(page,theme,false,fixture);
  await page.goto('/studio/store/products/'+replacementProduct+'/edit');await dismissConsent(page);
  const guide=page.getByRole('dialog',{name:/^Guide:/});if(await guide.isVisible())await guide.getByRole('button',{name:'Skip tour'}).click();
  const front=page.locator('[data-slot="FRONT"]'),back=page.locator('[data-slot="BACK"]');
  await expect(front.getByRole('img',{name:'Front media'})).toBeVisible({timeout:30000});
  await expect.poll(()=>page.locator('html').evaluate(el=>el.classList.contains('dark'))).toBe(theme==='dark');
  const neutral=async (slot:import('@playwright/test').Locator)=>{
    await expect.poll(()=>slot.evaluate(el=>{
      const probe=document.createElement('span');probe.style.color='var(--text-primary)';el.append(probe);
      const result=getComputedStyle(el).borderTopColor===getComputedStyle(probe).color&&!el.className.includes('ring-purple-600');
      probe.remove();return result;
    })).toBe(true);
    await expect(slot).toHaveClass(/ring-2/);
  };
  await neutral(front);await expect(back).not.toHaveClass(/ring-2/);
  const second=page.getByRole('button',{name:'Go to image 2',exact:true});
  await second.press('Enter');await expect(second).toBeFocused();await neutral(back);await expect(front).not.toHaveClass(/ring-2/);
  await page.getByRole('button',{name:'Go to image 1',exact:true}).press('Enter');await neutral(front);await expect(front).toContainText('Cover');
  expect(fixture.media).toEqual(original);expect(fixture.posts).toEqual([]);expect(fixture.deletes).toEqual([]);expect(fixture.otherWrites).toEqual([]);expect(fixture.reorders).toEqual([]);expect(fixture.coverWrites).toBe(0);
});
