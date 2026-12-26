import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./tests/e2e',testMatch:['mobile-studio-create-product.spec.ts','product-expanded-table-responsive.spec.ts'],timeout:90000,retries:0,workers:1,reporter:'list',
  outputDir:'./test-results/mobile-studio-create-product',
  use:{baseURL:'http://127.0.0.1:4181',channel:'chrome',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4181',url:'http://127.0.0.1:4181/',reuseExistingServer:false,timeout:60000},
});
