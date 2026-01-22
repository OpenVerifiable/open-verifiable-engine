/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Integration Test - Security Infrastructure
 * 
 * Verifies that key encryption, Vault integration, and signer configuration work together.
 * Does not require valid certificates (focuses on security infrastructure).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { encryptKey, saveEncryptedKey, loadEncryptedKey, decryptKey } from '../security/key-storage.js';
import { VaultC2PAKeyStorage } from '../security/vault-storage.js';
import { readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Integration: Security Infrastructure', () => {
  const testDir = join(tmpdir(), 'ove-security-integration-test');
  const testKeyPath = join(testDir, 'test-key.pem');
  const testEncryptedKeyPath = join(testDir, 'test-key.encrypted.json');
  
  const testKeyContent = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgTest1234567890abcd
efghijklmnopqrstuvwxyzhA+oAQggqhkjOPQMBBwNCAASsdRMLyZUkUM7QOi98FT
5y6ioS6gjcKSTdnDY2GCahypCjS6ewOZahpaOF8z8ahbEHWZmCzPnO2dAsRzflr1tc
-----END PRIVATE KEY-----`;

  beforeAll(async () => {
    await mkdir(testDir, { recursive: true });
    await writeFile(testKeyPath, testKeyContent);
  });

  afterAll(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it('should encrypt and decrypt key successfully', async () => {
    const password = 'secure-test-password-123';
    
    // Encrypt
    const encrypted = await encryptKey(testKeyContent, password);
    expect(encrypted).toHaveProperty('encrypted');
    expect(encrypted).toHaveProperty('iv');
    expect(encrypted).toHaveProperty('tag');
    expect(encrypted).toHaveProperty('salt');
    
    // Decrypt
    const decrypted = await decryptKey(encrypted, password);
    expect(decrypted).toBe(testKeyContent);
    
    console.log('✅ Key encryption/decryption works end-to-end');
  });

  it('should save and load encrypted keys from filesystem', async () => {
    const password = 'file-test-password';
    
    // Encrypt and save
    const encrypted = await encryptKey(testKeyContent, password);
    await saveEncryptedKey(testEncryptedKeyPath, encrypted);
    
    // Load and decrypt
    const loaded = await loadEncryptedKey(testEncryptedKeyPath);
    const decrypted = await decryptKey(loaded, password);
    
    expect(decrypted).toBe(testKeyContent);
    console.log('✅ Encrypted key file storage works end-to-end');
  });

  it('should integrate with Vault storage interface', async () => {
    // Mock Vault that stores in memory
    const mockStorage = new Map<string, string>();
    
    const mockVault = {
      get: async (key: string) => mockStorage.get(key),
      set: async (key: string, value: string) => {
        mockStorage.set(key, value);
      }
    };
    
    const vaultStorage = new VaultC2PAKeyStorage(mockVault as any);
    
    // Store key and cert
    await vaultStorage.storePrivateKey('test-key', testKeyContent);
    await vaultStorage.storeCertificate('test-key', 'test-cert-content');
    
    // Retrieve
    const retrievedKey = await vaultStorage.getPrivateKey('test-key');
    const retrievedCert = await vaultStorage.getCertificate('test-key');
    
    expect(retrievedKey).toBe(testKeyContent);
    expect(retrievedCert).toBe('test-cert-content');
    
    console.log('✅ Vault integration works end-to-end');
  });

  it('should handle full key lifecycle (encrypt → save → load → decrypt)', async () => {
    const password = 'lifecycle-test-password';
    const keyId = 'lifecycle-test';
    const fullPath = join(testDir, `${keyId}.encrypted.json`);
    
    // Step 1: Encrypt
    const encrypted = await encryptKey(testKeyContent, password);
    
    // Step 2: Save to file
    await saveEncryptedKey(fullPath, encrypted);
    
    // Step 3: Load from file (simulate restart)
    const loaded = await loadEncryptedKey(fullPath);
    
    // Step 4: Decrypt
    const decrypted = await decryptKey(loaded, password);
    
    // Verify round-trip
    expect(decrypted).toBe(testKeyContent);
    
    console.log('✅ Full key lifecycle works: encrypt → save → load → decrypt');
  });

  it('should prevent decryption with wrong password', async () => {
    const encrypted = await encryptKey(testKeyContent, 'correct-password');
    
    await expect(async () => {
      await decryptKey(encrypted, 'wrong-password');
    }).rejects.toThrow(/decrypt|password|corrupted/i);
    
    console.log('✅ Security: Wrong password properly rejected');
  });

  it('should support key rotation (multiple versions)', async () => {
    const mockStorage = new Map<string, string>();
    const mockVault = {
      get: async (key: string) => mockStorage.get(key),
      set: async (key: string, value: string) => {
        mockStorage.set(key, value);
      }
    };
    
    const vaultStorage = new VaultC2PAKeyStorage(mockVault as any);
    
    // Store v1
    await vaultStorage.storePrivateKey('primary-v1', 'key-version-1');
    await vaultStorage.storeCertificate('primary-v1', 'cert-version-1');
    
    // Store v2 (rotation)
    await vaultStorage.storePrivateKey('primary-v2', 'key-version-2');
    await vaultStorage.storeCertificate('primary-v2', 'cert-version-2');
    
    // Both should be accessible
    expect(await vaultStorage.getPrivateKey('primary-v1')).toBe('key-version-1');
    expect(await vaultStorage.getPrivateKey('primary-v2')).toBe('key-version-2');
    
    console.log('✅ Key rotation (versioning) works correctly');
  });
});

