/**
 * @ove/test-utils
 * Shared testing utilities for Open Verifiable Engine packages
 * 
 * Provides standardized test configuration and coverage helpers
 * per ADR 0010 and ADR 0042
 * 
 * Note: Vitest automatically prevents coverage generation if tests fail,
 * so no explicit validation script is needed.
 */

/**
 * Standard test configuration for all packages
 * 
 * Use this in vitest.config.ts:
 * ```typescript
 * import { standardTestConfig } from '@ove/test-utils';
 * export default defineConfig(standardTestConfig);
 * ```
 */
export const standardTestConfig = {
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    exclude: ['**/dist/**', '**/node_modules/**'],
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
  }
};

/**
 * Standard coverage thresholds
 */
export const standardCoverageThresholds = {
  statements: 80,
  branches: 75,
  functions: 80,
  lines: 80
} as const;

