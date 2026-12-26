import { expect, test, type Page, type Locator } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const actorId = '11111111-1111-4111-8111-111111111111';
const brandId = '22222222-2222-4222-8222-222222222222';
const threadId = '33333333-3333-4333-8333-333333333333';
const participantName = 'Synthetic Atelier with a long name';
const profile = { id: actorId, type: 'REGULAR', role: 'USER', email: 'synthetic-shopper@example.com',
  firstName: 'Synthetic', lastName: 'Shopper', username: 'syntheticshopper', isEmailVerified: true, gender: 'MAN' };
const participant = { id: brandId, displayName: participantName, username: 'syntheticatelier' };
const now = '2026-12-01T10:00:00.000Z';
const conversation = { threadId, contextType: 'DIRECT', title: 'A long synthetic conversation title about garment delivery',
  subtitle: 'Synthetic message preview', participant, createdAt: now, lastMessageAt: now, unreadCount: 0, hasUnread: false };
const thread = { id: threadId, status: 'OPEN' };
const message = { id: 'fixture-message', threadId, senderUserId: brandId, senderRole: 'BRAND_OWNER',
  kind: 'USER', visibilityState: 'VISIBLE', bodyText: 'A synthetic message for responsive geometry.', createdAt: now,
  attachments: [], sender: participant };
const order = (id: string) => ({ id, type: 'STANDARD_ORDER', status: 'PAID', state: 'active',
  title: `Very long synthetic order title ${id} with garment description`, totalAmount: 50000, currency: 'NGN',
  createdAt: now, canView: false, canDispute: false, canCancel: false });

async function setup(page: Page) {
  const token = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: actorId })).toString('base64url') + '.sig';
  await page.addInitScript(({ token, profile }) => {
    localStorage.setItem('ARU_ACCESS_TOKEN', token);
    localStorage.setItem('ARU_USER', JSON.stringify(profile));
    localStorage.setItem('theme', 'light');
    localStorage.setItem('wiez.theme', 'light');
    localStorage.setItem('aru.consent.v1', JSON.stringify({ version: '2026-04-20', essential: true, analytics: false, personalization: false }));
  }, { token, profile });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.protocol === 'data:' || (url.origin === origin && ['document','script','stylesheet','font','image','media'].includes(request.resourceType()))) return route.continue();
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
    const ok = (data: unknown) => route.fulfill({ status: 200, headers, contentType: 'application/json',
      body: JSON.stringify({ statusCode: 200, message: 'OK', data }) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (!['GET'].includes(request.method()) && !path.endsWith('/auth/refresh') && !path.endsWith(`/threads/${threadId}/read`)) return route.abort();
    if (path.endsWith('/auth/profile') || path.endsWith('/auth/refresh') || path.endsWith('/auth/me')) return ok({ accessToken: token, user: profile, ...profile });
    if (path.endsWith('/messaging/inbox')) return ok({ items: [conversation], hasNextPage: false, endCursor: null });
    if (path.endsWith(`/messaging/threads/${threadId}/messages`)) return ok({ items: [message], hasNextPage: false, endCursor: null, thread });
    if (path.endsWith(`/messaging/threads/${threadId}/orders`)) return ok({ items: [order('fixture-order-one'), order('fixture-order-two')] });
    if (path.endsWith(`/messaging/threads/${threadId}/resolve`)) return ok({ threadId, contextType: 'DIRECT', targetUrl: `/messages?threadId=${threadId}` });
    if (path.endsWith(`/messaging/threads/${threadId}/read`)) return ok({ success: true, threadId });
    if (path.endsWith('/messaging/unread-count')) return ok({ unreadCount: 0 });
    if (path.includes('/notification')) return ok({ items: [], unreadCount: 0, total: 0 });
    if (path.includes('/saved') || path.includes('/cart')) return ok({ items: [], total: 0 });
    if (['image','font','media'].includes(request.resourceType())) return route.abort();
    return ok({});
  });
  await page.goto('/messages');
  const consent = page.getByRole('button', { name: 'Reject optional' });
  if (await consent.isVisible().catch(() => false)) await consent.click();
}

const geometry = (element: Locator) => element.evaluate(target => {
  const rect = target.getBoundingClientRect();
  const candidates = Array.from(document.querySelectorAll('button[title="Runway"]'));
  const rail = candidates.map(button => {
    let parent: HTMLElement | null = button;
    while (parent) {
      const bounds = parent.getBoundingClientRect();
      if (getComputedStyle(parent).position === 'fixed' && bounds.width > 0 && bounds.width <= 100 &&
        bounds.left >= -1 && bounds.left < 2 && bounds.height > 100) return bounds;
      parent = parent.parentElement;
    }
    return null;
  }).find(Boolean);
  const overlap = rail ? Math.max(0, Math.min(rail.right, rect.right) - Math.max(rail.left, rect.left)) *
    Math.max(0, Math.min(rail.bottom, rect.bottom) - Math.max(rail.top, rect.top)) : 0;
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, rail: Boolean(rail), overlap,
    viewportWidth: innerWidth, viewportHeight: innerHeight, horizontalOverflow: document.documentElement.scrollWidth - innerWidth };
});

for (const width of [390, 760, 768, 820, 1023, 1024, 1363]) {
  test(`Messages rail and conversation never overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 936 });
    await setup(page);
    const row = page.getByRole('button', { name: new RegExp(participantName) });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const listGeometry = await geometry(row);
    expect(listGeometry.overlap, JSON.stringify(listGeometry)).toBeLessThanOrEqual(1);
    const listName = row.getByText(participantName, { exact: true });
    const listNameGeometry = await listName.evaluate(el => ({ overflow: el.scrollWidth - el.clientWidth, truncation: getComputedStyle(el).textOverflow }));
    expect(listNameGeometry.overflow).toBeLessThanOrEqual(1);
    expect(listNameGeometry.truncation).toBe('clip');
    if (width < 1024) {
      await expect(page.getByPlaceholder('Type a message...')).toHaveCount(0);
    }
    await row.click();
    const heading = page.getByRole('heading', { name: participantName, exact: true });
    await expect(heading).toBeVisible();
    const headingGeometry = await heading.evaluate(el => ({ overflow: el.scrollWidth - el.clientWidth, truncation: getComputedStyle(el).textOverflow }));
    expect(headingGeometry.overflow).toBeLessThanOrEqual(1);
    expect(headingGeometry.truncation).toBe('clip');
    const composer = page.getByPlaceholder('Type a message...');
    await expect(composer).toBeVisible();
    await expect(page.getByText(message.bodyText, { exact: true })).toBeVisible();
    const back = page.getByRole('button', { name: 'Back to messages' });
    const control = width < 1024 ? back : heading;
    await expect(control).toBeVisible();
    const activeGeometry = await geometry(control);
    expect(activeGeometry.overlap, JSON.stringify(activeGeometry)).toBeLessThanOrEqual(1);
    expect(activeGeometry.horizontalOverflow).toBeLessThanOrEqual(2);
    const composeGeometry = await geometry(composer);
    expect(composeGeometry.left).toBeGreaterThanOrEqual(0);
    expect(composeGeometry.right).toBeLessThanOrEqual(width + 1);
    expect(composeGeometry.bottom).toBeLessThanOrEqual(936 + 1);
    const details = page.getByTitle('Conversation details', { exact: true });
    await expect(details).toBeVisible();
    await details.click();
    await expect(page.getByRole('button', { name: 'Close conversation details', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close conversation details', exact: true }).click({ position: { x: 10, y: 10 } });
    if (width < 1024) {
      await back.click();
      await expect(row).toBeVisible();
      expect((await geometry(row)).overlap).toBeLessThanOrEqual(1);
    }
  });
}

test('Messages resize from desktop through tablet to 760px keeps list and composer independent', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 936 });
  await setup(page);
  const row = page.getByRole('button', { name: new RegExp(participantName) });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await page.setViewportSize({ width: 820, height: 936 });
  await expect(row).toBeVisible();
  await expect.poll(async () => (await geometry(row)).overlap).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 760, height: 936 });
  await expect.poll(async () => (await geometry(row)).overlap).toBeLessThanOrEqual(1);
  await row.click();
  const back = page.getByRole('button', { name: 'Back to messages' });
  await expect(back).toBeVisible();
  expect((await geometry(back)).overlap).toBeLessThanOrEqual(1);
});
