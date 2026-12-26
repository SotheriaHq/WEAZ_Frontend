import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'main-island-route.spec.ts',timeout:90000,retries:0,workers:1,reporter:'list',outputDir:'./test-results/main-island-route',
  use:{baseURL:'http://127.0.0.1:4193',channel:'chrome',headless:true,serviceWorkers:'block',screenshot:'only-on-failure',trace:'retain-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4193',url:'http://127.0.0.1:4193/',reuseExistingServer:false,timeout:60000},
});