import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e', testMatch: 'shared-delivery-address-book.spec.ts', timeout: 90000, retries: 0, workers: 1, reporter: 'list',
  outputDir: './test-results/shared-delivery-address-book',
  use: { baseURL: 'http://127.0.0.1:4198', channel: 'chrome', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4198', url: 'http://127.0.0.1:4198/', reuseExistingServer: false, timeout: 60000 },
});
