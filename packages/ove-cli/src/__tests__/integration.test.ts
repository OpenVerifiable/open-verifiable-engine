import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { runInit } from '../commands/init.js';
import { loadConfig, saveConfig, validateConfig, type OVEConfig } from '../config.js';
import { startServices, stopServices, getServiceStatus } from '../commands/services.js';

vi.mock('execa');

describe('Integration Tests', () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-integration-test-'));
    configPath = join(tempDir, '.ove-config.json');
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Complete init workflow', () => {
    it('should complete full initialization flow', async () => {
      const { execa: execaMock } = await import('execa');
      
      // 1. Start with default config
      const initialConfig = loadConfig(configPath);
      expect(initialConfig.initialized).toBe(false);

      // 2. Validate credentials
      const validation = validateConfig({
        adminUsername: 'integrationuser',
        adminPassword: 'integrationpass123'
      });
      expect(validation.valid).toBe(true);

      // 3. Run init
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const config: OVEConfig = {
        adminUsername: 'integrationuser',
        adminPassword: 'integrationpass123',
        initialized: false
      };

      const initResult = await runInit(config, tempDir);
      expect(initResult.success).toBe(true);

      // 4. Save config
      saveConfig(configPath, initResult.config);

      // 5. Reload and verify
      const savedConfig = loadConfig(configPath);
      expect(savedConfig.initialized).toBe(true);
      expect(savedConfig.adminUsername).toBe('integrationuser');
      expect(savedConfig.lastReset).toBeDefined();
    });

    it('should complete init → start → status flow', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // 1. Init
      const config: OVEConfig = {
        adminUsername: 'flowuser',
        adminPassword: 'flowpass123',
        initialized: false
      };

      const initResult = await runInit(config, tempDir);
      expect(initResult.success).toBe(true);
      saveConfig(configPath, initResult.config);

      // 2. Start services
      const startResult = await startServices(tempDir);
      expect(startResult).toBe(true);

      // 3. Check status
      vi.mocked(execaMock).mockResolvedValueOnce({
        stdout: JSON.stringify({ Service: 'postgres', State: 'running' }),
        stderr: '',
        exitCode: 0,
      } as any);

      const services = await getServiceStatus(tempDir);
      expect(services.length).toBeGreaterThan(0);
    });
  });

  describe('Error recovery workflows', () => {
    it('should recover from interrupted initialization', async () => {
      const { execa: execaMock } = await import('execa');
      const config: OVEConfig = {
        adminUsername: 'recoveruser',
        adminPassword: 'recoverpass',
        initialized: false
      };

      // First attempt interrupted
      vi.mocked(execaMock).mockRejectedValueOnce(new Error('Interrupted'));
      const result1 = await runInit(config, tempDir);
      expect(result1.success).toBe(false);

      // Retry succeeds
      vi.mocked(execaMock).mockResolvedValueOnce({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      const result2 = await runInit(config, tempDir);
      expect(result2.success).toBe(true);
      expect(result2.config.initialized).toBe(true);
    });

    it('should maintain config integrity through failures', async () => {
      const { execa: execaMock } = await import('execa');
      const config: OVEConfig = {
        adminUsername: 'integrityuser',
        adminPassword: 'integritypass',
        initialized: false
      };

      saveConfig(configPath, config);

      // Multiple failures
      vi.mocked(execaMock).mockRejectedValue(new Error('Failed'));

      await runInit(config, tempDir);
      await runInit(config, tempDir);
      await runInit(config, tempDir);

      // Config should still be valid
      const stillValid = loadConfig(configPath);
      expect(stillValid.adminUsername).toBe('integrityuser');
      expect(validateConfig(stillValid).valid).toBe(true);
    });
  });

  describe('Service lifecycle', () => {
    it('should handle start → stop → start cycle', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Start
      const start1 = await startServices(tempDir);
      expect(start1).toBe(true);

      // Stop
      const stop = await stopServices(tempDir);
      expect(stop).toBe(true);

      // Start again
      const start2 = await startServices(tempDir);
      expect(start2).toBe(true);
    });

    it('should handle multiple starts idempotently', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Multiple starts (docker compose handles idempotency)
      await startServices(tempDir);
      await startServices(tempDir);
      await startServices(tempDir);

      // All should succeed
      expect(execaMock).toHaveBeenCalledTimes(3);
    });
  });

  describe('Configuration validation in workflows', () => {
    it('should validate before allowing init', () => {
      const invalidConfigs = [
        { adminUsername: '', adminPassword: 'pass123' },
        { adminUsername: 'user', adminPassword: '12345' },
        { adminUsername: '', adminPassword: '' }
      ];

      invalidConfigs.forEach(config => {
        const result = validateConfig(config);
        expect(result.valid).toBe(false);
      });
    });

    it('should accept valid configs in workflow', () => {
      const validConfigs = [
        { adminUsername: 'admin', adminPassword: 'admin123' },
        { adminUsername: 'user', adminPassword: 'password123' },
        { adminUsername: 'test', adminPassword: '123456' }
      ];

      validConfigs.forEach(config => {
        const result = validateConfig(config);
        expect(result.valid).toBe(true);
      });
    });
  });
});

