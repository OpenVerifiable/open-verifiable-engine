/* v8 ignore file */
import { Readable } from 'stream';
import type { TrustRecord } from '@ove/schemas';

export interface IStorageProvider {
  put(key: string, data: Buffer | Readable): Promise<void>;
  get(key: string): Promise<Buffer | Readable>;
}

export interface ITrustStore {
  saveRecord(record: TrustRecord, tenantId?: string, controllerUserId?: string): Promise<void>;
  getRecord(hash: string): Promise<TrustRecord | null>;
  findSimilarByPHash(pHash: string, threshold: number): Promise<TrustRecord[]>;
}

/**
 * OVE Envelope - Full encrypted envelope stored in object storage
 * Contains the complete schema instance encrypted with payload_b64
 */
export interface OVEEnvelope {
  id: string; // urn:ove:object:uuid
  entity_id: string; // DID of content creator/owner
  custodian_id: string; // DID of storage/service provider
  schema_uri: string; // Schema identifier
  schema_version?: string; // Schema version
  created_at: string; // ISO 8601 timestamp
  updated_at: string; // ISO 8601 timestamp
  status: 'active' | 'archived' | 'revoked' | 'deleted_marker';
  content_type?: string; // MIME type
  size?: number; // Size in bytes
  content_hash?: string; // SHA-256 hash
  tags?: string[]; // Searchable tags
  labels?: Record<string, unknown>; // Key-value labels
  projection?: Record<string, unknown>; // Schema-specific queryable fields
  payload_b64: string; // Encrypted, base64-encoded schema instance
  crypto: {
    enc_alg: string; // Encryption algorithm
    kdf: string; // Key derivation function
    dek_id: string; // Data encryption key identifier
    key_binding: string; // Key binding proof
    aad: string; // Additional authenticated data
  };
}

/**
 * OVE Object Index Entry - Metadata stored in Postgres for querying
 * This is the indexable metadata, not the full envelope
 */
export interface OVEObjectIndexEntry {
  id: string; // urn:ove:object:uuid
  entity_id: string; // DID of content creator/owner
  custodian_id: string; // DID of storage/service provider
  schema_uri: string; // Schema identifier
  schema_version?: string; // Schema version
  created_at: Date; // Timestamp
  updated_at: Date; // Timestamp
  status: 'active' | 'archived' | 'revoked' | 'deleted_marker';
  content_type?: string; // MIME type
  size?: number; // Size in bytes
  content_hash?: string; // SHA-256 hash
  storage_uri: string; // s3://, file://, ipfs://, https://
  tags?: string[]; // Searchable tags
  labels?: Record<string, unknown>; // Key-value labels
  projection?: Record<string, unknown>; // Schema-specific queryable fields
}

/**
 * Content Registration Index Entry - Specialized metadata for content registrations
 */
export interface ContentRegistrationIndexEntry {
  id: string; // UUID
  entity_id: string; // DID of content creator
  custodian_id: string; // DID of storage provider (Engine DID until user verified - EPIC 6)
  content_hash: string; // SHA-256 hash
  content_hash_mnemonic?: string; // Human-readable mnemonic phrase (23 words) derived from content_hash
  perceptual_hash_soft?: string; // 8x8 perceptual hash
  perceptual_hash_medium?: string; // 16x16 perceptual hash
  perceptual_hash_precise?: string; // 24x24 perceptual hash
  storage_uri: string; // Object storage URI
  dlr_id: string; // Full DLR ID on Cheqd
  resource_id: string; // Resource ID for querying
  upload_proof_dlr?: string; // Reference to upload proof DLR ID
  is_publicly_accessible: boolean; // Has schema:url
  public_url?: string; // schema:url if publicly accessible
  storage_path?: string; // ov:path for storage retrieval
  registration_status?: 'pending' | 'verified' | 'published';
  account_id?: string; // schema:accountId if public
  registered_at: Date; // Timestamp
  created_at: Date; // Timestamp
  updated_at: Date; // Timestamp
  ove_object_id?: string; // Reference to ove_objects_index(id)
}

/**
 * Query filters for OVE objects index
 */
export interface OVEObjectQueryFilters {
  entity_id?: string;
  custodian_id?: string;
  schema_uri?: string;
  content_hash?: string;
  status?: 'active' | 'archived' | 'revoked' | 'deleted_marker';
  tags?: string[]; // Match any of these tags
  labels?: Record<string, unknown>; // Match label key-value pairs
  projection?: Record<string, unknown>; // Match projection fields
  created_after?: Date;
  created_before?: Date;
}

/**
 * Query filters for content registration index
 */
export interface ContentRegistrationQueryFilters {
  entity_id?: string;
  custodian_id?: string;
  content_hash?: string;
  content_hash_mnemonic?: string; // Query by mnemonic phrase (will be converted to hash internally)
  perceptual_hash_soft?: string;
  perceptual_hash_medium?: string;
  perceptual_hash_precise?: string;
  is_publicly_accessible?: boolean;
  registration_status?: 'pending' | 'verified' | 'published';
  registered_after?: Date;
  registered_before?: Date;
}

/**
 * Object Storage Service Interface
 * Handles storage and retrieval of full OVE envelopes in object storage
 */
export interface IObjectStorageService {
  /**
   * Store an OVE envelope in object storage
   * @param entityId DID of the content creator/owner
   * @param objectId Unique object identifier (urn:ove:object:uuid)
   * @param envelope Full OVE envelope to store
   * @returns Storage URI (s3://bucket/key or file://path)
   */
  storeEnvelope(
    entityId: string,
    objectId: string,
    envelope: OVEEnvelope
  ): Promise<{ storageUri: string }>;
  
  /**
   * Retrieve an OVE envelope from object storage
   * @param storageUri Storage URI (s3://bucket/key or file://path)
   * @returns Full OVE envelope
   */
  getEnvelope(storageUri: string): Promise<OVEEnvelope>;
  
  /**
   * Delete an OVE envelope from object storage
   * @param storageUri Storage URI to delete
   */
  deleteEnvelope(storageUri: string): Promise<void>;
  
  /**
   * Check if an envelope exists in object storage
   * @param storageUri Storage URI to check
   * @returns True if envelope exists
   */
  envelopeExists(storageUri: string): Promise<boolean>;
}

/**
 * Index Service Interface
 * Handles queryable metadata in Postgres index tables
 */
export interface IIndexService {
  /**
   * Insert or update an OVE object index entry
   */
  upsertOVEObject(entry: OVEObjectIndexEntry): Promise<void>;
  
  /**
   * Get an OVE object index entry by ID
   */
  getOVEObject(id: string): Promise<OVEObjectIndexEntry | null>;
  
  /**
   * Query OVE objects with filters
   */
  queryOVEObjects(filters: OVEObjectQueryFilters, limit?: number, offset?: number): Promise<OVEObjectIndexEntry[]>;
  
  /**
   * Delete an OVE object index entry
   */
  deleteOVEObject(id: string): Promise<void>;
  
  /**
   * Insert or update a content registration index entry
   */
  upsertContentRegistration(entry: ContentRegistrationIndexEntry): Promise<void>;
  
  /**
   * Get a content registration by content hash
   */
  getContentRegistrationByHash(contentHash: string): Promise<ContentRegistrationIndexEntry | null>;
  
  /**
   * Get a content registration by DLR ID
   */
  getContentRegistrationByDLRId(dlrId: string): Promise<ContentRegistrationIndexEntry | null>;
  
  /**
   * Get a content registration by mnemonic phrase
   * Converts mnemonic to hash and queries by hash
   */
  getContentRegistrationByMnemonic(mnemonic: string): Promise<ContentRegistrationIndexEntry | null>;
  
  /**
   * Query content registrations with filters
   */
  queryContentRegistrations(
    filters: ContentRegistrationQueryFilters,
    limit?: number,
    offset?: number
  ): Promise<ContentRegistrationIndexEntry[]>;
  
  /**
   * Find similar content by perceptual hash
   * @param perceptualHash Perceptual hash to search for
   * @param hashType Type of perceptual hash (soft, medium, precise)
   * @param threshold Maximum Hamming distance (for future implementation)
   */
  findSimilarByPerceptualHash(
    perceptualHash: string,
    hashType: 'soft' | 'medium' | 'precise',
    threshold?: number
  ): Promise<ContentRegistrationIndexEntry[]>;
  
  /**
   * Delete a content registration index entry
   */
  deleteContentRegistration(id: string): Promise<void>;
}

/**
 * Trust Registry Service Interface
 * Manages Engine DID, registry DIDs, accreditations, and status lists
 */
export interface ITrustRegistryService {
  /**
   * Get Engine DID from configuration
   */
  getEngineDid(): string;
  
  /**
   * Create a new trust registry DID
   * Note: This assumes DID creation is handled externally (e.g., via ove init or cheqd-studio)
   * This method validates and stores the DID reference
   */
  registerRegistryDid(did: string, name: string, purpose: string): Promise<void>;
  
  /**
   * Issue accreditation credential from Engine DID to Registry DID
   */
  accreditRegistry(
    registryDid: string,
    schemas: Array<{ schemaId: string; types: string[] }>,
    purpose: string
  ): Promise<{ accreditationDidUrl: string; credential: unknown }>;
  
  /**
   * Create a status list for a registry DID
   */
  createRegistryStatusList(
    registryDid: string,
    statusListName: string,
    statusPurpose: 'revocation' | 'suspension',
    length?: number
  ): Promise<{ statusListDidUrl: string; resourceId: string }>;
  
  /**
   * Check if a registry DID is accredited by Engine DID
   */
  checkRegistryAccreditation(registryDid: string): Promise<boolean>;
}

/**
 * Upload Proof Index Entry
 */
export interface UploadProofIndexEntry {
  id: string; // UUID
  entity_id: string; // DID of content creator
  content_hash: string; // SHA-256 hash
  perceptual_hash_soft?: string;
  perceptual_hash_medium?: string;
  perceptual_hash_precise?: string;
  dlr_id: string; // Full DLR ID on Cheqd
  resource_id: string; // Resource ID for querying
  uploaded_at: Date;
  created_at: Date;
}

/**
 * Upload Registry Service Interface
 */
export interface IUploadRegistryService {
  /**
   * Create upload proof credential and DLR
   */
  createUploadProof(
    contentHash: string,
    entityId: string,
    metadata?: {
      perceptual_hash_soft?: string;
      perceptual_hash_medium?: string;
      perceptual_hash_precise?: string;
    }
  ): Promise<{ dlrId: string; resourceId: string; credential: unknown }>;
  
  /**
   * Get upload proof by content hash
   */
  getUploadProof(contentHash: string): Promise<UploadProofIndexEntry | null>;
  
  /**
   * Query upload proofs
   */
  queryUploadProofs(filters: {
    entity_id?: string;
    content_hash?: string;
    uploaded_after?: Date;
    uploaded_before?: Date;
  }, limit?: number, offset?: number): Promise<UploadProofIndexEntry[]>;
}

/**
 * Registration Registry Service Interface
 */
export interface IRegistrationRegistryService {
  /**
   * Create content registration: store envelope, create DLR, update index
   */
  createContentRegistration(
    credential: unknown,
    uploadProofDlrId?: string
  ): Promise<{
    storageUri: string;
    dlrId: string;
    resourceId: string;
    indexEntry: ContentRegistrationIndexEntry;
  }>;
  
  /**
   * Get content registration by content hash
   */
  getContentRegistration(contentHash: string): Promise<{
    envelope: OVEEnvelope;
    indexEntry: ContentRegistrationIndexEntry;
  } | null>;
  
  /**
   * Query content registrations
   */
  queryContentRegistrations(
    filters: ContentRegistrationQueryFilters,
    limit?: number,
    offset?: number
  ): Promise<ContentRegistrationIndexEntry[]>;
}

/**
 * Duplicate Match Result
 */
export interface DuplicateMatch {
  did: string;
  resourceId: string;
  assetHash: string;
  perceptualHashes?: {
    soft?: string;
    medium?: string;
    precise?: string;
  };
  evidenceType: 'hash.match' | 'phash.similarity';
  similarity: number; // 0-1
  dlrVerified?: boolean;
  dlrMetadata?: unknown;
  serviceEndpoints?: string[];
  contentUrl?: string;
  registeredAt: Date;
  isPubliclyAccessible: boolean;
  publicUrl?: string;
  storageUri?: string;
}

/**
 * Duplicate Query Options
 */
export interface DuplicateQueryOptions {
  verifyDLR?: boolean;
  resolveDIDs?: boolean;
  threshold?: number; // For perceptual hash queries
}

/**
 * Duplicate Query Service Interface
 */
export interface IDuplicateQueryService {
  /**
   * Find exact matches by content hash
   */
  findExactMatches(
    assetHash: string,
    options?: DuplicateQueryOptions
  ): Promise<DuplicateMatch[]>;
  
  /**
   * Find similar matches by perceptual hash
   */
  findSimilarMatches(
    perceptualHash: string,
    threshold?: number,
    options?: DuplicateQueryOptions
  ): Promise<DuplicateMatch[]>;
}

/**
 * DLR Verification Service Interface
 */
export interface IDLRVerificationService {
  /**
   * Verify a single DLR exists on Cheqd
   */
  verifyDLR(dlrId: string): Promise<{
    exists: boolean;
    metadata?: unknown;
    error?: string;
  }>;
  
  /**
   * Verify multiple DLRs in batch
   */
  verifyDLRBatch(dlrIds: string[]): Promise<Map<string, {
    exists: boolean;
    metadata?: unknown;
    error?: string;
  }>>;
}

/**
 * DID Resolution Service Interface
 */
export interface IDIDResolutionService {
  /**
   * Resolve a DID to get its DID document
   */
  resolveDID(did: string): Promise<{
    didDocument: unknown | null;
    error?: string;
  }>;
  
  /**
   * Extract service endpoints from a DID document
   */
  extractServiceEndpoints(didDocument: unknown | null): unknown[];
  
  /**
   * Construct content retrieval URL from DID and resource ID
   */
  constructContentUrl(did: string, resourceId: string): Promise<string | null>;
}
