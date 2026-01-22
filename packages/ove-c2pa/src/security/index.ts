/**
 * Security Module Exports
 * 
 * Provides key storage, encryption, and rotation capabilities
 * for C2PA Level 1 conformance.
 */

// Key storage and encryption
export {
  encryptKey,
  decryptKey,
  saveEncryptedKey,
  loadEncryptedKey,
  type EncryptedKeyData
} from './key-storage.js';

// Vault integration
export {
  VaultC2PAKeyStorage,
  type VaultConfigManager
} from './vault-storage.js';

// Key rotation (O.2 requirement)
export {
  rotateKeys,
  rotateVaultKeys,
  rotateFileBasedKeys,
  emergencyRotation,
  checkRotationNeeded,
  logRotation,
  type KeyRotationOptions,
  type KeyRotationResult
} from './key-rotation.js';
