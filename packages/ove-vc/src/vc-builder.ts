import { canonicalize } from 'json-canonicalize';
import { PoUCredential } from '@ove/schemas';
import { randomUUID, createPublicKey } from 'crypto';
import { CheqdStudioClient } from '@ove/studio-client';
import { KeyManager } from '../../../../open-verifiable-id-sdk/src/core/key-management/manager.js';
import { KeyAlgorithm, KeyUsage } from '../../../../open-verifiable-id-sdk/src/core/key-management/types.js';

/**
 * VcBuilder - Creates PoU (Proof of Upload) credentials
 * 
 * This builder creates domain-specific PoU credentials following SDK patterns for consistency.
 * The implementation aligns with SDK's CredentialTemplate structure while maintaining the engine's
 * specific PoU credential structure with domain-specific fields like assetSha256, mediaType, 
 * and trustPoints.
 * 
 * The builder ensures compatibility with SDK's VerifiableCredential type while maintaining
 * PoU-specific fields. The credential is created with a PendingSignature proof that
 * will be replaced by a signer (LocalSigner or StudioSigner).
 * 
 * Note: This builder creates credential structures without signing. For actual credential
 * issuance with cryptographic proofs, use SDK's CredentialClient with an agent, or use
 * LocalSigner/StudioSigner after building the credential.
 */
export class VcBuilder {
  /**
   * Create a PoU (Proof of Upload) credential
   * 
   * Builds a credential following SDK's CredentialTemplate pattern, then adds PoU-specific
   * fields and a PendingSignature proof. The structure aligns with SDK types for compatibility.
   * 
   * @param assetHash - SHA-256 hash of the uploaded asset
   * @param mediaType - MIME type of the asset (e.g., 'image/jpeg')
   * @param size - Size of the asset in bytes
   * @param issuerDid - DID of the issuer
   * @param trustPoints - Optional trust points to embed in the credential
   * @returns A PoUCredential with PendingSignature proof (to be signed by a signer)
   */
  createPoU(
    assetHash: string, 
    mediaType: string, 
    size: number, 
    issuerDid: string,
    trustPoints?: number,
    evidenceRef?: string,
    publicRiskFlags?: string[]
  ): PoUCredential {
    // Build credential following SDK's CredentialTemplate pattern
    // This structure aligns with SDK types for compatibility
    const credential: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      id: `urn:uuid:${randomUUID()}`,
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: issuerDid,
      validFrom: new Date().toISOString(), // Use W3C VC 2.0 format (aligned with SDK)
      issuanceDate: new Date().toISOString(), // Keep for backward compatibility
      credentialSubject: {
        id: `urn:uuid:${randomUUID()}`,
        assetSha256: assetHash,
        mediaType,
        size,
        timestamp: new Date().toISOString(),
        ...(trustPoints !== undefined && { trustPoints }),
        ...(evidenceRef !== undefined && { evidenceRef }),
        ...(publicRiskFlags !== undefined && { riskFlags: publicRiskFlags })
      },
      proof: {
        type: 'PendingSignature',
        created: new Date().toISOString()
      }
    };
    
    return credential;
  }
}

type CredentialProof = {
  type: string;
  created: string;
  jws?: string;
  [key: string]: unknown;
};

export interface ISigner {
  sign(vc: PoUCredential): Promise<PoUCredential>;
}

/**
 * LocalSigner - Signs credentials using SDK's KeyManager
 * 
 * Uses SDK's KeyManager for secure key generation and management, providing
 * proper Ed25519 signing for Verifiable Credentials. This implementation
 * leverages the SDK's key management capabilities while maintaining compatibility
 * with the engine's credential signing approach.
 * 
 * The signer can work with:
 * - Provided private key (PEM format)
 * - Ephemeral keys (generated on first use, development only)
 * 
 * Note: For production use, keys should be provided via constructor or
 * managed through SDK's secure storage.
 */
export class LocalSigner implements ISigner {
  private keyManager: KeyManager;
  private keyId: string | null = null;
  private privateKeyPem: string | null = null;
  private publicKeyMultibase: string | null = null;
  private keyInitialized: boolean = false;

  constructor(privateKeyPem?: string) {
    // Initialize SDK's KeyManager with Ed25519 as default
    this.keyManager = new KeyManager({
      platform: 'node' as 'node' | 'browser', // SDK will auto-detect, but explicit for clarity
      defaultAlgorithm: KeyAlgorithm.ED25519
    });

    if (privateKeyPem) {
      this.privateKeyPem = privateKeyPem;
      // Key import will happen lazily on first sign to avoid async in constructor
    } else {
      // SEC-02: Prevent ephemeral keys in production
      if (process.env.NODE_ENV === 'production') {
        throw new Error('SEC-02: Ephemeral keys not allowed in production. Provide a private key.');
      }
      // Will generate ephemeral key on first use
      console.warn('⚠️  LocalSigner: Will generate ephemeral key on first sign (development only)');
    }
  }

  /**
   * Ensure we have a key available (import or generate if needed)
   * This method handles the async initialization of keys.
   */
  private async ensureKey(): Promise<void> {
    if (this.keyInitialized && this.keyId && this.publicKeyMultibase) {
      return; // Already initialized
    }

    try {
      if (this.privateKeyPem) {
        // Import existing private key using SDK's KeyManager
        // SDK's importKey now properly handles PEM format and extracts public key
        this.keyId = await this.keyManager.importKey(
          this.privateKeyPem,
          'pem',
          {
            algorithm: KeyAlgorithm.ED25519,
            usage: [KeyUsage.SIGN, KeyUsage.VERIFY]
          }
        );
        
        // Extract public key from private key for verification method
        const publicKey = createPublicKey(this.privateKeyPem);
        const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
        // Create multibase-encoded public key (simplified - production should use proper multibase)
        this.publicKeyMultibase = 'z' + publicKeyDer.toString('base64url').substring(0, 44);
      } else {
        // Generate ephemeral Ed25519 key pair using SDK
        this.keyId = await this.keyManager.generateKey(KeyAlgorithm.ED25519);
        
        // Export the key to get PEM for public key extraction
        const exportedKey = await this.keyManager.exportKey(this.keyId, 'pem' as 'pem' | 'jwk');
        const publicKey = createPublicKey(exportedKey);
        const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
        this.publicKeyMultibase = 'z' + publicKeyDer.toString('base64url').substring(0, 44);
        
        // Store for future use
        this.privateKeyPem = exportedKey;
      }
      
      this.keyInitialized = true;
    } catch (error) {
      throw new Error(`Failed to initialize signing key: ${(error as Error).message}`);
    }
  }

  /**
   * Sign a Verifiable Credential
   * 
   * Creates an Ed25519Signature2018 proof for the credential using SDK's KeyManager.
   * The credential is canonicalized (proof removed) before signing.
   * 
   * @param vc - The PoU credential to sign
   * @returns The signed credential with proof
   */
  async sign(vc: PoUCredential): Promise<PoUCredential> {
    // Ensure we have a key initialized
    await this.ensureKey();

    if (!this.keyId || !this.publicKeyMultibase) {
      throw new Error('Key not available for signing - initialization failed');
    }

    // Canonicalize the VC for signing
    // Remove existing proof (if any) before signing
    const vcCopy: Partial<PoUCredential> = { ...vc };
    delete vcCopy.proof;
    
    // Create message for signing (standard JCS canonicalization)
    // INT-01: Use standard json-canonicalize instead of sorting keys manually
    const message = Buffer.from(canonicalize(vcCopy), 'utf-8');
    
    // Sign using SDK's KeyManager (handles Ed25519 correctly)
    const signature = await this.keyManager.sign(this.keyId, new Uint8Array(message));
    const signatureBase64 = Buffer.from(signature).toString('base64url');
    
    // Create proof object following Ed25519Signature2018 format
    const proof: CredentialProof = {
      type: 'Ed25519Signature2018',
      created: new Date().toISOString(),
      verificationMethod: `did:key:${this.publicKeyMultibase}#${this.publicKeyMultibase}`,
      proofPurpose: 'assertionMethod',
      jws: signatureBase64
    };
    
    return { ...vc, proof };
  }
}

/**
 * VaultSigner - Signs credentials using HashiCorp Vault via SDK KeyManager
 * 
 * Production-ready signer that uses HashiCorp Vault's Transit engine for
 * cryptographic signing. Keys never leave Vault, providing enhanced security
 * for production environments.
 * 
 * The signer uses SDK's KeyManager configured with Vault backend to perform
 * signing operations through Vault's Transit engine, ensuring keys are never
 * exposed to the application.
 * 
 * @implements ADR-022: Key Management Architecture
 */
export class VaultSigner implements ISigner {
  private keyManager: KeyManager;
  private keyId: string;
  private publicKeyMultibase: string | null = null;
  private publicKeyInitialized: boolean = false;

  constructor(keyManager: KeyManager, keyId: string = 'ove-content-signing') {
    this.keyManager = keyManager;
    this.keyId = keyId;
  }

  /**
   * Ensure we have the public key cached for verification method construction
   */
  private async ensurePublicKey(): Promise<void> {
    if (this.publicKeyInitialized && this.publicKeyMultibase) {
      return;
    }

    try {
      // Get public key from Vault via platform manager
      const platformManager = (this.keyManager as any).platformManager;
      if (platformManager && typeof platformManager.getPublicKey === 'function') {
        const publicKeyDer = await platformManager.getPublicKey(this.keyId);
        // Create multibase-encoded public key (simplified - production should use proper multibase)
        this.publicKeyMultibase = 'z' + publicKeyDer.toString('base64url').substring(0, 44);
        this.publicKeyInitialized = true;
      } else {
        throw new Error('VaultKeyManager not configured - getPublicKey not available');
      }
    } catch (error) {
      throw new Error(`Failed to retrieve public key for signing: ${(error as Error).message}`);
    }
  }

  /**
   * Sign a Verifiable Credential using HashiCorp Vault
   * 
   * Creates an Ed25519Signature2018 proof for the credential using Vault's
   * Transit engine. The credential is canonicalized (proof removed) before signing.
   * 
   * @param vc - The PoU credential to sign
   * @returns The signed credential with proof
   */
  async sign(vc: PoUCredential): Promise<PoUCredential> {
    // Ensure we have the public key for verification method
    await this.ensurePublicKey();

    if (!this.publicKeyMultibase) {
      throw new Error('Public key not available for signing - initialization failed');
    }

    // Canonicalize the VC for signing
    // Remove existing proof (if any) before signing
    const vcCopy: Partial<PoUCredential> = { ...vc };
    delete vcCopy.proof;
    
    // Create message for signing (standard JCS canonicalization)
    // INT-01: Use standard json-canonicalize instead of sorting keys manually
    const message = Buffer.from(canonicalize(vcCopy), 'utf-8');
    
    // Sign using SDK's KeyManager (which uses Vault's Transit engine)
    const signature = await this.keyManager.sign(this.keyId, new Uint8Array(message));
    const signatureBase64 = Buffer.from(signature.signature).toString('base64url');
    
    // Create proof object following Ed25519Signature2018 format
    const proof: CredentialProof = {
      type: 'Ed25519Signature2018',
      created: new Date().toISOString(),
      verificationMethod: `did:key:${this.publicKeyMultibase}#${this.publicKeyMultibase}`,
      proofPurpose: 'assertionMethod',
      jws: signatureBase64
    };
    
    return { ...vc, proof };
  }
}

export class StudioSigner implements ISigner {
  constructor(private client: CheqdStudioClient) {}

  async sign(vc: PoUCredential): Promise<PoUCredential> {
    // Studio issues AND signs. We pass the VC payload we built (or attributes)
    // Ideally Studio issueCredential takes the full subject/attributes
    
    // Extract attributes from our pre-built VC to pass to Studio
    // Studio constructs the VC, so we might be rebuilding it there.
    // Let's assume we pass attributes and let Studio build it, 
    // OR we implement a 'sign' endpoint in Studio if it supports it (usually Issue is Sign).
    
    // For PoU:
    const result = await this.client.issueCredential({
      issuerDid: vc.issuer,
      subjectDid: vc.credentialSubject.id,
      attributes: vc.credentialSubject,
      context: vc['@context'],
      types: vc.type
    });

    return result as PoUCredential;
  }
}

export function computeVcHash(vc: PoUCredential): string {
  return 'urn:hashlink:' + Buffer.from(JSON.stringify(vc)).toString('base64').substring(0, 32);
}


