/**
 * @conformance O.2
 * @level 1
 * @requirement "GP TOE SHALL store the claim signing key in an encrypted form"
 * @requirement "GP SHALL control access to the signing key in decrypted form"
 * 
 * HashiCorp Vault Integration for C2PA Key Storage
 * 
 * Provides secure storage for C2PA signing keys and certificates using HashiCorp Vault KV v2 engine.
 * Meets C2PA Level 1 requirements with optional Level 2 upgrade path via Transit engine.
 * 
 * Security Properties (Level 1):
 * - Keys encrypted at rest by Vault's storage backend (AES-256-GCM)
 * - Access controlled by Vault ACL policies
 * - Audit logging for all key access
 * - Versioning support for key rotation
 * 
 * Storage Layout:
 * - Private Keys: kv/ove/config/C2PA_PRIVATE_KEY_{keyId}
 * - Certificates: kv/ove/config/C2PA_CERTIFICATE_{keyId}
 * 
 * Example Vault Policy:
 * ```hcl
 * path "kv/data/ove/config/C2PA_*" {
 *   capabilities = ["read"]
 * }
 * ```
 */

// Import type only to avoid runtime dependency issues
// VaultConfigManager will be provided at runtime by consumers
export interface VaultConfigManager {
  get(key: string, defaultValue?: string, secret?: boolean): Promise<string | undefined>;
  set(key: string, value: string, secret?: boolean): Promise<void>;
}

/**
 * Vault-based C2PA Key Storage
 * 
 * Stores C2PA signing keys and certificates in HashiCorp Vault KV engine.
 * Keys are encrypted at rest by Vault and access is controlled by Vault policies.
 * 
 * @conformance O.2
 */
export class VaultC2PAKeyStorage {
  constructor(private vault: VaultConfigManager) {}

  /**
   * Store C2PA private key in Vault
   * 
   * Keys are stored with secret=true flag for additional protection
   * 
   * @param keyId - Identifier for this key (e.g., "primary", "primary-v2")
   * @param privateKeyPem - Private key in PEM format
   */
  async storePrivateKey(keyId: string, privateKeyPem: string): Promise<void> {
    const vaultKey = `C2PA_PRIVATE_KEY_${keyId}`;
    await this.vault.set(vaultKey, privateKeyPem, true);  // Mark as secret
  }

  /**
   * Retrieve C2PA private key from Vault
   * 
   * @param keyId - Identifier for the key to retrieve
   * @returns Private key in PEM format
   * @throws Error if key not found in Vault
   */
  async getPrivateKey(keyId: string): Promise<string> {
    const vaultKey = `C2PA_PRIVATE_KEY_${keyId}`;
    const key = await this.vault.get(vaultKey, undefined, true);  // Retrieve as secret
    
    if (!key) {
      throw new Error(`C2PA private key ${keyId} not found in Vault`);
    }
    
    return key;
  }

  /**
   * Store C2PA certificate in Vault
   * 
   * Certificates are public information and not marked as secret
   * 
   * @param keyId - Identifier matching the associated private key
   * @param certPem - Certificate in PEM format
   */
  async storeCertificate(keyId: string, certPem: string): Promise<void> {
    const vaultKey = `C2PA_CERTIFICATE_${keyId}`;
    await this.vault.set(vaultKey, certPem, false);  // Certificates are public
  }

  /**
   * Retrieve C2PA certificate from Vault
   * 
   * @param keyId - Identifier for the certificate to retrieve
   * @returns Certificate in PEM format
   * @throws Error if certificate not found in Vault
   */
  async getCertificate(keyId: string): Promise<string> {
    const vaultKey = `C2PA_CERTIFICATE_${keyId}`;
    const cert = await this.vault.get(vaultKey);
    
    if (!cert) {
      throw new Error(`C2PA certificate ${keyId} not found in Vault`);
    }
    
    return cert;
  }
}

