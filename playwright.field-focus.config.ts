import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e/field-focus',timeout:60000,retries:0,workers:1,reporter:'list',outputDir:'test-results/field-focus',
  use:{baseURL:'http://127.0.0.1:4201',headless:true,channel:process.env.CHROMIUM_PATH ? undefined : 'chrome',launchOptions:process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}:undefined},
  webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4201',url:'http://127.0.0.1:4201/tests/e2e/field-focus/fixture.html',reuseExistingServer:false,timeout:60000},
});
