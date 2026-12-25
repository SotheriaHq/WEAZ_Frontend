import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./tests/e2e',
 testMatch:'island-layering.spec.ts',
 grep:/aligns the mobile active Island indicator/,
 timeout:90000,retries:0,workers:1,reporter:'list',
 outputDir:'./test-results/island-geometry',
 use:{baseURL:'http://127.0.0.1:4198',channel:'chrome',headless:true,serviceWorkers:'block',screenshot:'only-on-failure'},
 webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4198',url:'http://127.0.0.1:4198/',reuseExistingServer:false,timeout:60000}
});
