/**
 * Unit tests for crypto-transformers
 */

import { describe, it, expect } from 'vitest';
import {
  mnemonicToHex,
  hexToMnemonic,
  generateCookieSecret,
  isValidMnemonic,
  isValidHex
} from '../utils/crypto-transformers.js';

describe('crypto-transformers', () => {
  describe('mnemonicToHex', () => {
    it('should convert 12-word mnemonic to hex', () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      const hex = mnemonicToHex(mnemonic);
      
      expect(hex).toBeTruthy();
      expect(hex.length).toBe(64); // 32 bytes = 64 hex characters
      expect(/^[0-9a-f]{64}$/.test(hex)).toBe(true);
    });
    
    it('should convert 24-word mnemonic to hex', () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art';
      const hex = mnemonicToHex(mnemonic);
      
      expect(hex).toBeTruthy();
      expect(hex.length).toBe(64);
      expect(/^[0-9a-f]{64}$/.test(hex)).toBe(true);
    });
    
    it('should handle whitespace variations', () => {
      const mnemonic1 = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      const mnemonic2 = '  abandon   abandon   abandon   abandon   abandon   abandon   abandon   abandon   abandon   abandon   abandon   about  ';
      
      const hex1 = mnemonicToHex(mnemonic1);
      const hex2 = mnemonicToHex(mnemonic2);
      
      expect(hex1).toBe(hex2);
    });
    
    it('should throw on invalid mnemonic', () => {
      expect(() => {
        mnemonicToHex('invalid mnemonic phrase');
      }).toThrow();
    });
    
    it('should throw on empty mnemonic', () => {
      expect(() => {
        mnemonicToHex('');
      }).toThrow();
    });
  });
  
  describe('hexToMnemonic', () => {
    it('should convert 32-byte hex to 24-word mnemonic', () => {
      const hex = '0000000000000000000000000000000000000000000000000000000000000000';
      const mnemonic = hexToMnemonic(hex);
      
      expect(mnemonic).toBeTruthy();
      const words = mnemonic.split(' ');
      expect(words.length).toBe(24);
    });
    
    it('should convert 16-byte hex to 12-word mnemonic', () => {
      const hex = '00000000000000000000000000000000';
      const mnemonic = hexToMnemonic(hex);
      
      expect(mnemonic).toBeTruthy();
      const words = mnemonic.split(' ');
      expect(words.length).toBe(12);
    });
    
    it('should handle 0x prefix', () => {
      const hex1 = '0000000000000000000000000000000000000000000000000000000000000000';
      const hex2 = '0x0000000000000000000000000000000000000000000000000000000000000000';
      
      const mnemonic1 = hexToMnemonic(hex1);
      const mnemonic2 = hexToMnemonic(hex2);
      
      expect(mnemonic1).toBe(mnemonic2);
    });
    
    it('should throw on invalid hex', () => {
      expect(() => {
        hexToMnemonic('invalid hex string');
      }).toThrow();
    });
    
    it('should throw on wrong length hex', () => {
      expect(() => {
        hexToMnemonic('1234');
      }).toThrow();
    });
  });
  
  describe('round-trip conversion', () => {
    it('should convert mnemonic to hex and back', () => {
      const originalMnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      const hex = mnemonicToHex(originalMnemonic);
      const convertedMnemonic = hexToMnemonic(hex);
      
      // Note: Due to entropy expansion for 12-word mnemonics, the result may differ
      // But both should be valid
      expect(isValidMnemonic(convertedMnemonic)).toBe(true);
    });
    
    it('should convert hex to mnemonic and back (24-word)', () => {
      const originalHex = '0000000000000000000000000000000000000000000000000000000000000000';
      const mnemonic = hexToMnemonic(originalHex);
      const convertedHex = mnemonicToHex(mnemonic);
      
      expect(convertedHex).toBe(originalHex);
    });
  });
  
  describe('generateCookieSecret', () => {
    it('should generate a hex string', () => {
      const secret = generateCookieSecret();
      
      expect(secret).toBeTruthy();
      expect(/^[0-9a-f]+$/.test(secret)).toBe(true);
    });
    
    it('should generate different secrets each time', () => {
      const secret1 = generateCookieSecret();
      const secret2 = generateCookieSecret();
      
      expect(secret1).not.toBe(secret2);
    });
    
    it('should generate correct length', () => {
      const secret = generateCookieSecret(32);
      
      expect(secret.length).toBe(64); // 32 bytes = 64 hex characters
    });
    
    it('should throw on length < 16', () => {
      expect(() => {
        generateCookieSecret(15);
      }).toThrow();
    });
  });
  
  describe('isValidMnemonic', () => {
    it('should return true for valid mnemonic', () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      expect(isValidMnemonic(mnemonic)).toBe(true);
    });
    
    it('should return false for invalid mnemonic', () => {
      expect(isValidMnemonic('invalid mnemonic phrase')).toBe(false);
    });
    
    it('should return false for empty string', () => {
      expect(isValidMnemonic('')).toBe(false);
    });
  });
  
  describe('isValidHex', () => {
    it('should return true for valid hex', () => {
      expect(isValidHex('0000000000000000000000000000000000000000000000000000000000000000')).toBe(true);
    });
    
    it('should return true for hex with 0x prefix', () => {
      expect(isValidHex('0x0000000000000000000000000000000000000000000000000000000000000000')).toBe(true);
    });
    
    it('should return false for invalid hex', () => {
      expect(isValidHex('invalid hex string')).toBe(false);
    });
    
    it('should validate length when expectedLength provided', () => {
      expect(isValidHex('0000000000000000000000000000000000000000000000000000000000000000', 32)).toBe(true);
      expect(isValidHex('00000000000000000000000000000000', 16)).toBe(true);
      expect(isValidHex('00000000000000000000000000000000', 32)).toBe(false);
    });
  });
});



