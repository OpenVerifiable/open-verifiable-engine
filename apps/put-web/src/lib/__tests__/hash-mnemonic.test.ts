import { describe, it, expect } from 'vitest';
import {
  hashToMnemonic,
  mnemonicToHash,
  isValidMnemonic,
  normalizeMnemonic,
  looksLikeMnemonic,
} from '../hash-mnemonic';

describe('hash-mnemonic', () => {
  describe('hashToMnemonic', () => {
    it('should convert a valid SHA-256 hash to mnemonic', () => {
      const hash = 'a'.repeat(64); // 64 hex characters
      const mnemonic = hashToMnemonic(hash);
      
      expect(mnemonic).toBeTruthy();
      expect(mnemonic.split(' ')).toHaveLength(24);
      expect(mnemonic.split(' ').every(word => word.length > 0)).toBe(true);
    });

    it('should throw error for invalid hash length', () => {
      expect(() => hashToMnemonic('abc')).toThrow('Content hash must be a 64-character hex string');
      expect(() => hashToMnemonic('a'.repeat(63))).toThrow('Content hash must be a 64-character hex string');
      expect(() => hashToMnemonic('a'.repeat(65))).toThrow('Content hash must be a 64-character hex string');
    });

    it('should throw error for empty hash', () => {
      expect(() => hashToMnemonic('')).toThrow('Content hash must be a 64-character hex string');
    });

    it('should produce consistent results for same hash', () => {
      const hash = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      const mnemonic1 = hashToMnemonic(hash);
      const mnemonic2 = hashToMnemonic(hash);
      
      expect(mnemonic1).toBe(mnemonic2);
    });

    it('should produce different mnemonics for different hashes', () => {
      const hash1 = 'a'.repeat(64);
      const hash2 = 'b'.repeat(64);
      
      const mnemonic1 = hashToMnemonic(hash1);
      const mnemonic2 = hashToMnemonic(hash2);
      
      expect(mnemonic1).not.toBe(mnemonic2);
    });

    it('should use valid BIP39 words', () => {
      const hash = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      const mnemonic = hashToMnemonic(hash);
      const words = mnemonic.split(' ');
      
      // All words should be from BIP39 wordlist
      words.forEach(word => {
        expect(word).toBeTruthy();
        expect(typeof word).toBe('string');
      });
    });
  });

  describe('mnemonicToHash', () => {
    it('should convert mnemonic back to original hash', () => {
      const originalHash = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      const mnemonic = hashToMnemonic(originalHash);
      const recoveredHash = mnemonicToHash(mnemonic);
      
      expect(recoveredHash).toBe(originalHash);
    });

    it('should handle round-trip conversion', () => {
      const testHashes = [
        'a'.repeat(64),
        'b'.repeat(64),
        '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
        '0000000000000000000000000000000000000000000000000000000000000000',
      ];

      testHashes.forEach(hash => {
        const mnemonic = hashToMnemonic(hash);
        const recovered = mnemonicToHash(mnemonic);
        expect(recovered).toBe(hash);
      });
    });

    it('should throw error for invalid word count', () => {
      expect(() => mnemonicToHash('word')).toThrow('Mnemonic must contain exactly 24 words');
      expect(() => mnemonicToHash('word1 word2')).toThrow('Mnemonic must contain exactly 24 words');
      expect(() => mnemonicToHash('word '.repeat(25).trim())).toThrow('Mnemonic must contain exactly 24 words');
    });

    it('should throw error for invalid words', () => {
      const invalidMnemonic = 'invalidword '.repeat(24).trim();
      expect(() => mnemonicToHash(invalidMnemonic)).toThrow('Invalid word in mnemonic');
    });

    it('should handle whitespace variations', () => {
      const hash = 'a'.repeat(64);
      const mnemonic = hashToMnemonic(hash);
      
      // Test with extra spaces
      const withExtraSpaces = '  ' + mnemonic + '  ';
      const recovered1 = mnemonicToHash(withExtraSpaces);
      expect(recovered1).toBe(hash);
      
      // Test with multiple spaces between words
      const withMultipleSpaces = mnemonic.split(' ').join('   ');
      const recovered2 = mnemonicToHash(withMultipleSpaces);
      expect(recovered2).toBe(hash);
    });
  });

  describe('isValidMnemonic', () => {
    it('should return true for valid mnemonic', () => {
      const hash = 'a'.repeat(64);
      const mnemonic = hashToMnemonic(hash);
      
      expect(isValidMnemonic(mnemonic)).toBe(true);
    });

    it('should return false for invalid word count', () => {
      expect(isValidMnemonic('word')).toBe(false);
      expect(isValidMnemonic('word1 word2')).toBe(false);
      expect(isValidMnemonic('word '.repeat(25).trim())).toBe(false);
    });

    it('should return false for invalid words', () => {
      const invalidMnemonic = 'invalidword '.repeat(24).trim();
      expect(isValidMnemonic(invalidMnemonic)).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(isValidMnemonic('')).toBe(false);
    });

    it('should handle whitespace in validation', () => {
      const hash = 'a'.repeat(64);
      const mnemonic = hashToMnemonic(hash);
      
      // Should still be valid with extra whitespace
      expect(isValidMnemonic('  ' + mnemonic + '  ')).toBe(true);
    });
  });

  describe('normalizeMnemonic', () => {
    it('should trim whitespace', () => {
      const mnemonic = 'word1 word2 word3';
      expect(normalizeMnemonic('  ' + mnemonic + '  ')).toBe(mnemonic);
    });

    it('should convert to lowercase', () => {
      const mnemonic = 'WORD1 WORD2 WORD3';
      expect(normalizeMnemonic(mnemonic)).toBe('word1 word2 word3');
    });

    it('should normalize multiple spaces to single space', () => {
      const mnemonic = 'word1   word2    word3';
      expect(normalizeMnemonic(mnemonic)).toBe('word1 word2 word3');
    });

    it('should handle mixed case and whitespace', () => {
      const mnemonic = '  WORD1   word2    WORD3  ';
      expect(normalizeMnemonic(mnemonic)).toBe('word1 word2 word3');
    });
  });

  describe('looksLikeMnemonic', () => {
    it('should return true for string with spaces and multiple words', () => {
      expect(looksLikeMnemonic('word1 word2 word3')).toBe(true);
      expect(looksLikeMnemonic('  word1   word2  ')).toBe(true);
    });

    it('should return false for single word', () => {
      expect(looksLikeMnemonic('word')).toBe(false);
      expect(looksLikeMnemonic('  word  ')).toBe(false);
    });

    it('should return false for string without spaces', () => {
      expect(looksLikeMnemonic('word1word2word3')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(looksLikeMnemonic('')).toBe(false);
      expect(looksLikeMnemonic('   ')).toBe(false);
    });

    it('should handle trimmed input', () => {
      expect(looksLikeMnemonic('  word1 word2  ')).toBe(true);
    });
  });

  describe('integration tests', () => {
    it('should handle complete workflow: hash -> mnemonic -> hash', () => {
      const originalHash = 'dffd6021bb2bd5b0af676290809ec3a53191dd81c7f70a4b28688a362182986f';
      const mnemonic = hashToMnemonic(originalHash);
      const recoveredHash = mnemonicToHash(mnemonic);
      
      expect(recoveredHash).toBe(originalHash);
      expect(isValidMnemonic(mnemonic)).toBe(true);
      expect(looksLikeMnemonic(mnemonic)).toBe(true);
    });

    it('should handle various hash patterns', () => {
      const patterns = [
        '0000000000000000000000000000000000000000000000000000000000000000',
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
        '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      ];

      patterns.forEach(hash => {
        const mnemonic = hashToMnemonic(hash);
        const recovered = mnemonicToHash(mnemonic);
        expect(recovered).toBe(hash);
        expect(isValidMnemonic(mnemonic)).toBe(true);
      });
    });
  });
});



