/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * @conformance O.2
 * @description Tests for Vault-based C2PA key storage (Level 1 requirement)
 * 
 * C2PA Security Requirements Appendix B.2:
 * "HashiCorp Vault" listed as accepted key management environment for Backend class
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VaultC2PAKeyStorage } from '../vault-storage.js';

// Mock VaultConfigManager
const mockVaultManager = {
  get: vi.fn(),
  set: vi.fn(),
  initialize: vi.fn(),
  isVaultAvailable: vi.fn(() => true)
};

describe('VaultC2PAKeyStorage', () => {
  let vaultStorage: VaultC2PAKeyStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    vaultStorage = new VaultC2PAKeyStorage(mockVaultManager as any);
  });

  describe('private key storage', () => {
    it('should store private key in Vault', async () => {
      const keyId = 'primary';
      const privateKeyPem = '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----';
      
      mockVaultManager.set.mockResolvedValue(undefined);
      
      await vaultStorage.storePrivateKey(keyId, privateKeyPem);
      
      expect(mockVaultManager.set).toHaveBeenCalledWith(
        `C2PA_PRIVATE_KEY_${keyId}`,
        privateKeyPem,
        true  // Mark as secret
      );
    });

    it('should retrieve private key from Vault', async () => {
      const keyId = 'primary';
      const expectedKey = '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----';
      
      mockVaultManager.get.mockResolvedValue(expectedKey);
      
      const result = await vaultStorage.getPrivateKey(keyId);
      
      expect(result).toBe(expectedKey);
      expect(mockVaultManager.get).toHaveBeenCalledWith(
        `C2PA_PRIVATE_KEY_${keyId}`,
        undefined,
        true  // Retrieve as secret
      );
    });

    it('should throw if private key not found', async () => {
      const keyId = 'nonexistent';
      
      mockVaultManager.get.mockResolvedValue(undefined);
      
      await expect(async () => {
        await vaultStorage.getPrivateKey(keyId);
      }).rejects.toThrow(`C2PA private key ${keyId} not found in Vault`);
    });

    it('should mark private keys as secret', async () => {
      const keyId = 'test';
      const key = 'secret-key-content';
      
      await vaultStorage.storePrivateKey(keyId, key);
      
      // Verify third parameter (secret flag) is true
      const setCall = mockVaultManager.set.mock.calls[0];
      expect(setCall[2]).toBe(true);
    });
  });

  describe('certificate storage', () => {
    it('should store certificate in Vault', async () => {
      const keyId = 'primary';
      const certPem = '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----';
      
      mockVaultManager.set.mockResolvedValue(undefined);
      
      await vaultStorage.storeCertificate(keyId, certPem);
      
      expect(mockVaultManager.set).toHaveBeenCalledWith(
        `C2PA_CERTIFICATE_${keyId}`,
        certPem,
        false  // Certificates are not secret
      );
    });

    it('should retrieve certificate from Vault', async () => {
      const keyId = 'primary';
      const expectedCert = '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----';
      
      mockVaultManager.get.mockResolvedValue(expectedCert);
      
      const result = await vaultStorage.getCertificate(keyId);
      
      expect(result).toBe(expectedCert);
      expect(mockVaultManager.get).toHaveBeenCalledWith(
        `C2PA_CERTIFICATE_${keyId}`
      );
    });

    it('should throw if certificate not found', async () => {
      const keyId = 'nonexistent';
      
      mockVaultManager.get.mockResolvedValue(undefined);
      
      await expect(async () => {
        await vaultStorage.getCertificate(keyId);
      }).rejects.toThrow(`C2PA certificate ${keyId} not found in Vault`);
    });
  });

  describe('key rotation support', () => {
    it('should support versioned keys', async () => {
      // Store primary key
      await vaultStorage.storePrivateKey('primary-v1', 'key-v1');
      await vaultStorage.storeCertificate('primary-v1', 'cert-v1');
      
      // Store rotated key
      await vaultStorage.storePrivateKey('primary-v2', 'key-v2');
      await vaultStorage.storeCertificate('primary-v2', 'cert-v2');
      
      expect(mockVaultManager.set).toHaveBeenCalledTimes(4);
      
      // Both versions should be accessible
      mockVaultManager.get.mockResolvedValueOnce('key-v1');
      const oldKey = await vaultStorage.getPrivateKey('primary-v1');
      expect(oldKey).toBe('key-v1');
      
      mockVaultManager.get.mockResolvedValueOnce('key-v2');
      const newKey = await vaultStorage.getPrivateKey('primary-v2');
      expect(newKey).toBe('key-v2');
    });
  });

  describe('error handling', () => {
    it('should propagate Vault connection errors', async () => {
      mockVaultManager.get.mockRejectedValue(new Error('Vault connection failed'));
      
      await expect(async () => {
        await vaultStorage.getPrivateKey('test');
      }).rejects.toThrow('Vault connection failed');
    });

    it('should propagate Vault write errors', async () => {
      mockVaultManager.set.mockRejectedValue(new Error('Vault write failed'));
      
      await expect(async () => {
        await vaultStorage.storePrivateKey('test', 'key');
      }).rejects.toThrow('Vault write failed');
    });
  });

  describe('integration with VaultConfigManager interface', () => {
    it('should use correct Vault path prefix', async () => {
      const keyId = 'test-key';
      
      mockVaultManager.set.mockResolvedValue(undefined);
      await vaultStorage.storePrivateKey(keyId, 'key-content');
      
      const call = mockVaultManager.set.mock.calls[0];
      expect(call[0]).toBe('C2PA_PRIVATE_KEY_test-key');
      expect(call[0]).toMatch(/^C2PA_PRIVATE_KEY_/);
    });

    it('should use consistent naming convention', async () => {
      const keyId = 'production-key';
      
      mockVaultManager.set.mockResolvedValue(undefined);
      await vaultStorage.storePrivateKey(keyId, 'key');
      await vaultStorage.storeCertificate(keyId, 'cert');
      
      const privateKeyCall = mockVaultManager.set.mock.calls[0][0];
      const certCall = mockVaultManager.set.mock.calls[1][0];
      
      expect(privateKeyCall).toBe('C2PA_PRIVATE_KEY_production-key');
      expect(certCall).toBe('C2PA_CERTIFICATE_production-key');
      
      // Should have matching IDs (just different prefixes)
      expect(privateKeyCall.replace('C2PA_PRIVATE_KEY_', '')).toBe(
        certCall.replace('C2PA_CERTIFICATE_', '')
      );
    });
  });
});

