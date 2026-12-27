import { expect, test, type Page, type Locator } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const brandId = '11111111-1111-4111-8111-111111111111';
const story = 'Synthetic atelier description for the owner catalogue fixture.';
const cover = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520"><rect width="400" height="520" fill="#dbc9b5"/></svg>');
const user = { id: brandId, type: 'BRAND', role: 'USER', email: 'fixture-owner@example.invalid',
  firstName: 'Fixture', lastName: 'Owner', username: 'fixtureatelier', brandFullName: 'Fixture Atelier',
  bannerImage: `${origin}/fixture-primary-image.svg`, profileImage: `${origin}/fixture-primary-image.svg`,
  brandDescription: story, brandCountry: 'Nigeria', brandState: 'Lagos', brandCity: 'Lagos', brandTags: ['adire'],
  storeId: brandId, activeBrandId: brandId, isEmailVerified: true, isVerifiedBrand: true,
  verificationBadgeVisible: true, gender: 'MAN',
  brandMemberships: [{ brandId, brandName: 'Fixture Atelier', role: 'OWNER', status: 'ACTIVE', isOwner: true }] };
const brand = { id: brandId, brandFullName: 'Fixture Atelier', brandName: 'Fixture Atelier', username: 'fixtureatelier',
  description: story, tags: user.brandTags, country: 'Nigeria', state: 'Lagos', city: 'Lagos', storeStatus: 'OPEN',
  isStoreOpen: true, verified: true, verificationBadgeVisible: true, bannerImage: user.bannerImage, logoImage: user.profileImage,
  socialLinks: { website: 'https://example.invalid' }, contactInfo: { businessType: 'Designer' } };
const design = { id: 'fixture-design', entityType: 'DESIGN', title: 'Fixture Design', status: 'PUBLISHED', publicationStatus: 'PUBLISHED',
  visibility: 'PUBLIC', isAvailableInStore: false, ownerId: brandId, coverImage: cover, coverMediaId: 'fixture-media',
  medias: [{ id: 'fixture-media', file: { url: cover } }], postsCount: 1, itemCount: 1, minPrice: 75000, maxPrice: 90000 };
const product = { id: 'fixture-product', entityType: 'PRODUCT', name: 'Fixture Product', brandId,
  brand: { id: brandId, name: 'Fixture Atelier', currency: 'NGN', acceptsOrders: true }, thumbnail: cover, images: [{ url: cover }],
  price: 95000, effectivePrice: 95000, isOnSale: false, totalStock: 5, isActive: true, publicationStatus: 'PUBLISHED',
  isOutOfStock: false, isLowStock: false, customAvailable: false, category: { id: 'fixture-category', name: 'Outerwear', slug: 'outerwear' },
  categorySlug: 'outerwear', sizes: ['M'], colors: ['Black'] };

async function setup(page: Page, count: Promise<number>, emptyDesigns = false) {
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: brandId, sid: '33333333-3333-4333-8333-333333333333', authVersion: 1, role: 'USER' })).toString('base64url') + '.sig';
  await page.addInitScript(({ user, token }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(user));
    localStorage.setItem('theme', 'light');
    localStorage.setItem('wiez.theme', 'light');
    localStorage.setItem('aru.consent.v1', JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false}));
  }, { user, token });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (path === '/fixture-primary-image.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: decodeURIComponent(cover.slice(cover.indexOf(',') + 1)) });
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(req.resourceType()))) return route.continue();
    const headers = {'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,content-type'};
    const ok = (data: unknown) => route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({statusCode:200,message:'OK',data})});
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (!['GET'].includes(req.method()) && !path.endsWith('/auth/refresh')) return route.abort();
    if(path.endsWith('/auth/profile')||path.endsWith('/auth/refresh')||path.endsWith('/auth/me')) return ok({accessToken:token,user,...user});
    if(path.endsWith('/messaging/unread-count')) return ok({unreadCount:await count});
    if(path.endsWith('/dashboard/overview')) return ok({range:'30d',currency:'NGN',kpis:{totalRevenue:987654321,totalOrders:123456,paidOrders:4,paidAmountCount:4,avgOrderValue:246913580.25,conversionRate:23.5,storeViews:1234567,patches:76543,activeProducts:23456,reviewScore:4.8,reviewCount:9876},actionRequired:[]});
    if(path.endsWith('/store/status')) return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/products')||path.endsWith('/store/brands/'+brandId+'/products'))
      return ok({items:[product],total:1,hasNextPage:false,nextCursor:null});
    if(path.endsWith('/products/categories')) return ok([{id:'fixture-category',slug:'outerwear',name:'Outerwear',description:null}]);
    if(path.endsWith('/brands/'+brandId)) return ok(brand);
    if(path.includes('/private-access/my-states')) return ok([]);
    if(path.includes('/designs/user/')||path.includes('/collections/user/'))
      return ok({items:path.includes('/designs/user/')&&!emptyDesigns?[design]:[],hasNextPage:false});
    if(path.includes('/draft')||path.includes('/store-collections')) return ok({items:[],hasNextPage:false});
    if(path.includes('/saved')) return ok({});
    if(path.includes('/notification')) return ok({items:[],unreadCount:0,total:0});
    if(path.includes('/reviews')) return ok({items:[],reviews:[],total:0,averageRating:0});
    if(['image','font','media'].includes(req.resourceType())) return route.abort();
    return ok({});
  });
}


async function dismissConsent(page: Page) {
  const reject = page.getByRole('button',{name:'Reject optional'});
  await reject.waitFor({state:'visible',timeout:5000}).catch(()=>{});
  if(await reject.isVisible()) await reject.click();
}

const geometry = (button: Locator) => button.evaluate(el => {
  const icon = el.firstElementChild!.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return {x:icon.x-r.x,y:icon.y-r.y,w:icon.width,h:icon.height,buttonW:r.width,buttonH:r.height};
});

for (const [caseIndex,width] of [...Array(12).fill(320),390,1363].entries()) test(`Studio Messages unread count is a fixed backgroundless purple numeral at ${width}px (case ${caseIndex+1})`, async ({page},info) => {
  await page.setViewportSize({width,height:900});
  let resolveCount!: (value:number)=>void;
  const count = new Promise<number>(resolve=>{resolveCount=resolve;});
  await setup(page,count);
  await page.addInitScript(() => {
    const history: string[] = [];
    const nodes = new WeakMap<Element,number>();
    let next = 0, previous = '';
    const identify=(node:Element|null)=>{ if(!node)return null; if(!nodes.has(node))nodes.set(node,++next);return nodes.get(node); };
    const record=()=>{
      const nav=document.querySelector('nav[aria-label="Studio navigation"]');
      const sheet=document.getElementById('island-more-sheet');
      const more=nav?.querySelector('[aria-controls="island-more-sheet"]')??null;
      const messages=[...document.querySelectorAll('button')].filter(el=>/^Messages(?:, \d+ unread)?$/.test(el.getAttribute('aria-label')??el.getAttribute('title')??'') && el.getBoundingClientRect().width>0);
      const state=JSON.stringify({url:location.pathname+location.search,nav:identify(nav),sheet:identify(sheet),more:identify(more),expanded:more?.getAttribute('aria-expanded'),messages:messages.map(el=>[identify(el),el.getAttribute('aria-label'),el.textContent]),focused:document.activeElement?.getAttribute('aria-label')});
      if(state!==previous){history.push(Math.round(performance.now())+' '+state);previous=state;if(history.length>80)history.shift();}
    };
    document.addEventListener('DOMContentLoaded',()=>{new MutationObserver(record).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});record();});
    (window as Window & {fixtureNavHistory?: string[]}).fixtureNavHistory=history;
  });
  const requests:string[]=[];
  page.on('requestfinished',request=>{const path=new URL(request.url()).pathname;if(/auth\/(?:profile|refresh)|store\/status|messaging\/unread-count/.test(path))requests.push(path);});
  try {
  await page.goto('/studio');
  await dismissConsent(page);
  const more = page.getByRole('button',{name:/More sections/});
  const message = () => page.getByRole('button',{name:/^Messages(?:, \d+ unread)?$/}).filter({visible:true});
  if (width===320) { await expect(more).toBeVisible(); await more.click(); }
  const button = message();
  await expect(button).toBeVisible({timeout:30_000});
  await expect(button).toHaveAccessibleName('Messages');
  const before = await geometry(button);
  resolveCount(102);
  await expect(button).toHaveAccessibleName('Messages, 102 unread',{timeout:20_000});
  const numeral=button.getByText('99+',{exact:true});
  await expect(numeral).toBeVisible();
  const css=await numeral.evaluate(el=>{
    const style=getComputedStyle(el);
    const probe=document.createElement('span');probe.style.color='var(--brand-primary,#9333ea)';el.appendChild(probe);
    const primary=getComputedStyle(probe).color; probe.remove();
    return {background:style.backgroundColor,weight:Number(style.fontWeight),color:style.color,primary};
  });
  expect(css.background).toBe('rgba(0, 0, 0, 0)');
  expect(css.weight).toBeGreaterThanOrEqual(700);
  expect(css.color).toBe(css.primary);
  const after=await geometry(button);
  Object.keys(before).forEach(key=>expect(Math.abs(before[key as keyof typeof before]-after[key as keyof typeof after])).toBeLessThanOrEqual(1));
  await button.click();
  await expect(page).toHaveURL(/\/studio\/messages(?:[?#]|$)/);
  } catch(error){
    const navHistory=await page.evaluate(()=>(window as Window & {fixtureNavHistory?: string[]}).fixtureNavHistory??[]);
    console.log(JSON.stringify({case:info.title,requests,navHistory}));
    throw error;
  }
});

for (const width of [390,1363]) test(`Profile menu names Studio workspace while retaining the Store tab at ${width}px`, async ({page}) => {
  await page.setViewportSize({width,height:900});
  await setup(page,Promise.resolve(0));
  await page.goto('/profile?tab=Store');
  await dismissConsent(page);
  await expect(page.getByRole('tab',{name:/^Store\b/}).first()).toBeVisible({timeout:30_000});
  const profileMenu=page.getByRole('button',{name:/^Profile menu/}).first();
  await profileMenu.click();
  const studio=page.getByRole('menuitem',{name:'Studio',exact:true});
  await expect(studio).toBeVisible();
  await expect(page.getByRole('menuitem',{name:'Dashboard',exact:true})).toHaveCount(0);
  await studio.click();
  await expect(page).toHaveURL(/\/studio(?:[?#]|$)/);
  await expect(page.getByRole('button',{name:'Store',exact:true}).filter({visible:true}).first()).toBeVisible();
});

for (const width of [320,390,1363]) test(`Dashboard summary icons are standalone while metrics and quick actions remain at ${width}px`, async ({page}) => {
  await page.setViewportSize({width,height:900});
  await setup(page,Promise.resolve(0));
  await page.goto('/studio');
  await dismissConsent(page);
  const metricNames=['Paid Order Value','Orders','Conversion Rate','Avg Order Value','Store Views','Patches','Active Products','Reviews'];
  const paidValue=page.getByText('Paid Order Value',{exact:true}).locator('xpath=../..').locator('h3');
  await expect(paidValue).toContainText('987,654,321',{timeout:30_000});
  for(const name of metricNames){
    const label=page.locator('p').filter({hasText:new RegExp('^'+name+'$')}).first();
    await expect(label).toBeVisible();
    const marker=label.locator('xpath=..').locator(':scope > div');
    const card=label.locator('xpath=../..');
    const result=await marker.evaluate(el=>{
      const r=el.getBoundingClientRect(),style=getComputedStyle(el);
      const glyph=el.firstElementChild!.getBoundingClientRect();
      const parent=el.parentElement!.parentElement!.getBoundingClientRect();
      const expectedSize=parseFloat(getComputedStyle(document.documentElement).fontSize)*(window.matchMedia('(min-width: 640px)').matches?2:1.75);
      return {bg:style.backgroundColor,border:style.borderTopWidth,w:r.width,h:r.height,expectedSize,inside:glyph.left>=r.left-1&&glyph.right<=r.right+1&&glyph.top>=r.top-1&&glyph.bottom<=r.bottom+1,cardLeft:parent.left,cardRight:parent.right};
    });
    expect(result.bg).toBe('rgba(0, 0, 0, 0)');
    expect(result.border).toBe('0px');
    expect(Math.abs(result.w-result.expectedSize)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(result.h-result.w)).toBeLessThanOrEqual(0.1);
    expect(result.inside).toBe(true);
    expect(result.cardLeft).toBeGreaterThanOrEqual(-1);
    expect(result.cardRight).toBeLessThanOrEqual(width+1);
    await expect(card.locator('h3')).not.toHaveText('—');
    const text=await card.locator('h3').evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,clipped:getComputedStyle(el).textOverflow==='ellipsis'}));
    expect(text.overflow).toBeLessThanOrEqual(1);expect(text.clipped).toBe(false);
  }
  const quickAction=page.getByRole('button',{name:'Add Product',exact:true}).locator(':scope > div');
  await expect(quickAction).toBeVisible();
  expect(await quickAction.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('an opened Studio overflow menu survives the initial same-identity route chunk resolution', async ({page}) => {
  await page.setViewportSize({width:320,height:900});
  await setup(page,Promise.resolve(102));
  let release!:()=>void;
  let requested!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve});
  const chunkRequested=new Promise<void>(resolve=>{requested=resolve});
  await page.route(/\/assets\/StudioHome-[^/]+\.js$/,async route=>{
    requested();
    await hold;
    await route.continue();
  });
  try {
    await page.goto('/studio',{waitUntil:'commit'});
    await chunkRequested;
    await dismissConsent(page);
    await expect(page.getByRole('status',{name:'Loading Studio'})).toBeVisible({timeout:20000});
    const more=page.getByRole('button',{name:/More sections/});
    await expect(more).toBeVisible({timeout:20000});
    await more.click();
    const message=page.getByRole('button',{name:'Messages, 102 unread',exact:true}).filter({visible:true});
    await expect(message).toBeVisible({timeout:20000});
    await expect(more).toHaveAttribute('aria-expanded','true');
    release();
    await expect(page.getByText('Paid Order Value',{exact:true})).toBeVisible({timeout:30000});
    await expect(more).toHaveAttribute('aria-expanded','true');
    await expect(message.getByText('99+',{exact:true})).toBeVisible();
    await message.click();
    await expect(page).toHaveURL(/\/studio\/messages(?:[?#]|$)/);
  } finally { release(); }
});
