import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'product-commerce-actions.spec.ts',timeout:60000,retries:0,workers:1,reporter:'list',outputDir:'./test-results/product-commerce-actions',
  use:{baseURL:'http://127.0.0.1:4182',channel:process.env.ARU_TEST_CHROMIUM_PATH ? undefined : 'chrome',launchOptions:process.env.ARU_TEST_CHROMIUM_PATH ? {executablePath:process.env.ARU_TEST_CHROMIUM_PATH} : undefined,headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4182',url:'http://127.0.0.1:4182/',reuseExistingServer:false,timeout:60000},
});
