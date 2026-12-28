import { defineConfig } from '@playwright/test';

// ORDER-06 uses the existing intercepted synthetic owner/order fixture.
// Do not load the shared signed-in global setup or stored browser credentials.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'mobile-studio-custom-order.spec.ts',
  grep: /seller opens scrolled order list at top with overdue and plain timeline/,
  timeout: 90000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  outputDir: './test-results/order06-overdue',
  use: {
    baseURL: 'http://127.0.0.1:4181',
    headless: true,
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : undefined,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4181',
    url: 'http://127.0.0.1:4181/',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
