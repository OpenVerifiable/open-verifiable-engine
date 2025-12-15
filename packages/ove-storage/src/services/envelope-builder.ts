import { randomUUID } from 'node:crypto';
import type { OVEEnvelope, ContentRegistrationIndexEntry } from '../interfaces.js';

export interface EnvelopeBuilderConfig {
  engineDid: string; // Engine DID acts as custodian until user verification (EPIC 6)
  schemaUri?: string;
  schemaVersion?: string;
}

/**
 * Envelope Builder Service
 * Creates OVE envelopes from credentials
 */
export class EnvelopeBuilder {
  private engineDid: string;
  private defaultSchemaUri: string;
  private defaultSchemaVersion: string;

  constructor(config: EnvelopeBuilderConfig) {
    this.engineDid = config.engineDid;
    this.defaultSchemaUri = config.schemaUri || 'https://schemas.ove.dev/content-registration/v1';
    this.defaultSchemaVersion = config.schemaVersion || '1.0.0';

    if (!this.engineDid) {
      throw new Error('Engine DID is required. Set OVE_ENGINE_DID environment variable.');
    }
  }

  /**
   * Build OVE envelope from credential
   * @param credential Verifiable Credential (any format)
   * @param entityId DID of content creator/owner
   * @param custodianId Optional custodian DID (defaults to Engine DID)
   */
  buildEnvelope(
    credential: unknown,
    entityId: string,
    custodianId?: string
  ): OVEEnvelope {
    const credentialObj = typeof credential === 'string' ? JSON.parse(credential) : credential;
    
    // Extract content hash from credential
    const contentHash = this.extractContentHash(credentialObj);
    if (!contentHash) {
      throw new Error('Credential missing content hash (schema:identifier.value)');
    }

    const now = new Date().toISOString();
    const objectId = `urn:ove:object:${randomUUID()}`;

    // Use provided custodianId or default to Engine DID
    // Note: In EPIC 6, verified users can become custodians
    const finalCustodianId = custodianId || this.engineDid;

    const envelope: OVEEnvelope = {
      id: objectId,
      entity_id: entityId,
      custodian_id: finalCustodianId,
      schema_uri: this.defaultSchemaUri,
      schema_version: this.defaultSchemaVersion,
      created_at: now,
      updated_at: now,
      status: 'active',
      content_hash: contentHash,
      payload_b64: Buffer.from(JSON.stringify(credentialObj)).toString('base64'),
      crypto: {
        enc_alg: 'none', // Phase 2: unencrypted
        kdf: 'none',
        dek_id: 'none',
        key_binding: 'none',
        aad: 'none',
      },
    };

    // Extract optional metadata
    const metadata = this.extractMetadata(credentialObj);
    if (metadata.content_type) {
      envelope.content_type = metadata.content_type;
    }
    if (metadata.size) {
      envelope.size = metadata.size;
    }
    if (metadata.tags && metadata.tags.length > 0) {
      envelope.tags = metadata.tags;
    }
    if (metadata.labels && Object.keys(metadata.labels).length > 0) {
      envelope.labels = metadata.labels;
    }
    if (metadata.projection && Object.keys(metadata.projection).length > 0) {
      envelope.projection = metadata.projection;
    }

    return envelope;
  }

  /**
   * Extract metadata from credential for both envelope and index entry
   */
  extractMetadata(credential: Record<string, unknown> & { credentialSubject?: Record<string, unknown> }): {
    content_hash?: string;
    content_type?: string;
    size?: number;
    tags?: string[];
    labels?: Record<string, unknown>;
    projection?: Record<string, unknown>;
    // ContentRegistrationIndexEntry specific fields
    perceptual_hash_soft?: string;
    perceptual_hash_medium?: string;
    perceptual_hash_precise?: string;
    is_publicly_accessible?: boolean;
    public_url?: string;
    storage_path?: string;
    registration_status?: 'pending' | 'verified' | 'published';
    account_id?: string;
    registered_at?: Date;
  } {
    const subject = credential.credentialSubject || {};
    const now = new Date();

    return {
      // Content hash (used by both envelope and index)
      content_hash: this.extractContentHash(credential) || undefined,
      // OVEEnvelope fields
      content_type: subject['schema:encodingFormat'] || subject.mediaType || undefined,
      size: subject['schema:contentSize'] || subject.size || undefined,
      tags: subject['ov:tags'] || subject.tags || undefined,
      labels: subject['ov:labels'] || subject.labels || undefined,
      projection: subject['ov:projection'] || subject.projection || undefined,
      // ContentRegistrationIndexEntry specific fields
      perceptual_hash_soft: subject['ov:softPerceptualHash'] || undefined,
      perceptual_hash_medium: subject['ov:mediumPerceptualHash'] || undefined,
      perceptual_hash_precise: subject['ov:precisePerceptualHash'] || undefined,
      is_publicly_accessible: !!subject['schema:url'],
      public_url: subject['schema:url'] || undefined,
      storage_path: subject['ov:path'] || undefined,
      registration_status: subject['ov:status'] || undefined,
      account_id: subject['schema:accountId'] || undefined,
      registered_at: subject['schema:dateCreated'] 
        ? new Date(subject['schema:dateCreated']) 
        : now,
    };
  }

  /**
   * Extract content hash from credential
   */
  private extractContentHash(credential: Record<string, unknown> & { credentialSubject?: Record<string, unknown> }): string | null {
    const subject = credential.credentialSubject || {};
    
    // Try schema:identifier.value first (schema:identifier is an object with schema:value)
    if (subject['schema:identifier']) {
      if (subject['schema:identifier']['schema:value']) {
        return subject['schema:identifier']['schema:value'];
      }
      if (subject['schema:identifier'].value) {
        return subject['schema:identifier'].value;
      }
    }
    
    // Try direct contentHash
    if (subject.contentHash) {
      return subject.contentHash;
    }
    
    // Try content_hash
    if (subject.content_hash) {
      return subject.content_hash;
    }

    return null;
  }

  /**
   * Encrypt payload (placeholder for future implementation)
   * Phase 2: Store unencrypted
   */
  encryptPayload(credential: unknown): { encrypted: string; crypto: OVEEnvelope['crypto'] } {
    // Phase 2: No encryption, just return as-is
    const credentialJson = typeof credential === 'string' ? credential : JSON.stringify(credential);
    return {
      encrypted: Buffer.from(credentialJson).toString('base64'),
      crypto: {
        enc_alg: 'none',
        kdf: 'none',
        dek_id: 'none',
        key_binding: 'none',
        aad: 'none',
      },
    };
  }
}

