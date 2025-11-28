import { describe, it, expect } from 'vitest';
import { EncryptionService } from '../encryption.js';

describe('EncryptionService', () => {
  const service = new EncryptionService({ keyHex: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' }); // 32 byte hex key? No, 32 bytes is 64 hex chars

  it('encrypts and decrypts data', async () => {
    const plain = 'hello world';
    const encrypted = await service.encrypt(plain);
    
    expect(encrypted.content).not.toBe(plain);
    expect(encrypted.iv).toBeDefined();
    expect(encrypted.authTag).toBeDefined();

    const decrypted = await service.decrypt(encrypted);
    expect(decrypted).toBe(plain);
  });

  it('generates a random key if none provided', async () => {
    const s1 = new EncryptionService();
    const s2 = new EncryptionService();
    
    // Encrypting same text with different keys (and IVs) should be different
    // Decrypting with wrong service (wrong key) should fail (auth tag mismatch usually)
    const enc = await s1.encrypt('test');
    await expect(s2.decrypt(enc)).rejects.toThrow(); 
  });
});



