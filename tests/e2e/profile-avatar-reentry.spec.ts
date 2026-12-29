import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:5176';
const fixtureApi = 'https://audit-fixture.invalid';
const actorId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const avatarUrl = origin + '/__fixture-avatar.svg';
const profile = {
  id: actorId, type: 'REGULAR', role: 'USER',
  firstName: 'Synthetic', lastName: 'Observer', email: 'observer@example.test',
  username: 'synthetic-observer', gender: 'MAN', isEmailVerified: true,
  profileImage: 'PROFILE_IMAGE/synthetic-observer', profileImageId: fileId,
};
const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({sub: actorId})).toString('base64url') + '.sig';
type Frame = { src: string; width: number; height: number; fallback: boolean; kind: string };
type SampleWindow = Window & { avatarReentryFrames?: Frame[]; avatarReentryArmed?: boolean };

test('warm shopper avatar survives Profile Market Profile without re-resolving media or painting fallback', async ({page, context}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const deniedWrites: string[] = [];
  const deniedExternal: string[] = [];
  let resolutions = 0;
  await context.addInitScript(({profile, token, avatarUrl}) => {
    const consent = JSON.stringify({version:'2026-04-20',essential:true,analytics:false,personalization:false,thirdPartySignIn:false,updatedAt:'2026-12-01T00:00:00Z'});
    localStorage.setItem('aru.consent.v1', consent);
    localStorage.setItem('wiez.consent', consent);
    if (!localStorage.getItem('fixture-profile-initialized')) {
      localStorage.setItem('ARU_ACCESS_TOKEN', token);
      localStorage.setItem('ARU_USER', JSON.stringify(profile));
      localStorage.setItem('fixture-profile-initialized', 'yes');
    }
    const fixtureWindow = window as SampleWindow;
    fixtureWindow.avatarReentryFrames = [];
    function sample() {
      if (fixtureWindow.avatarReentryArmed && location.pathname === '/profile') {
        const button = document.querySelector<HTMLButtonElement>('button[aria-label="View profile photo"]');
        const skeleton = document.querySelector<HTMLElement>('[data-profile-avatar-skeleton]');
        function painted(element: Element | null): boolean {
          if (!element) return false;
          const rect = element.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0 ||
              rect.bottom <= 0 || rect.top >= innerHeight ||
              rect.right <= 0 || rect.left >= innerWidth) return false;
          let opacity = 1;
          for (let node: Element | null = element; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (style.display === 'none' || style.visibility !== 'visible') return false;
            opacity *= Number(style.opacity);
          }
          return opacity > 0.05;
        }
        // A route-level loading header precedes the avatar button on some paths.
        // Its visible avatar block is a failed frame, not an absent observation.
        if (painted(skeleton)) {
          fixtureWindow.avatarReentryFrames!.push({
            src:'', width:0, height:0, fallback:true, kind:'profile-header-skeleton',
          });
        }
        if (painted(button)) {
          const placeholder = Array.from(button!.querySelectorAll('svg[role="img"], div.animate-pulse[aria-hidden="true"]')).some(painted);
          const images = Array.from(button!.querySelectorAll<HTMLImageElement>('img')).filter(painted);
          // The retained decoded image may legitimately paint underneath an
          // incoming image with zero opacity. Record only actually paintable
          // images, and reject a missing, incorrect or placeholder frame.
          const image = images.find(candidate => candidate.currentSrc === avatarUrl) ?? images[0];
          fixtureWindow.avatarReentryFrames!.push({
            src: image?.currentSrc ?? '',
            width: image?.naturalWidth ?? 0, height: image?.naturalHeight ?? 0,
            fallback: placeholder || !image || images.some(candidate => candidate.currentSrc !== avatarUrl),
            kind: placeholder ? 'image-fallback' : 'profile-avatar',
          });
        }
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, {profile, token, avatarUrl});
  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, method = req.method();
    if (url.origin === origin && path === '/__fixture-avatar.svg' && method === 'GET') {
      return route.fulfill({status:200, contentType:'image/svg+xml', headers:{'cache-control':'public,max-age=3600'}, body:'<svg xmlns="http://www.w3.org/2000/svg" width="48" height="64"><rect width="48" height="64" fill="#6138b3"/></svg>'});
    }
    if (url.origin === origin && ['GET','HEAD'].includes(method) &&
        (['document','script','stylesheet','font','image','media'].includes(req.resourceType()) || path === '/version.json'))
      return route.continue();
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== fixtureApi) {
      if (req.resourceType() === 'document' || !['GET','HEAD'].includes(method)) deniedExternal.push(method + ' ' + url.origin);
      return route.abort('blockedbyclient');
    }
    const headers = {
      'access-control-allow-origin':origin, 'access-control-allow-credentials':'true',
      'access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':req.headers()['access-control-request-headers'] ?? 'authorization,content-type',
    };
    const reply = (status:number, data:unknown) => route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
    const ok = (data:unknown) => reply(200,{success:true,statusCode:200,message:'OK',data});
    if (method === 'OPTIONS') return route.fulfill({status:204,headers});
    if (['GET','POST'].includes(method) && /\/auth\/(profile|refresh|me)$/.test(path))
      return ok({accessToken:token,user:profile,...profile});
    if (method === 'POST' && path.endsWith('/uploads/public-urls')) {
      const body = req.postDataJSON() as {fileIds?: string[]};
      if (!body.fileIds || body.fileIds.length !== 1 || body.fileIds[0] !== fileId) {
        deniedWrites.push('unexpected media resolution identity');
        return reply(403,{message:'Unexpected fixture file identity'});
      }
      resolutions++;
      await new Promise(resolve => setTimeout(resolve, 300));
      return ok({items:[{fileId,url:avatarUrl}]});
    }
    if (method === 'GET' && (path.endsWith('/uploads/public-url/' + fileId) || path.endsWith('/uploads/signed-url/' + fileId))) {
      resolutions++;
      await new Promise(resolve => setTimeout(resolve, 300));
      return ok({url:avatarUrl});
    }
    if (method === 'GET') {
      // The Market route uses the same current composed-rail response shape as
      // the existing Market return-anchor browser fixture.
      const piece = {id:'fixture-product', sourceId:'fixture-product', sourceType:'PRODUCT', entityType:'PRODUCT',
        title:'Synthetic Market garment', subtitle:'Fixture', brand:{id:'fixture-brand',name:'Fixture Brand',logoUrl:null},
        media:{fileId:null,url:'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#6138b3"/></svg>'),type:'IMAGE',alt:'Synthetic Market garment'},
        price:{amount:85000,saleAmount:null,effectiveAmount:85000,currency:'NGN'},
        availability:{totalStock:5,customOrderEnabled:false,standardCheckoutEnabled:true,isOnSale:false},
        category:{id:'fixture-category',slug:'fixture',name:'Fixture'},tags:[],createdAt:'2026-11-20T10:00:00.000Z'};
      const facets={audience:[],categories:[],categoryTypes:[],brands:[],tags:[],colors:[],sizes:[],fulfilment:[],onSale:[],inStockOnly:[],dimensions:[],price:null};
      if (path.endsWith('/market/page')) return ok({generatedAt:new Date().toISOString(),epoch:'fixture',metadata:{partial:false},
        sections:[{key:'fresh-drops',title:'Fresh Drops',template:'RAIL',layout:'HORIZONTAL_RAIL',items:[piece],viewAll:{enabled:true,label:'View all',availableSorts:['newest']}}]});
      if (path.endsWith('/market/catalog')) return ok({items:[piece],pagination:{hasNextPage:false,nextCursor:null},availableSorts:['newest'],sort:{requested:null,effective:'newest'},meta:{fallbackReason:null,notice:null},total:1,facets});
      if (path.endsWith('/market/facets')) return ok(facets);
      if (path.endsWith('/users/me') || path.endsWith('/users/me/profile')) return ok(profile);
      if (path.includes('/notifications')) return ok({items:[],total:0,count:0,unreadCount:0});
      if (path.endsWith('/bag/count')) return ok({standardQuantity:0,customLineCount:0,combinedCount:0});
      if (path.endsWith('/store/status')) return ok({hasStore:false,isLive:false,isEmailVerified:true,isProfileComplete:true,store:null,profileMissingFields:[]});
      return ok({});
    }
    if (method === 'POST' && /\/(telemetry|market-signals)(\/|$)/.test(path)) return ok({});
    deniedWrites.push(method + ' ' + path);
    return reply(403,{message:'Unexpected fixture write'});
  });

  await page.goto('/profile');
  const profilePhoto = page.getByRole('button', {name:'View profile photo',exact:true});
  const avatar = profilePhoto.getByRole('img', {name:'Synthetic Observer',exact:true});
  await expect(profilePhoto).toBeVisible();
  await expect(avatar).toBeVisible();
  await expect.poll(() => avatar.evaluate(image=>[(image as HTMLImageElement).naturalWidth,(image as HTMLImageElement).naturalHeight])).toEqual([48,64]);
  const firstResolutions = resolutions;
  expect(firstResolutions).toBeGreaterThan(0);
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole('button',{name:'Market',exact:true}).click();
  await expect(page).toHaveURL(/\/market(?:\?|$)/);
  await expect(page.getByText('Synthetic Market garment',{exact:true}).first()).toBeVisible();
  await expect(profilePhoto).toHaveCount(0);
  // Desktop Market exposes Profile through the real header account menu;
  // the direct Profile button belongs only to the mobile dock.
  await page.getByRole('button',{name:/^Profile menu(?:, \d+ unread notifications)?$/}).click();
  const profileMenuItem = page.getByRole('menuitem',{name:'Profile',exact:true});
  await expect(profileMenuItem).toBeVisible();
  await page.evaluate(() => { (window as SampleWindow).avatarReentryArmed = true; });
  await profileMenuItem.click();
  await expect(page).toHaveURL(/\/profile(?:\?|$)/);
  await expect.poll(() => page.evaluate(()=>(window as SampleWindow).avatarReentryFrames?.length ?? 0)).toBeGreaterThan(12);
  const frames = await page.evaluate(() => {
    const w = window as SampleWindow;
    w.avatarReentryArmed = false;
    return w.avatarReentryFrames ?? [];
  });
  expect(frames.length).toBeGreaterThan(12);
  expect(frames.every(frame => frame.src === avatarUrl && frame.width === 48 && frame.height === 64 && !frame.fallback), JSON.stringify(frames.filter(frame => frame.fallback || frame.src !== avatarUrl || frame.width !== 48 || frame.height !== 64).slice(0,12))).toBe(true);
  expect(resolutions).toBe(firstResolutions);
  expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('ARU_USER') ?? '{}').id===id, actorId)).toBe(true);
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(timeOrigin);
  expect(deniedWrites).toEqual([]);
  expect(deniedExternal).toEqual([]);
});
