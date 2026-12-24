import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'checkout-summary-responsive.spec.ts',timeout:90000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/checkout-summary',
  use:{baseURL:'http://127.0.0.1:4197',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure',launchOptions:process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}:undefined,channel:process.env.CHROMIUM_PATH ? undefined:'chrome'},
  webServer:{command:process.env.CHECKOUT_SUMMARY_DEV==='1'?'npm run dev -- --host 127.0.0.1 --port 4197':'npm run preview -- --host 127.0.0.1 --port 4197',url:'http://127.0.0.1:4197/',reuseExistingServer:false,timeout:60000},
});
