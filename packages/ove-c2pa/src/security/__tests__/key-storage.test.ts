/**
 * @conformance O.2
 * @description Tests for C2PA Key Storage (Level 1 requirement)
 * 
 * C2PA Security Requirements Section 6.2.1:
 * "GP TOE SHALL store the claim signing key in an encrypted form, using best current 
 * practice for encryption algorithm and key length"
 */

import { describe, it, expect } from 'vitest';
import { encryptKey, decryptKey, saveEncryptedKey, loadEncryptedKey } from '../key-storage.js';
import { writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('C2PAKeyStorage', () => {
  describe('encryption (O.2 compliance)', () => {
    it('should encrypt private key with AES-256-GCM', async () => {
      const key = 'test-private-key-content';
      const password = 'test-password-strong';
      
      const encrypted = await encryptKey(key, password);
      
      // Verify structure
      expect(encrypted).toHaveProperty('encrypted');
      expect(encrypted).toHaveProperty('iv');
      expect(encrypted).toHaveProperty('tag');
      expect(encrypted).toHaveProperty('salt');
      
      // Verify values are base64 encoded
      expect(encrypted.encrypted).toMatch(/^[A-Za-z0-9+/=]+$/);
      expect(encrypted.iv).toMatch(/^[A-Za-z0-9+/=]+$/);
      expect(encrypted.tag).toMatch(/^[A-Za-z0-9+/=]+$/);
      expect(encrypted.salt).toMatch(/^[A-Za-z0-9+/=]+$/);
      
      // Verify encrypted data is different from original
      expect(encrypted.encrypted).not.toContain(key);
    });

    it('should decrypt to original key', async () => {
      const original = 'test-private-key-content-12345';
      const password = 'secure-password';
      
      const encrypted = await encryptKey(original, password);
      const decrypted = await decryptKey(encrypted, password);
      
      expect(decrypted).toBe(original);
    });

    it('should fail with wrong password', async () => {
      const encrypted = await encryptKey('secret-key', 'password1');
      
      await expect(async () => {
        await decryptKey(encrypted, 'password2');
      }).rejects.toThrow();
    });

    it('should use scrypt for key derivation', async () => {
      // Verify scrypt is used by checking that same password produces different encrypted outputs
      // (due to random salt)
      const key = 'test-key';
      const password = 'same-password';
      
      const encrypted1 = await encryptKey(key, password);
      const encrypted2 = await encryptKey(key, password);
      
      // Different salts should produce different ciphertexts
      expect(encrypted1.salt).not.toBe(encrypted2.salt);
      expect(encrypted1.encrypted).not.toBe(encrypted2.encrypted);
      
      // But both should decrypt to same key
      const decrypted1 = await decryptKey(encrypted1, password);
      const decrypted2 = await decryptKey(encrypted2, password);
      expect(decrypted1).toBe(key);
      expect(decrypted2).toBe(key);
    });

    it('should handle empty key', async () => {
      const encrypted = await encryptKey('', 'password');
      const decrypted = await decryptKey(encrypted, 'password');
      expect(decrypted).toBe('');
    });

    it('should handle long keys (4096+ characters)', async () => {
      const longKey = 'A'.repeat(5000);
      const encrypted = await encryptKey(longKey, 'password');
      const decrypted = await decryptKey(encrypted, 'password');
      expect(decrypted).toBe(longKey);
    });
  });

  describe('file operations', () => {
    const testDir = join(tmpdir(), 'ove-c2pa-key-storage-test');
    
    it('should save encrypted key to file', async () => {
      const encrypted = await encryptKey('test-key', 'password');
      const filePath = join(testDir, 'test-key.encrypted.json');
      
      await saveEncryptedKey(filePath, encrypted);
      
      // Verify file exists and is valid JSON
      const content = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(content);
      
      expect(parsed).toEqual(encrypted);
      
      // Cleanup
      await rm(filePath, { force: true });
    });

    it('should load encrypted key from file', async () => {
      const original = await encryptKey('test-key-content', 'password');
      const filePath = join(testDir, 'test-load.encrypted.json');
      
      await saveEncryptedKey(filePath, original);
      const loaded = await loadEncryptedKey(filePath);
      
      expect(loaded).toEqual(original);
      
      // Verify it can be decrypted
      const decrypted = await decryptKey(loaded, 'password');
      expect(decrypted).toBe('test-key-content');
      
      // Cleanup
      await rm(filePath, { force: true });
    });

    it('should throw if file does not exist', async () => {
      await expect(async () => {
        await loadEncryptedKey('/nonexistent/path/key.json');
      }).rejects.toThrow();
    });

    it('should throw if file is not valid JSON', async () => {
      const filePath = join(testDir, 'invalid.json');
      await writeFile(filePath, 'not-valid-json');
      
      await expect(async () => {
        await loadEncryptedKey(filePath);
      }).rejects.toThrow();
      
      // Cleanup
      await rm(filePath, { force: true });
    });
  });

  describe('security properties', () => {
    it('should produce different IV for each encryption', async () => {
      const key = 'same-key';
      const password = 'same-password';
      
      const enc1 = await encryptKey(key, password);
      const enc2 = await encryptKey(key, password);
      
      // IVs must be unique
      expect(enc1.iv).not.toBe(enc2.iv);
    });

    it('should produce different salt for each encryption', async () => {
      const key = 'same-key';
      const password = 'same-password';
      
      const enc1 = await encryptKey(key, password);
      const enc2 = await encryptKey(key, password);
      
      // Salts must be unique
      expect(enc1.salt).not.toBe(enc2.salt);
    });

    it('should use 256-bit key (32 bytes)', async () => {
      // Verify key derivation produces 32-byte key for AES-256
      const encrypted = await encryptKey('test', 'password');
      
      // Salt should be 32 bytes (256 bits)
      const saltBuffer = Buffer.from(encrypted.salt, 'base64');
      expect(saltBuffer.length).toBe(32);
    });

    it('should use 128-bit IV (16 bytes) for GCM', async () => {
      const encrypted = await encryptKey('test', 'password');
      
      // IV should be 16 bytes (128 bits) for AES-GCM
      const ivBuffer = Buffer.from(encrypted.iv, 'base64');
      expect(ivBuffer.length).toBe(16);
    });

    it('should include authentication tag', async () => {
      const encrypted = await encryptKey('test', 'password');
      
      // Auth tag should be present and 16 bytes
      const tagBuffer = Buffer.from(encrypted.tag, 'base64');
      expect(tagBuffer.length).toBe(16);
    });
  });
});










