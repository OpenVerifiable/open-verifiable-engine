import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import path from 'path';
import { fileURLToPath } from 'url';

// Following ov-public-utility-tool's proven pattern
export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
      include: ['crypto', 'stream', 'util', 'buffer', 'process'],
    }),
  ],
  server: {
    port: 5173,
    host: '0.0.0.0',
    allowedHosts: [
      'ligniform-matilda-brushy.ngrok-free.dev',
      '.ngrok-free.dev',
      '.ngrok-free.app',
      '.ngrok.app'
    ]
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      path: 'path-browserify',
      util: 'util',
      buffer: 'buffer',
      crypto: 'crypto-browserify',
    },
  },
  define: {
    global: 'globalThis',
    'process.env': '{}',
  },
  // Vite automatically loads .env.local which will contain VITE_API_URL from backend
  envPrefix: 'VITE_',
  optimizeDeps: {
    include: [
      'buffer',
      'crypto-browserify',
    ],
    exclude: ['c2pa'], // Let c2pa handle its own WASM loading
  },
  worker: {
    format: 'es',
  },
  // Ensure WASM files are handled correctly
  assetsInclude: ['**/*.wasm'],
});



