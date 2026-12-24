import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e', testMatch: 'design-composer-state.spec.ts', timeout: 90000, retries: 0, workers: 1, reporter: 'list',
  outputDir: './test-results/design-composer-state',
  use: { baseURL: 'http://127.0.0.1:4196', channel: 'chrome', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4196', url: 'http://127.0.0.1:4196/', reuseExistingServer: false, timeout: 60000 },
});
