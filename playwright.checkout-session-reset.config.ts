import { defineConfig } from '@playwright/test';

// Separate mock-only configuration: never invoke e2e/global-setup.ts,
// its authenticated brand fixture or a stored browser profile.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'checkout-session-reset.spec.ts',
  timeout: 90000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  outputDir: './test-results/checkout-session-reset',
  use: {
    baseURL: 'http://127.0.0.1:5175',
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
    headless: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5175 --strictPort',
    url: 'http://127.0.0.1:5175/',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
