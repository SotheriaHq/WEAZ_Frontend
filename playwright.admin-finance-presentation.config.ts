import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./tests/e2e', testMatch:'admin-finance-presentation.spec.ts',
  timeout:120000, expect:{timeout:30000}, retries:0, workers:1, reporter:'list', outputDir:'./test-results/admin-finance-presentation',
  use:{baseURL:'http://127.0.0.1:4183',channel:'chrome',headless:true,serviceWorkers:'block',timezoneId:'UTC',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4183',url:'http://127.0.0.1:4183/',reuseExistingServer:false,timeout:60000},
});
