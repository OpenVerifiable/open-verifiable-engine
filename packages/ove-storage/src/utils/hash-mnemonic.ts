import { wordlist } from '@scure/bip39/wordlists/english';

// Access the BIP39 English wordlist (2048 words)
const englishWordlist = wordlist;

/**
 * Convert SHA-256 content hash (hex string) to a mnemonic phrase
 * SHA-256 is 256 bits, which requires 24 words (11 bits each = 264 bits)
 * We use 24 words and take the first 256 bits when converting back
 * 
 * @param contentHash SHA-256 hash as hex string (64 characters)
 * @returns Mnemonic phrase (24 words)
 */
export function hashToMnemonic(contentHash: string): string {
  if (!contentHash || contentHash.length !== 64) {
    throw new Error('Content hash must be a 64-character hex string (SHA-256)');
  }

  // Convert hex string directly to binary, preserving all bits
  // Each hex character is 4 bits, so 64 hex chars = 256 bits
  let binary = '';
  for (let i = 0; i < contentHash.length; i++) {
    const hexChar = contentHash[i];
    const hexValue = parseInt(hexChar, 16);
    binary += hexValue.toString(2).padStart(4, '0');
  }
  
  // Now we have exactly 256 bits
  // Split into 11-bit chunks (need 24 chunks to cover 256 bits: 24 * 11 = 264 bits)
  // We'll pad the last chunk with zeros, but only use the first 256 bits when converting back
  const chunks: string[] = [];
  for (let i = 0; i < 24; i++) {
    const start = i * 11;
    const end = Math.min(start + 11, binary.length);
    const chunk = binary.slice(start, end);
    // Pad to 11 bits if needed (for the last chunk)
    chunks.push(chunk.padEnd(11, '0'));
  }
  
  // Convert each chunk to a word index
  // 11 bits = 2048 possible values, which matches the BIP39 wordlist size exactly
  const words = chunks.map((chunk) => {
    const chunkValue = parseInt(chunk, 2);
    // 11 bits gives us 0-2047, which is exactly the wordlist size
    // No modulo needed - use the value directly
    return englishWordlist[chunkValue];
  });

  return words.join(' ');
}

/**
 * Convert mnemonic phrase back to SHA-256 content hash
 * 
 * @param mnemonic Mnemonic phrase (24 words)
 * @returns SHA-256 hash as hex string (64 characters)
 */
export function mnemonicToHash(mnemonic: string): string {
  const words = mnemonic.trim().split(/\s+/);
  
  if (words.length !== 24) {
    throw new Error(`Mnemonic must contain exactly 24 words, got ${words.length}`);
  }

  // Convert each word back to its 11-bit binary representation
  const binaryChunks = words.map((word) => {
    const wordIndex = englishWordlist.indexOf(word);
    if (wordIndex === -1) {
      throw new Error(`Invalid word in mnemonic: "${word}"`);
    }
    // Convert word index to 11-bit binary
    return wordIndex.toString(2).padStart(11, '0');
  });

  // Join all chunks (24 * 11 = 264 bits)
  const binary = binaryChunks.join('');
  
  // Take only the first 256 bits (the last 8 bits are padding)
  const trimmedBinary = binary.slice(0, 256);
  
  // Convert back to hex: 256 bits = 64 hex characters
  let hexString = '';
  for (let i = 0; i < 64; i++) {
    const start = i * 4;
    const end = start + 4;
    const hexBits = trimmedBinary.slice(start, end);
    const hexValue = parseInt(hexBits, 2);
    hexString += hexValue.toString(16);
  }
  
  return hexString;
}

/**
 * Validate that a mnemonic phrase is valid
 * 
 * @param mnemonic Mnemonic phrase to validate
 * @returns True if valid, false otherwise
 */
export function isValidMnemonic(mnemonic: string): boolean {
  try {
    const words = mnemonic.trim().split(/\s+/);
    
    if (words.length !== 24) {
      return false;
    }
    
    // Check all words are in the wordlist
    for (const word of words) {
      if (!englishWordlist.includes(word)) {
        return false;
      }
    }
    
    // Try to convert back to hash to ensure it's valid
    mnemonicToHash(mnemonic);
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalize a mnemonic phrase (trim whitespace, lowercase)
 * 
 * @param mnemonic Mnemonic phrase to normalize
 * @returns Normalized mnemonic phrase
 */
export function normalizeMnemonic(mnemonic: string): string {
  return mnemonic.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Check if a string looks like a mnemonic phrase (has spaces and multiple words)
 * 
 * @param input String to check
 * @returns True if it looks like a mnemonic phrase
 */
export function looksLikeMnemonic(input: string): boolean {
  const trimmed = input.trim();
  // Mnemonic has spaces and multiple words
  return trimmed.includes(' ') && trimmed.split(/\s+/).length > 1;
}

