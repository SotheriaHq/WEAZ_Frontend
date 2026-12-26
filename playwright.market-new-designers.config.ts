import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'market-new-designers.spec.ts',timeout:60_000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/market-new-designers',
  use:{baseURL:'http://127.0.0.1:4197',channel:'chrome',headless:true,screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4197',url:'http://127.0.0.1:4197/',reuseExistingServer:false,timeout:60_000},
});
