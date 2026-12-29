import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const adminId = '11111111-1111-4111-8111-111111111111';
const accountId = '22222222-2222-4222-8222-222222222222';

async function installMocks(page: Page, theme: 'light' | 'dark') {
  const profile = { id: adminId, type: 'REGULAR', role: 'SuperAdmin', firstName: 'Synthetic', lastName: 'Admin', username: 'fixture-admin', email: 'admin@example.test', isEmailVerified: true, themePreference: theme };
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: adminId })).toString('base64url') + '.sig';
  const writes: string[] = [];
  await page.addInitScript(({ profile, token, theme }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', theme);
    localStorage.setItem('wiez.theme', theme);
    localStorage.setItem('aru.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), analytics: false, thirdPartySignIn: false }));
  }, { profile, token, theme });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === origin && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, message: 'OK', data }) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.endsWith('/auth/refresh')) return ok({ accessToken: token, user: profile });
    if (!['GET','HEAD'].includes(req.method())) { writes.push(req.method() + ' ' + path); return route.abort(); }
    if (path.includes('/auth/profile') || path.endsWith('/users/me')) return ok({ user: profile, ...profile });
    if (path.endsWith('/admin/users')) {
      const role = url.searchParams.get('role') === 'Admin' ? 'Admin' : 'User';
      return ok({ items: [{ id: accountId, type: 'REGULAR', role, firstName: 'Fixture', lastName: 'Account', username: 'fixture-account', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z' }] });
    }
    if (path.endsWith('/notifications/unread-count')) return ok({ count: 0 });
    if (path.endsWith('/notifications') || path.endsWith('/admin/users/reactivation-requests')) return ok({ items: [], hasNextPage: false });
    return ok({});
  });
  return writes;
}

for (const theme of ['light', 'dark'] as const) {
  for (const mode of ['shoppers', 'team'] as const) {
    test(`Admin account view selection is neutral and preserves panel identity (${mode}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: mode === 'shoppers' ? 390 : 1363, height: 936 });
      const writes = await installMocks(page, theme);
      await page.goto('/admin/users?tab=' + mode);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const group = page.getByRole('group', { name: 'Account view', exact: true });
      const table = group.getByRole('button', { name: 'Table view', exact: true });
      const cards = group.getByRole('button', { name: 'Card view', exact: true });
      const row = page.getByRole('table').getByText('Fixture Account', { exact: true });
      const card = page.locator('article').getByText('Fixture Account', { exact: true });
      await expect(row).toBeVisible();
      const geometry = async () => group.getByRole('button').evaluateAll(nodes => nodes.map(n => {
        const e = n as HTMLElement;
        return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
      }));
      const initial = await geometry();
      const verify = async (chosen: typeof table, other: typeof table) => {
        await expect(chosen).toHaveAttribute('aria-pressed', 'true');
        await expect(other).toHaveAttribute('aria-pressed', 'false');
        for (const button of [chosen, other]) {
          await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(button).toHaveCSS('box-shadow', 'none');
        }
        await expect.poll(() => chosen.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBeGreaterThan(0);
        await expect.poll(() => other.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBe(0);
        await expect(chosen).toHaveCSS('scale', '1.04');
        expect(await geometry()).toEqual(initial);
      };
      await verify(table, cards);
      await cards.focus();
      await page.keyboard.press('Enter');
      await expect(card).toBeVisible();
      await expect(row).toHaveCount(0);
      await cards.evaluate(el => (el as HTMLElement).blur());
      await verify(cards, table);
      await table.focus();
      await page.keyboard.press('Space');
      await expect(row).toBeVisible();
      await expect(card).toHaveCount(0);
      await table.evaluate(el => (el as HTMLElement).blur());
      await verify(table, cards);
      expect(writes).toEqual([]);
    });
  }
}

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1363]) {
    test(`Admin settings area selection is neutral and preserves panel identity (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 936 });
      const writes = await installMocks(page, theme);
      await page.goto('/admin/settings');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const group = page.getByRole('group', { name: 'Settings areas', exact: true });
      const sla = group.getByRole('button', { name: 'SLA Config', exact: true });
      const flags = group.getByRole('button', { name: 'Feature Flags', exact: true });
      const slaPanel = page.getByRole('heading', { name: 'SLA Configurations', exact: true });
      const flagsPanel = page.getByRole('heading', { name: 'Feature Flags', exact: true });
      await expect(slaPanel).toBeVisible();
      const geometry = async () => group.getByRole('button').evaluateAll(nodes => nodes.map(n => {
        const e = n as HTMLElement;
        return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
      }));
      const initial = await geometry();
      const verify = async (chosen: typeof sla, other: typeof sla) => {
        await expect(chosen).toHaveAttribute('aria-pressed', 'true');
        await expect(other).toHaveAttribute('aria-pressed', 'false');
        await expect(group.locator('button[aria-pressed=true]')).toHaveCount(1);
        for (const button of [chosen, other]) {
          await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(button).toHaveCSS('box-shadow', 'none');
        }
        await expect.poll(() => chosen.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBeGreaterThan(0);
        await expect.poll(() => other.evaluate(el => parseFloat(getComputedStyle(el).webkitTextStrokeWidth))).toBe(0);
        await expect(chosen).toHaveCSS('scale', '1.04');
        expect(await geometry()).toEqual(initial);
      };
      await verify(sla, flags);
      await flags.focus();
      await expect(flags).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(flagsPanel).toBeVisible();
      await expect(slaPanel).toHaveCount(0);
      await flags.evaluate(el => (el as HTMLElement).blur());
      await verify(flags, sla);
      await sla.focus();
      await expect(sla).toBeFocused();
      await page.keyboard.press('Space');
      await expect(slaPanel).toBeVisible();
      await expect(flagsPanel).toHaveCount(0);
      await sla.evaluate(el => (el as HTMLElement).blur());
      await verify(sla, flags);
      expect(writes).toEqual([]);
    });
  }
}
