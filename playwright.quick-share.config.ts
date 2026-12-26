import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e', testMatch: 'profile-quick-share.spec.ts', timeout: 60000,
  retries: 0, workers: 1, reporter: 'list', outputDir: './test-results/profile-quick-share',
  use: { baseURL: 'http://127.0.0.1:4192', channel: 'chrome', headless: true, serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4192', url: 'http://127.0.0.1:4192/', reuseExistingServer: false, timeout: 60000 },
});