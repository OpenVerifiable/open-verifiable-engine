import { defineConfig } from 'vitest/config';

const sourceGlobs = ['packages/*/src/**/*.{ts,tsx}'];
const testGlobs = [
  'packages/*/src/**/*.{test,spec}.{ts,tsx}',
  'packages/*/src/**/__tests__/**/*.{ts,tsx}',
  'scripts/**/__tests__/**/*.{test,spec}.{ts,tsx}',
  'apps/*/src/**/__tests__/**/*.{test,spec}.{ts,tsx}'
];

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: testGlobs,
    exclude: ['**/dist/**', '**/node_modules/**'],
    coverage: {
      provider: 'v8',
      include: sourceGlobs,
      exclude: [
        'packages/ove-storage/src/index.ts',
        'packages/ove-schemas/src/index.ts',
        'packages/ove-risk/src/index.ts'
      ],
      reporter: ['text', 'json', 'html'],
      reportsDirectory: 'coverage',
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80
      }
    }
  }
});


