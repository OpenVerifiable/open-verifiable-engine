/**
 * C2PA Security Module
 * 
 * Provides security features for C2PA Level 1 conformance:
 * - Encrypted key storage (O.2 requirement)
 * - HashiCorp Vault integration
 * - Key rotation support
 */

export {
  encryptKey,
  decryptKey,
  saveEncryptedKey,
  loadEncryptedKey,
  type EncryptedKeyData,
} from './key-storage.js';

export {
  VaultC2PAKeyStorage,
} from './vault-storage.js';

