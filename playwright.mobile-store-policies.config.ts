import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:['mobile-store-policies.spec.ts','store-policy-chart-responsive.spec.ts'],timeout:90000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/mobile-store-policies',
  use:{baseURL:'http://127.0.0.1:4195',channel:'chrome',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4195',url:'http://127.0.0.1:4195/',reuseExistingServer:false,timeout:60000},
});
