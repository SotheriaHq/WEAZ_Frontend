import { expect, test, type Locator } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1363]) {
    test(`Measurement guide selectors are neutral with stable hit areas (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 936 });
      const writes: string[] = [];
      let preferenceReads = 0;
      const actorId = '11111111-1111-4111-8111-111111111111';
      const profile = { id: actorId, type: 'REGULAR', role: 'User', firstName: 'Synthetic', lastName: 'Shopper', username: 'fixture-shopper', email: 'shopper@example.test', isEmailVerified: true, gender: 'UNSPECIFIED', themePreference: theme };
      const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: actorId })).toString('base64url') + '.sig';
      await page.addInitScript(({ profile, token }) => {
        localStorage.setItem('ARU_ACCESS_TOKEN', token);
        localStorage.setItem('ARU_USER', JSON.stringify(profile));
        localStorage.setItem('aru.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), analytics: false, thirdPartySignIn: false }));
      }, { profile, token });
      await page.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.protocol === 'data:' || (url.origin === origin && ['document', 'script', 'stylesheet', 'font', 'image', 'media'].includes(request.resourceType()))) return route.continue();
        const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, message: 'OK', data }) });
        if (url.pathname.endsWith('/auth/refresh') && request.method() === 'POST') return ok({ accessToken: token, user: profile });
        if (!['GET', 'HEAD'].includes(request.method())) { writes.push(request.method() + ' ' + url.pathname); return route.abort(); }
        if (url.pathname.includes('/auth/profile') || url.pathname.endsWith('/users/me')) return ok({ user: profile, ...profile });
        if (url.pathname.endsWith('/custom-orders/preferences/display-chart')) { preferenceReads++; return ok({ displayChartFamily: 'UK', updatedAtMs: 1 }); }
        if (url.pathname.endsWith('/notifications/unread-count')) return ok({ count: 0 });
        if (url.pathname.endsWith('/notifications')) return ok({ items: [], hasNextPage: false });
        return route.fulfill({ status: url.pathname.includes('/auth/') ? 401 : 200, headers, contentType: 'application/json', body: JSON.stringify({ data: { displayChartFamily: 'UK' } }) });
      });
      await page.goto('/size-charts');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect.poll(() => preferenceReads).toBe(1);
      const guide = page.getByRole('region', { name: 'Interactive measurement guide' });
      const categories = guide.getByRole('group', { name: 'Body region categories' });
      const details = guide.getByRole('tablist', { name: 'Measurement details' });
      const views = guide.getByRole('group', { name: 'Body views' });
      const modes = guide.getByRole('group', { name: 'Illustration mode' });
      const all = categories.getByRole('button', { name: /^All points/ });
      const upper = categories.getByRole('button', { name: /^Upper body/ });
      const finder = details.getByRole('tab', { name: 'Find point' });
      const instructions = details.getByRole('tab', { name: 'Instructions' });
      const front = views.getByRole('button', { name: 'Front', exact: true });
      const side = views.getByRole('button', { name: 'Side', exact: true });
      const reference = modes.getByRole('button', { name: '2D reference', exact: true });
      const model = modes.getByRole('button', { name: '3D model', exact: true });
      const geometry = async (group: Locator) => group.locator('button').evaluateAll(nodes => nodes.map(n => {
        const e = n as HTMLElement; return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
      }));
      const verify = async (chosen: Locator, other: Locator, attr: string) => {
        await expect(chosen).toHaveAttribute(attr, 'true');
        await expect(other).toHaveAttribute(attr, 'false');
        await expect(chosen).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(chosen.locator(':scope > span')).toHaveCSS('scale', '1.04');
        const styles = await chosen.evaluate(el => {
          const span = el.querySelector(':scope > span')!;
          const probe = document.createElement('i'); probe.style.color = 'var(--guide-ink)'; el.append(probe);
          const ink = getComputedStyle(probe).color; probe.remove();
          return { ink, color: getComputedStyle(el).color, stroke: parseFloat(getComputedStyle(span).webkitTextStrokeWidth), underline: getComputedStyle(el, '::after').content };
        });
        expect(styles.color).toBe(styles.ink);
        expect(styles.stroke).toBeGreaterThan(0);
        expect(styles.underline).toMatch(/^(none|normal)$/);
        await expect.poll(() => other.locator(':scope > span').evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBe(0);
      };
      await expect(all).toBeVisible();
      const categoryBefore = await geometry(categories);
      await verify(all, upper, 'aria-pressed');
      await upper.focus(); await page.keyboard.press('Enter');
      await verify(upper, all, 'aria-pressed');
      expect(await geometry(categories)).toEqual(categoryBefore);
      await all.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
      await all.click({ timeout: 10000 });
      await verify(all, upper, 'aria-pressed');
      const viewBefore = await geometry(views);
      await reference.click();
      await verify(reference, model, 'aria-pressed');
      await side.click();
      await expect(guide.getByRole('img', { name: /side view/i })).toBeVisible();
      await verify(side, front, 'aria-pressed');
      expect(await side.evaluate(el => getComputedStyle(el).borderColor)).toBe(await front.evaluate(el => getComputedStyle(el).borderColor));
      expect(await geometry(views)).toEqual(viewBefore);
      await front.click();
      await expect(guide.getByRole('img', { name: /front view/i })).toBeVisible();
      await verify(front, side, 'aria-pressed');
      const detailsBefore = await geometry(details);
      await verify(finder, instructions, 'aria-selected');
      await finder.focus(); await page.keyboard.press('ArrowRight');
      await expect(instructions).toBeFocused();
      await expect(guide.getByRole('tabpanel', { name: 'Instructions' })).toBeVisible();
      await verify(instructions, finder, 'aria-selected');
      expect(await geometry(details)).toEqual(detailsBefore);
      await page.keyboard.press('ArrowLeft');
      await expect(finder).toBeFocused();
      await expect(guide.getByRole('tabpanel', { name: 'Find point' })).toBeVisible();
      await verify(finder, instructions, 'aria-selected');
      // A selected point and reference unit are nonmonetary controls too.
      const pointList = guide.getByRole('listbox', { name: 'Measurement points' });
      const chest = pointList.getByRole('option', { selected: true });
      const initialPointName = await chest.innerText();
      const initialPoint = pointList.getByRole('option', { name: initialPointName.replace(/✓/g,'').trim(), exact: true });
      const nextPoint = pointList.getByRole('option', { selected: false }).first();
      const nextPointName = (await nextPoint.innerText()).replace(/✓/g,'').trim();
      const nextExact = pointList.getByRole('option', { name: nextPointName, exact: true });
      const verifyInk = async (control: Locator) => {
        await expect(control).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        const paint = await control.evaluate(el => {
          const probe = document.createElement('i'); probe.style.color = 'var(--guide-ink)'; el.append(probe);
          const ink = getComputedStyle(probe).color; probe.remove();
          return { ink, color: getComputedStyle(el).color };
        });
        expect(paint.color).toBe(paint.ink);
      };
      await expect(initialPoint).toHaveAttribute('aria-selected','true');
      await verifyInk(initialPoint);
      await nextExact.focus(); await page.keyboard.press('Enter');
      await expect(nextExact).toHaveAttribute('aria-selected','true');
      await expect(initialPoint).toHaveAttribute('aria-selected','false');
      await verifyInk(nextExact);
      await initialPoint.focus(); await page.keyboard.press('Enter');
      await expect(initialPoint).toHaveAttribute('aria-selected','true');
      await finder.focus(); await page.keyboard.press('ArrowRight');
      const referenceUnits = guide.getByRole('group',{name:'Reference unit'});
      const cm = referenceUnits.getByRole('button',{name:'cm',exact:true});
      const inside = referenceUnits.getByRole('button',{name:'in',exact:true});
      await expect(cm).toHaveAttribute('aria-pressed','true'); await verifyInk(cm);
      await inside.focus(); await page.keyboard.press('Enter');
      await expect(inside).toHaveAttribute('aria-pressed','true');
      await expect(cm).toHaveAttribute('aria-pressed','false'); await verifyInk(inside);
      await cm.focus(); await page.keyboard.press('Enter');
      await expect(cm).toHaveAttribute('aria-pressed','true');
      await instructions.focus(); await page.keyboard.press('ArrowLeft');
      // Real mounted blank guide search: keyboard focus should use the shared
      // scale and neutral lift, not a colored outline. Forced-colors keeps a
      // system Highlight outline for keyboard accessibility.
      const search = guide.getByRole('searchbox', { name: 'Search measurement points' });
      await expect(search).toHaveValue('');
      const fieldGeometry = () => search.evaluate(el => {
        const n = el as HTMLElement;
        return [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight];
      });
      const resting = await fieldGeometry();
      await search.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(search).toBeFocused();
      await expect.poll(() => search.evaluate(el => el.matches(':focus-visible'))).toBe(true);
      await expect(search).toHaveCSS('scale', '1.015');
      await expect(search).toHaveCSS('outline-style', 'none');
      await expect(search).toHaveCSS('box-shadow', 'none');
      await expect(search).toHaveCSS('border-top-width', '0px');
      await expect(search).toHaveCSS('border-top-left-radius', '10px');
      const neutralLift = await search.evaluate(el => getComputedStyle(el).filter);
      expect(neutralLift).toContain('drop-shadow');
      expect(await fieldGeometry()).toEqual(resting);
      await page.emulateMedia({ forcedColors: 'active' });
      await expect(search).toHaveCSS('outline-style', 'solid');
      await expect(search).toHaveCSS('outline-width', '2px');
      const forcedOutline = await search.evaluate(el => {
        const probe = document.createElement('span');
        probe.style.color = 'Highlight'; el.parentElement!.append(probe);
        const expected = getComputedStyle(probe).color;
        probe.remove();
        return { actual: getComputedStyle(el).outlineColor, expected };
      });
      expect(forcedOutline.actual).toBe(forcedOutline.expected);
      await page.emulateMedia({ forcedColors: 'none' });
      await page.keyboard.press('Tab');
      await expect(search).not.toBeFocused();
      await expect.poll(() => search.evaluate(el => parseFloat(getComputedStyle(el).scale) || 1)).toBe(1);
      await expect(search).toHaveValue('');
      expect(await fieldGeometry()).toEqual(resting);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(3);
      expect(writes).toEqual([]);
    });
  }
}

test('public Size Charts uses UK and local chart exploration without protected preference or refresh requests', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 936 });
  const protectedCalls: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem('aru.consent.v1', JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false, updatedAt: '2026-11-25T00:00:00Z' }));
  });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(req.resourceType()))) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/custom-orders/preferences/display-chart') || url.pathname.endsWith('/auth/refresh')) {
      protectedCalls.push(req.method() + ' ' + url.pathname);
      return route.fulfill({ status: 401, headers, contentType: 'application/json', body: JSON.stringify({ message: 'Guest fixture is not signed in' }) });
    }
    if (url.pathname.includes('/auth/')) return route.fulfill({ status: 401, headers, body: '{}' });
    if (!['GET','HEAD'].includes(req.method())) return route.abort();
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ statusCode: 200, message: 'OK', data: {} }) });
  });
  await page.goto('/size-charts');
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
  await expect(page.getByText('Active Preference: UK', { exact: true })).toBeVisible();
  const family = page.getByRole('button', { name: 'International Chart Family' });
  await family.click();
  await page.getByRole('option', { name: 'US', exact: true }).click();
  await expect(page.getByText('Active Preference: US', { exact: true })).toBeVisible();
  expect(protectedCalls).toEqual([]);
});
