import type {
  IRegistrationRegistryService,
  IObjectStorageService,
  IIndexService,
  OVEEnvelope,
  ContentRegistrationIndexEntry,
  ContentRegistrationQueryFilters,
} from '../interfaces.js';
import { CheqdStudioClient } from '@ove/studio-client';
import { EnvelopeBuilder } from './envelope-builder.js';
import { randomUUID } from 'node:crypto';

export interface RegistrationRegistryConfig {
  registrationRegistryDid: string;
  engineDid: string;
  studioClient: CheqdStudioClient;
  objectStorage: IObjectStorageService;
  indexService: IIndexService;
  envelopeBuilder: EnvelopeBuilder;
  customerId?: string;
}

/**
 * Registration Registry Service
 * Manages content registration credentials with full provenance
 */
export class RegistrationRegistryService implements IRegistrationRegistryService {
  private registrationRegistryDid: string;
  private engineDid: string;
  private studioClient: CheqdStudioClient;
  private objectStorage: IObjectStorageService;
  private indexService: IIndexService;
  private envelopeBuilder: EnvelopeBuilder;
  private customerId?: string;

  constructor(config: RegistrationRegistryConfig) {
    this.registrationRegistryDid = config.registrationRegistryDid;
    this.engineDid = config.engineDid;
    this.studioClient = config.studioClient;
    this.objectStorage = config.objectStorage;
    this.indexService = config.indexService;
    this.envelopeBuilder = config.envelopeBuilder;
    this.customerId = config.customerId;

    if (!this.registrationRegistryDid) {
      throw new Error('Registration Registry DID is required. Set OVE_REGISTRATION_REGISTRY_DID environment variable.');
    }
    if (!this.engineDid) {
      throw new Error('Engine DID is required. Set OVE_ENGINE_DID environment variable.');
    }
  }

  /**
   * Create content registration: store envelope, create DLR, update index
   */
  async createContentRegistration(
    credential: unknown,
    uploadProofDlrId?: string
  ): Promise<{
    storageUri: string;
    dlrId: string;
    resourceId: string;
    indexEntry: ContentRegistrationIndexEntry;
  }> {
    const credentialObj = typeof credential === 'string' ? JSON.parse(credential) : credential;
    const subject = credentialObj.credentialSubject || {};

    // Extract entity ID from credential subject
    const entityId = subject.id || subject['@id'] || subject['schema:agent']?.id;
    if (!entityId) {
      throw new Error('Credential missing entity ID (credentialSubject.id)');
    }

    // Build envelope (Engine DID acts as custodian until user verification - EPIC 6)
    const envelope = this.envelopeBuilder.buildEnvelope(credentialObj, entityId);

    // Store envelope in object storage
    const { storageUri } = await this.objectStorage.storeEnvelope(
      entityId,
      envelope.id,
      { ...envelope, storage_uri: '' } // Will be set by storage service
    );

    // Update envelope with storage URI
    envelope.storage_uri = storageUri;

    // Create DLR on Registration Registry DID
    const dlrData = {
      storage_uri: storageUri,
      content_hash: envelope.content_hash,
      entity_id: entityId,
      upload_proof_dlr: uploadProofDlrId || null,
      registered_at: envelope.created_at,
    };

    const resourceName = `registration-${envelope.content_hash?.substring(0, 16) || 'unknown'}`;
    const dlr = await this.studioClient.createResource(
      this.registrationRegistryDid,
      {
        name: resourceName,
        type: 'content-registration',
        data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
        encoding: 'base64',
      },
      this.customerId
    );

    const dlrId = `${this.registrationRegistryDid}/resources/${dlr.resourceId}`;

    // Extract metadata for index
    const metadata = this.envelopeBuilder.extractMetadata(credentialObj);

    // Create index entry
    const indexEntry: ContentRegistrationIndexEntry = {
      id: randomUUID(),
      entity_id: entityId,
      custodian_id: this.engineDid, // Engine DID is custodian until user verified (EPIC 6)
      content_hash: metadata.content_hash!,
      perceptual_hash_soft: metadata.perceptual_hash_soft,
      perceptual_hash_medium: metadata.perceptual_hash_medium,
      perceptual_hash_precise: metadata.perceptual_hash_precise,
      storage_uri: storageUri,
      dlr_id: dlrId,
      resource_id: dlr.resourceId,
      upload_proof_dlr: uploadProofDlrId,
      is_publicly_accessible: metadata.is_publicly_accessible || false,
      public_url: metadata.public_url,
      storage_path: metadata.storage_path,
      registration_status: metadata.registration_status,
      account_id: metadata.account_id,
      registered_at: metadata.registered_at || new Date(),
      created_at: new Date(),
      updated_at: new Date(),
    };

    // Insert index entry
    await this.indexService.upsertContentRegistration(indexEntry);

    return {
      storageUri,
      dlrId,
      resourceId: dlr.resourceId,
      indexEntry,
    };
  }

  /**
   * Get content registration by content hash
   */
  async getContentRegistration(contentHash: string): Promise<{
    envelope: OVEEnvelope;
    indexEntry: ContentRegistrationIndexEntry;
  } | null> {
    // Get index entry
    const indexEntry = await this.indexService.getContentRegistrationByHash(contentHash);
    if (!indexEntry) {
      return null;
    }

    // Get envelope from object storage
    const envelope = await this.objectStorage.getEnvelope(indexEntry.storage_uri);

    return {
      envelope,
      indexEntry,
    };
  }

  /**
   * Query content registrations
   */
  async queryContentRegistrations(
    filters: ContentRegistrationQueryFilters,
    limit?: number,
    offset?: number
  ): Promise<ContentRegistrationIndexEntry[]> {
    return this.indexService.queryContentRegistrations(filters, limit, offset);
  }
}

