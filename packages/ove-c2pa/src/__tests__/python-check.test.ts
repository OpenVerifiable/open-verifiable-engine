/**
 * Tests for Python and c2pie availability checker
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { checkPythonAndC2pie, type PythonCheckResult } from '../python-check.js';

// Mock child_process
vi.mock('node:child_process', () => {
  return {
    spawn: vi.fn(),
  };
});

// Mock fs
vi.mock('node:fs', () => {
  return {
    existsSync: vi.fn(),
  };
});

describe('python-check', () => {
  const mockSpawn = vi.mocked(spawn);
  const mockExistsSync = vi.mocked(existsSync);

  beforeEach(() => {
    vi.clearAllMocks();
    // Default: venv doesn't exist
    mockExistsSync.mockReturnValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('resolvePythonPath', () => {
    it('should use provided path if it is not "python3"', async () => {
      const customPath = '/custom/path/to/python';
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              callback(0);
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie(customPath);
      
      expect(mockSpawn).toHaveBeenCalledWith(customPath, expect.any(Array));
      expect(result.pythonPath).toBe(customPath);
    });

    it('should use venv python if available', async () => {
      mockExistsSync.mockReturnValue(true);
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              callback(0);
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      // Should check for venv path
      expect(mockExistsSync).toHaveBeenCalled();
    });

    it('should fall back to system python3 if venv not available', async () => {
      mockExistsSync.mockReturnValue(false);
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              callback(0);
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonPath).toBe('python3');
    });
  });

  describe('checkPythonAndC2pie', () => {
    it('should return error when Python is not available', async () => {
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              // First call is Python check, second would be c2pie but we never get there
              callback(1); // Non-zero exit code
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonAvailable).toBe(false);
      expect(result.c2pieInstalled).toBe(false);
      expect(result.error).toContain('Python 3 is not available');
    });

    it('should return error when Python check has error event', async () => {
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (error?: Error) => void) => {
            if (event === 'error') {
              // Error event fires, which resolves to false
              setTimeout(() => callback(new Error('spawn failed')), 0);
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonAvailable).toBe(false);
      expect(result.error).toContain('Python 3 is not available');
    });

    it('should return error when c2pie is not installed', async () => {
      // Python available
      let callCount = 0;
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              if (callCount === 0) {
                // First call: Python version check
                callback(0);
                callCount++;
              } else {
                // Second call: c2pie check
                callback(1); // c2pie not installed
              }
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonAvailable).toBe(true);
      expect(result.c2pieInstalled).toBe(false);
      expect(result.error).toContain('c2pie Python library is not installed');
    });

    it('should return error when c2pie check has error event', async () => {
      // Python available, but c2pie check has error event
      let callCount = 0;
      mockSpawn.mockImplementation(() => {
        const currentCall = callCount++;
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close' && currentCall === 0) {
              // First call: Python check succeeds
              setTimeout(() => callback(0), 0);
            } else if (event === 'error' && currentCall === 1) {
              // Second call: c2pie check has error event (resolves to false)
              setTimeout(() => callback(), 0);
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonAvailable).toBe(true);
      expect(result.c2pieInstalled).toBe(false);
      expect(result.error).toContain('c2pie Python library is not installed');
    });

    it('should return success when both Python and c2pie are available', async () => {
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (code?: number) => void) => {
            if (event === 'close') {
              callback(0); // Both checks succeed
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.pythonAvailable).toBe(true);
      expect(result.c2pieInstalled).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should handle error objects correctly', async () => {
      mockSpawn.mockImplementation(() => {
        return {
          on: vi.fn((event: string, callback: (error?: unknown) => void) => {
            if (event === 'error') {
              callback('string error'); // Non-Error object
            }
          }),
          stdout: { on: vi.fn() },
          stderr: { on: vi.fn() },
        } as any;
      });

      const result = await checkPythonAndC2pie('python3');
      
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });
  });
});

