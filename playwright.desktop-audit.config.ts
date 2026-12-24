import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./tests/desktop-audit',testMatch:'*.spec.ts',timeout:180000,retries:0,workers:3,reporter:'list',outputDir:'./test-results/desktop-audit',
use:{baseURL:'http://127.0.0.1:4199',headless:true,channel:'chrome',serviceWorkers:'block',screenshot:'off'},
webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4199',url:'http://127.0.0.1:4199/',reuseExistingServer:false,timeout:60000}});
