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

async function setup(page: Page, emptyDesigns = false) {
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
    if(path.endsWith('/store/status')) return ok({brandId,isStoreOpen:true,isSetupComplete:true,isPublished:true,missingFields:[],profile:{name:'Fixture Atelier',tags:user.brandTags}});
    if(path.endsWith('/brands/'+brandId+'/products')||path.endsWith('/store/brands/'+brandId+'/products'))
      return ok({catalogScope:{brandId,ownerId:brandId},items:[product],total:1,hasNextPage:false,nextCursor:null});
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

async function expectPrimary(button: Locator, width: number) {
  await expect(button).toBeVisible({ timeout: 30_000 });
  await expect(button).toHaveClass(/\bbtn-frost-primary\b/);
  await expect.poll(() => button.evaluate(el => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');
  const geometry = await button.evaluate(el => ({ right: el.getBoundingClientRect().right, overflow: el.scrollWidth - el.clientWidth }));
  expect(geometry.right).toBeLessThanOrEqual(width + 1);
  expect(geometry.overflow).toBeLessThanOrEqual(2);
}

for (const width of [390, 1363]) {
  test(`owner catalogue and profile primary actions use Start Shopping design at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:936});
    await setup(page);
    await page.goto('/profile?tab=Store');
    const create = page.getByRole('button', {name:'Create Collection',exact:true});
    await expectPrimary(create, width);
    const quickEdit = page.getByRole('button', {name:'Quick edit profile',exact:true});
    await expect(quickEdit).toBeVisible();
    await quickEdit.click();
    await expectPrimary(page.getByRole('button',{name:'Save Changes',exact:true}), width);
  });
}

test('owner empty catalogue first design action uses established primary variant', async ({page}) => {
  await page.setViewportSize({width:390,height:936});
  await setup(page, true);
  await page.goto('/profile?tab=Content');
  await expectPrimary(page.getByRole('button',{name:'Create first design',exact:true}), 390);
});
