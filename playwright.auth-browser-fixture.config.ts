import { defineConfig } from '@playwright/test';

// Synthetic browser context only, independent of the authenticated default setup.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: ['auth-browser-fixture.spec.ts', 'profile-avatar-reentry.spec.ts'],
  timeout: 60000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: './test-results/auth-browser-fixture',
  use: {
    baseURL: 'http://127.0.0.1:5176',
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
    headless: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176/',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
