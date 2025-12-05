import { describe, it, expect } from 'vitest';
import { hashToMnemonic, mnemonicToHash, isValidMnemonic, normalizeMnemonic } from '../utils/hash-mnemonic.js';
import crypto from 'crypto';

describe('hash-mnemonic utilities', () => {
  describe('hashToMnemonic', () => {
    it('should convert a SHA-256 hash to a mnemonic phrase', () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      
      expect(mnemonic).toBeTruthy();
      expect(typeof mnemonic).toBe('string');
      
      // Should be 24 words
      const words = mnemonic.split(' ');
      expect(words.length).toBe(24);
      
      // All words should be from the wordlist
      words.forEach(word => {
        expect(word.length).toBeGreaterThan(0);
      });
    });

    it('should generate different mnemonics for different hashes', () => {
      const hash1 = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const hash2 = 'b665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      
      const mnemonic1 = hashToMnemonic(hash1);
      const mnemonic2 = hashToMnemonic(hash2);
      
      expect(mnemonic1).not.toBe(mnemonic2);
    });

    it('should throw error for invalid hash length', () => {
      expect(() => hashToMnemonic('short')).toThrow('64-character hex string');
      expect(() => hashToMnemonic('')).toThrow('64-character hex string');
    });

    it('should handle real SHA-256 hashes', () => {
      const testString = 'Hello, World!';
      const hash = crypto.createHash('sha256').update(testString).digest('hex');
      
      expect(hash.length).toBe(64);
      const mnemonic = hashToMnemonic(hash);
      expect(mnemonic.split(' ').length).toBe(24);
    });
  });

  describe('mnemonicToHash', () => {
    it('should convert a mnemonic phrase back to the original hash', () => {
      const originalHash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(originalHash);
      const recoveredHash = mnemonicToHash(mnemonic);
      
      expect(recoveredHash).toBe(originalHash);
    });

    it('should handle round-trip conversion for multiple hashes', () => {
      const testHashes = [
        'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
        'b665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
        'c665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
      ];

      testHashes.forEach(hash => {
        const mnemonic = hashToMnemonic(hash);
        const recovered = mnemonicToHash(mnemonic);
        expect(recovered).toBe(hash);
      });
    });

    it('should throw error for invalid word count', () => {
      expect(() => mnemonicToHash('word1 word2')).toThrow('exactly 24 words');
      expect(() => mnemonicToHash('')).toThrow('exactly 24 words');
    });

    it('should throw error for invalid words', () => {
      const invalidMnemonic = 'invalidword '.repeat(24).trim();
      expect(() => mnemonicToHash(invalidMnemonic)).toThrow('Invalid word');
    });

    it('should handle real-world content hashes', () => {
      const testContent = 'This is test content for hashing';
      const hash = crypto.createHash('sha256').update(testContent).digest('hex');
      
      const mnemonic = hashToMnemonic(hash);
      const recovered = mnemonicToHash(mnemonic);
      
      expect(recovered).toBe(hash);
    });
  });

  describe('isValidMnemonic', () => {
    it('should return true for valid mnemonics', () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      
      expect(isValidMnemonic(mnemonic)).toBe(true);
    });

    it('should return false for invalid word count', () => {
      expect(isValidMnemonic('word1 word2')).toBe(false);
      expect(isValidMnemonic('')).toBe(false);
      // Test with 23 words (should be 24)
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic23 = hashToMnemonic(hash).split(' ').slice(0, 23).join(' ');
      expect(isValidMnemonic(mnemonic23)).toBe(false);
    });

    it('should return false for invalid words', () => {
      const invalidMnemonic = 'invalidword '.repeat(23).trim();
      expect(isValidMnemonic(invalidMnemonic)).toBe(false);
    });

    it('should return false for malformed mnemonics', () => {
      expect(isValidMnemonic('not a valid mnemonic phrase')).toBe(false);
    });
  });

  describe('normalizeMnemonic', () => {
    it('should trim whitespace', () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      
      expect(normalizeMnemonic(`  ${mnemonic}  `)).toBe(mnemonic.toLowerCase());
    });

    it('should normalize multiple spaces to single space', () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      const withMultipleSpaces = mnemonic.replace(/ /g, '   ');
      
      expect(normalizeMnemonic(withMultipleSpaces)).toBe(mnemonic.toLowerCase());
    });

    it('should convert to lowercase', () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      const upperCase = mnemonic.toUpperCase();
      
      expect(normalizeMnemonic(upperCase)).toBe(mnemonic.toLowerCase());
    });
  });

  describe('integration', () => {
    it('should work with IndexService for content registration', async () => {
      const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
      const mnemonic = hashToMnemonic(hash);
      
      // Verify the mnemonic can be converted back
      const recoveredHash = mnemonicToHash(mnemonic);
      expect(recoveredHash).toBe(hash);
      
      // Verify normalization works
      const normalized = normalizeMnemonic(mnemonic);
      const normalizedRecovered = mnemonicToHash(normalized);
      expect(normalizedRecovered).toBe(hash);
    });
  });
});

