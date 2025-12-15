import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    exclude: ['**/dist/**', '**/node_modules/**', '**/test-utils.ts', '**/__tests__/test-utils.ts'],
    // Ensure module resolution uses this workspace's node_modules for @aws-sdk/client-s3
    // so mocks can intercept it
    deps: {
      inline: [
        // Inline the SDK adapter so mocks can intercept its dependencies
        /open-verifiable-id-sdk/
      ]
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/__tests__/**'],
      thresholds: {
        statements: 80,
        branches: 75,
        functions: 80,
        lines: 80
      }
    }
  },
  resolve: {
    // Ensure @aws-sdk/client-s3 resolves to this workspace's node_modules
    // so vitest mocks can intercept it
    alias: {
      '@aws-sdk/client-s3': resolve(__dirname, '../../node_modules/@aws-sdk/client-s3'),
      '@ove/studio-client': resolve(__dirname, '../ove-studio-client/src/index.ts')
    }
  }
});



