/**
 * Unit tests for Vault Production Setup Script
 * 
 * Tests are written first (TDD), then implementation follows.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  isVaultRunning,
  waitForVault,
  isVaultInitialized,
  isVaultSealed,
  initializeVault,
  unsealVault,
  setupKVEngine,
  createC2PAPolicy,
  setupAppRole,
  saveCredentials,
  loadCredentials
} from '../setup-vault-production.js';

// Mock child_process
vi.mock('child_process', () => ({
  execSync: vi.fn()
}));

// Mock fs
vi.mock('fs', async () => {
  const actual = await vi.importActual<typeof fs>('fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    mkdirSync: vi.fn()
  };
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Test fixtures
const VAULT_INIT_RESPONSE = {
  unseal_keys_b64: ['unseal-key-123'],
  root_token: 'root-token-456'
};

const VAULT_STATUS_INITIALIZED_UNSEALED = `Key             Value
---             -----
Sealed          false
Initialized     true
Version         1.15.0
`;

const VAULT_STATUS_INITIALIZED_SEALED = `Key             Value
---             -----
Sealed          true
Initialized     true
Version         1.15.0
`;

const VAULT_STATUS_UNINITIALIZED = `Key             Value
---             -----
Sealed          true
Initialized     false
Version         1.15.0
`;

const DOCKER_PS_OUTPUT_RUNNING = 'ove-vault\n';
const DOCKER_PS_OUTPUT_NOT_RUNNING = '';

describe('Vault Production Setup Script', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Docker Container Operations', () => {
    it('isVaultRunning() should return true when container exists', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(DOCKER_PS_OUTPUT_RUNNING);
      
      // Act
      const result = isVaultRunning();
      
      // Assert
      expect(result).toBe(true);
    });

    it('isVaultRunning() should return false when container missing', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Container not found');
      });
      
      // Act
      const result = isVaultRunning();
      
      // Assert
      expect(result).toBe(false);
    });

    it('waitForVault() should retry until Vault responds', async () => {
      // Arrange
      let attemptCount = 0;
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 3) {
          throw new Error('Vault not ready');
        }
        return VAULT_STATUS_INITIALIZED_UNSEALED;
      });
      
      // Act
      await waitForVault(10);
      
      // Assert
      expect(attemptCount).toBe(3);
    });

    it('waitForVault() should timeout after max attempts', async () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Vault not ready');
      });
      
      // Act & Assert
      await expect(waitForVault(3)).rejects.toThrow('Vault not responding');
    });
  });

  describe('Vault Status Checks', () => {
    it('isVaultInitialized() should detect initialized Vault', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(VAULT_STATUS_INITIALIZED_UNSEALED);
      
      // Act
      const result = isVaultInitialized();
      
      // Assert
      expect(result).toBe(true);
    });

    it('isVaultInitialized() should detect uninitialized Vault', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(VAULT_STATUS_UNINITIALIZED);
      
      // Act
      const result = isVaultInitialized();
      
      // Assert
      expect(result).toBe(false);
    });

    it('isVaultSealed() should detect sealed state', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(VAULT_STATUS_INITIALIZED_SEALED);
      
      // Act
      const result = isVaultSealed();
      
      // Assert
      expect(result).toBe(true);
    });

    it('isVaultSealed() should detect unsealed state', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(VAULT_STATUS_INITIALIZED_UNSEALED);
      
      // Act
      const result = isVaultSealed();
      
      // Assert
      expect(result).toBe(false);
    });
  });

  describe('Vault Operations', () => {
    it('initializeVault() should call vault operator init with correct params', async () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(VAULT_INIT_RESPONSE));
      
      // Act
      await initializeVault();
      
      // Assert
      expect(execSync).toHaveBeenCalledWith(
        expect.stringContaining('vault operator init'),
        expect.objectContaining({ encoding: 'utf-8' })
      );
    });

    it('initializeVault() should parse JSON response correctly', async () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(VAULT_INIT_RESPONSE));
      
      // Act
      const result = await initializeVault();
      
      // Assert
      expect(result.unsealKeys).toEqual(['unseal-key-123']);
      expect(result.rootToken).toBe('root-token-456');
    });

    it('unsealVault() should call unseal with correct key', () => {
      // Arrange
      const unsealKey = 'unseal-key-123';
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue('');
      
      // Act
      unsealVault(unsealKey);
      
      // Assert
      expect(execSync).toHaveBeenCalledWith(
        expect.stringContaining(`vault operator unseal ${unsealKey}`),
        expect.any(Object)
      );
    });

    it('setupKVEngine() should enable KV v2 at kv path', () => {
      // Arrange
      const rootToken = 'root-token-456';
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue('');
      
      // Act
      setupKVEngine(rootToken);
      
      // Assert
      expect(execSync).toHaveBeenCalledWith(
        expect.stringContaining('vault secrets enable -version=2 -path=kv kv'),
        expect.objectContaining({ encoding: 'utf-8' })
      );
    });

    it('setupKVEngine() should handle already-enabled gracefully', () => {
      // Arrange
      const rootToken = 'root-token-456';
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('path is already in use');
      });
      
      // Act & Assert - should not throw
      expect(() => setupKVEngine(rootToken)).not.toThrow();
    });

    it('createC2PAPolicy() should write policy with correct paths', () => {
      // Arrange
      const rootToken = 'root-token-456';
      (execSync as ReturnType<typeof vi.fn>).mockReturnValue('');
      
      // Act
      createC2PAPolicy(rootToken);
      
      // Assert
      expect(execSync).toHaveBeenCalledWith(
        expect.stringContaining('vault policy write c2pa-policy'),
        expect.objectContaining({ 
          input: expect.stringContaining('kv/data/ove/config/C2PA_*'),
          encoding: 'utf-8'
        })
      );
    });

    it('setupAppRole() should create role with correct policies', async () => {
      // Arrange
      const rootToken = 'root-token-456';
      (execSync as ReturnType<typeof vi.fn>)
        .mockReturnValueOnce('') // auth enable
        .mockReturnValueOnce('') // write role
        .mockReturnValueOnce('role-id-123') // read role-id
        .mockReturnValueOnce('secret-id-456') // write secret-id
        .mockReturnValueOnce('service-token-789'); // login
      
      // Act
      const result = await setupAppRole(rootToken);
      
      // Assert
      expect(result.roleId).toBe('role-id-123');
      expect(result.secretId).toBe('secret-id-456');
      expect(result.serviceToken).toBe('service-token-789');
    });

    it('setupAppRole() should generate service token', async () => {
      // Arrange
      const rootToken = 'root-token-456';
      (execSync as ReturnType<typeof vi.fn>)
        .mockImplementationOnce(() => { throw new Error('path is already in use'); }) // auth enable (already enabled)
        .mockReturnValueOnce('') // write role
        .mockReturnValueOnce('role-id-123')
        .mockReturnValueOnce('secret-id-456')
        .mockReturnValueOnce('service-token-789');
      
      // Act
      const result = await setupAppRole(rootToken);
      
      // Assert
      expect(result.serviceToken).toBe('service-token-789');
    });
  });

  describe('Credential Management', () => {
    it('saveCredentials() should write JSON file with correct permissions', () => {
      // Arrange
      const credentials = {
        unsealKey: 'unseal-key-123',
        rootToken: 'root-token-456',
        roleId: 'role-id-123',
        secretId: 'secret-id-456',
        serviceToken: 'service-token-789'
      };
      const mockWriteFileSync = vi.mocked(fs.writeFileSync);
      const mockExistsSync = vi.mocked(fs.existsSync);
      mockExistsSync.mockReturnValue(true); // Directory exists
      
      // Act
      saveCredentials(credentials);
      
      // Assert
      expect(mockWriteFileSync).toHaveBeenCalledWith(
        expect.stringContaining('credentials.json'),
        expect.stringContaining('unseal-key-123'),
        expect.objectContaining({ mode: 0o600 })
      );
    });

    it('saveCredentials() should create directory if missing', () => {
      // Arrange
      const credentials = {
        unsealKey: 'unseal-key-123',
        rootToken: 'root-token-456',
        roleId: 'role-id-123',
        secretId: 'secret-id-456',
        serviceToken: 'service-token-789'
      };
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockMkdirSync = vi.mocked(fs.mkdirSync);
      mockExistsSync.mockReturnValue(false); // Directory doesn't exist
      
      // Act
      saveCredentials(credentials);
      
      // Assert
      expect(mockMkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('vault-keys'),
        expect.objectContaining({ mode: 0o700, recursive: true })
      );
    });

    it('loadCredentials() should read existing credentials file', () => {
      // Arrange
      const credentials = {
        unsealKey: 'unseal-key-123',
        rootToken: 'root-token-456',
        roleId: 'role-id-123',
        secretId: 'secret-id-456',
        serviceToken: 'service-token-789'
      };
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockReadFileSync = vi.mocked(fs.readFileSync);
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(credentials));
      
      // Act
      const result = loadCredentials();
      
      // Assert
      expect(result).toEqual(credentials);
    });

    it('loadCredentials() should handle missing file gracefully', () => {
      // Arrange
      const mockExistsSync = vi.mocked(fs.existsSync);
      mockExistsSync.mockReturnValue(false);
      
      // Act
      const result = loadCredentials();
      
      // Assert
      expect(result).toBeNull();
    });
  });

  describe('Error Handling', () => {
    it('should handle Docker not running', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Cannot connect to Docker daemon');
      });
      
      // Act & Assert
      expect(() => isVaultRunning()).not.toThrow();
      expect(isVaultRunning()).toBe(false);
    });

    it('should handle Vault not responding', async () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Connection refused');
      });
      
      // Act & Assert
      await expect(waitForVault(3)).rejects.toThrow('Vault not responding');
    });

    it('should handle initialization failures', async () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Vault initialization failed');
      });
      
      // Act & Assert
      await expect(initializeVault()).rejects.toThrow();
    });

    it('should handle unseal failures', () => {
      // Arrange
      (execSync as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Invalid unseal key');
      });
      
      // Act & Assert
      expect(() => unsealVault('invalid-key')).toThrow();
    });
  });
});

