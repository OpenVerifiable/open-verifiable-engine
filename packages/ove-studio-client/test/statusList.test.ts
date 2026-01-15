/**
 * Tests for StatusList2021 utilities
 */

import { describe, it, expect } from 'vitest';
import {
  decodeBase64ToBitArray,
  isIndexSet,
  type StatusList2021Credential
} from '../src/statusList.js';

describe('StatusList2021', () => {
  describe('decodeBase64ToBitArray', () => {
    it('should decode base64 string to Uint8Array', () => {
      // "Hello" in base64
      const encoded = 'SGVsbG8=';
      const result = decodeBase64ToBitArray(encoded);
      
      expect(result).toBeInstanceOf(Uint8Array);
      expect(result.length).toBe(5);
      expect(result[0]).toBe(72); // 'H'
      expect(result[1]).toBe(101); // 'e'
      expect(result[2]).toBe(108); // 'l'
      expect(result[3]).toBe(108); // 'l'
      expect(result[4]).toBe(111); // 'o'
    });

    it('should handle empty base64 string', () => {
      const result = decodeBase64ToBitArray('');
      expect(result).toBeInstanceOf(Uint8Array);
      expect(result.length).toBe(0);
    });

    it('should decode single byte', () => {
      // "A" in base64
      const encoded = 'QQ==';
      const result = decodeBase64ToBitArray(encoded);
      
      expect(result.length).toBe(1);
      expect(result[0]).toBe(65); // 'A'
    });

    it('should decode multi-byte data', () => {
      // "Test" in base64
      const encoded = 'VGVzdA==';
      const result = decodeBase64ToBitArray(encoded);
      
      expect(result.length).toBe(4);
      expect(Array.from(result)).toEqual([84, 101, 115, 116]);
    });
  });

  describe('isIndexSet', () => {
    it('should return true when bit is set', () => {
      // Create a byte array where first bit is set: 0b10000000 = 128
      const bits = new Uint8Array([128]);
      expect(isIndexSet(bits, 0)).toBe(true);
    });

    it('should return false when bit is not set', () => {
      // Create a byte array where first bit is not set: 0b00000000 = 0
      const bits = new Uint8Array([0]);
      expect(isIndexSet(bits, 0)).toBe(false);
    });

    it('should check correct bit position within byte', () => {
      // 0b01000000 = 64 (second bit set)
      const bits = new Uint8Array([64]);
      expect(isIndexSet(bits, 1)).toBe(true);
      expect(isIndexSet(bits, 0)).toBe(false);
    });

    it('should check bits across multiple bytes', () => {
      // First byte: 0b10000000 (bit 0 set) = 128
      // Second byte: 0b10000000 (bit 8 set, which is bit 0 of second byte) = 128
      const bits = new Uint8Array([128, 128]);
      expect(isIndexSet(bits, 0)).toBe(true);
      expect(isIndexSet(bits, 8)).toBe(true);
      expect(isIndexSet(bits, 1)).toBe(false);
    });

    it('should return false for negative index', () => {
      const bits = new Uint8Array([128]);
      expect(isIndexSet(bits, -1)).toBe(false);
    });

    it('should return false for index beyond array length', () => {
      const bits = new Uint8Array([128]);
      expect(isIndexSet(bits, 100)).toBe(false);
    });

    it('should handle edge case at array boundary', () => {
      const bits = new Uint8Array([128]);
      // Index 7 is the last bit of the first byte
      expect(isIndexSet(bits, 7)).toBe(false); // Last bit of 128 is 0
      // Index 8 would be in second byte (doesn't exist)
      expect(isIndexSet(bits, 8)).toBe(false);
    });

    it('should check all bits in a byte correctly', () => {
      // 0b11111111 = 255 (all bits set)
      const bits = new Uint8Array([255]);
      for (let i = 0; i < 8; i++) {
        expect(isIndexSet(bits, i)).toBe(true);
      }
    });

    it('should check bits in zero byte', () => {
      // 0b00000000 = 0 (no bits set)
      const bits = new Uint8Array([0]);
      for (let i = 0; i < 8; i++) {
        expect(isIndexSet(bits, i)).toBe(false);
      }
    });

    it('should handle real-world status list pattern', () => {
      // Simulate a status list with bits set at positions 0, 5, 10
      // This would be: byte 0 has bit 0 set, byte 1 has bit 2 set (position 10 = byte 1, bit 2)
      // 0b10000000, 0b00100000 = [128, 32]
      const bits = new Uint8Array([128, 32]);
      expect(isIndexSet(bits, 0)).toBe(true);
      expect(isIndexSet(bits, 5)).toBe(false);
      expect(isIndexSet(bits, 10)).toBe(true);
    });
  });

  describe('integration with base64 decoding', () => {
    it('should decode and check status list from base64', () => {
      // Create a status list where first bit is set
      // Single byte with first bit: 0b10000000 = 128
      const base64 = btoa(String.fromCharCode(128));
      const bits = decodeBase64ToBitArray(base64);
      
      expect(isIndexSet(bits, 0)).toBe(true);
      expect(isIndexSet(bits, 1)).toBe(false);
    });

    it('should handle multi-byte status list', () => {
      // Two bytes: first has bit 0 set, second has bit 0 set (index 8)
      const bytes = new Uint8Array([128, 128]);
      const base64 = btoa(String.fromCharCode(...bytes));
      const bits = decodeBase64ToBitArray(base64);
      
      expect(isIndexSet(bits, 0)).toBe(true);
      expect(isIndexSet(bits, 8)).toBe(true);
    });
  });
});

