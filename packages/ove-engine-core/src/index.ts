import { IStorageProvider, ITrustStore } from '@ove/storage';
import { C2paReader } from '@ove/c2pa';
import { RiskAnalyzer, TrustPolicyEngine } from '@ove/risk';
import { VcBuilder, LocalSigner, StudioSigner, computeVcHash, ISigner, AnonCredsPoUIssuer } from '@ove/vc';
import { CheqdStudioClient } from '@ove/studio-client';
import { TrustRecord } from '@ove/schemas';
import { Readable } from 'stream';
import { createHash, randomUUID } from 'crypto';
import { ImageProcessor } from './services/image-processor.js';
import { EncryptionService } from './services/encryption.js';
import { Agent } from '@credo-ts/core';
import type { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';

// Export OCA functionality
export * from './oca/overlay-engine.js';
export * from './oca/types.js';

export interface DIDCommConfig {
  manager: DIDCommManager;
  studioNodeDid: string;
  studioNodeUrl: string;
}

export interface EngineConfig {
  encryptionKey?: string;
  cheqdStudioUrl?: string;
  cheqdStudioApiKey?: string;
  credoAgent?: Agent;
  pouCredentialDefinitionId?: string;
  issuerDid?: string; // Issuer DID for VC issuance (must be did:cheqd if using StudioSigner)
  didcommConfig?: DIDCommConfig; // Optional DIDComm config for studio-node communication
}

export class Engine {
  private c2paReader = new C2paReader();
  private riskAnalyzer = new RiskAnalyzer();
  private trustPolicy = new TrustPolicyEngine();
  private vcBuilder = new VcBuilder();
  private signer: ISigner;
  private imageProcessor = new ImageProcessor();
  private encryption: EncryptionService;
  private anonCredsIssuer?: AnonCredsPoUIssuer;
  private studioClient?: CheqdStudioClient;
  public issuerDid?: string; // Public so it can be set after engine initialization

  constructor(
    private storage: IStorageProvider,
    private db: ITrustStore,
    config?: EngineConfig
  ) {
    this.issuerDid = config?.issuerDid;
    console.log(`[Engine] Engine constructor - issuerDid from config: ${this.issuerDid || 'NOT SET'}`);
    console.log(`[Engine] Engine constructor - signer will be: ${config?.cheqdStudioUrl ? 'StudioSigner' : 'LocalSigner'}`);
    this.encryption = new EncryptionService({ keyHex: config?.encryptionKey });
    
    if (config?.cheqdStudioUrl) {
      this.studioClient = new CheqdStudioClient({
        baseUrl: config.cheqdStudioUrl,
        apiKey: config.cheqdStudioApiKey
      });
      this.signer = new StudioSigner(this.studioClient, config.didcommConfig);
    } else {
      this.signer = new LocalSigner();
    }

    if (config?.credoAgent && config?.pouCredentialDefinitionId) {
      this.anonCredsIssuer = new AnonCredsPoUIssuer(config.credoAgent, config.pouCredentialDefinitionId);
    }
  }

  /**
   * Update DIDComm configuration for StudioSigner
   * This allows updating the signer after studio-node DID is discovered
   */
  updateDIDCommConfig(didcommConfig: DIDCommConfig): void {
    if (this.studioClient && this.signer instanceof StudioSigner) {
      // Recreate StudioSigner with new DIDComm config
      this.signer = new StudioSigner(this.studioClient, didcommConfig);
      console.log(`[Engine] ✅ Updated StudioSigner with DIDComm config for ${didcommConfig.studioNodeDid}`);
    } else {
      console.warn(`[Engine] ⚠️ Cannot update DIDComm config: signer is not StudioSigner`);
    }
  }

  async ingest(
    fileStream: Readable, 
    entityId: string, 
    mimeType: string, 
    fileSize: number,
    tenantId?: string,
    controllerUserId?: string,
    customerId?: string,
    customerName?: string,
    customerEmail?: string
  ) {
    // 1. Compute SHA-256 hash with streaming (hybrid approach)
    const hashStream = createHash('sha256');
    const chunks: Buffer[] = [];
    const MAX_BUFFER_SIZE = 50 * 1024 * 1024; // 50MB cap for pHash/EXIF
    let totalSize = 0;

    for await (const chunk of fileStream) {
      hashStream.update(chunk);
      
      // Buffer for analysis (capped at 50MB)
      if (totalSize < MAX_BUFFER_SIZE) {
        chunks.push(chunk);
        totalSize += chunk.length;
      }
    }
    
    const hash = hashStream.digest('hex');
    const buffer = chunks.length > 0 ? Buffer.concat(chunks) : null;

    // 2. Image Processing (pHash, EXIF) - only if buffered and is image
    const isImage = mimeType.startsWith('image/');
    const imageAnalysis = (buffer && isImage)
      ? await this.imageProcessor.analyze(buffer, mimeType)
      : {};

    // 3. C2PA Detection - only if buffered
    const c2paInfo = buffer
      ? await this.c2paReader.read(buffer, mimeType)
      : { hasManifest: false };

    // 4. Risk Analysis (include image analysis signals)
    const metadata = { 
      mimeType, 
      size: fileSize,
      exif: imageAnalysis.exif,
      pHash: imageAnalysis.pHash,  // 16x16 medium hash (primary)
      pHashSoft: imageAnalysis.pHashSoft,
      pHashPrecise: imageAnalysis.pHashPrecise
    };
    const riskAnalysis = await this.riskAnalyzer.analyze(metadata, c2paInfo, {
      assetHash: hash,  // Pass hash for duplicate detection
      trustStore: {
        getRecord: (h: string) => this.db.getRecord(h),
        findSimilarByPHash: (pHash: string, threshold: number) => this.db.findSimilarByPHash(pHash, threshold)
      }
    });
    const flags = riskAnalysis.flags;

    // 4d. Store public flags in metadata for verify endpoint
    const publicFlags = flags.filter(f => f.scope === 'public');
    // Extract flag IDs for the VC (public flags only, as per Evidence risk report requirements)
    const publicFlagIds = publicFlags.map(f => f.flagId);

    // 5. Calculate Trust Points
    const trustPoints = this.trustPolicy.calculateUploadTrustPoints({
      hasC2PA: c2paInfo.hasManifest,
      hasPerceptualHash: !!imageAnalysis.pHash
    });

    // 6. Issue PoU VC (Evidence risk report)
    // Include public risk flags (including AI generation flags) in the signed VC
    // Use issuerDid from config (must be did:cheqd for StudioSigner), not entityId
    const issuerDid = this.issuerDid || entityId; // Fallback to entityId if issuerDid not configured
    
    console.log(`[Engine] Creating PoU VC with issuer DID: ${issuerDid}`);
    console.log(`[Engine] Engine issuerDid configured: ${this.issuerDid || 'NOT SET'}`);
    console.log(`[Engine] Entity ID (fallback): ${entityId}`);
    console.log(`[Engine] Using signer type: ${this.signer.constructor.name}`);
    
    // Use entityId as subjectDid (the user who uploaded the file)
    // If entityId is not a DID, it will be converted to did:key in createPoU
    const vc = this.vcBuilder.createPoU(
      hash, 
      mimeType, 
      fileSize, 
      issuerDid,
      trustPoints,
      undefined, // evidenceRef
      publicFlagIds.length > 0 ? publicFlagIds : undefined, // publicRiskFlags
      entityId // Pass entityId as subjectDid
    );
    
    console.log(`[Engine] VC created with issuer: ${vc.issuer}`);

    const signedVc = await this.signer.sign(vc, customerId, customerName, customerEmail);
    
    if (!signedVc) {
      throw new Error('Signer returned undefined VC. The credential signing process failed.');
    }
    
    console.log(`[Engine] Signed VC received, type: ${typeof signedVc}, has id: ${!!signedVc.id}, has issuer: ${!!signedVc.issuer}`);
    
    const vcHash = computeVcHash(signedVc);

    // 6b. Issue AnonCreds Offer (if configured)
    let anonCredsOffer;
    if (this.anonCredsIssuer) {
      try {
        console.log('🔄 Creating AnonCreds offer for PoU credential...');
        const rawOffer = await this.anonCredsIssuer.createOffer(vc);
        if (rawOffer) {
          // Convert to plain JSON object for proper serialization
          try {
            anonCredsOffer = JSON.parse(JSON.stringify(rawOffer));
            console.log('✅ AnonCreds offer created and converted to JSON');
          } catch (e) {
            console.warn('⚠️ Failed to convert offer to JSON, using raw offer:', e);
            anonCredsOffer = rawOffer;
          }
        } else {
          console.warn('⚠️ AnonCreds offer creation returned undefined');
        }
      } catch (e) {
        console.warn('❌ Failed to create AnonCreds offer:', e);
      }
    } else {
      console.log('ℹ️ AnonCreds issuer not configured (POU_CRED_DEF_ID not set?)');
    }

    // 7. Encrypt Sensitive Data (EXIF, pHash)
    const sensitiveData = JSON.stringify({
      exif: imageAnalysis.exif,
      pHash: imageAnalysis.pHash,  // 16x16 medium hash (primary)
      pHashSoft: imageAnalysis.pHashSoft,
      pHashPrecise: imageAnalysis.pHashPrecise
    });
    const encrypted = await this.encryption.encrypt(sensitiveData);

    // 8. Store Asset (use buffer if available)
    if (buffer) {
      await this.storage.put(`assets/${hash}`, buffer);
    }
    // Note: For files >50MB, we computed hash but didn't store asset
    // This is acceptable for Epic 1; full PassThrough streaming in Epic 5

    // 9. Save TrustRecord
    const record: TrustRecord = {
      id: randomUUID(),
      assetHash: hash,
      entityId,
      metadata: { 
        mimeType, 
        size: fileSize, 
        width: imageAnalysis.width,
        height: imageAnalysis.height,
        format: imageAnalysis.format,
        pHash: imageAnalysis.pHash,  // 16x16 medium hash (primary)
        pHashSoft: imageAnalysis.pHashSoft,
        pHashPrecise: imageAnalysis.pHashPrecise,
        publicFlags
      },
      c2paSummary: c2paInfo,
      pouVcId: vcHash,
      encryptedData: JSON.stringify(encrypted)
    };
    
    await this.db.saveRecord(record, tenantId, controllerUserId);

    return { record, signedVc, flags, trustPoints, anonCredsOffer };
  }

  /**
   * Analyze a file without storing it
   * Returns risk flags, C2PA info, and metadata analysis
   */
  async analyze(
    fileStream: Readable,
    mimeType: string,
    fileSize: number
  ) {
    // 1. Compute SHA-256 hash with streaming
    const hashStream = createHash('sha256');
    const chunks: Buffer[] = [];
    const MAX_BUFFER_SIZE = 50 * 1024 * 1024; // 50MB cap for pHash/EXIF
    let totalSize = 0;

    for await (const chunk of fileStream) {
      hashStream.update(chunk);
      
      // Buffer for analysis (capped at 50MB)
      if (totalSize < MAX_BUFFER_SIZE) {
        chunks.push(chunk);
        totalSize += chunk.length;
      }
    }
    
    const hash = hashStream.digest('hex');
    const buffer = chunks.length > 0 ? Buffer.concat(chunks) : null;

    // 2. Image Processing (pHash, EXIF) - only if buffered and is image
    const isImage = mimeType.startsWith('image/');
    const imageAnalysis = (buffer && isImage)
      ? await this.imageProcessor.analyze(buffer, mimeType)
      : {};

    // 3. C2PA Detection - only if buffered
    const c2paInfo = buffer
      ? await this.c2paReader.read(buffer, mimeType)
      : { hasManifest: false };

    // 4. Risk Analysis (include image analysis signals)
    const metadata = { 
      mimeType, 
      size: fileSize,
      exif: imageAnalysis.exif,
      pHash: imageAnalysis.pHash,  // 16x16 medium hash (primary)
      pHashSoft: imageAnalysis.pHashSoft,
      pHashPrecise: imageAnalysis.pHashPrecise
    };
    const riskAnalysis = await this.riskAnalyzer.analyze(metadata, c2paInfo, {
      assetHash: hash,
      trustStore: {
        getRecord: (h: string) => this.db.getRecord(h),
        findSimilarByPHash: (pHash: string, threshold: number) => this.db.findSimilarByPHash(pHash, threshold)
      }
    });
    const flags = riskAnalysis.flags;

    // 5. Calculate Trust Points
    const trustPoints = this.trustPolicy.calculateUploadTrustPoints({
      hasC2PA: c2paInfo.hasManifest,
      hasPerceptualHash: !!imageAnalysis.pHash
    });

    return {
      assetHash: hash,
      c2paInfo,
      imageAnalysis,
      flags,
      trustPoints,
      metadata: {
        mimeType,
        size: fileSize,
        width: imageAnalysis.width,
        height: imageAnalysis.height,
        format: imageAnalysis.format,
        pHash: imageAnalysis.pHash,  // 16x16 medium hash (primary)
        pHashSoft: imageAnalysis.pHashSoft,
        pHashPrecise: imageAnalysis.pHashPrecise
      }
    };
  }

  async verify(hash: string) {
    const record = await this.db.getRecord(hash);
    // In a real verify flow, we might decrypt if the caller has permission
    // For now, just returning the public record
    return record;
  }

  async getAsset(hash: string): Promise<Buffer | null> {
    try {
      const data = await this.storage.get(`assets/${hash}`);
      
      if (!data) {
        return null;
      }
      
      // Storage provider may return Buffer or Readable stream
      if (Buffer.isBuffer(data)) {
        return data;
      }
      
      // Handle string data (shouldn't happen, but be defensive)
      if (typeof data === 'string') {
        // Check if it's base64 encoded
        try {
          return Buffer.from(data, 'base64');
        } catch {
          // If not base64, treat as raw string
          return Buffer.from(data, 'utf8');
        }
      }
      
      // Convert stream to buffer
      if (data && 'pipe' in data && typeof (data as Readable).pipe === 'function') {
        const chunks: Buffer[] = [];
        for await (const chunk of data as Readable) {
          chunks.push(chunk);
        }
        const buffer = Buffer.concat(chunks);
        if (buffer.length === 0) {
          console.warn(`⚠️ Asset ${hash} retrieved but buffer is empty`);
          return null;
        }
        return buffer;
      }
      
      console.warn(`⚠️ Asset ${hash} returned unexpected type: ${typeof data}`);
      return null;
    } catch (error) {
      console.error(`❌ Error retrieving asset ${hash}:`, error);
      return null;
    }
  }
}
