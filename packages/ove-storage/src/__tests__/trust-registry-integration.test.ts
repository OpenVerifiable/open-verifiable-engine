import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TrustRegistryService } from '../services/trust-registry-service.js';
import { UploadRegistryService } from '../services/upload-registry-service.js';
import { RegistrationRegistryService } from '../services/registration-registry-service.js';
import { EnvelopeBuilder } from '../services/envelope-builder.js';
import { CheqdStudioClient } from '@ove/studio-client';
import { Pool } from 'pg';
import type { IObjectStorageService, IIndexService } from '../interfaces.js';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch as typeof fetch;

/**
 * Integration test for full upload → registration flow
 * 
 * This test demonstrates:
 * 1. Registry DIDs are accredited by Engine DID
 * 2. Upload proof is created with DLR
 * 3. Content registration is created with envelope storage and DLR
 * 4. Registration references upload proof
 */
describe('Trust Registry Integration', () => {
  let trustRegistry: TrustRegistryService;
  let uploadRegistry: UploadRegistryService;
  let registrationRegistry: RegistrationRegistryService;
  let envelopeBuilder: EnvelopeBuilder;
  let studioClient: CheqdStudioClient;
  let mockObjectStorage: IObjectStorageService;
  let mockIndexService: IIndexService;
  let mockPool: Pool;

  const engineDid = 'did:cheqd:testnet:engine-root';
  const uploadRegistryDid = 'did:cheqd:testnet:upload-registry';
  const registrationRegistryDid = 'did:cheqd:testnet:registration-registry';

  beforeEach(() => {
    studioClient = new CheqdStudioClient({
      baseUrl: 'http://localhost:3000',
    });

    mockPool = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    } as unknown as Pool;

    mockObjectStorage = {
      storeEnvelope: vi.fn().mockResolvedValue({ storageUri: 's3://ove-envelopes/entities/creator123/envelope.json' }),
      getEnvelope: vi.fn(),
      deleteEnvelope: vi.fn(),
      envelopeExists: vi.fn(),
    };

    mockIndexService = {
      upsertContentRegistration: vi.fn().mockResolvedValue(undefined),
      getContentRegistrationByHash: vi.fn(),
      getContentRegistrationByDLRId: vi.fn(),
      getContentRegistrationByMnemonic: vi.fn(),
      queryContentRegistrations: vi.fn().mockResolvedValue([]),
      findSimilarByPerceptualHash: vi.fn(),
      deleteContentRegistration: vi.fn(),
      upsertOVEObject: vi.fn(),
      getOVEObject: vi.fn(),
      queryOVEObjects: vi.fn(),
      deleteOVEObject: vi.fn(),
    };

    trustRegistry = new TrustRegistryService({
      engineDid,
      studioClient,
    });

    uploadRegistry = new UploadRegistryService({
      uploadRegistryDid,
      studioClient,
      pool: mockPool,
    });

    envelopeBuilder = new EnvelopeBuilder({
      engineDid,
    });

    registrationRegistry = new RegistrationRegistryService({
      registrationRegistryDid,
      engineDid,
      studioClient,
      objectStorage: mockObjectStorage,
      indexService: mockIndexService,
      envelopeBuilder,
    });

    vi.clearAllMocks();
  });

  it('should complete full upload → registration flow', async () => {
    const entityId = 'did:cheqd:testnet:creator123';
    const contentHash = 'sha256-abc123def456';

    // Step 1: Register and accredit registries (would be done during setup)
    await trustRegistry.registerRegistryDid(
      uploadRegistryDid,
      'Content Upload Registry',
      'Proof of Upload Registry'
    );

    await trustRegistry.registerRegistryDid(
      registrationRegistryDid,
      'Content Registration Registry',
      'Content Registration Registry'
    );

    // Step 2: Create upload proof
    // Mock fetch for issueCredential (upload proof)
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: {
            '@context': ['https://www.w3.org/2018/credentials/v1'],
            type: ['VerifiableCredential', 'ProofOfUploadCredential'],
          },
        }),
      })
      // Mock fetch for createResource (upload proof DLR)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          resourceId: 'upload-resource-123',
          name: 'upload-abc123',
          type: 'proof-of-upload',
          createdAt: new Date().toISOString(),
        }),
      })
      // Mock fetch for createResource (registration DLR)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          resourceId: 'registration-resource-123',
          name: 'registration-abc123',
          type: 'content-registration',
          createdAt: new Date().toISOString(),
        }),
      });
    
    const uploadProof = await uploadRegistry.createUploadProof(
      contentHash,
      entityId,
      {
        perceptual_hash_soft: 'soft_hash_abc',
        perceptual_hash_medium: 'medium_hash_def',
      }
    );

    expect(uploadProof.dlrId).toBeDefined();
    expect(uploadProof.resourceId).toBe('upload-resource-123');
    expect(uploadProof.credential).toBeDefined();

    // Step 3: Create content registration with upload proof reference
    const credential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ContentRegistrationCredential'],
      credentialSubject: {
        id: entityId,
        'schema:identifier': {
          'schema:propertyID': 'contentHash',
          'schema:value': contentHash,
        },
        'schema:dateCreated': new Date().toISOString(),
        'ov:softPerceptualHash': 'soft_hash_abc',
        'ov:mediumPerceptualHash': 'medium_hash_def',
        'schema:url': 'https://example.com/content.jpg',
        'ov:status': 'published',
      },
      issuer: registrationRegistryDid,
      issuanceDate: new Date().toISOString(),
    };

    const registration = await registrationRegistry.createContentRegistration(
      credential,
      uploadProof.dlrId
    );

    expect(registration.storageUri).toBe('s3://ove-envelopes/entities/creator123/envelope.json');
    expect(registration.dlrId).toBeDefined();
    expect(registration.indexEntry).toBeDefined();
    expect(registration.indexEntry.content_hash).toBe(contentHash);
    expect(registration.indexEntry.upload_proof_dlr).toBe(uploadProof.dlrId);
    expect(registration.indexEntry.custodian_id).toBe(engineDid); // Engine is custodian

    // Verify envelope was stored
    expect(mockObjectStorage.storeEnvelope).toHaveBeenCalled();

    // Verify index was updated
    expect(mockIndexService.upsertContentRegistration).toHaveBeenCalled();
  });

  it('should handle registration without upload proof', async () => {
    const entityId = 'did:cheqd:testnet:creator123';
    const contentHash = 'sha256-xyz789';

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        resourceId: 'registration-resource-456',
        name: 'registration-xyz789',
        type: 'content-registration',
        createdAt: new Date().toISOString(),
      }),
    });

    const credential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ContentRegistrationCredential'],
      credentialSubject: {
        id: entityId,
        'schema:identifier': {
          'schema:propertyID': 'contentHash',
          'schema:value': contentHash,
        },
      },
    };

    const registration = await registrationRegistry.createContentRegistration(credential);

    expect(registration.indexEntry.upload_proof_dlr).toBeUndefined();
    expect(registration.indexEntry.content_hash).toBe(contentHash);
  });
});

