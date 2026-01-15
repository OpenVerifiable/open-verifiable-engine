import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 60000, // Docker operations can be slow
    hookTimeout: 30000,
    // Force single-threaded execution: Docker-based integration tests cannot run in parallel.
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    sequence: {
      concurrent: false, // Run tests sequentially to avoid Docker conflicts
    },
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.ts'],
    // Test suites for different test types
    testNamePattern: process.env.TEST_SUITE
      ? undefined
      : undefined, // Allow filtering by suite via env var
    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'dist/**',
        'test/**',
        'vitest.config.ts',
        '**/*.test.ts',
        '**/*.spec.ts',
      ],
      include: ['src/**/*.ts'],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 60,
        statements: 70,
      },
    },
    // Separate test suites
    // Unit tests: fast, no Docker
    // Integration tests: require Docker, slower
    // E2E tests: full workflow, slowest
  },
});


