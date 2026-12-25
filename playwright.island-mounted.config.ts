import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/e2e',testMatch:'island-mounted-geometry.spec.ts',timeout:60000,retries:0,workers:1,reporter:'list',
 outputDir:'./test-results/island-mounted-geometry',use:{baseURL:'http://127.0.0.1:4197',channel:'chrome',headless:true,serviceWorkers:'block',screenshot:'only-on-failure'},
 webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4197',url:'http://127.0.0.1:4197/tests/fixtures/island-geometry.html',reuseExistingServer:false,timeout:60000}});
