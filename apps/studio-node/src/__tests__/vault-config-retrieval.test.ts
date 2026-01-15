/**
 * Tests for studio-node VaultConfigManager retrieval logic
 * 
 * Tests the retrieval of system admin credentials:
 * 1. Reading SYSTEM_ADMIN_API_KEY with secret=true
 * 2. Reading SYSTEM_ADMIN_CUSTOMER_ID with secret=true
 * 3. Strategy 1 vs Strategy 2 path resolution
 * 4. Cache behavior
 * 5. Error messages when keys are missing
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VaultConfigManager } from '@ove/hashicorp-vault';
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

describe('studio-node VaultConfigManager Retrieval', () => {
  let manager: VaultConfigManager;
  let mockVaultClient: Record<string, unknown>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockVaultClient = Vault();
    manager = new VaultConfigManager({
      vaultAddr: 'http://vault:8200',
      vaultToken: 'dev-root-token',
      enableEnvFallback: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('SYSTEM_ADMIN_API_KEY Retrieval', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      await manager.initialize();
    });

    it('should read SYSTEM_ADMIN_API_KEY with secret=true using Strategy 2 (base path)', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Strategy 1 fails (individual path not found)
      mockVaultClient.read.mockRejectedValueOnce(new Error('Not found'));
      
      // Strategy 2: base path with fields (most common storage method)
      mockVaultClient.read.mockResolvedValueOnce({
        data: {
          data: {
            SYSTEM_ADMIN_API_KEY: apiKey,
            SYSTEM_ADMIN_CUSTOMER_ID: '516fc342-2a86-48c4-8ff9-314eb4d0929d',
          },
        },
      });

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBe(apiKey);
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SYSTEM_ADMIN_API_KEY');
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config');
      expect(manager.getSource('SYSTEM_ADMIN_API_KEY')).toBe('vault');
    });

    it('should read SYSTEM_ADMIN_API_KEY with secret=true using Strategy 1 (individual path)', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Strategy 1: individual path with value field
      mockVaultClient.read.mockResolvedValueOnce({
        data: {
          data: {
            value: apiKey,
          },
        },
      });

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBe(apiKey);
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SYSTEM_ADMIN_API_KEY');
      expect(mockVaultClient.read).not.toHaveBeenCalledWith('kv/data/ove/config');
    });

    it('should return undefined when SYSTEM_ADMIN_API_KEY not found', async () => {
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found')) // Strategy 1 fails
        .mockRejectedValueOnce(new Error('Not found')); // Strategy 2 fails

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBeUndefined();
      expect(manager.getSource('SYSTEM_ADMIN_API_KEY')).toBeUndefined();
    });

    it('should cache SYSTEM_ADMIN_API_KEY after first read', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Strategy 1 fails, Strategy 2 succeeds
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found'))
        .mockResolvedValueOnce({
          data: {
            data: {
              SYSTEM_ADMIN_API_KEY: apiKey,
            },
          },
        });

      const value1 = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);
      const value2 = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value1).toBe(apiKey);
      expect(value2).toBe(apiKey);
      // First call: Strategy 1 (1) + Strategy 2 (1) = 2 calls
      // Second call: uses cache, no calls
      expect(mockVaultClient.read).toHaveBeenCalledTimes(2);
    });
  });

  describe('SYSTEM_ADMIN_CUSTOMER_ID Retrieval', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      await manager.initialize();
    });

    it('should read SYSTEM_ADMIN_CUSTOMER_ID with secret=true using Strategy 2 (base path)', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      // Strategy 1 fails (individual path not found)
      mockVaultClient.read.mockRejectedValueOnce(new Error('Not found'));
      
      // Strategy 2: base path with fields
      mockVaultClient.read.mockResolvedValueOnce({
        data: {
          data: {
            SYSTEM_ADMIN_API_KEY: 'sys_admin_test123',
            SYSTEM_ADMIN_CUSTOMER_ID: customerId,
          },
        },
      });

      const value = await manager.get('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true);

      expect(value).toBe(customerId);
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SYSTEM_ADMIN_CUSTOMER_ID');
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config');
      expect(manager.getSource('SYSTEM_ADMIN_CUSTOMER_ID')).toBe('vault');
    });

    it('should return undefined when SYSTEM_ADMIN_CUSTOMER_ID not found', async () => {
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found')) // Strategy 1 fails
        .mockRejectedValueOnce(new Error('Not found')); // Strategy 2 fails

      const value = await manager.get('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true);

      expect(value).toBeUndefined();
      expect(manager.getSource('SYSTEM_ADMIN_CUSTOMER_ID')).toBeUndefined();
    });
  });

  describe('Both Keys Retrieval', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      await manager.initialize();
    });

    it('should read both SYSTEM_ADMIN_API_KEY and SYSTEM_ADMIN_CUSTOMER_ID from same base path', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      // Strategy 1 fails for both keys, Strategy 2 succeeds for both
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found')) // API key Strategy 1
        .mockResolvedValueOnce({ // API key Strategy 2
          data: {
            data: {
              SYSTEM_ADMIN_API_KEY: apiKey,
              SYSTEM_ADMIN_CUSTOMER_ID: customerId,
              SYSTEM_ADMIN_USER_ID: 'logto-user-123',
            },
          },
        })
        .mockRejectedValueOnce(new Error('Not found')) // Customer ID Strategy 1
        .mockResolvedValueOnce({ // Customer ID Strategy 2 (cached, but we still need to mock it)
          data: {
            data: {
              SYSTEM_ADMIN_API_KEY: apiKey,
              SYSTEM_ADMIN_CUSTOMER_ID: customerId,
              SYSTEM_ADMIN_USER_ID: 'logto-user-123',
            },
          },
        });

      const retrievedApiKey = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);
      const retrievedCustomerId = await manager.get('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true);

      expect(retrievedApiKey).toBe(apiKey);
      expect(retrievedCustomerId).toBe(customerId);
      // Each key tries Strategy 1 (fails) then Strategy 2 (succeeds) = 4 calls total
      expect(mockVaultClient.read).toHaveBeenCalledTimes(4);
    });

    it('should handle missing both keys gracefully', async () => {
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found'))
        .mockRejectedValueOnce(new Error('Not found'));

      const apiKey = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);
      const customerId = await manager.get('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true);

      expect(apiKey).toBeUndefined();
      expect(customerId).toBeUndefined();
    });
  });

  describe('Path Resolution Strategy', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      await manager.initialize();
    });

    it('should try Strategy 1 (individual path) before Strategy 2 (base path)', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Strategy 1 succeeds (returns value field)
      mockVaultClient.read.mockResolvedValueOnce({
        data: {
          data: {
            value: apiKey,
          },
        },
      });

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBe(apiKey);
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SYSTEM_ADMIN_API_KEY');
      // Strategy 1 succeeds, so only one call is made
      expect(mockVaultClient.read).toHaveBeenCalledTimes(1);
    });

    it('should fallback to Strategy 2 when Strategy 1 fails', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Strategy 1 fails, Strategy 2 succeeds
      mockVaultClient.read
        .mockRejectedValueOnce(new Error('Not found'))
        .mockResolvedValueOnce({
          data: {
            data: {
              SYSTEM_ADMIN_API_KEY: apiKey,
            },
          },
        });

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBe(apiKey);
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config/SYSTEM_ADMIN_API_KEY');
      expect(mockVaultClient.read).toHaveBeenCalledWith('kv/data/ove/config');
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      mockVaultClient.status.mockResolvedValue({ initialized: true });
      await manager.initialize();
    });

    it('should handle Vault connection errors gracefully', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Connection refused'));

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBeUndefined();
    });

    it('should fallback to environment variable when Vault fails', async () => {
      mockVaultClient.read.mockRejectedValue(new Error('Not found'));
      process.env.SYSTEM_ADMIN_API_KEY = 'env-api-key';

      const value = await manager.get('SYSTEM_ADMIN_API_KEY', undefined, true);

      expect(value).toBe('env-api-key');
      expect(manager.getSource('SYSTEM_ADMIN_API_KEY')).toBe('env');
      
      delete process.env.SYSTEM_ADMIN_API_KEY;
    });
  });
});

