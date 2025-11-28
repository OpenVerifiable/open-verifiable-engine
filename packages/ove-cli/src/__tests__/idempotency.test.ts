import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { runInit } from '../commands/init.js';
import { loadConfig, saveConfig, validateConfig, type OVEConfig } from '../config.js';
import { execa } from 'execa';

// Mock execa
vi.mock('execa');

describe('Idempotency and Recovery', () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-idempotency-test-'));
    configPath = join(tempDir, '.ove-config.json');
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Re-running init safely', () => {
    it('should handle multiple init runs without errors', async () => {
      const config: OVEConfig = {
        adminUsername: 'testuser',
        adminPassword: 'testpass123',
        initialized: false
      };

      // First run
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const result1 = await runInit(config, tempDir);
      expect(result1.success).toBe(true);
      expect(result1.config.initialized).toBe(true);

      // Second run (should also succeed)
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const result2 = await runInit(result1.config, tempDir);
      expect(result2.success).toBe(true);
      expect(result2.config.initialized).toBe(true);
    });

    it('should preserve config through multiple runs', async () => {
      const config: OVEConfig = {
        adminUsername: 'preserveuser',
        adminPassword: 'preservepass',
        initialized: false
      };

      vi.mocked(execa).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // First run
      const result1 = await runInit(config, tempDir);
      saveConfig(configPath, result1.config);

      // Second run with loaded config
      const loadedConfig = loadConfig(configPath);
      const result2 = await runInit(loadedConfig, tempDir);

      expect(result2.config.adminUsername).toBe('preserveuser');
      expect(result2.config.adminPassword).toBe('preservepass');
    });

    it('should update lastReset timestamp on each run', async () => {
      
      const config: OVEConfig = {
        adminUsername: 'user',
        adminPassword: 'pass123',
        initialized: false
      };

      vi.mocked(execa).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // First run
      const result1 = await runInit(config, tempDir);
      const firstReset = result1.config.lastReset;

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 10));

      // Second run
      const result2 = await runInit(result1.config, tempDir);
      const secondReset = result2.config.lastReset;

      expect(secondReset).not.toBe(firstReset);
      expect(new Date(secondReset!).getTime()).toBeGreaterThan(new Date(firstReset!).getTime());
    });
  });

  describe('Error recovery', () => {
    it('should recover from script failure on retry', async () => {
      
      const config: OVEConfig = {
        adminUsername: 'user',
        adminPassword: 'pass123',
        initialized: false
      };

      // First run fails
      vi.mocked(execa).mockRejectedValueOnce(new Error('Script failed halfway'));

      const result1 = await runInit(config, tempDir);
      expect(result1.success).toBe(false);
      expect(result1.error).toBe('Script failed halfway');

      // Second run succeeds
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const result2 = await runInit(config, tempDir);
      expect(result2.success).toBe(true);
      expect(result2.config.initialized).toBe(true);
    });

    it('should not mark as initialized on failure', async () => {
      
      const config: OVEConfig = {
        adminUsername: 'user',
        adminPassword: 'pass123',
        initialized: false
      };

      vi.mocked(execa).mockRejectedValue(new Error('Failed'));

      const result = await runInit(config, tempDir);

      expect(result.success).toBe(false);
      expect(result.config.initialized).toBe(false);
    });

    it('should preserve original config on error', async () => {
      
      const config: OVEConfig = {
        adminUsername: 'originaluser',
        adminPassword: 'originalpass',
        initialized: true,
        lastReset: '2025-01-01T00:00:00.000Z'
      };

      vi.mocked(execa).mockRejectedValue(new Error('Failed'));

      const result = await runInit(config, tempDir);

      expect(result.config).toEqual(config);
    });
  });

  describe('Partial completion scenarios', () => {
    it('should handle config saved but script not run', async () => {
      const partialConfig: OVEConfig = {
        adminUsername: 'partial',
        adminPassword: 'partial123',
        initialized: false
      };

      saveConfig(configPath, partialConfig);
      const loaded = loadConfig(configPath);

      expect(loaded.initialized).toBe(false);
      expect(loaded.adminUsername).toBe('partial');
    });

    it('should allow reinitialization after partial failure', async () => {
      

      // First attempt fails
      vi.mocked(execa).mockRejectedValueOnce(new Error('Interrupted'));

      const config1: OVEConfig = {
        adminUsername: 'user1',
        adminPassword: 'pass1',
        initialized: false
      };

      await runInit(config1, tempDir);

      // Second attempt with different credentials succeeds
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const config2: OVEConfig = {
        adminUsername: 'user2',
        adminPassword: 'pass2',
        initialized: false
      };

      const result = await runInit(config2, tempDir);

      expect(result.success).toBe(true);
      expect(result.config.adminUsername).toBe('user2');
    });
  });

  describe('State persistence', () => {
    it('should persist state across process restarts', async () => {
      const config: OVEConfig = {
        adminUsername: 'persistuser',
        adminPassword: 'persistpass',
        initialized: true,
        lastReset: new Date().toISOString(),
        spaAppId: 'test-app-id'
      };

      saveConfig(configPath, config);

      // Simulate process restart
      const reloadedConfig = loadConfig(configPath);

      expect(reloadedConfig).toEqual(config);
    });

    it('should maintain config after failed retry', async () => {
      
      const config: OVEConfig = {
        adminUsername: 'maintainuser',
        adminPassword: 'maintainpass',
        initialized: true,
        lastReset: '2025-11-23T10:00:00.000Z'
      };

      saveConfig(configPath, config);

      // Failed re-init attempt
      vi.mocked(execa).mockRejectedValue(new Error('Docker not running'));

      await runInit(config, tempDir);

      // Config should still be loadable
      const stillThere = loadConfig(configPath);
      expect(stillThere.adminUsername).toBe('maintainuser');
    });
  });

  describe('Credential changes', () => {
    it('should allow changing credentials on re-init', async () => {
      

      vi.mocked(execa).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // First init
      const config1: OVEConfig = {
        adminUsername: 'olduser',
        adminPassword: 'oldpass123',
        initialized: false
      };

      const result1 = await runInit(config1, tempDir);
      saveConfig(configPath, result1.config);

      // Re-init with new credentials
      const config2: OVEConfig = {
        adminUsername: 'newuser',
        adminPassword: 'newpass456',
        initialized: false
      };

      const result2 = await runInit(config2, tempDir);

      expect(result2.success).toBe(true);
      expect(result2.config.adminUsername).toBe('newuser');
      expect(result2.config.adminPassword).toBe('newpass456');
    });
  });
});

