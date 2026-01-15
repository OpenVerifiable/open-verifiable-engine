import { canonicalize } from 'json-canonicalize';
import { PoUCredential } from '@ove/schemas';
import { randomUUID, createPublicKey } from 'crypto';
import { CheqdStudioClient } from '@ove/studio-client';
import { KeyManager, KeyAlgorithm, KeyUsage } from '@openverifiable/open-verifiable-id-sdk';
import type { RuntimePlatform } from '@openverifiable/open-verifiable-id-sdk';
import { generateDidKeyFromUserId, generateAnonymousDidKey } from './utils/did-key-generator.js';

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
    publicRiskFlags?: string[],
    subjectDid?: string // Optional subject DID (entityId) - if not provided, will use issuerDid
  ): PoUCredential {
    console.log(`[VcBuilder] createPoU called with issuerDid: ${issuerDid}`);
    console.log(`[VcBuilder] issuerDid type: ${typeof issuerDid}`);
    console.log(`[VcBuilder] issuerDid length: ${issuerDid?.length || 0}`);
    console.log(`[VcBuilder] subjectDid provided: ${subjectDid || 'NOT PROVIDED'}`);
    
    // Use subjectDid if provided and is a DID, otherwise generate one
    // Studio requires subjectDid to be a supported DID format: did:(cheqd|key|web|ethr)
    // Studio does NOT support did:peer (DIDComm DIDs), so we convert them to did:key
    let finalSubjectDid: string;
    if (subjectDid && subjectDid.startsWith('did:')) {
      // Check if it's a did:peer (not supported by Studio)
      if (subjectDid.startsWith('did:peer:')) {
        // Convert did:peer to did:key by extracting a deterministic identifier
        // Use the peer DID as a seed to generate a consistent did:key
        finalSubjectDid = generateDidKeyFromUserId(subjectDid);
        console.log(`[VcBuilder] ⚠️  Converted did:peer to did:key for Studio compatibility`);
        console.log(`[VcBuilder] Original did:peer: ${subjectDid.substring(0, 50)}...`);
        console.log(`[VcBuilder] Converted did:key: ${finalSubjectDid}`);
      } else {
        // Use the provided DID as-is (did:cheqd, did:key, did:web, did:ethr are all supported)
        finalSubjectDid = subjectDid;
        console.log(`[VcBuilder] Using provided DID as subjectDid: ${finalSubjectDid}`);
      }
    } else if (subjectDid) {
      // If subjectDid is provided but not a DID, generate a did:key from it
      finalSubjectDid = generateDidKeyFromUserId(subjectDid);
      console.log(`[VcBuilder] Generated did:key for subject: ${finalSubjectDid}`);
    } else {
      // Fallback to anonymous did:key if no subjectDid provided
      finalSubjectDid = generateAnonymousDidKey();
      console.log(`[VcBuilder] Using anonymous did:key as subjectDid: ${finalSubjectDid}`);
    }
    
    console.log(`[VcBuilder] Final subjectDid: ${finalSubjectDid}`);
    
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
        id: finalSubjectDid,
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
    
    console.log(`[VcBuilder] VC created with issuer: ${credential.issuer}`);
    console.log(`[VcBuilder] VC issuer type: ${typeof credential.issuer}`);
    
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
  sign(vc: PoUCredential, customerId?: string, customerName?: string, customerEmail?: string): Promise<PoUCredential>;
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
    // Note: KeyManager will auto-detect platform, but we specify 'node' explicitly
    this.keyManager = new KeyManager({
      platform: 'node' as RuntimePlatform,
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
  async sign(vc: PoUCredential, customerId?: string, customerName?: string, customerEmail?: string): Promise<PoUCredential> {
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
      const platformManager = (this.keyManager as unknown as Record<string, unknown> & { platformManager?: { getPublicKey: (keyId: string) => Promise<Buffer> } }).platformManager;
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
  async sign(vc: PoUCredential, customerId?: string, customerName?: string, customerEmail?: string): Promise<PoUCredential> {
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

export interface DIDCommConfig {
  manager: unknown; // DIDCommManager from @openverifiable/open-verifiable-id-sdk
  studioNodeDid: string;
  studioNodeUrl: string;
}

export class StudioSigner implements ISigner {
  private didcommConfig?: DIDCommConfig;

  constructor(
    private client: CheqdStudioClient,
    didcommConfig?: DIDCommConfig
  ) {
    this.didcommConfig = didcommConfig;
  }

  async sign(vc: PoUCredential, customerId?: string, customerName?: string, customerEmail?: string): Promise<PoUCredential> {
    console.log(`[StudioSigner] Starting VC signing process`);
    console.log(`[StudioSigner] VC issuer from credential: ${vc.issuer}`);
    console.log(`[StudioSigner] VC issuer type: ${typeof vc.issuer}`);
    console.log(`[StudioSigner] VC issuer length: ${vc.issuer?.length || 0}`);
    
    // Studio issues AND signs. We pass the VC payload we built (or attributes)
    // Ideally Studio issueCredential takes the full subject/attributes
    
    // Validate that issuer DID is a cheqd DID (Studio only supports did:cheqd)
    const issuerDid = vc.issuer;
    console.log(`[StudioSigner] Validating issuer DID: ${issuerDid}`);
    
    if (!issuerDid) {
      console.error(`[StudioSigner] ERROR: Issuer DID is empty or undefined`);
      throw new Error(
        `Studio API requires a valid issuer DID. ` +
        `Received: ${issuerDid}. ` +
        `Please configure a cheqd DID via TEST_ISSUER_DID, OVE_SERVICE_DID, or CHEQD_DID environment variables.`
      );
    }
    
    if (typeof issuerDid !== 'string') {
      console.error(`[StudioSigner] ERROR: Issuer DID is not a string. Type: ${typeof issuerDid}, Value: ${JSON.stringify(issuerDid)}`);
      throw new Error(
        `Studio API requires issuer DID to be a string. ` +
        `Received type: ${typeof issuerDid}, value: ${JSON.stringify(issuerDid)}`
      );
    }
    
    if (!issuerDid.startsWith('did:cheqd:')) {
      console.error(`[StudioSigner] ERROR: Issuer DID is not a cheqd DID: ${issuerDid}`);
      throw new Error(
        `Studio API only supports did:cheqd DIDs for issuance. ` +
        `Received issuer DID: ${issuerDid}. ` +
        `Please configure a cheqd DID via TEST_ISSUER_DID, OVE_SERVICE_DID, or CHEQD_DID environment variables.`
      );
    }
    
    console.log(`[StudioSigner] ✅ Issuer DID validated: ${issuerDid}`);
    console.log(`[StudioSigner] Subject DID: ${vc.credentialSubject.id}`);
    
    // Use DIDComm if configured, otherwise fall back to HTTP
    if (this.didcommConfig) {
      console.log(`[StudioSigner] Using DIDComm to communicate with studio-node`);
      return await this.signViaDIDComm(vc, issuerDid, customerId, customerName, customerEmail);
    } else {
      console.log(`[StudioSigner] Using HTTP to communicate with Studio API`);
      return await this.signViaHTTP(vc, issuerDid, customerId);
    }
  }

  private async signViaDIDComm(vc: PoUCredential, issuerDid: string, customerId?: string, customerName?: string, customerEmail?: string): Promise<PoUCredential> {
    if (!this.didcommConfig) {
      throw new Error('DIDComm config not available');
    }

    const { manager, studioNodeDid, studioNodeUrl } = this.didcommConfig;

    // Create DIDComm message
    console.log(`[StudioSigner] Creating DIDComm message with customerId: ${customerId || 'NOT PROVIDED'}`);
    const message = {
      type: 'https://openverifiable.org/credential/issue/1.0/request',
      id: `cred-issue-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      body: {
        issuerDid,
        subjectDid: vc.credentialSubject.id,
        attributes: vc.credentialSubject,
        context: vc['@context'],
        types: vc.type,
        customerId, // Include customer ID for Studio API authentication
        customerName, // Include customer name for token top-up if needed
        customerEmail, // Include customer email for token top-up if needed
      },
      created_time: new Date().toISOString(),
    };
    console.log(`[StudioSigner] DIDComm message body keys: ${Object.keys(message.body).join(', ')}`);

    // Pack message
    const packedMessage = await (manager as { packMessage: (message: unknown, did: string) => Promise<string> }).packMessage(message, studioNodeDid);

    console.log(`[StudioSigner] Packed message type: ${typeof packedMessage}`);
    console.log(`[StudioSigner] Packed message length: ${packedMessage?.length}`);
    console.log(`[StudioSigner] Packed message preview: ${packedMessage?.substring(0, 100)}`);

    // Send to studio-node DIDComm endpoint
    // The packed message is a JSON-stringified JWE object
    // Send it directly as the body (not wrapped in another JSON object)
    const response = await fetch(`${studioNodeUrl}/didcomm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/didcomm-encrypted+json',
      },
      body: packedMessage, // Send the JWE JSON string directly
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Studio-node DIDComm error (${response.status}): ${errorText}`);
    }

    // Unpack response
    const responseBody = await response.json() as Record<string, unknown>;
    const responseMessage = typeof responseBody === 'string' 
      ? JSON.parse(responseBody).message || responseBody
      : responseBody.message || responseBody;

    const unpacked = await (manager as { unpackMessage: (message: unknown) => Promise<{ message: { type: string; body?: { credential?: unknown } } }> }).unpackMessage(responseMessage);

    if (unpacked.message.type !== 'https://openverifiable.org/credential/issue/1.0/response') {
      throw new Error(`Unexpected response type: ${unpacked.message.type}`);
    }

    const credential = (unpacked.message.body as { credential?: unknown })?.credential as PoUCredential;
    
    if (!credential) {
      console.error(`[StudioSigner] ❌ Credential is undefined in DIDComm response`);
      console.error(`[StudioSigner] Response body keys:`, Object.keys(unpacked.message.body || {}));
      console.error(`[StudioSigner] Full response body:`, JSON.stringify(unpacked.message.body, null, 2));
      throw new Error('Credential is undefined in DIDComm response from studio-node');
    }
    
    console.log(`[StudioSigner] ✅ Credential issued via DIDComm`);
    return credential;
  }

  private async signViaHTTP(vc: PoUCredential, issuerDid: string, customerId?: string): Promise<PoUCredential> {
    console.log(`[StudioSigner] Calling Studio API issueCredential...`);
    
    try {
    const result = await this.client.issueCredential({
        issuerDid: issuerDid,
      subjectDid: vc.credentialSubject.id,
      attributes: vc.credentialSubject,
      context: vc['@context'],
      types: vc.type,
      customerId // Pass customer ID for Studio API authentication
    });

      console.log(`[StudioSigner] ✅ Studio API call successful`);
    return result as PoUCredential;
    } catch (error) {
      console.error(`[StudioSigner] ❌ Studio API call failed:`, error);
      throw error;
    }
  }
}

export function computeVcHash(vc: PoUCredential): string {
  if (!vc) {
    throw new Error('Cannot compute VC hash: VC is null or undefined');
  }
  
  const vcString = JSON.stringify(vc);
  if (!vcString || vcString === 'null' || vcString === 'undefined') {
    throw new Error(`Cannot compute VC hash: JSON.stringify returned invalid value: ${vcString}. VC: ${JSON.stringify(vc)}`);
  }
  
  return 'urn:hashlink:' + Buffer.from(vcString).toString('base64').substring(0, 32);
}


