import { describe, it, expect } from 'vitest';
import { hammingDistance, calculateSimilarity, getHashBitLength } from '../utils/hamming-distance.js';

describe('hammingDistance', () => {
  it('should return 0 for identical hashes', () => {
    const hash = 'a1b2c3d4e5f6';
    expect(hammingDistance(hash, hash)).toBe(0);
  });

  it('should calculate distance for different hashes', () => {
    // 'a' (1010) vs 'b' (1011) = 1 bit difference
    // '1' (0001) vs '2' (0010) = 2 bit differences
    // Total: 3 bit differences
    expect(hammingDistance('a1', 'b2')).toBe(3);
  });

  it('should handle full 64-character hex hashes', () => {
    const hash1 = 'a'.repeat(64);
    const hash2 = 'b'.repeat(64);
    const distance = hammingDistance(hash1, hash2);
    expect(distance).toBeGreaterThan(0);
    expect(distance).toBeLessThanOrEqual(256); // Max for 256-bit hash
  });

  it('should return null for mismatched lengths', () => {
    expect(hammingDistance('abc', 'abcd')).toBeNull();
  });

  it('should return null for null/empty inputs', () => {
    expect(hammingDistance('', 'abc')).toBeNull();
    expect(hammingDistance('abc', '')).toBeNull();
    expect(hammingDistance('', '')).toBeNull();
  });

  it('should handle case-insensitive hex characters', () => {
    // 'A' and 'a' represent the same hex value (10)
    expect(hammingDistance('A1', 'a1')).toBe(0);
  });

  it('should return null for invalid hex characters', () => {
    expect(hammingDistance('g1', 'a1')).toBeNull();
    expect(hammingDistance('a1', 'g1')).toBeNull();
  });

  it('should correctly calculate distance for known pairs', () => {
    // '0' (0000) vs 'F' (1111) = 4 bit differences
    expect(hammingDistance('0', 'F')).toBe(4);
    expect(hammingDistance('F', '0')).toBe(4);
    
    // '1' (0001) vs 'E' (1110) = 4 bit differences
    expect(hammingDistance('1', 'E')).toBe(4);
  });
});

describe('calculateSimilarity', () => {
  it('should return 1.0 for identical hashes (distance = 0)', () => {
    expect(calculateSimilarity(0, 256)).toBe(1.0);
  });

  it('should return 0.0 for maximum distance', () => {
    expect(calculateSimilarity(256, 256)).toBe(0.0);
  });

  it('should calculate similarity for intermediate distances', () => {
    // 128 bits different out of 256 = 0.5 similarity
    expect(calculateSimilarity(128, 256)).toBe(0.5);
    
    // 64 bits different out of 256 = 0.75 similarity
    expect(calculateSimilarity(64, 256)).toBe(0.75);
  });

  it('should handle different hash bit lengths', () => {
    // 8-bit hash with 2 bits different = 0.75 similarity
    expect(calculateSimilarity(2, 8)).toBe(0.75);
    
    // 128-bit hash with 32 bits different = 0.75 similarity
    expect(calculateSimilarity(32, 128)).toBe(0.75);
  });

  it('should clamp distance to hash bit length', () => {
    // Distance exceeds bit length, should clamp to 0.0
    expect(calculateSimilarity(300, 256)).toBe(0.0);
  });

  it('should return null for invalid inputs', () => {
    expect(calculateSimilarity(null, 256)).toBeNull();
    expect(calculateSimilarity(-1, 256)).toBeNull();
    expect(calculateSimilarity(10, 0)).toBeNull();
    expect(calculateSimilarity(10, -1)).toBeNull();
  });

  it('should never return negative similarity', () => {
    expect(calculateSimilarity(0, 256)).toBeGreaterThanOrEqual(0);
    expect(calculateSimilarity(256, 256)).toBeGreaterThanOrEqual(0);
  });
});

describe('getHashBitLength', () => {
  it('should calculate bit length from hex string', () => {
    expect(getHashBitLength('a1')).toBe(8); // 2 chars * 4 bits = 8 bits
    expect(getHashBitLength('a1b2c3d4')).toBe(32); // 8 chars * 4 bits = 32 bits
    expect(getHashBitLength('a'.repeat(64))).toBe(256); // 64 chars * 4 bits = 256 bits
  });

  it('should handle empty string', () => {
    expect(getHashBitLength('')).toBe(0);
  });
});




