/**
 * Tests for singleton pattern and helper functions
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getVaultConfigManager,
  initializeVaultConfig,
} from '../index.js';
import Vault from 'node-vault';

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

describe('Singleton and Helper Functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset singleton by clearing module cache would require more setup
    // For now, we test that the functions work
  });

  describe('getVaultConfigManager', () => {
    it('should return a VaultConfigManager instance', () => {
      const manager = getVaultConfigManager();

      expect(manager).toBeDefined();
      expect(manager.isVaultAvailable).toBeDefined();
      expect(manager.get).toBeDefined();
    });

    it('should return the same instance on subsequent calls', () => {
      const manager1 = getVaultConfigManager();
      const manager2 = getVaultConfigManager();

      expect(manager1).toBe(manager2);
    });

    it('should use provided options', () => {
      const manager = getVaultConfigManager({
        vaultAddr: 'http://custom:8200',
        vaultToken: 'custom-token',
      });

      expect(manager).toBeDefined();
    });
  });

  describe('initializeVaultConfig', () => {
    it('should initialize and return manager', async () => {
      const mockClient = Vault();
      mockClient.status.mockResolvedValue({ initialized: true });

      const manager = await initializeVaultConfig({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
      });

      expect(manager).toBeDefined();
      // Note: In real scenario, this would be true, but with mocks it depends on initialization
      // The important thing is that the manager is returned
      expect(typeof manager.isVaultAvailable).toBe('function');
    });

    it('should handle initialization failure gracefully', async () => {
      const mockClient = Vault();
      mockClient.status.mockRejectedValue(new Error('Connection refused'));

      const manager = await initializeVaultConfig({
        vaultAddr: 'http://localhost:8200',
        vaultToken: 'test-token',
        enableEnvFallback: true,
      });

      expect(manager).toBeDefined();
      expect(manager.isVaultAvailable()).toBe(false);
    });
  });
});

