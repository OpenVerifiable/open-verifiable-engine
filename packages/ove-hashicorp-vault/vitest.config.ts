import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    exclude: [
      '**/dist/**', 
      '**/node_modules/**',
      '**/global-setup.ts',
      '**/global-teardown.ts',
      '**/setup-vault.ts',
    ],
    // Setup and teardown for integration tests
    setupFiles: [],
    globalSetup: './src/__tests__/global-setup.ts',
    globalTeardown: './src/__tests__/global-teardown.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts', 
        'src/**/__tests__/**',
        'src/**/global-setup.ts',
        'src/**/global-teardown.ts',
        'src/**/setup-vault.ts',
      ],
      thresholds: {
        statements: 80,
        branches: 75,
        functions: 80,
        lines: 80
      }
    },
  },
});

