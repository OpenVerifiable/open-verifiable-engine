import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runInit, validateInitConfig } from '../commands/init.js';
import type { OVEConfig } from '../config.js';

// Mock execa
vi.mock('execa');
// Mock Pool
vi.mock('pg', () => ({
  Pool: vi.fn().mockImplementation(() => ({
    end: vi.fn().mockResolvedValue(undefined)
  }))
}));
// Mock seedSystemRegistries
vi.mock('@ove/storage', () => ({
  seedSystemRegistries: vi.fn().mockResolvedValue(undefined)
}));
// Mock connector setup
vi.mock('../commands/connector-setup.js', () => ({
  setupConnectors: vi.fn().mockResolvedValue(undefined)
}));

describe('Init Command', () => {
  let testConfig: OVEConfig;

  beforeEach(() => {
    testConfig = {
      adminUsername: 'testuser',
      adminPassword: 'testpass123',
      initialized: false
    };
    vi.clearAllMocks();
    // Reset the setupConnectors mock
    vi.resetModules();
  });

  describe('validateInitConfig', () => {
    it('should validate correct config', () => {
      const result = validateInitConfig(testConfig);
      
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject empty username', () => {
      const result = validateInitConfig({ adminUsername: '', adminPassword: 'pass123' });
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Username cannot be empty');
    });

    it('should reject missing username', () => {
      const result = validateInitConfig({ adminPassword: 'pass123' });
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Username cannot be empty');
    });

    it('should reject short password', () => {
      const result = validateInitConfig({ adminUsername: 'user', adminPassword: '12345' });
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Password must be at least 6 characters');
    });

    it('should reject missing password', () => {
      const result = validateInitConfig({ adminUsername: 'user' });
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Password must be at least 6 characters');
    });

    it('should accept minimum length password', () => {
      const result = validateInitConfig({ adminUsername: 'user', adminPassword: '123456' });
      
      expect(result.valid).toBe(true);
    });
  });

  describe('runInit', () => {
    it('should run initialization successfully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await runInit(testConfig, '/test/root');

      expect(result.success).toBe(true);
      expect(result.config.initialized).toBe(true);
      expect(result.config.lastReset).toBeDefined();
      expect(result.config.spaAppId).toBe('ov-put-web-app');
    });

    it('should set environment variables correctly', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await runInit(testConfig, '/test/root');

      expect(execaMock).toHaveBeenCalledWith(
        'bash',
        ['-c', './scripts/reset-and-provision.sh'],
        expect.objectContaining({
          env: expect.objectContaining({
            LOGTO_ADMIN_USERNAME: 'testuser',
            LOGTO_ADMIN_PASSWORD: 'testpass123'
          })
        })
      );
    });

    it('should handle script execution errors', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Script failed'));

      const result = await runInit(testConfig, '/test/root');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Script failed');
      expect(result.config.initialized).toBe(false);
    });

    it('should preserve config on error', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Failed'));

      const result = await runInit(testConfig, '/test/root');

      expect(result.config).toEqual(testConfig);
    });

    it('should return updated config with timestamp', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const beforeTime = new Date();
      const result = await runInit(testConfig, '/test/root');
      const afterTime = new Date();

      expect(result.config.lastReset).toBeDefined();
      const resetTime = new Date(result.config.lastReset!);
      expect(resetTime.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime());
      expect(resetTime.getTime()).toBeLessThanOrEqual(afterTime.getTime());
    });

    it('should call setupConnectors when not skipping prompts', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Mock process.env for database connection
      const originalEnv = process.env.OVE_DB_URL;
      process.env.OVE_DB_URL = 'postgres://postgres:password@localhost:5432/originvault';

      try {
        await runInit(testConfig, '/test/root');

        const { setupConnectors } = await import('../commands/connector-setup.js');
        expect(setupConnectors).toHaveBeenCalledWith('/test/root', { skipPrompts: false });
      } finally {
        if (originalEnv) {
          process.env.OVE_DB_URL = originalEnv;
        } else {
          delete process.env.OVE_DB_URL;
        }
      }
    });

    it('should skip connector setup when skipPrompts is true', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Mock process.env for database connection
      const originalEnv = process.env.OVE_DB_URL;
      process.env.OVE_DB_URL = 'postgres://postgres:password@localhost:5432/originvault';

      try {
        await runInit(testConfig, '/test/root', { skipPrompts: true });

        const { setupConnectors } = await import('../commands/connector-setup.js');
        expect(setupConnectors).not.toHaveBeenCalled();
      } finally {
        if (originalEnv) {
          process.env.OVE_DB_URL = originalEnv;
        } else {
          delete process.env.OVE_DB_URL;
        }
      }
    });

    it('should continue even if connector setup fails', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);
      
      const { setupConnectors } = await import('../commands/connector-setup.js');
      vi.mocked(setupConnectors).mockRejectedValueOnce(new Error('Connector setup failed'));

      // Mock process.env for database connection
      const originalEnv = process.env.OVE_DB_URL;
      process.env.OVE_DB_URL = 'postgres://postgres:password@localhost:5432/originvault';

      try {
        const result = await runInit(testConfig, '/test/root');

        expect(result.success).toBe(true);
        expect(result.config.initialized).toBe(true);
      } finally {
        if (originalEnv) {
          process.env.OVE_DB_URL = originalEnv;
        } else {
          delete process.env.OVE_DB_URL;
        }
      }
    });
  });
});

