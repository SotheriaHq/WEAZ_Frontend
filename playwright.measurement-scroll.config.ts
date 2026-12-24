import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'design-measurement-scroll.spec.ts',timeout:90000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/design-measurement-scroll',
  use:{baseURL:'http://127.0.0.1:4188',channel:process.env.CHROMIUM_PATH ? undefined:'chrome',launchOptions:process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}:undefined,headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4188',url:'http://127.0.0.1:4188/',reuseExistingServer:false,timeout:60000},
});
