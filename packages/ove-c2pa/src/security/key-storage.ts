/**
 * @conformance O.2
 * @level 1
 * @requirement "GP TOE SHALL store the claim signing key in an encrypted form"
 * 
 * C2PA Key Storage - Level 1 Conformance
 * Implements encrypted key storage using AES-256-GCM with scrypt key derivation
 * 
 * Security Properties:
 * - Encryption: AES-256-GCM (authenticated encryption)
 * - Key Derivation: scrypt (memory-hard, resistant to GPU attacks)
 * - IV: Random 128-bit per encryption (never reused)
 * - Salt: Random 256-bit per encryption (unique key derivation)
 * - Auth Tag: 128-bit GCM authentication tag
 */

import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const scryptAsync = promisify(scrypt);

// Algorithm constants
const ALGORITHM = 'aes-256-gcm';
const SALT_LENGTH = 32;  // 256 bits
const IV_LENGTH = 16;    // 128 bits
const KEY_LENGTH = 32;   // 256 bits for AES-256
const TAG_LENGTH = 16;   // 128 bits

export interface EncryptedKeyData {
  encrypted: string;  // Base64-encoded ciphertext
  iv: string;         // Base64-encoded initialization vector
  tag: string;        // Base64-encoded authentication tag
  salt: string;       // Base64-encoded scrypt salt
}

/**
 * Encrypt a private key for secure storage
 * 
 * @conformance O.2
 * @param privateKey - The private key (PEM format) to encrypt
 * @param password - Password for key derivation
 * @returns Encrypted key data structure
 */
export async function encryptKey(
  privateKey: string,
  password: string
): Promise<EncryptedKeyData> {
  // Generate random salt and IV
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  
  // Derive encryption key using scrypt
  // scrypt params: password, salt, keyLength
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  
  // Create cipher
  const cipher = createCipheriv(ALGORITHM, derivedKey, iv);
  
  // Encrypt the private key
  const encrypted = Buffer.concat([
    cipher.update(privateKey, 'utf8'),
    cipher.final()
  ]);
  
  // Get authentication tag (GCM mode)
  const tag = cipher.getAuthTag();
  
  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    salt: salt.toString('base64')
  };
}

/**
 * Decrypt an encrypted private key
 * 
 * @conformance O.2
 * @param data - Encrypted key data structure
 * @param password - Password used for encryption
 * @returns Decrypted private key (PEM format)
 * @throws Error if decryption fails (wrong password or corrupted data)
 */
export async function decryptKey(
  data: EncryptedKeyData,
  password: string
): Promise<string> {
  // Decode base64 values
  const salt = Buffer.from(data.salt, 'base64');
  const iv = Buffer.from(data.iv, 'base64');
  const tag = Buffer.from(data.tag, 'base64');
  const encrypted = Buffer.from(data.encrypted, 'base64');
  
  // Derive decryption key using scrypt (same params as encryption)
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  
  // Create decipher
  const decipher = createDecipheriv(ALGORITHM, derivedKey, iv);
  
  // Set authentication tag (must be done before decryption in GCM mode)
  decipher.setAuthTag(tag);
  
  // Decrypt the private key
  try {
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);
    
    return decrypted.toString('utf8');
  } catch (error) {
    throw new Error('Failed to decrypt key: incorrect password or corrupted data');
  }
}

/**
 * Save encrypted key to file
 * 
 * @param filePath - Path to save encrypted key
 * @param data - Encrypted key data
 */
export async function saveEncryptedKey(
  filePath: string,
  data: EncryptedKeyData
): Promise<void> {
  // Ensure directory exists
  await mkdir(dirname(filePath), { recursive: true });
  
  // Write as formatted JSON for readability
  await writeFile(
    filePath,
    JSON.stringify(data, null, 2),
    'utf8'
  );
}

/**
 * Load encrypted key from file
 * 
 * @param filePath - Path to encrypted key file
 * @returns Encrypted key data structure
 * @throws Error if file doesn't exist or is invalid
 */
export async function loadEncryptedKey(
  filePath: string
): Promise<EncryptedKeyData> {
  const content = await readFile(filePath, 'utf8');
  const data = JSON.parse(content);
  
  // Validate structure
  if (!data.encrypted || !data.iv || !data.tag || !data.salt) {
    throw new Error('Invalid encrypted key file: missing required fields');
  }
  
  return data as EncryptedKeyData;
}










