import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.test.ts',
        '**/__tests__/**',
      ],
    },
  },
  resolve: {
    alias: {
      '@openverifiable/ove-node': resolve(__dirname, '../../../open-verifiable-node/packages/ove-node/dist/index.js'),
    },
  },
});

