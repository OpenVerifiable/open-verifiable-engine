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

// SSL.com C2PA enrollment + optional Vault bootstrap
export {
  generateKeyPair,
  createCSR,
  requestCertificate,
  type CSRRequest,
  type SSLConfig,
  DEFAULT_SSLCOM_API_ENDPOINT,
  DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
  DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
  SSLCOM_CONFORMANCE_TEST_API_KEY
} from './sslcom-certificate-request.js';

export {
  ensureVaultSigningKeys,
  vaultBootstrapOptionsFromEnv,
  type VaultBootstrapLogger,
  type EnsureVaultSigningKeysOptions,
  type VaultBootstrapAction
} from './vault-bootstrap.js';

// Key rotation (O.2 requirement)
export {
  rotateKeys,
  rotateVaultKeys,
  rotateFileBasedKeys,
  emergencyRotation,
  checkRotationNeeded,
  checkRotationNeededFromPem,
  checkRotationNeededFromVault,
  vaultPrivateKeyName,
  vaultCertificateName,
  logRotation,
  type KeyRotationOptions,
  type KeyRotationResult,
  type RotationCheckResult
} from './key-rotation.js';

export {
  getCertRequestApiMode,
  requestCertificateForRotation,
  requestCertificateC2patool,
  requestCertificateSslComLegacy,
  type CertRequestApiMode,
  C2PA_DEFAULT_C2PATOOL_ENDPOINT,
  C2PA_DEFAULT_CERTIFICATE_PROFILE_ID,
  C2PA_DEFAULT_CONFORMING_PRODUCT_ID
} from './ssl-cert-request.js';
