import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'auth03-offline-actor.spec.ts',
  timeout: 60000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: './test-results/auth03-offline-actor',
  use: {
    baseURL: 'http://127.0.0.1:5179',
    channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
    headless: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite --config vite.auth03-fixture.config.ts',
    url: 'http://127.0.0.1:5179/',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      VITE_API_BASE_URL: 'https://audit-fixture.invalid',
      VITE_API_WITH_CREDENTIALS: 'false',
      VITE_GOOGLE_CLIENT_ID: '',
      VITE_SENTRY_DSN: '',
    },
  },
});
