import path from 'node:path';
import { defineConfig } from 'vite';

// Dedicated loopback test server, no application deployment/plugin/telemetry setup.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(process.cwd(), 'src') }, dedupe: ['react', 'react-dom'] },
  server: { host: '127.0.0.1', port: 5179, strictPort: true },
  define: { __WIEZ_BUILD_ID__: JSON.stringify('auth03-synthetic-fixture') },
});
