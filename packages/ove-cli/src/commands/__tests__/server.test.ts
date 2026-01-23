/**
 * Tests for server command
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { serverCommand } from '../server.js';

// Mock chalk
vi.mock('chalk', () => {
  const mockChalk = (str: string) => str;
  return {
    default: {
      bold: {
        cyan: mockChalk,
      },
      red: mockChalk,
    },
  };
});

// Note: We can't easily mock dynamic imports, so we test what we can:
// - Environment variables are set correctly
// - Error handling path exists (even if we can't fully test the import)

describe('serverCommand', () => {
  const originalEnv = process.env;
  const originalCwd = process.cwd;
  const mockExit = vi.fn() as any;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.cwd = originalCwd;
    // Mock process.exit to prevent actual exit
    vi.spyOn(process, 'exit').mockImplementation(mockExit);
  });

  afterEach(() => {
    process.env = originalEnv;
    process.cwd = originalCwd;
    vi.restoreAllMocks();
  });

  it('should set PORT and HOST environment variables', async () => {
    // The import will fail, but env vars should be set first
    try {
      await serverCommand({
        port: '8080',
        host: '0.0.0.0',
      });
    } catch {
      // Expected - import will fail
    }

    expect(process.env.PORT).toBe('8080');
    expect(process.env.HOST).toBe('0.0.0.0');
  });

  it('should set environment variables before attempting import', async () => {
    // The actual import will fail (server.ts doesn't exist in test), 
    // but we can verify env vars are set before that happens
    try {
      await serverCommand({
        port: '3000',
        host: 'localhost',
      });
    } catch {
      // Expected - import will fail
    }

    // Verify environment variables were set
    expect(process.env.PORT).toBe('3000');
    expect(process.env.HOST).toBe('localhost');
  });

  it('should handle server import errors gracefully', async () => {
    // The import will fail, triggering error handling
    try {
      await serverCommand({
        port: '3000',
        host: 'localhost',
      });
    } catch {
      // Expected
    }

    // Should call process.exit with error code
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('should preserve existing environment variables', async () => {
    process.env.NODE_ENV = 'production';
    process.env.CUSTOM_VAR = 'custom-value';

    // The import will fail, but env vars should be set first
    try {
      await serverCommand({
        port: '3000',
        host: 'localhost',
      });
    } catch {
      // Expected - import will fail
    }

    expect(process.env.NODE_ENV).toBe('production');
    expect(process.env.CUSTOM_VAR).toBe('custom-value');
    expect(process.env.PORT).toBe('3000');
    expect(process.env.HOST).toBe('localhost');
  });

  it('should handle different port values', async () => {
    // The import will fail, but env vars should be set first
    try {
      await serverCommand({
        port: '9000',
        host: '127.0.0.1',
      });
    } catch {
      // Expected to fail
    }

    expect(process.env.PORT).toBe('9000');
    expect(process.env.HOST).toBe('127.0.0.1');
  });
});

