/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * @conformance O.2
 * @description Tests for C2paSigner security features (Level 1 requirements)
 * 
 * Tests encrypted key loading, Vault integration, and production safeguards
 * 
 * Note: These tests focus on key loading logic, not certificate validation
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { C2paSigner } from '../signer.js';
import { encryptKey, saveEncryptedKey } from '../security/key-storage.js';
import { writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTestSigner } from './test-helpers.js';

// Mock LocalSigner to avoid certificate validation issues in tests
vi.mock('@contentauth/c2pa-node', async () => {
  const actual = await vi.importActual('@contentauth/c2pa-node');
  return {
    ...actual,
    LocalSigner: {
      newSigner: vi.fn(() => ({
        alg: vi.fn(() => 'es256'),
        certs: vi.fn(() => [Buffer.from('mock-cert')]),
        sign: vi.fn(() => Buffer.from('mock-signature')),
        reserveSize: vi.fn(() => 10000),
        timeAuthorityUrl: vi.fn(() => undefined)
      }))
    }
  };
});

describe('C2paSigner security features', () => {
  const testDir = join(tmpdir(), 'ove-c2pa-signer-security-test');
  const testEncryptedKeyPath = join(testDir, 'test-key.encrypted.json');
  const testCertPath = join(testDir, 'test-cert.pem');
  const testKeyPath = join(testDir, 'test-key.pem');
  
  // Simple test key and cert content
  const testKeyPem = 'test-private-key-content';
  const testCertPem = 'test-certificate-content';

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
    await writeFile(testCertPath, testCertPem);
    await writeFile(testKeyPath, testKeyPem);
    
    // Clear environment
    delete process.env.C2PA_KEY_PASSWORD;
    delete process.env.NODE_ENV;
    
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  describe('encrypted key loading', () => {
    it('should load encrypted key from file', async () => {
      const password = 'test-password';
      process.env.C2PA_KEY_PASSWORD = password;
      
      // Encrypt the test key
      const encrypted = await encryptKey(testKeyPem, password);
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      // Create signer with encrypted key
      const signer = await C2paSigner.create({
        certificatePath: testCertPath,
        encryptedKeyPath: testEncryptedKeyPath,
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
      expect(signer.getAlgorithm()).toBe('es256');
    });

    it('should decrypt key with correct password', async () => {
      const password = 'secure-password-123';
      process.env.C2PA_KEY_PASSWORD = password;
      
      const encrypted = await encryptKey(testKeyPem, password);
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      const signer = await C2paSigner.create({
        certificatePath: testCertPath,
        encryptedKeyPath: testEncryptedKeyPath,
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
    });

    it('should fail with wrong password', async () => {
      const encrypted = await encryptKey(testKeyPem, 'correct-password');
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      process.env.C2PA_KEY_PASSWORD = 'wrong-password';
      
      await expect(async () => {
        await C2paSigner.create({
          certificatePath: testCertPath,
          encryptedKeyPath: testEncryptedKeyPath,
          algorithm: 'es256'
        });
      }).rejects.toThrow();
    });

    it('should require KEY_PASSWORD env var for encrypted keys', async () => {
      const encrypted = await encryptKey(testKeyPem, 'password');
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      delete process.env.C2PA_KEY_PASSWORD;
      
      await expect(async () => {
        await C2paSigner.create({
          certificatePath: testCertPath,
          encryptedKeyPath: testEncryptedKeyPath,
          algorithm: 'es256'
        });
      }).rejects.toThrow(/KEY_PASSWORD|password/i);
    });
  });

  describe('Vault key loading', () => {
    it('should load keys from Vault', async () => {
      const mockVault = {
        get: vi.fn()
          .mockResolvedValueOnce(testKeyPem)  // private key
          .mockResolvedValueOnce(testCertPem) // certificate
          .mockResolvedValueOnce(undefined),  // certificate chain (optional, returns undefined)
        set: vi.fn(),
        initialize: vi.fn(),
        isVaultAvailable: vi.fn(() => true)
      };
      
      const signer = await C2paSigner.create({
        vaultKeyId: 'primary',
        vaultManager: mockVault as any,
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
      expect(mockVault.get).toHaveBeenCalledWith('C2PA_PRIVATE_KEY_primary', undefined, true);
      expect(mockVault.get).toHaveBeenCalledWith('C2PA_CERTIFICATE_primary', undefined, true);
      // Chain is optional, so it may or may not be called depending on implementation
    });

    it('should prefer Vault over file paths', async () => {
      const mockVault = {
        get: vi.fn()
          .mockResolvedValueOnce(testKeyPem)
          .mockResolvedValueOnce(testCertPem),
        set: vi.fn(),
        initialize: vi.fn(),
        isVaultAvailable: vi.fn(() => true)
      };
      
      // Even with file paths provided, Vault should be used
      const signer = await C2paSigner.create({
        vaultKeyId: 'primary',
        vaultManager: mockVault as any,
        certificatePath: testCertPath,  // Should be ignored
        privateKeyPath: testKeyPath,    // Should be ignored
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
      expect(mockVault.get).toHaveBeenCalled();
    });

    it('should throw if Vault key not found', async () => {
      const mockVault = {
        get: vi.fn().mockResolvedValue(undefined),
        set: vi.fn(),
        initialize: vi.fn(),
        isVaultAvailable: vi.fn(() => true)
      };
      
      await expect(async () => {
        await C2paSigner.create({
          vaultKeyId: 'nonexistent',
          vaultManager: mockVault as any,
          algorithm: 'es256'
        });
      }).rejects.toThrow(/not found in Vault/);
    });
  });

  describe('production safeguards', () => {
    it('should reject plaintext file keys in production', async () => {
      process.env.NODE_ENV = 'production';
      
      await expect(async () => {
        await C2paSigner.create({
          certificatePath: testCertPath,
          privateKeyPath: testKeyPath,  // Plaintext file
          algorithm: 'es256'
        });
      }).rejects.toThrow(/production|encrypted|vault/i);
    });

    it('should allow encrypted keys in production', async () => {
      process.env.NODE_ENV = 'production';
      process.env.C2PA_KEY_PASSWORD = 'secure-password';
      
      const encrypted = await encryptKey(testKeyPem, 'secure-password');
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      const signer = await C2paSigner.create({
        certificatePath: testCertPath,
        encryptedKeyPath: testEncryptedKeyPath,
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
    });

    it('should allow Vault keys in production', async () => {
      process.env.NODE_ENV = 'production';
      
      const mockVault = {
        get: vi.fn()
          .mockResolvedValueOnce(testKeyPem)
          .mockResolvedValueOnce(testCertPem),
        set: vi.fn(),
        initialize: vi.fn(),
        isVaultAvailable: vi.fn(() => true)
      };
      
      const signer = await C2paSigner.create({
        vaultKeyId: 'primary',
        vaultManager: mockVault as any,
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
    });

    it('should allow encrypted keys in development', async () => {
      process.env.NODE_ENV = 'development';
      process.env.C2PA_KEY_PASSWORD = process.env.C2PA_KEY_PASSWORD || 'c2pa-test-password';
      
      const signer = await createTestSigner({
        algorithm: 'es256',
      });
      
      expect(signer).toBeDefined();
    });
  });

  describe('key source priority', () => {
    it('should prioritize vaultKeyId over all other options', async () => {
      const mockVault = {
        get: vi.fn()
          .mockResolvedValueOnce(testKeyPem)
          .mockResolvedValueOnce(testCertPem),
        set: vi.fn(),
        initialize: vi.fn(),
        isVaultAvailable: vi.fn(() => true)
      };
      
      await C2paSigner.create({
        vaultKeyId: 'primary',
        vaultManager: mockVault as any,
        encryptedKeyPath: testEncryptedKeyPath,  // Should be ignored
        privateKeyPath: testKeyPath,             // Should be ignored
        algorithm: 'es256'
      });
      
      // Should only call Vault, not read files
      expect(mockVault.get).toHaveBeenCalled();
    });

    it('should use encryptedKeyPath if no Vault', async () => {
      const password = 'test-password';
      process.env.C2PA_KEY_PASSWORD = password;
      
      const encrypted = await encryptKey(testKeyPem, password);
      await saveEncryptedKey(testEncryptedKeyPath, encrypted);
      
      const signer = await C2paSigner.create({
        certificatePath: testCertPath,
        encryptedKeyPath: testEncryptedKeyPath,
        privateKeyPath: testKeyPath,  // Should be ignored
        algorithm: 'es256'
      });
      
      expect(signer).toBeDefined();
    });

    it('should use encryptedKeyPath when available', async () => {
      process.env.C2PA_KEY_PASSWORD = process.env.C2PA_KEY_PASSWORD || 'c2pa-test-password';
      const signer = await createTestSigner({
        algorithm: 'es256',
      });
      
      expect(signer).toBeDefined();
    });
  });
});
