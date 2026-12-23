import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./tests/e2e',
  testMatch:'runway-desktop-stage.spec.ts',
  timeout:60000,
  retries:0,
  workers:1,
  reporter:'list',
  outputDir:'./test-results/runway-desktop-stage',
  use:{baseURL:'http://127.0.0.1:4179',channel:'chrome',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4179',url:'http://127.0.0.1:4179/',reuseExistingServer:false,timeout:60000},
});
