import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'studio-queue-tab-stability.spec.ts',timeout:90000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/studio-queue-tabs',
  use:{baseURL:'http://127.0.0.1:4191',headless:true,channel:process.env.CHROMIUM_PATH ? undefined:'chrome',launchOptions:process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}:undefined,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4191',url:'http://127.0.0.1:4191/',reuseExistingServer:false,timeout:60000},
});
