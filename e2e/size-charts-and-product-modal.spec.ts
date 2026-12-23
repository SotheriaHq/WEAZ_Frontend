import { test, expect } from '@playwright/test';

test.describe('Size Charts & Measurement Guide', () => {
  test('desktop guide updates the body and instructions and retains conversion settings', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/size-charts');
    await expect(page.getByRole('heading', { name: 'Find the right measurement.' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Upper body/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Arms & sleeves/ })).toBeVisible();
    await page.getByRole('button', { name: /Lower body/ }).click();
    await expect(page.getByRole('listbox', { name: 'Measurement points' }).getByRole('option')).toHaveCount(10);
    await page.getByRole('option', { name: /Total Crotch/ }).click();
    await expect(page.getByRole('img', { name: /Total Crotch.*side view/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Total Crotch/ })).toBeVisible();
    await page.getByRole('button', { name: 'in', exact: true }).click();
    await expect(page.getByText('16 – 43 in')).toBeVisible();
    await expect(page.getByRole('link', { name: /Size charts & preferences/ })).toBeVisible();
    await page.getByRole('link', { name: /Size charts & preferences/ }).click();
    await expect(page.getByRole('heading', { name: /Bespoke Size Charts & Measurement Guide/i })).toBeVisible();
    await expect(page.getByText('Use a Flexible Tape')).toBeVisible();
    await expect(page.getByText('Unit: IN').first()).toBeVisible();
  });

  for (const width of [360, 390, 430]) {
    test(`mobile ${width}px keeps a bold fixed diagram and independently scrolls the points and instructions`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/size-charts');
      const figure = page.getByRole('img', { name: /Full Chest.*front view/ });
      await expect(figure).toBeVisible();
      const diagram = page.locator('.aru-guide-diagram');
      const before = await diagram.boundingBox();
      expect(before?.height).toBeGreaterThan(230);
      const list = page.getByRole('listbox', { name: 'Measurement points' });
      const listBox = await list.boundingBox();
      expect(listBox).not.toBeNull();
      await page.mouse.move(listBox!.x + listBox!.width / 2, listBox!.y + listBox!.height / 2);
      await page.mouse.wheel(0, 500);
      await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      expect((await diagram.boundingBox())?.y).toBeCloseTo(before!.y, 0);
      await page.getByRole('searchbox', { name: 'Search measurement points' }).fill('height');
      await list.getByRole('option', { name: 'Height', exact: true }).click();
      await page.getByRole('tab', { name: 'Instructions' }).click();
      await expect(page.getByRole('heading', { name: 'Height', exact: true })).toBeVisible();
      const guide = page.getByLabel('Complete measurement instructions');
      const guideBox = await guide.boundingBox();
      expect(guideBox).not.toBeNull();
      await page.mouse.move(guideBox!.x + guideBox!.width / 2, guideBox!.y + guideBox!.height / 2);
      await page.mouse.wheel(0, 500);
      await expect.poll(() => guide.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      expect((await diagram.boundingBox())?.y).toBeCloseTo(before!.y, 0);
      await expect(page.getByRole('img', { name: /Height, front view/ })).toBeVisible();
      await page.getByRole('tab', { name: 'Find point' }).click();
      await expect(list.getByRole('option', { name: 'Height', exact: true })).toHaveAttribute('aria-selected', 'true');
    });
  }
});
