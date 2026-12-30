import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: ['market-phase1.spec.ts', 'market-return-anchor.spec.ts'],
  grep: /compact Market top controls|desktop Market quick view Back/,
  timeout: 60000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  outputDir: './test-results/market-compact',
  use: { baseURL: 'http://127.0.0.1:4189', channel: 'chrome', headless: true, screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4189', url: 'http://127.0.0.1:4189/', reuseExistingServer: false, timeout: 60000 },
});
