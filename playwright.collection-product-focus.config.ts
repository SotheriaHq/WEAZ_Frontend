import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'standalone-collection-product-focus.spec.ts',
  timeout: 90000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  outputDir: './test-results/standalone-collection-product-focus',
  use: {
    baseURL: 'http://127.0.0.1:4189',
    channel: 'chrome',
    headless: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4189',
    url: 'http://127.0.0.1:4189/',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
