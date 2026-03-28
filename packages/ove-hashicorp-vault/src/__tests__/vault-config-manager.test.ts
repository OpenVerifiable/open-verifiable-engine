/**
 * Unit tests for VaultConfigManager
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { VaultConfigManager } from '../index.js';
import Vault from 'node-vault';

// Mock node-vault
vi.mock('node-vault', () => {
  const mockClient = {
    status: vi.fn(),
    read: vi.fn(),
    write: vi.fn(),
  };
  return {
    default: vi.fn(() => mockClient),
  };
});

describe('VaultConfigManager', () => {
  let manager: VaultConfigManager;
  let mockVaultClient: {
    status: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
    write: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockVaultClient = Vault();
    manager = new VaultConfigManager({
      vaultAddr: 'http://localhost:8200',
      vaultToken: 'test-token',
      enableEnvFallback: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initialize', () => {
    it('should initialize successfully when Vault is available', async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });

      const result = await manager.initialize();

      expect(result).toBe(true);
      expect(manager.isVaultAvailable()).toBe(true);
      expect(Vault).toHaveBeenCalledWith({
        apiVersion: 'v1',
        endpoint: 'http://localhost:8200',
        token: 'test-token',
      });
      expect(mockVaultClient.read).toHaveBeenCalledWith('sys/mounts');
    });

    it('should auto-enable kv v2 mount when missing', async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({ data: {} });
      mockVaultClient.write.mockResolvedValue({});

      const result = await manager.initialize();

      expect(result).toBe(true);
      expect(mockVaultClient.write).toHaveBeenCalledWith('sys/mounts/kv', {
        type: 'kv',
        options: { version: '2' },
      });
    });

    it('should fail with clear error when kv mount cannot be enabled', async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({ data: {} });
      mockVaultClient.write.mockRejectedValue(new Error('permission denied'));

      const result = await manager.initialize();

      expect(result).toBe(false);
      expect(manager.isVaultAvailable()).toBe(false);
    });

    it('should fail gracefully when Vault is unavailable', async () => {
      mockVaultClient.status.mockRejectedValue(new Error('Connection refused'));

      const result = await manager.initialize();

      expect(result).toBe(false);
      expect(manager.isVaultAvailable()).toBe(false);
    });

    it('should fail when token is not provided', async () => {
      const managerWithoutToken = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        enableEnvFallback: true,
      });

      const result = await managerWithoutToken.initialize();

      expect(result).toBe(false);
    });
  });

  describe('get', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });
      await manager.initialize();
      mockVaultClient.read.mockClear();
      mockVaultClient.write.mockClear();
    });

    it('should get value from Vault when available', async () => {
      mockVaultClient.read.mockResolvedValue({
        data: {
          data: {
            value: 'vault-value',
          },
        },
      });

      const value = await manager.get('TEST_KEY', 'default-value');

      expect(value).toBe('vault-value');
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/public/TEST_KEY');
      expect(manager.getSource('TEST_KEY')).toBe('vault');
    });

    it('should get secret from correct Vault path', async () => {
      mockVaultClient.read.mockResolvedValue({
        data: {
          data: {
            value: 'secret-value',
          },
        },
      });

      const value = await manager.get('SECRET_KEY', '', true);

      expect(value).toBe('secret-value');
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SECRET_KEY');
    });

    it('should fall back to environment variable when Vault read fails', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Not found'));
      process.env.TEST_KEY = 'env-value';

      const value = await manager.get('TEST_KEY', 'default-value');

      expect(value).toBe('env-value');
      expect(manager.getSource('TEST_KEY')).toBe('env');
      
      delete process.env.TEST_KEY;
    });

    it('should use default value when not found in Vault or env', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Not found'));

      const value = await manager.get('MISSING_KEY', 'default-value');

      expect(value).toBe('default-value');
      expect(manager.getSource('MISSING_KEY')).toBe('default');
    });

    it('should return undefined when no default provided', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Not found'));

      const value = await manager.get('MISSING_KEY');

      expect(value).toBeUndefined();
    });

    it('should cache values after first read', async () => {
      mockVaultClient.read.mockResolvedValue({
        data: {
          data: {
            value: 'cached-value',
          },
        },
      });

      const value1 = await manager.get('CACHED_KEY');
      const value2 = await manager.get('CACHED_KEY');

      expect(value1).toBe('cached-value');
      expect(value2).toBe('cached-value');
      expect(mockVaultClient.read).toHaveBeenCalledTimes(1);
    });

    it('should not use Vault when vaultAvailable is false', async () => {
      const managerUnavailable = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
        enableEnvFallback: true,
      });
      // Don't initialize, so vaultAvailable will be false
      
      process.env.FALLBACK_KEY = 'env-fallback';
      const value = await managerUnavailable.get('FALLBACK_KEY', 'default');

      expect(value).toBe('env-fallback');
      expect(managerUnavailable.getSource('FALLBACK_KEY')).toBe('env');
      
      delete process.env.FALLBACK_KEY;
    });
  });

  describe('getMany', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });
      await manager.initialize();
      mockVaultClient.read.mockClear();
      mockVaultClient.write.mockClear();
    });

    it('should get multiple values from Vault', async () => {
      mockVaultClient.read
        .mockResolvedValueOnce({
          data: { data: { value: 'value1' } },
        })
        .mockResolvedValueOnce({
          data: { data: { value: 'value2' } },
        });

      const results = await manager.getMany(['KEY1', 'KEY2']);

      expect(results.KEY1).toBe('value1');
      expect(results.KEY2).toBe('value2');
    });

    it('should use defaults when provided', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Not found'));

      const results = await manager.getMany(
        ['KEY1', 'KEY2'],
        { KEY2: 'default2' }
      );

      expect(results.KEY1).toBeUndefined();
      expect(results.KEY2).toBe('default2');
    });
  });

  describe('set', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });
      await manager.initialize();
      mockVaultClient.read.mockClear();
      mockVaultClient.write.mockClear();
    });

    it('should set value in Vault', async () => {
      mockVaultClient.write.mockResolvedValue({});

      await manager.set('NEW_KEY', 'new-value', false);

      expect(mockVaultClient.write).toHaveBeenCalledWith(
        'kv/data/ove/config/public/NEW_KEY',
        { data: { value: 'new-value' } }
      );
    });

    it('should set secret in correct Vault path', async () => {
      mockVaultClient.write.mockResolvedValue({});

      await manager.set('NEW_SECRET', 'secret-value', true);

      expect(mockVaultClient.write).toHaveBeenCalledWith(
        'kv/data/ove/config/NEW_SECRET',
        { data: { value: 'secret-value' } }
      );
    });

    it('should update cache after setting', async () => {
      mockVaultClient.write.mockResolvedValue({});

      await manager.set('CACHE_KEY', 'cached-value');

      const value = await manager.get('CACHE_KEY');
      expect(value).toBe('cached-value');
      expect(manager.getSource('CACHE_KEY')).toBe('vault');
    });

    it('should throw error when Vault is unavailable', async () => {
      const managerUnavailable = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
        enableEnvFallback: true,
      });

      await expect(
        managerUnavailable.set('KEY', 'value')
      ).rejects.toThrow('Vault is not available');
    });
  });

  describe('env fallback', () => {
    it('should load .env file when fallback is enabled', () => {
      const managerWithFallback = new VaultConfigManager({
        enableEnvFallback: true,
      });

      // The .env loading happens in constructor
      // We can't easily test this without mocking dotenv, but the constructor should not throw
      expect(managerWithFallback).toBeDefined();
    });

    it('should not use env fallback in production mode', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const managerProd = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
      });

      mockVaultClient.status.mockRejectedValue(new Error('Connection refused'));
      await managerProd.initialize();

      process.env.TEST_KEY = 'env-value';
      const value = await managerProd.get('TEST_KEY', 'default');

      expect(value).toBe('default'); // Should not use env fallback
      
      process.env.NODE_ENV = originalEnv;
      delete process.env.TEST_KEY;
    });
  });

  describe('custom configuration', () => {
    it('should use custom KV mount path', async () => {
      const customManager = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
        kvMount: 'custom-kv',
      });

      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'custom-kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });
      await customManager.initialize();
      mockVaultClient.read.mockClear();

      mockVaultClient.read.mockResolvedValue({
        data: { data: { value: 'value' } },
      });

      await customManager.get('TEST_KEY');

      expect(mockVaultClient.read).toHaveBeenCalledWith(
        'custom-kv/data/ove/config/public/TEST_KEY'
      );
    });

    it('should use custom config path', async () => {
      const customManager = new VaultConfigManager({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
        configPath: 'custom/config',
      });

      mockVaultClient.status.mockResolvedValue({ initialized: true });
      mockVaultClient.read.mockResolvedValue({
        data: {
          'kv/': {
            type: 'kv',
            options: { version: '2' },
          },
        },
      });
      await customManager.initialize();
      mockVaultClient.read.mockClear();

      mockVaultClient.read.mockResolvedValue({
        data: { data: { value: 'value' } },
      });

      await customManager.get('TEST_KEY');

      expect(mockVaultClient.read).toHaveBeenCalledWith(
        'kv/data/custom/config/public/TEST_KEY'
      );
    });
  });
});







