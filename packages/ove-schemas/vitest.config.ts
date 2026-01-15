import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}', 'scripts/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['**/dist/**', '**/node_modules/**', '**/generated/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['src/**/*.ts', 'scripts/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.spec.ts',
        'src/**/__tests__/**',
        'src/generated/**',
        'scripts/**',
        '**/*.d.ts',
        '**/dist/**',
      ],
      thresholds: {
        lines: 60, // Realistic threshold - error handling paths are hard to test without mocks
        functions: 60,
        branches: 45, // Network/file system error paths are difficult to test with real implementations
        statements: 60,
      },
    },
  },
});




