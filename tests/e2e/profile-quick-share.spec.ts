import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4192';
const user = { id: '22222222-2222-4222-8222-222222222222', type: 'REGULAR', role: 'USER', firstName: 'Fixture', lastName: 'Shopper', username: 'fixturequickshare', isEmailVerified: true, gender: 'MAN', email: 'synthetic@example.invalid' };
const fit = { id:'fixture-fit', userId:user.id, visibility:'PRIVATE', sharePolicy:'REQUIRE_PERMISSION', notifyOnShare:true, requireUpdateEveryDays:14, version:1, preferredLengthUnit:'CM', preferredWeightUnit:'KG', fitPreference:'REGULAR', label:'Default', measurements:{}, baselineMeasurementPoints:[], notes:'', lastUpdatedAt:null, nextReminderAt:null, isUpdateDue:false };

async function installMocks(page: Page) {
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub:user.id, sid:'33333333-3333-4333-8333-333333333333', authVersion:1, role:'USER' })).toString('base64url') + '.sig';
  const writes: string[] = [];
  await page.addInitScript(({ profile, tokenValue }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', tokenValue);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
  }, { profile:user, tokenValue:token });
  await page.route('**/*', async route => {
    const request = route.request(); const url = new URL(request.url()); const path = url.pathname;
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(request.resourceType()))) return route.continue();
    const headers = { 'access-control-allow-origin':origin, 'access-control-allow-credentials':'true', 'access-control-allow-methods':'GET,POST,PATCH,PUT,OPTIONS', 'access-control-allow-headers':request.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data:unknown) => route.fulfill({ status:200, headers, contentType:'application/json', body:JSON.stringify({statusCode:200,message:'OK',data}) });
    if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    if (path.includes('/size-fit') && !['GET','HEAD'].includes(request.method())) { writes.push(`${request.method()} ${path}`); return route.fulfill({status:409,headers}); }
    if (path.endsWith('/auth/profile') || path.endsWith('/auth/refresh') || path.endsWith('/auth/me')) return ok({accessToken:token,user,...user});
    if (path.endsWith('/users/me/profile')) return ok(user);
    if (path.endsWith('/users/me/size-fit/shares')) return ok({incoming:[],outgoing:[],sharesGiven:[],sharesReceived:[]});
    if (path.endsWith('/users/me/size-fit/computed')) return ok({categoryBreakdown:{},missingBaselineMeasurements:[],measurementProblems:[]});
    if (path.endsWith('/users/me/size-fit')) return ok(fit);
    if (path.includes('/notification')) return ok({items:[],unreadCount:0,total:0});
    if (path.includes('/saved') || path.includes('/designs/user/') || path.includes('/collections/user/')) return ok({items:[],hasNextPage:false});
    if (['image','font','media'].includes(request.resourceType())) return route.abort();
    return ok({});
  });
  return writes;
}

for (const width of [320, 390, 1363]) {
  test(`actual shopper Quick Share focus and dismissal at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:850});
    const writes = await installMocks(page);
    await page.goto('/profile');
    const consent = page.getByRole('button',{name:'Reject optional'});
    if (await consent.isVisible()) await consent.click();
    const opener = page.getByRole('button',{name:'Quick Share',exact:true});
    await expect(opener).toBeVisible({timeout:20000});
    await opener.click();
    const modal = page.getByRole('dialog',{name:'Quick Share',exact:true});
    const close = modal.getByRole('button',{name:'Close',exact:true});
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('aria-modal','true');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(modal.getByRole('checkbox')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    const target = modal.getByPlaceholder('Username or email');
    await target.click();
    await expect(target).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(close).toBeFocused();
    await close.click();
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page).toHaveURL(/\/profile(?:\?.*)?$/);
    expect(writes).toEqual([]);
  });
}