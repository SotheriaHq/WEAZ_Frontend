import { defineConfig } from '@playwright/test';

// This suite always uses a new fixture-only context, no authenticated global setup.
export default defineConfig({
  testDir: './tests/e2e', testMatch:'payout-confirmation-fixture.spec.ts',
  timeout:60000, retries:0, workers:1, reporter:'list', outputDir:'./test-results/payout-confirmation-fixture',
  use:{baseURL:'http://127.0.0.1:5177',channel:process.env.CHROMIUM_PATH?undefined:'chrome',
    launchOptions:process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:undefined,
    headless:true,serviceWorkers:'block',trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 5177 --strictPort',url:'http://127.0.0.1:5177/',
    reuseExistingServer:false,timeout:60000},
});
