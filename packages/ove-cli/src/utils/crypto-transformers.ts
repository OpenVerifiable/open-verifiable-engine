/**
 * Cryptographic transformation utilities
 * 
 * Functions for converting between different key formats (mnemonic, hex, etc.)
 */

import { mnemonicToEntropy, entropyToMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { randomBytes, createHash } from 'crypto';

/**
 * Convert BIP39 mnemonic phrase to hex private key
 * 
 * @param mnemonic - BIP39 mnemonic phrase (12 or 24 words)
 * @returns Hex string representation of the private key (64 characters)
 * @throws Error if mnemonic is invalid
 */
export function mnemonicToHex(mnemonic: string): string {
  // Normalize whitespace
  const normalized = mnemonic.trim().split(/\s+/).join(' ');
  
  // Validate mnemonic
  if (!validateMnemonic(normalized, wordlist)) {
    throw new Error(`Invalid mnemonic phrase. Must be a valid BIP39 mnemonic with 12 or 24 words.`);
  }
  
  try {
    // Convert mnemonic to entropy (returns hex string or Uint8Array depending on version)
    const entropy = mnemonicToEntropy(normalized, wordlist);
    // Handle both string and Uint8Array return types
    const entropyHex = typeof entropy === 'string' ? entropy : Buffer.from(entropy).toString('hex');
    let privateKey = Buffer.from(entropyHex, 'hex');
    
    // Handle both 12-word (16 bytes) and 24-word (32 bytes) mnemonics
    if (privateKey.length === 16) {
      // Expand 16-byte entropy to 32 bytes using SHA-256
      privateKey = createHash('sha256').update(privateKey).digest();
    } else if (privateKey.length !== 32) {
      throw new Error(`Invalid entropy length: ${privateKey.length} bytes. Expected 16 or 32 bytes.`);
    }
    
    // Return as hex string (64 characters for 32 bytes)
    return privateKey.toString('hex');
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to convert mnemonic to hex: ${error.message}`);
    }
    throw new Error('Failed to convert mnemonic to hex: Unknown error');
  }
}

/**
 * Convert hex private key to BIP39 mnemonic phrase
 * 
 * @param hex - Hex string representation of private key (64 characters for 32 bytes)
 * @returns BIP39 mnemonic phrase (24 words for 32-byte key, 12 words for 16-byte key)
 * @throws Error if hex is invalid
 */
export function hexToMnemonic(hex: string): string {
  // Remove 0x prefix if present
  const cleanHex = hex.startsWith('0x') ? hex.slice(2) : hex;
  
  // Validate hex format
  if (!/^[0-9a-fA-F]+$/.test(cleanHex)) {
    throw new Error('Invalid hex format. Must contain only hexadecimal characters.');
  }
  
  try {
    const privateKey = Buffer.from(cleanHex, 'hex');
    
    // Handle both 32-byte and 16-byte keys
    if (privateKey.length === 32) {
      // 32-byte key -> 24-word mnemonic
      return entropyToMnemonic(privateKey, wordlist);
    } else if (privateKey.length === 16) {
      // 16-byte key -> 12-word mnemonic
      return entropyToMnemonic(privateKey, wordlist);
    } else {
      throw new Error(`Invalid hex key length: ${privateKey.length} bytes. Expected 16 or 32 bytes (32 or 64 hex characters).`);
    }
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to convert hex to mnemonic: ${error.message}`);
    }
    throw new Error('Failed to convert hex to mnemonic: Unknown error');
  }
}

/**
 * Generate a secure random cookie secret
 * 
 * @param length - Length in bytes (default: 32)
 * @returns Hex string representation of the secret
 */
export function generateCookieSecret(length: number = 32): string {
  if (length < 16) {
    throw new Error('Cookie secret must be at least 16 bytes');
  }
  
  const secret = randomBytes(length);
  return secret.toString('hex');
}

/**
 * Validate mnemonic format
 * 
 * @param mnemonic - Mnemonic phrase to validate
 * @returns True if valid, false otherwise
 */
export function isValidMnemonic(mnemonic: string): boolean {
  try {
    const normalized = mnemonic.trim().split(/\s+/).join(' ');
    return validateMnemonic(normalized, wordlist);
  } catch {
    return false;
  }
}

/**
 * Validate hex format
 * 
 * @param hex - Hex string to validate
 * @param expectedLength - Expected length in bytes (optional)
 * @returns True if valid, false otherwise
 */
export function isValidHex(hex: string, expectedLength?: number): boolean {
  try {
    const cleanHex = hex.startsWith('0x') ? hex.slice(2) : hex;
    
    if (!/^[0-9a-fA-F]+$/.test(cleanHex)) {
      return false;
    }
    
    if (expectedLength !== undefined) {
      const buffer = Buffer.from(cleanHex, 'hex');
      return buffer.length === expectedLength;
    }
    
    return true;
  } catch {
    return false;
  }
}

