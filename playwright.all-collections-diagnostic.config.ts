import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./tests/e2e',testMatch:'all-collections-390-geometry-diagnostic.spec.ts',
 timeout:45000,workers:1,retries:0,reporter:'list',
 outputDir:'test-results/all-collections-390-diagnostic',
 use:{channel:'chrome',headless:true,serviceWorkers:'block',trace:'on',baseURL:'http://127.0.0.1:4181'},
 webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4181 --strictPort',url:'http://127.0.0.1:4181',reuseExistingServer:false,timeout:60000}
});