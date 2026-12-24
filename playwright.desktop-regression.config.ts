import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./tests/desktop-regression',testMatch:'*.spec.ts',timeout:90000,retries:0,workers:2,reporter:'list',outputDir:'./test-results/desktop-regression',
use:{baseURL:'http://127.0.0.1:4199',channel:'chrome',headless:true,serviceWorkers:'block',screenshot:'only-on-failure'},
webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4199',url:'http://127.0.0.1:4199/',reuseExistingServer:false,timeout:60000}});
