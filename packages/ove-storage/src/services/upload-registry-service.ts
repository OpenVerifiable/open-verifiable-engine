import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import type { IUploadRegistryService, UploadProofIndexEntry } from '../interfaces.js';
import { CheqdStudioClient } from '@ove/studio-client';

export interface UploadRegistryConfig {
  uploadRegistryDid: string;
  studioClient: CheqdStudioClient;
  pool: Pool;
  customerId?: string;
}

/**
 * Upload Registry Service
 * Manages proof-of-upload credentials and DLRs
 */
export class UploadRegistryService implements IUploadRegistryService {
  private uploadRegistryDid: string;
  private studioClient: CheqdStudioClient;
  private pool: Pool;
  private customerId?: string;

  constructor(config: UploadRegistryConfig) {
    this.uploadRegistryDid = config.uploadRegistryDid;
    this.studioClient = config.studioClient;
    this.pool = config.pool;
    this.customerId = config.customerId;

    if (!this.uploadRegistryDid) {
      throw new Error('Upload Registry DID is required. Set OVE_UPLOAD_REGISTRY_DID environment variable.');
    }
  }

  /**
   * Create upload proof credential and DLR
   */
  async createUploadProof(
    contentHash: string,
    entityId: string,
    metadata?: {
      perceptual_hash_soft?: string;
      perceptual_hash_medium?: string;
      perceptual_hash_precise?: string;
    }
  ): Promise<{ dlrId: string; resourceId: string; credential: unknown }> {
    const now = new Date();
    const uploadedAt = now.toISOString();

    // Create proof-of-upload credential
    const credential = await this.studioClient.issueCredential({
      issuerDid: this.uploadRegistryDid,
      subjectDid: entityId,
      attributes: {
        content_hash: contentHash,
        uploaded_at: uploadedAt,
        ...(metadata?.perceptual_hash_soft && { perceptual_hash_soft: metadata.perceptual_hash_soft }),
        ...(metadata?.perceptual_hash_medium && { perceptual_hash_medium: metadata.perceptual_hash_medium }),
        ...(metadata?.perceptual_hash_precise && { perceptual_hash_precise: metadata.perceptual_hash_precise }),
      },
      context: [
        'https://www.w3.org/2018/credentials/v1',
        'https://w3id.org/security/suites/ed25519-2020/v1',
      ],
      types: ['VerifiableCredential', 'ProofOfUploadCredential'],
      customerId: this.customerId,
    });

    // Create DLR on Upload Registry DID
    const dlrData = {
      content_hash: contentHash,
      entity_id: entityId,
      uploaded_at: uploadedAt,
      ...(metadata?.perceptual_hash_soft && { perceptual_hash_soft: metadata.perceptual_hash_soft }),
      ...(metadata?.perceptual_hash_medium && { perceptual_hash_medium: metadata.perceptual_hash_medium }),
      ...(metadata?.perceptual_hash_precise && { perceptual_hash_precise: metadata.perceptual_hash_precise }),
    };

    const resourceName = `upload-${contentHash.substring(0, 16)}`;
    const dlr = await this.studioClient.createResource(
      this.uploadRegistryDid,
      {
        name: resourceName,
        type: 'proof-of-upload',
        data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
        encoding: 'base64',
      },
      this.customerId
    );

    const dlrId = `${this.uploadRegistryDid}/resources/${dlr.resourceId}`;

    // Insert index entry
    const indexEntry: UploadProofIndexEntry = {
      id: randomUUID(),
      entity_id: entityId,
      content_hash: contentHash,
      perceptual_hash_soft: metadata?.perceptual_hash_soft,
      perceptual_hash_medium: metadata?.perceptual_hash_medium,
      perceptual_hash_precise: metadata?.perceptual_hash_precise,
      dlr_id: dlrId,
      resource_id: dlr.resourceId,
      uploaded_at: now,
      created_at: now,
    };

    await this.insertIndexEntry(indexEntry);

    return {
      dlrId,
      resourceId: dlr.resourceId,
      credential,
    };
  }

  /**
   * Get upload proof by content hash
   */
  async getUploadProof(contentHash: string): Promise<UploadProofIndexEntry | null> {
    const query = 'SELECT * FROM upload_proofs_index WHERE content_hash = $1 LIMIT 1';
    const result = await this.pool.query(query, [contentHash]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToUploadProof(result.rows[0]);
  }

  /**
   * Query upload proofs
   */
  async queryUploadProofs(
    filters: {
      entity_id?: string;
      content_hash?: string;
      uploaded_after?: Date;
      uploaded_before?: Date;
    },
    limit: number = 100,
    offset: number = 0
  ): Promise<UploadProofIndexEntry[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters.entity_id) {
      conditions.push(`entity_id = $${paramIndex++}`);
      params.push(filters.entity_id);
    }

    if (filters.content_hash) {
      conditions.push(`content_hash = $${paramIndex++}`);
      params.push(filters.content_hash);
    }

    if (filters.uploaded_after) {
      conditions.push(`uploaded_at >= $${paramIndex++}`);
      params.push(filters.uploaded_after);
    }

    if (filters.uploaded_before) {
      conditions.push(`uploaded_at <= $${paramIndex++}`);
      params.push(filters.uploaded_before);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT * FROM upload_proofs_index
      ${whereClause}
      ORDER BY uploaded_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    params.push(limit, offset);
    const result = await this.pool.query(query, params);

    return result.rows.map((row) => this.mapRowToUploadProof(row));
  }

  /**
   * Insert index entry
   */
  private async insertIndexEntry(entry: UploadProofIndexEntry): Promise<void> {
    const query = `
      INSERT INTO upload_proofs_index (
        id, entity_id, content_hash,
        perceptual_hash_soft, perceptual_hash_medium, perceptual_hash_precise,
        dlr_id, resource_id, uploaded_at, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (content_hash) DO UPDATE SET
        entity_id = EXCLUDED.entity_id,
        perceptual_hash_soft = EXCLUDED.perceptual_hash_soft,
        perceptual_hash_medium = EXCLUDED.perceptual_hash_medium,
        perceptual_hash_precise = EXCLUDED.perceptual_hash_precise,
        dlr_id = EXCLUDED.dlr_id,
        resource_id = EXCLUDED.resource_id,
        uploaded_at = EXCLUDED.uploaded_at
    `;

    await this.pool.query(query, [
      entry.id,
      entry.entity_id,
      entry.content_hash,
      entry.perceptual_hash_soft || null,
      entry.perceptual_hash_medium || null,
      entry.perceptual_hash_precise || null,
      entry.dlr_id,
      entry.resource_id,
      entry.uploaded_at,
      entry.created_at,
    ]);
  }

  /**
   * Map database row to UploadProofIndexEntry
   */
  private mapRowToUploadProof(row: Record<string, unknown>): UploadProofIndexEntry {
    return {
      id: typeof row.id === 'string' ? row.id : String(row.id),
      entity_id: typeof row.entity_id === 'string' ? row.entity_id : String(row.entity_id),
      content_hash: typeof row.content_hash === 'string' ? row.content_hash : String(row.content_hash),
      perceptual_hash_soft: typeof row.perceptual_hash_soft === 'string' ? row.perceptual_hash_soft : undefined,
      perceptual_hash_medium: typeof row.perceptual_hash_medium === 'string' ? row.perceptual_hash_medium : undefined,
      perceptual_hash_precise: typeof row.perceptual_hash_precise === 'string' ? row.perceptual_hash_precise : undefined,
      dlr_id: typeof row.dlr_id === 'string' ? row.dlr_id : String(row.dlr_id),
      resource_id: typeof row.resource_id === 'string' ? row.resource_id : String(row.resource_id),
      uploaded_at: row.uploaded_at instanceof Date ? row.uploaded_at : new Date(row.uploaded_at as string | number),
      created_at: row.created_at instanceof Date ? row.created_at : new Date(row.created_at as string | number),
    };
  }
}

