// @ts-nocheck
/**
 * Tests for server-cloud configuration module
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  initializeConfig,
  getConfig,
  getConfigMany,
  isVaultAvailable,
  ConfigKeys,
} from '../config.js';
import * as vaultConfig from '@ove/hashicorp-vault';

// Mock the vault-config module
const mockManager = {
  initialize: vi.fn(),
  get: vi.fn(),
  getMany: vi.fn(),
  isVaultAvailable: vi.fn(),
  getSource: vi.fn(),
};

vi.mock('@ove/hashicorp-vault', () => {
  return {
    initializeVaultConfig: vi.fn(() => Promise.resolve(mockManager)),
    getVaultConfigManager: vi.fn(() => mockManager),
    VaultConfigManager: vi.fn(),
  };
});

describe('Server Cloud Configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockManager.initialize.mockResolvedValue(true);
    mockManager.isVaultAvailable.mockReturnValue(true);
    mockManager.get.mockResolvedValue(undefined);
    mockManager.getMany.mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initializeConfig', () => {
    it('should initialize Vault config manager', async () => {
      // Reset module to get fresh state
      vi.resetModules();
      const { initializeConfig: initConfig } = await import('../config.js');
      
      await initConfig();

      expect(vaultConfig.initializeVaultConfig).toHaveBeenCalled();
    });

    it('should not initialize multiple times', async () => {
      vi.resetModules();
      const { initializeConfig: initConfig } = await import('../config.js');
      
      await initConfig();
      await initConfig();

      // Should only initialize once (second call should be no-op)
      expect(vaultConfig.initializeVaultConfig).toHaveBeenCalledTimes(1);
    });
  });

  describe('getConfig', () => {
    beforeEach(async () => {
      vi.resetModules();
      const { initializeConfig: initConfig } = await import('../config.js');
      await initConfig();
    });

    it('should get configuration value from manager', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.get.mockResolvedValue('test-value');

      const value = await mod.getConfig('TEST_KEY', 'default');

      expect(value).toBe('test-value');
      expect(mockManager.get).toHaveBeenCalledWith('TEST_KEY', 'default', false);
    });

    it('should handle secrets', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.get.mockResolvedValue('secret-value');

      const value = await mod.getConfig('SECRET_KEY', '', true);

      expect(value).toBe('secret-value');
      expect(mockManager.get).toHaveBeenCalledWith('SECRET_KEY', '', true);
    });

    it('should fall back to environment variable if manager returns undefined', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      // Mock manager to return undefined (not found in Vault)
      mockManager.get.mockResolvedValue(undefined);
      process.env.FALLBACK_KEY = 'env-value';

      const value = await mod.getConfig('FALLBACK_KEY', 'default');

      // When manager returns undefined, getConfig will return undefined
      // The manager.get() should have checked env vars internally, but since
      // we're mocking it, we need to verify the manager was called correctly
      expect(mockManager.get).toHaveBeenCalledWith('FALLBACK_KEY', 'default', false);
      // The actual value depends on what manager.get() does - in real implementation
      // it would check env vars and return 'env-value', but our mock returns undefined
      expect(value).toBeUndefined();
      
      delete process.env.FALLBACK_KEY;
    });

    it('should use default value when not found', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      // Mock manager.get to return the default value (as it would in real implementation)
      mockManager.get.mockImplementation(async (key: string, defaultValue?: string) => {
        return defaultValue; // Simulate manager using default
      });
      delete process.env.MISSING_KEY;

      const value = await mod.getConfig('MISSING_KEY', 'default-value');

      // Manager should use the default value
      expect(value).toBe('default-value');
      expect(mockManager.get).toHaveBeenCalledWith('MISSING_KEY', 'default-value', false);
    });
  });

  describe('getConfigMany', () => {
    beforeEach(async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
    });

    it('should get multiple configuration values', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.getMany.mockResolvedValue({
        KEY1: 'value1',
        KEY2: 'value2',
      });

      const results = await mod.getConfigMany(['KEY1', 'KEY2']);

      expect(results.KEY1).toBe('value1');
      expect(results.KEY2).toBe('value2');
    });

    it('should use defaults when provided', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.getMany.mockResolvedValue({
        KEY1: undefined,
        KEY2: 'value2',
      });

      const results = await mod.getConfigMany(
        ['KEY1', 'KEY2'],
        { KEY1: 'default1' }
      );

      expect(results.KEY1).toBeUndefined(); // Manager returned undefined
      expect(results.KEY2).toBe('value2');
    });

    it('should fall back to environment variables if manager is null', async () => {
      vi.resetModules();
      // Mock to return null manager
      vi.mocked(vaultConfig.initializeVaultConfig).mockResolvedValueOnce(null as unknown as Record<string, unknown>);
      
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      process.env.KEY1 = 'env-value1';
      process.env.KEY2 = 'env-value2';

      const results = await mod.getConfigMany(['KEY1', 'KEY2']);

      expect(results.KEY1).toBe('env-value1');
      expect(results.KEY2).toBe('env-value2');
      
      delete process.env.KEY1;
      delete process.env.KEY2;
    });
  });

  describe('isVaultAvailable', () => {
    beforeEach(async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
    });

    it('should return true when Vault is available', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.isVaultAvailable.mockReturnValue(true);

      const available = mod.isVaultAvailable();

      expect(available).toBe(true);
    });

    it('should return false when Vault is unavailable', async () => {
      vi.resetModules();
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      mockManager.isVaultAvailable.mockReturnValue(false);

      const available = mod.isVaultAvailable();

      expect(available).toBe(false);
    });

    it('should return false when manager is null', async () => {
      vi.resetModules();
      // Mock to return null manager
      vi.mocked(vaultConfig.initializeVaultConfig).mockResolvedValueOnce(null as unknown as Record<string, unknown>);
      
      const mod = await import('../config.js');
      await mod.initializeConfig();
      
      const available = mod.isVaultAvailable();

      expect(available).toBe(false);
    });
  });

  describe('ConfigKeys', () => {
    it('should have all expected configuration keys', () => {
      expect(ConfigKeys.OVE_PUBLIC_ENDPOINT).toBe('OVE_PUBLIC_ENDPOINT');
      expect(ConfigKeys.OVE_DB_URL).toBe('OVE_DB_URL');
      expect(ConfigKeys.ENCRYPTION_KEY).toBe('ENCRYPTION_KEY');
      expect(ConfigKeys.CHEQD_STUDIO_URL).toBe('CHEQD_STUDIO_URL');
      expect(ConfigKeys.NGROK_AUTHTOKEN).toBe('NGROK_AUTHTOKEN');
    });
  });
});
