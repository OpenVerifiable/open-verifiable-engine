import { S3Adapter, type S3StorageConfig } from '../adapters/s3.js';
import type { IObjectStorageService, OVEEnvelope } from '../interfaces.js';
import { Readable } from 'stream';

/**
 * Object Storage Service
 * Handles storage and retrieval of full OVE envelopes in object storage (S3-compatible)
 * 
 * Bucket structure:
 *   ove-envelopes/
 *     ├── entities/
 *     │   └── {entity_id}/
 *     │       └── {object_id}.json
 *     └── media/
 *         └── {entity_id}/
 *             └── {content_hash}.{ext}
 */
export class ObjectStorageService implements IObjectStorageService {
  private adapter: S3Adapter;
  private bucket: string;

  constructor(adapter: S3Adapter, bucket: string = 'ove-envelopes') {
    this.adapter = adapter;
    this.bucket = bucket;
  }

  /**
   * Initialize the service (ensure bucket exists)
   */
  async init(): Promise<void> {
    await this.adapter.init();
  }

  /**
   * Generate storage key for an envelope
   * Format: entities/{entity_id}/{object_id}.json
   */
  private getStorageKey(entityId: string, objectId: string): string {
    // Sanitize entity_id and object_id for safe path usage
    const sanitizedEntityId = entityId.replace(/[^a-zA-Z0-9\-_.]/g, '_');
    const sanitizedObjectId = objectId.replace(/[^a-zA-Z0-9\-_.]/g, '_');
    return `entities/${sanitizedEntityId}/${sanitizedObjectId}.json`;
  }

  /**
   * Parse storage URI to extract key
   * Supports s3://bucket/key and file://path formats
   */
  private parseStorageUri(storageUri: string): string {
    if (storageUri.startsWith('s3://')) {
      // Extract key from s3://bucket/key
      const parts = storageUri.replace('s3://', '').split('/');
      if (parts.length < 2) {
        throw new Error(`Invalid S3 URI format: ${storageUri}`);
      }
      // Remove bucket name (first part) and join the rest
      return parts.slice(1).join('/');
    } else if (storageUri.startsWith('file://')) {
      // For file:// URIs, return the path
      return storageUri.replace('file://', '');
    } else {
      // Assume it's already a key
      return storageUri;
    }
  }

  /**
   * Generate storage URI from key
   */
  private getStorageUri(key: string): string {
    // For now, assume S3 storage. Could be configurable later.
    return `s3://${this.bucket}/${key}`;
  }

  /**
   * Store an OVE envelope in object storage
   */
  async storeEnvelope(
    entityId: string,
    objectId: string,
    envelope: OVEEnvelope
  ): Promise<{ storageUri: string }> {
    // Validate required fields
    if (!entityId || !objectId) {
      throw new Error('entityId and objectId are required');
    }
    if (!envelope.id || !envelope.entity_id || !envelope.custodian_id || !envelope.schema_uri) {
      throw new Error('Envelope missing required fields: id, entity_id, custodian_id, schema_uri');
    }
    if (!envelope.payload_b64 || !envelope.crypto) {
      throw new Error('Envelope missing required fields: payload_b64, crypto');
    }

    // Ensure entity_id matches
    if (envelope.entity_id !== entityId) {
      throw new Error(`Envelope entity_id (${envelope.entity_id}) does not match provided entityId (${entityId})`);
    }

    // Ensure object id matches
    if (envelope.id !== objectId) {
      throw new Error(`Envelope id (${envelope.id}) does not match provided objectId (${objectId})`);
    }

    // Generate storage key
    const key = this.getStorageKey(entityId, objectId);

    // Serialize envelope to JSON
    const envelopeJson = JSON.stringify(envelope, null, 2);
    const buffer = Buffer.from(envelopeJson, 'utf-8');

    // Store in object storage
    await this.adapter.put(key, buffer);

    // Return storage URI
    const storageUri = this.getStorageUri(key);
    return { storageUri };
  }

  /**
   * Retrieve an OVE envelope from object storage
   */
  async getEnvelope(storageUri: string): Promise<OVEEnvelope> {
    if (!storageUri) {
      throw new Error('storageUri is required');
    }

    // Parse storage URI to get key
    const key = this.parseStorageUri(storageUri);

    // Retrieve from object storage
    const data = await this.adapter.get(key);
    
    // Convert to buffer if it's a stream
    let buffer: Buffer;
    if (Buffer.isBuffer(data)) {
      buffer = data;
    } else if (data instanceof Readable) {
      const chunks: Buffer[] = [];
      for await (const chunk of data) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      buffer = Buffer.concat(chunks);
    } else {
      throw new Error('Unexpected data type from storage adapter');
    }

    // Parse JSON
    const envelopeJson = buffer.toString('utf-8');
    const envelope = JSON.parse(envelopeJson) as OVEEnvelope;

    // Validate envelope structure
    if (!envelope.id || !envelope.entity_id || !envelope.custodian_id || !envelope.schema_uri) {
      throw new Error('Retrieved envelope missing required fields');
    }
    if (!envelope.payload_b64 || !envelope.crypto) {
      throw new Error('Retrieved envelope missing required fields: payload_b64, crypto');
    }

    return envelope;
  }

  /**
   * Delete an OVE envelope from object storage
   */
  async deleteEnvelope(storageUri: string): Promise<void> {
    if (!storageUri) {
      throw new Error('storageUri is required');
    }

    // Parse storage URI to get key
    const key = this.parseStorageUri(storageUri);

    // Delete from object storage
    await this.adapter.delete(key);
  }

  /**
   * Check if an envelope exists in object storage
   */
  async envelopeExists(storageUri: string): Promise<boolean> {
    if (!storageUri) {
      return false;
    }

    // Parse storage URI to get key
    const key = this.parseStorageUri(storageUri);

    // Check if object exists
    return await this.adapter.exists(key);
  }
}

