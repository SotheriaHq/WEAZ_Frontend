import { defineConfig } from '@playwright/test';

// Each existing spec intercepts its own exact loopback origin. Share the built
// artifact without changing those mocks or starting competing port listeners.
const studioOrigin = 'http://127.0.0.1:4181';
const designOrigin = 'http://127.0.0.1:4196';
const chromiumPath = process.env.ARU_TEST_CHROMIUM_PATH;
export default defineConfig({
  testDir: './tests/e2e', timeout: 90000, retries: 0, workers: 3,
  reporter: 'list', outputDir: './test-results/catalog-batch',
  use: {
    channel: chromiumPath ? undefined : 'chrome',
    launchOptions: chromiumPath ? { executablePath: chromiumPath } : undefined,
    headless: true, serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'product', workers: 1, testMatch: ['mobile-studio-create-product.spec.ts','product-expanded-table-responsive.spec.ts'], use: { baseURL: studioOrigin } },
    { name: 'design', workers: 1, testMatch: 'design-composer-state.spec.ts', use: { baseURL: designOrigin } },
    { name: 'collection', workers: 1, testMatch: ['mobile-studio-collection-builder.spec.ts','mobile-studio-collections-management.spec.ts'], use: { baseURL: studioOrigin } },
  ],
  webServer: [
    { command: 'npm run preview -- --host 127.0.0.1 --port 4181 --strictPort', url: studioOrigin, reuseExistingServer: false, timeout: 60000 },
    { command: 'npm run preview -- --host 127.0.0.1 --port 4196 --strictPort', url: designOrigin, reuseExistingServer: false, timeout: 60000 },
  ],
});
