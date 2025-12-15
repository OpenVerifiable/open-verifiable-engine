/**
 * Hamming Distance Utilities
 * Calculates Hamming distance between perceptual hashes for similarity matching
 */

/**
 * Calculate Hamming distance between two hexadecimal hash strings
 * Returns the number of differing bits (0-256 for 256-bit hashes)
 * 
 * @param hash1 First hexadecimal hash string
 * @param hash2 Second hexadecimal hash string
 * @returns Hamming distance (number of differing bits), or null if inputs are invalid
 */
export function hammingDistance(hash1: string, hash2: string): number | null {
  if (!hash1 || !hash2) {
    return null;
  }

  if (hash1.length !== hash2.length) {
    return null; // Cannot compare hashes of different lengths
  }

  let distance = 0;

  for (let i = 0; i < hash1.length; i++) {
    const char1 = hash1[i];
    const char2 = hash2[i];

    // Convert hex character to integer (0-15)
    const val1 = hexCharToInt(char1);
    const val2 = hexCharToInt(char2);

    // If either character is invalid, return null
    if (val1 === null || val2 === null) {
      return null;
    }

    // XOR the values and count set bits
    // This counts the number of differing bits between the two hex characters
    const xor = val1 ^ val2;
    distance += countSetBits(xor);
  }

  return distance;
}

/**
 * Convert a hexadecimal character to its integer value (0-15)
 */
function hexCharToInt(char: string): number | null {
  if (char >= '0' && char <= '9') {
    return char.charCodeAt(0) - '0'.charCodeAt(0);
  }
  if (char >= 'a' && char <= 'f') {
    return char.charCodeAt(0) - 'a'.charCodeAt(0) + 10;
  }
  if (char >= 'A' && char <= 'F') {
    return char.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
  }
  return null;
}

/**
 * Count the number of set bits in a number (0-15)
 * Uses bit manipulation for efficiency
 */
function countSetBits(n: number): number {
  // For values 0-15, we can use a simple lookup or bit counting
  // Using Brian Kernighan's algorithm for clarity
  let count = 0;
  while (n) {
    count++;
    n &= n - 1; // Clear the least significant set bit
  }
  return count;
}

/**
 * Calculate similarity score from Hamming distance
 * Converts distance to a 0-1 similarity score where 1.0 = identical, 0.0 = completely different
 * 
 * @param distance Hamming distance
 * @param hashBitLength Total number of bits in the hash (default: 256 for 64-char hex string)
 * @returns Similarity score between 0 and 1, or null if distance is invalid
 */
export function calculateSimilarity(distance: number | null, hashBitLength: number = 256): number | null {
  if (distance === null || distance < 0) {
    return null;
  }

  if (hashBitLength <= 0) {
    return null;
  }

  // Clamp distance to valid range
  const clampedDistance = Math.min(distance, hashBitLength);

  // Similarity = 1 - (distance / maxDistance)
  // This gives 1.0 for identical hashes (distance = 0) and approaches 0.0 as distance increases
  return Math.max(0, 1 - (clampedDistance / hashBitLength));
}

/**
 * Determine hash bit length from hex string length
 * Each hex character represents 4 bits
 */
export function getHashBitLength(hexString: string): number {
  return hexString.length * 4;
}




