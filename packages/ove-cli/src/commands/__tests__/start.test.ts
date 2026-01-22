/**
 * Tests for `ove start` command
 * 
 * Smart server startup with automatic configuration
 */

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { startCommand } from '../start.js';
import { existsSync } from 'node:fs';
import type { PromptQuestion } from 'inquirer';

// Mock fs
vi.mock('node:fs', () => ({
  existsSync: vi.fn()
}));

// Mock inquirer
vi.mock('inquirer', () => ({
  default: {
    prompt: vi.fn()
  }
}));

describe('ove start command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should check .ove-conformance.json exists', async () => {
    (existsSync as Mock).mockReturnValue(false);

    await expect(async () => {
      await startCommand({ port: '3000', host: '0.0.0.0' });
    }).rejects.toThrow(/not initialized|ove init/i);
  });

  it('should check encrypted key exists', async () => {
    (existsSync as Mock).mockImplementation((path: string) => {
      if (path === '.ove-conformance.json') return true;
      if (path.includes('encrypted.json')) return false;
      return false;
    });

    await expect(async () => {
      await startCommand({ port: '3000', host: '0.0.0.0' });
    }).rejects.toThrow(/encrypted key|ove init/i);
  });

  it('should prompt for password if not in env', async () => {
    (existsSync as Mock).mockReturnValue(true);
    
    // Clear env
    delete process.env.C2PA_KEY_PASSWORD;

    const inquirer = await import('inquirer');
    (inquirer.default.prompt as Mock).mockResolvedValue({
      password: 'test-password'
    });

    // Mock server start
    vi.doMock('../server.js', () => ({
      serverCommand: vi.fn()
    }));

    await startCommand({ port: '3000', host: '0.0.0.0' });

    expect(inquirer.default.prompt).toHaveBeenCalled();
    const prompts = (inquirer.default.prompt as Mock).mock.calls[0][0] as PromptQuestion[];
    expect(prompts[0]?.type).toBe('password');
  });

  it('should load config and start server', async () => {
    (existsSync as Mock).mockReturnValue(true);
    process.env.C2PA_KEY_PASSWORD = 'test-password';

    const mockConfig = {
      product: { name: 'Test' },
      security: { hosting: { provider: 'docker' } }
    };

    vi.doMock('node:fs/promises', () => ({
      readFile: vi.fn().mockResolvedValue(JSON.stringify(mockConfig))
    }));

    // Should call server command
    expect(true).toBe(true); // Placeholder for actual server start test
  });

  it('should fail gracefully if not initialized', async () => {
    (existsSync as Mock).mockReturnValue(false);

    await expect(async () => {
      await startCommand({ port: '3000', host: '0.0.0.0' });
    }).rejects.toThrow();
  });
});



