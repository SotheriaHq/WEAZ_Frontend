import { expect, test, type Locator } from '@playwright/test';
async function style(el: Locator) {
  return el.evaluate(node => {const s=getComputedStyle(node); return {shadow:s.boxShadow, border:s.borderTopColor, outline:s.outlineStyle, transform:s.transform, focusVisible:node.matches(':focus-visible')};});
}
for (const theme of ['light','dark']) {
  test('actual Admin search and shared text fields use only bottom indicators: '+theme, async ({page}) => {
    await page.goto('/tests/e2e/field-focus/fixture.html?theme='+theme);
    const adminSearch=page.getByPlaceholder('Order, brand or shopper');
    await expect(adminSearch).toBeVisible();
    const before=await style(adminSearch);
    await adminSearch.click(); await adminSearch.fill('SIT synthetic');
    await expect(adminSearch).toHaveValue('SIT synthetic');
    await expect.poll(async()=> (await style(adminSearch)).shadow).toMatch(/inset/);
    const after=await style(adminSearch);
    expect(after.border).toBe(before.border); expect(after.outline).toBe('none');
    expect(after.transform).toBe('none'); expect(after.shadow).not.toContain('0px 0px 0px 2px');
    for (const field of [page.getByRole('combobox',{name:'Shopper search'}), page.getByLabel('Street address'), page.getByLabel('Auth email')]) {
      await field.click();
      await expect.poll(async()=> (await style(field)).shadow).toMatch(/inset/);
      expect((await style(field)).transform).toBe('none');
    }
    await page.getByLabel('Description').click();
    await expect(page.getByLabel('Description')).toHaveAttribute('aria-invalid','true');
    await expect.poll(async()=> (await style(page.getByLabel('Description'))).shadow).toContain('rgb(239, 68, 68)');
    await page.getByRole('button',{name:'City'}).click();
    await page.getByPlaceholder('Search cities').fill('lag');
    await expect.poll(async()=> (await style(page.getByPlaceholder('Search cities'))).shadow).toMatch(/inset/);
    await expect(page.getByRole('option',{name:'Lagos'})).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByLabel('Street address').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Description')).toBeFocused();
    expect((await style(page.getByLabel('Description'))).focusVisible).toBe(true);
    await page.emulateMedia({forcedColors:'active'});
    await expect.poll(async()=> (await style(page.getByLabel('Description'))).outline).toBe('solid');
  });
}
