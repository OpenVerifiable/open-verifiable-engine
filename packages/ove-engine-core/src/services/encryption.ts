import { randomBytes, createCipheriv, createDecipheriv } from 'crypto';
import type { KeyManager } from '@openverifiable/open-verifiable-id-sdk';
// Note: SDK's crypto utilities use password-based encryption (PBKDF2), which is different
// from this service's direct key approach. We keep the direct key approach for backward
// compatibility, but align with SDK patterns where possible.

const ALGORITHM = 'aes-256-gcm';
const DEFAULT_KEY_ALIAS = 'ove-metadata-encryption';

export interface EncryptedData {
  iv: string;
  authTag: string;
  content: string;
}

/**
 * EncryptionService - Encrypts sensitive metadata using AES-256-GCM
 * 
 * This service uses the same AES-256-GCM algorithm as SDK's crypto utilities
 * for consistency, but maintains the engine's direct key encryption approach
 * (as opposed to SDK's password-based PBKDF2 approach).
 * 
 * Rationale:
 * - SDK's crypto uses password-based encryption with PBKDF2 key derivation
 * - Engine needs direct key encryption for backward compatibility with existing data
 * - Both use AES-256-GCM, ensuring algorithm consistency across the ecosystem
 * - Different use cases: SDK for user credentials, Engine for metadata encryption
 * 
 * This maintains backward compatibility while aligning with SDK's cryptographic
 * standards (same algorithm, same security level).
 * 
 * Supports both direct key injection (backward compatible) and KeyManager
 * integration (for HashiCorp Vault and other KMS solutions).
 * 
 * @implements ADR-022: Key Management Architecture
 */
export class EncryptionService {
  private key: Buffer | null = null;
  private keyManager: KeyManager | null = null;
  private keyAlias: string = DEFAULT_KEY_ALIAS;

  constructor(options?: {
    keyHex?: string;
    keyManager?: KeyManager;
    keyAlias?: string;
  }) {
    // Support KeyManager (preferred for production with Vault)
    if (options?.keyManager) {
      this.keyManager = options.keyManager;
      this.keyAlias = options.keyAlias || DEFAULT_KEY_ALIAS;
      return;
    }

    // Fallback to direct key (backward compatible)
    const keyHex = options?.keyHex;
    
    // SEC-01: Prevent random/ephemeral keys in production
    if (!keyHex && process.env.NODE_ENV === 'production') {
      throw new Error('SEC-01: Encryption key MUST be provided in production. Use KeyManager or provide keyHex.');
    }

    // For dev, use a static key if not provided, or generate random (not persistent!)
    // In prod, this comes from KMS or environment
    // Note: This uses direct key encryption (not password-based like SDK's crypto utilities)
    // This maintains backward compatibility with existing encrypted data
    this.key = keyHex ? Buffer.from(keyHex, 'hex') : randomBytes(32);
    this.keyAlias = DEFAULT_KEY_ALIAS; // Set default for direct key mode
  }

  /**
   * Get the encryption key (from KeyManager or cached direct key)
   */
  private async getKey(): Promise<Buffer> {
    if (this.key) {
      return this.key;
    }

    if (this.keyManager) {
      // Access VaultKeyManager's getSymmetricKey method via platform manager
      // Note: platformManager is a private property, so we use type assertion
      interface PlatformManagerWithSymmetricKey {
        getSymmetricKey?: (alias: string) => Promise<Buffer>;
      }
      const keyManagerWithPlatform = this.keyManager as unknown as { platformManager?: PlatformManagerWithSymmetricKey };
      const platformManager = keyManagerWithPlatform.platformManager;
      if (platformManager && typeof platformManager.getSymmetricKey === 'function') {
        return await platformManager.getSymmetricKey(this.keyAlias);
      }
      throw new Error('KeyManager does not support symmetric key retrieval (Vault not configured)');
    }

    throw new Error('EncryptionService: No key available. Initialize with keyHex or keyManager.');
  }

  /**
   * Encrypt text using AES-256-GCM
   * 
   * This implementation uses direct key encryption (as opposed to SDK's password-based
   * approach with PBKDF2). This maintains backward compatibility with existing encrypted
   * data in the engine while using the same AES-256-GCM algorithm as SDK.
   * 
   * Supports both direct key (synchronous) and KeyManager (async) modes.
   */
  async encrypt(text: string): Promise<EncryptedData> {
    const key = await this.getKey();
    const iv = randomBytes(16);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      content: encrypted
    };
  }

  /**
   * Decrypt encrypted data using AES-256-GCM
   * 
   * Supports both direct key (synchronous) and KeyManager (async) modes.
   */
  async decrypt(encrypted: EncryptedData): Promise<string> {
    const key = await this.getKey();
    const decipher = createDecipheriv(
      ALGORITHM, 
      key, 
      Buffer.from(encrypted.iv, 'hex')
    );
    
    decipher.setAuthTag(Buffer.from(encrypted.authTag, 'hex'));
    
    let decrypted = decipher.update(encrypted.content, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }
}



