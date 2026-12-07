import { test, expect } from '@playwright/test';
import { loginAsBrand } from './helpers/auth';

test('dashboard flow', async ({ page }) => {
    page.on('console', msg => console.log('BROWSER LOG:', msg.text()));
    page.on('pageerror', err => console.log('BROWSER ERROR:', err));
    page.on('requestfailed', req => console.log(`REQUEST FAILED: ${req.url()} - ${req.failure()?.errorText}`));

    console.log('Navigating to login...');
    await loginAsBrand(page);

    console.log('Waiting for redirect...');
    console.log('Redirected to:', page.url());

    console.log('Navigating to Studio dashboard...');
    await page.goto('/studio');

    console.log('Verifying overview...');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByText('Total Revenue')).toBeVisible();
    await expect(page.getByText('Recent Activity')).toBeVisible();

    console.log('Navigating to orders...');
    await page.goto('/studio?tab=orders');
    await expect(page.getByText('Standard Orders')).toBeVisible();
    await expect(page.getByText('Custom Orders')).toBeVisible();

    console.log('Navigating to analytics...');
    await page.goto('/studio?tab=analytics');
    await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
    await expect(page.getByText('Revenue Over Time')).toBeVisible();

    console.log('Navigating to finance...');
    await page.goto('/studio?tab=finance');
    await expect(page.getByRole('heading', { name: 'Finance' })).toBeVisible();
    await expect(page.getByText('Available balance')).toBeVisible();
});
