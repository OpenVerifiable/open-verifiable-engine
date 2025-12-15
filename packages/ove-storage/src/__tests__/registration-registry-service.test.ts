import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RegistrationRegistryService } from '../services/registration-registry-service.js';
import { EnvelopeBuilder } from '../services/envelope-builder.js';
import { CheqdStudioClient } from '@ove/studio-client';
import type { IObjectStorageService, IIndexService } from '../interfaces.js';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch as typeof fetch;

describe('RegistrationRegistryService', () => {
  let service: RegistrationRegistryService;
  let studioClient: CheqdStudioClient;
  let mockObjectStorage: IObjectStorageService;
  let mockIndexService: IIndexService;
  let envelopeBuilder: EnvelopeBuilder;
  const registrationRegistryDid = 'did:cheqd:testnet:registration-registry';
  const engineDid = 'did:cheqd:testnet:engine-root';
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    studioClient = new CheqdStudioClient({
      baseUrl,
    });

    envelopeBuilder = new EnvelopeBuilder({
      engineDid,
    });

    mockObjectStorage = {
      storeEnvelope: vi.fn().mockResolvedValue({ storageUri: 's3://bucket/key.json' }),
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

    service = new RegistrationRegistryService({
      registrationRegistryDid,
      engineDid,
      studioClient,
      objectStorage: mockObjectStorage,
      indexService: mockIndexService,
      envelopeBuilder,
    });

    vi.clearAllMocks();
  });

  it('should throw error if registration registry DID is not configured', () => {
    expect(() => {
      new RegistrationRegistryService({
        registrationRegistryDid: '',
        engineDid,
        studioClient,
        objectStorage: mockObjectStorage,
        indexService: mockIndexService,
        envelopeBuilder,
      });
    }).toThrow('Registration Registry DID is required');
  });

  it('should throw error if engine DID is not configured', () => {
    expect(() => {
      new RegistrationRegistryService({
        registrationRegistryDid,
        engineDid: '',
        studioClient,
        objectStorage: mockObjectStorage,
        indexService: mockIndexService,
        envelopeBuilder,
      });
    }).toThrow('Engine DID is required');
  });

  it('should create content registration', async () => {
    const credential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ContentRegistrationCredential'],
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
        'schema:identifier': {
          'schema:propertyID': 'contentHash',
          'schema:value': 'sha256-abc123',
        },
        'schema:dateCreated': '2025-01-14T10:00:00Z',
      },
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        resourceId: 'resource-123',
        name: 'registration-abc123',
        type: 'content-registration',
        createdAt: new Date().toISOString(),
      }),
    });

    const result = await service.createContentRegistration(credential, 'did:cheqd:testnet:upload-registry/resources/456');

    expect(result.storageUri).toBe('s3://bucket/key.json');
    expect(result.dlrId).toBeDefined();
    expect(result.resourceId).toBe('resource-123');
    expect(result.indexEntry).toBeDefined();
    expect(result.indexEntry.custodian_id).toBe(engineDid);
    expect(result.indexEntry.upload_proof_dlr).toBe('did:cheqd:testnet:upload-registry/resources/456');
    expect(mockObjectStorage.storeEnvelope).toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/resource/create/'),
      expect.objectContaining({ method: 'POST' })
    );
    expect(mockIndexService.upsertContentRegistration).toHaveBeenCalled();
  });

  it('should get content registration by hash', async () => {
    const contentHash = 'sha256-abc123';

    mockIndexService.getContentRegistrationByHash = vi.fn().mockResolvedValue({
      id: 'uuid-123',
      entity_id: 'did:cheqd:testnet:creator123',
      custodian_id: engineDid,
      content_hash: contentHash,
      storage_uri: 's3://bucket/key.json',
      dlr_id: 'did:cheqd:testnet:registration-registry/resources/123',
      resource_id: '123',
      is_publicly_accessible: false,
      registered_at: new Date(),
      created_at: new Date(),
      updated_at: new Date(),
    });

    mockObjectStorage.getEnvelope = vi.fn().mockResolvedValue({
      id: 'urn:ove:object:uuid-123',
      entity_id: 'did:cheqd:testnet:creator123',
      custodian_id: engineDid,
      schema_uri: 'https://schemas.ove.dev/content-registration/v1',
      created_at: '2025-01-14T10:00:00Z',
      updated_at: '2025-01-14T10:00:00Z',
      status: 'active',
      content_hash: contentHash,
      storage_uri: 's3://bucket/key.json',
      payload_b64: 'base64...',
      crypto: {
        enc_alg: 'none',
        kdf: 'none',
        dek_id: 'none',
        key_binding: 'none',
        aad: 'none',
      },
    });

    const result = await service.getContentRegistration(contentHash);

    expect(result).toBeDefined();
    expect(result?.envelope.content_hash).toBe(contentHash);
    expect(result?.indexEntry.content_hash).toBe(contentHash);
    expect(mockIndexService.getContentRegistrationByHash).toHaveBeenCalledWith(contentHash);
    expect(mockObjectStorage.getEnvelope).toHaveBeenCalled();
  });

  it('should return null if content registration not found', async () => {
    mockIndexService.getContentRegistrationByHash = vi.fn().mockResolvedValue(null);

    const result = await service.getContentRegistration('sha256-nonexistent');

    expect(result).toBeNull();
  });

  it('should query content registrations', async () => {
    mockIndexService.queryContentRegistrations = vi.fn().mockResolvedValue([
      {
        id: 'uuid-123',
        entity_id: 'did:cheqd:testnet:creator123',
        custodian_id: engineDid,
        content_hash: 'sha256-abc123',
        storage_uri: 's3://bucket/key.json',
        dlr_id: 'did:cheqd:testnet:registration-registry/resources/123',
        resource_id: '123',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    const results = await service.queryContentRegistrations({
      entity_id: 'did:cheqd:testnet:creator123',
    });

    expect(results).toBeDefined();
    expect(results.length).toBeGreaterThan(0);
    expect(mockIndexService.queryContentRegistrations).toHaveBeenCalled();
  });
});

