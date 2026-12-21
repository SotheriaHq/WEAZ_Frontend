import { test, expect, type Page } from '@playwright/test';
import { gotoStudioStore } from './helpers/studio';

const catalogPlacement = (page: Page) =>
    page.getByRole('heading', { name: 'Collections', exact: true }).evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height, scrollY: window.scrollY, bodyHeight: document.body.scrollHeight };
    });

test.describe('Store Products Panel - Compact Catalog', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test.beforeEach(async ({ page }) => {
        await gotoStudioStore(page);
        await expect(page.getByRole('heading', { name: 'Your Catalog' })).toBeVisible();
    });

    test('opens search and sort without moving the catalog, then dismisses uncommitted changes', async ({ page }) => {
        const before = await catalogPlacement(page);
        const trigger = page.getByRole('button', { name: /Search, filter and sort/i });
        await trigger.click();
        const layer = page.getByRole('dialog', { name: 'Filter products' });
        await expect(layer).toBeVisible();
        expect(await catalogPlacement(page)).toEqual(before);

        const search = layer.getByRole('searchbox', { name: 'Search' });
        await search.fill('test query');
        const sortOption = layer.getByRole('group', { name: 'Sort by' }).getByRole('button', { pressed: false }).first();
        await sortOption.click();
        await expect(sortOption).toHaveAttribute('aria-pressed', 'true');
        expect(await catalogPlacement(page)).toEqual(before);

        await page.keyboard.press('Escape');
        await expect(layer).not.toBeVisible();
        await expect(trigger).toBeFocused();
        expect(await catalogPlacement(page)).toEqual(before);
        await trigger.click();
        await expect(search).toHaveValue('');
    });

    test('quick actions and Collections plus open and close without moving the catalog', async ({ page }) => {
        const before = await catalogPlacement(page);
        const quick = page.getByRole('button', { name: 'Show quick actions' });
        await quick.click();
        await expect(page.getByRole('button', { name: '🎨 Create Look' })).toBeVisible();
        expect(await catalogPlacement(page)).toEqual(before);
        await page.keyboard.press('Escape');
        await expect(quick).toBeFocused();

        const plus = page.getByRole('button', { name: 'Collection actions', exact: true }).first();
        await plus.click();
        await expect(page.getByRole('button', { name: 'Create collection', exact: true })).toBeVisible();
        expect(await catalogPlacement(page)).toEqual(before);
        await page.keyboard.press('Escape');
        await expect(plus).toBeFocused();
        expect(await catalogPlacement(page)).toEqual(before);
    });

    test('verification can be opened and analytics can be closed from the toolbar', async ({ page }) => {
        const analytics = page.getByRole('button', { name: 'Analytics', exact: true });
        const before = await catalogPlacement(page);
        await analytics.click();
        const closeAnalytics = page.getByRole('button', { name: 'Close analytics panel' });
        await expect(closeAnalytics).toBeVisible();
        await closeAnalytics.click();
        await expect(closeAnalytics).not.toBeVisible();
        expect(await catalogPlacement(page)).toEqual(before);

        const verification = page.getByRole('link', { name: /Verification ·|Verify your brand|View verification/ });
        await expect(verification).toBeVisible();
        await verification.click();
        await expect(page).toHaveURL(/\/studio\/verification/);
    });
});
