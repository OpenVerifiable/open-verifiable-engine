import { Pool } from 'pg';
import type {
  IIndexService,
  OVEObjectIndexEntry,
  ContentRegistrationIndexEntry,
  OVEObjectQueryFilters,
  ContentRegistrationQueryFilters,
} from '../interfaces.js';
import { hashToMnemonic, mnemonicToHash, normalizeMnemonic } from '../utils/hash-mnemonic.js';

/**
 * Index Service
 * Handles queryable metadata in Postgres index tables
 * Provides methods for both general OVE objects and specialized content registrations
 */
export class IndexService implements IIndexService {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  /**
   * Insert or update an OVE object index entry
   */
  async upsertOVEObject(entry: OVEObjectIndexEntry): Promise<void> {
    const query = `
      INSERT INTO ove_objects_index (
        id, entity_id, custodian_id, schema_uri, schema_version,
        created_at, updated_at, status, content_type, size,
        content_hash, storage_uri, tags, labels, projection
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      ON CONFLICT (id) DO UPDATE SET
        entity_id = EXCLUDED.entity_id,
        custodian_id = EXCLUDED.custodian_id,
        schema_uri = EXCLUDED.schema_uri,
        schema_version = EXCLUDED.schema_version,
        updated_at = NOW(),
        status = EXCLUDED.status,
        content_type = EXCLUDED.content_type,
        size = EXCLUDED.size,
        content_hash = EXCLUDED.content_hash,
        storage_uri = EXCLUDED.storage_uri,
        tags = EXCLUDED.tags,
        labels = EXCLUDED.labels,
        projection = EXCLUDED.projection
    `;

    await this.pool.query(query, [
      entry.id,
      entry.entity_id,
      entry.custodian_id,
      entry.schema_uri,
      entry.schema_version || null,
      entry.created_at || new Date(),
      entry.updated_at || new Date(),
      entry.status,
      entry.content_type || null,
      entry.size || null,
      entry.content_hash || null,
      entry.storage_uri,
      entry.tags || null,
      entry.labels ? JSON.stringify(entry.labels) : '{}',
      entry.projection ? JSON.stringify(entry.projection) : '{}',
    ]);
  }

  /**
   * Get an OVE object index entry by ID
   */
  async getOVEObject(id: string): Promise<OVEObjectIndexEntry | null> {
    const query = 'SELECT * FROM ove_objects_index WHERE id = $1';
    const result = await this.pool.query(query, [id]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToOVEObject(result.rows[0]);
  }

  /**
   * Query OVE objects with filters
   */
  async queryOVEObjects(
    filters: OVEObjectQueryFilters,
    limit: number = 100,
    offset: number = 0
  ): Promise<OVEObjectIndexEntry[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters.entity_id) {
      conditions.push(`entity_id = $${paramIndex++}`);
      params.push(filters.entity_id);
    }

    if (filters.custodian_id) {
      conditions.push(`custodian_id = $${paramIndex++}`);
      params.push(filters.custodian_id);
    }

    if (filters.schema_uri) {
      conditions.push(`schema_uri = $${paramIndex++}`);
      params.push(filters.schema_uri);
    }

    if (filters.content_hash) {
      conditions.push(`content_hash = $${paramIndex++}`);
      params.push(filters.content_hash);
    }

    if (filters.status) {
      conditions.push(`status = $${paramIndex++}`);
      params.push(filters.status);
    }

    if (filters.tags && filters.tags.length > 0) {
      conditions.push(`tags && $${paramIndex++}`);
      params.push(filters.tags);
    }

    if (filters.labels && Object.keys(filters.labels).length > 0) {
      // Match labels using JSONB containment
      conditions.push(`labels @> $${paramIndex++}`);
      params.push(JSON.stringify(filters.labels));
    }

    if (filters.projection && Object.keys(filters.projection).length > 0) {
      // Match projection fields using JSONB containment
      conditions.push(`projection @> $${paramIndex++}`);
      params.push(JSON.stringify(filters.projection));
    }

    if (filters.created_after) {
      conditions.push(`created_at >= $${paramIndex++}`);
      params.push(filters.created_after);
    }

    if (filters.created_before) {
      conditions.push(`created_at <= $${paramIndex++}`);
      params.push(filters.created_before);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT * FROM ove_objects_index
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    params.push(limit, offset);
    const result = await this.pool.query(query, params);

    return result.rows.map((row) => this.mapRowToOVEObject(row));
  }

  /**
   * Delete an OVE object index entry
   */
  async deleteOVEObject(id: string): Promise<void> {
    const query = 'DELETE FROM ove_objects_index WHERE id = $1';
    await this.pool.query(query, [id]);
  }

  /**
   * Insert or update a content registration index entry
   * Automatically generates mnemonic from content_hash if not provided
   */
  async upsertContentRegistration(entry: ContentRegistrationIndexEntry): Promise<void> {
    // Generate mnemonic from content_hash if not provided
    const mnemonic = entry.content_hash_mnemonic || hashToMnemonic(entry.content_hash);

    const query = `
      INSERT INTO content_registration_index (
        id, entity_id, custodian_id, content_hash, content_hash_mnemonic,
        perceptual_hash_soft, perceptual_hash_medium, perceptual_hash_precise,
        storage_uri, dlr_id, resource_id, upload_proof_dlr,
        is_publicly_accessible, public_url, storage_path,
        registration_status, account_id,
        registered_at, created_at, updated_at, ove_object_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
      ON CONFLICT (id) DO UPDATE SET
        entity_id = EXCLUDED.entity_id,
        custodian_id = EXCLUDED.custodian_id,
        content_hash = EXCLUDED.content_hash,
        content_hash_mnemonic = EXCLUDED.content_hash_mnemonic,
        perceptual_hash_soft = EXCLUDED.perceptual_hash_soft,
        perceptual_hash_medium = EXCLUDED.perceptual_hash_medium,
        perceptual_hash_precise = EXCLUDED.perceptual_hash_precise,
        storage_uri = EXCLUDED.storage_uri,
        dlr_id = EXCLUDED.dlr_id,
        resource_id = EXCLUDED.resource_id,
        upload_proof_dlr = EXCLUDED.upload_proof_dlr,
        is_publicly_accessible = EXCLUDED.is_publicly_accessible,
        public_url = EXCLUDED.public_url,
        storage_path = EXCLUDED.storage_path,
        registration_status = EXCLUDED.registration_status,
        account_id = EXCLUDED.account_id,
        registered_at = EXCLUDED.registered_at,
        updated_at = NOW(),
        ove_object_id = EXCLUDED.ove_object_id
    `;

    await this.pool.query(query, [
      entry.id,
      entry.entity_id,
      entry.custodian_id,
      entry.content_hash,
      mnemonic,
      entry.perceptual_hash_soft || null,
      entry.perceptual_hash_medium || null,
      entry.perceptual_hash_precise || null,
      entry.storage_uri,
      entry.dlr_id,
      entry.resource_id,
      entry.upload_proof_dlr || null,
      entry.is_publicly_accessible,
      entry.public_url || null,
      entry.storage_path || null,
      entry.registration_status || null,
      entry.account_id || null,
      entry.registered_at,
      entry.created_at || new Date(),
      entry.updated_at || new Date(),
      entry.ove_object_id || null,
    ]);
  }

  /**
   * Get a content registration by content hash
   */
  async getContentRegistrationByHash(contentHash: string): Promise<ContentRegistrationIndexEntry | null> {
    const query = 'SELECT * FROM content_registration_index WHERE content_hash = $1 LIMIT 1';
    const result = await this.pool.query(query, [contentHash]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToContentRegistration(result.rows[0]);
  }

  /**
   * Get a content registration by DLR ID
   */
  async getContentRegistrationByDLRId(dlrId: string): Promise<ContentRegistrationIndexEntry | null> {
    const query = 'SELECT * FROM content_registration_index WHERE dlr_id = $1 LIMIT 1';
    const result = await this.pool.query(query, [dlrId]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRowToContentRegistration(result.rows[0]);
  }

  /**
   * Get a content registration by mnemonic phrase
   * Converts mnemonic to hash and queries by hash
   */
  async getContentRegistrationByMnemonic(mnemonic: string): Promise<ContentRegistrationIndexEntry | null> {
    try {
      const normalizedMnemonic = normalizeMnemonic(mnemonic);
      const contentHash = mnemonicToHash(normalizedMnemonic);
      return await this.getContentRegistrationByHash(contentHash);
    } catch (error) {
      // If mnemonic is invalid, try querying by mnemonic directly (for backwards compatibility)
      const query = 'SELECT * FROM content_registration_index WHERE content_hash_mnemonic = $1 LIMIT 1';
      const result = await this.pool.query(query, [normalizeMnemonic(mnemonic)]);

      if (result.rows.length === 0) {
        return null;
      }

      return this.mapRowToContentRegistration(result.rows[0]);
    }
  }

  /**
   * Query content registrations with filters
   */
  async queryContentRegistrations(
    filters: ContentRegistrationQueryFilters,
    limit: number = 100,
    offset: number = 0
  ): Promise<ContentRegistrationIndexEntry[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters.entity_id) {
      conditions.push(`entity_id = $${paramIndex++}`);
      params.push(filters.entity_id);
    }

    if (filters.custodian_id) {
      conditions.push(`custodian_id = $${paramIndex++}`);
      params.push(filters.custodian_id);
    }

    // Handle mnemonic query - convert to hash
    if (filters.content_hash_mnemonic) {
      try {
        const normalizedMnemonic = normalizeMnemonic(filters.content_hash_mnemonic);
        const contentHash = mnemonicToHash(normalizedMnemonic);
        conditions.push(`content_hash = $${paramIndex++}`);
        params.push(contentHash);
      } catch (error) {
        // If conversion fails, try querying by mnemonic directly
        conditions.push(`content_hash_mnemonic = $${paramIndex++}`);
        params.push(normalizeMnemonic(filters.content_hash_mnemonic));
      }
    } else if (filters.content_hash) {
      conditions.push(`content_hash = $${paramIndex++}`);
      params.push(filters.content_hash);
    }

    if (filters.perceptual_hash_soft) {
      conditions.push(`perceptual_hash_soft = $${paramIndex++}`);
      params.push(filters.perceptual_hash_soft);
    }

    if (filters.perceptual_hash_medium) {
      conditions.push(`perceptual_hash_medium = $${paramIndex++}`);
      params.push(filters.perceptual_hash_medium);
    }

    if (filters.perceptual_hash_precise) {
      conditions.push(`perceptual_hash_precise = $${paramIndex++}`);
      params.push(filters.perceptual_hash_precise);
    }

    if (filters.is_publicly_accessible !== undefined) {
      conditions.push(`is_publicly_accessible = $${paramIndex++}`);
      params.push(filters.is_publicly_accessible);
    }

    if (filters.registration_status) {
      conditions.push(`registration_status = $${paramIndex++}`);
      params.push(filters.registration_status);
    }

    if (filters.registered_after) {
      conditions.push(`registered_at >= $${paramIndex++}`);
      params.push(filters.registered_after);
    }

    if (filters.registered_before) {
      conditions.push(`registered_at <= $${paramIndex++}`);
      params.push(filters.registered_before);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT * FROM content_registration_index
      ${whereClause}
      ORDER BY registered_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    params.push(limit, offset);
    const result = await this.pool.query(query, params);

    return result.rows.map((row) => this.mapRowToContentRegistration(row));
  }

  /**
   * Find similar content by perceptual hash using Hamming distance
   * Uses Postgres hamming_distance() function for efficient similarity queries
   */
  async findSimilarByPerceptualHash(
    perceptualHash: string,
    hashType: 'soft' | 'medium' | 'precise',
    threshold: number = 8
  ): Promise<ContentRegistrationIndexEntry[]> {
    const columnName = `perceptual_hash_${hashType}`;
    
    // Use Hamming distance function to find similar hashes within threshold
    // Calculate similarity score: 1 - (distance / max_distance)
    // max_distance is hash length * 4 bits per hex char
    const hashBitLength = perceptualHash.length * 4;
    
    const query = `
      SELECT 
        *,
        hamming_distance($1, ${columnName}) as distance,
        GREATEST(0, 1.0 - (hamming_distance($1, ${columnName})::float / $3)) as similarity
      FROM content_registration_index
      WHERE ${columnName} IS NOT NULL
        AND hamming_distance($1, ${columnName}) <= $2
      ORDER BY distance ASC, registered_at DESC
    `;
    
    const result = await this.pool.query(query, [perceptualHash, threshold, hashBitLength]);

    return result.rows.map((row) => this.mapRowToContentRegistration(row));
  }

  /**
   * Delete a content registration index entry
   */
  async deleteContentRegistration(id: string): Promise<void> {
    const query = 'DELETE FROM content_registration_index WHERE id = $1';
    await this.pool.query(query, [id]);
  }

  /**
   * Map database row to OVEObjectIndexEntry
   */
  private mapRowToOVEObject(row: Record<string, unknown>): OVEObjectIndexEntry {
    return {
      id: typeof row.id === 'string' ? row.id : String(row.id),
      entity_id: typeof row.entity_id === 'string' ? row.entity_id : String(row.entity_id),
      custodian_id: typeof row.custodian_id === 'string' ? row.custodian_id : String(row.custodian_id),
      schema_uri: typeof row.schema_uri === 'string' ? row.schema_uri : String(row.schema_uri),
      schema_version: typeof row.schema_version === 'string' ? row.schema_version : undefined,
      created_at: row.created_at instanceof Date ? row.created_at : new Date(row.created_at as string | number),
      updated_at: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at as string | number),
      status: (typeof row.status === 'string' && ['active', 'archived', 'revoked', 'deleted_marker'].includes(row.status)) ? row.status as 'active' | 'archived' | 'revoked' | 'deleted_marker' : 'active',
      content_type: typeof row.content_type === 'string' ? row.content_type : undefined,
      size: typeof row.size === 'number' ? row.size : undefined,
      content_hash: typeof row.content_hash === 'string' ? row.content_hash : undefined,
      storage_uri: typeof row.storage_uri === 'string' ? row.storage_uri : String(row.storage_uri),
      tags: Array.isArray(row.tags) ? row.tags as string[] : undefined,
      labels: row.labels ? (typeof row.labels === 'string' ? JSON.parse(row.labels) as Record<string, unknown> : row.labels as Record<string, unknown>) : undefined,
      projection: row.projection ? (typeof row.projection === 'string' ? JSON.parse(row.projection) as Record<string, unknown> : row.projection as Record<string, unknown>) : undefined,
    };
  }

  /**
   * Map database row to ContentRegistrationIndexEntry
   */
  private mapRowToContentRegistration(row: Record<string, unknown>): ContentRegistrationIndexEntry {
    return {
      id: typeof row.id === 'string' ? row.id : String(row.id),
      entity_id: typeof row.entity_id === 'string' ? row.entity_id : String(row.entity_id),
      custodian_id: typeof row.custodian_id === 'string' ? row.custodian_id : String(row.custodian_id),
      content_hash: typeof row.content_hash === 'string' ? row.content_hash : String(row.content_hash),
      content_hash_mnemonic: typeof row.content_hash_mnemonic === 'string' ? row.content_hash_mnemonic : undefined,
      perceptual_hash_soft: typeof row.perceptual_hash_soft === 'string' ? row.perceptual_hash_soft : undefined,
      perceptual_hash_medium: typeof row.perceptual_hash_medium === 'string' ? row.perceptual_hash_medium : undefined,
      perceptual_hash_precise: typeof row.perceptual_hash_precise === 'string' ? row.perceptual_hash_precise : undefined,
      storage_uri: typeof row.storage_uri === 'string' ? row.storage_uri : String(row.storage_uri),
      dlr_id: typeof row.dlr_id === 'string' ? row.dlr_id : String(row.dlr_id),
      resource_id: typeof row.resource_id === 'string' ? row.resource_id : String(row.resource_id),
      upload_proof_dlr: typeof row.upload_proof_dlr === 'string' ? row.upload_proof_dlr : undefined,
      is_publicly_accessible: typeof row.is_publicly_accessible === 'boolean' ? row.is_publicly_accessible : Boolean(row.is_publicly_accessible),
      public_url: typeof row.public_url === 'string' ? row.public_url : undefined,
      storage_path: typeof row.storage_path === 'string' ? row.storage_path : undefined,
      registration_status: (typeof row.registration_status === 'string' && ['pending', 'verified', 'published'].includes(row.registration_status)) ? row.registration_status as 'pending' | 'verified' | 'published' : undefined,
      account_id: typeof row.account_id === 'string' ? row.account_id : undefined,
      registered_at: row.registered_at instanceof Date ? row.registered_at : new Date(row.registered_at as string | number),
      created_at: row.created_at instanceof Date ? row.created_at : new Date(row.created_at as string | number),
      updated_at: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at as string | number),
      ove_object_id: typeof row.ove_object_id === 'string' ? row.ove_object_id : undefined,
    };
  }
}

