import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DuplicateQueryService } from '../services/duplicate-query-service.js';
import type {
  IIndexService,
  IObjectStorageService,
  IDLRVerificationService,
  IDIDResolutionService,
  ContentRegistrationIndexEntry,
  OVEEnvelope,
} from '../interfaces.js';

describe('DuplicateQueryService', () => {
  let service: DuplicateQueryService;
  let mockIndexService: Record<string, unknown>;
  let mockObjectStorage: Record<string, unknown>;
  let mockDLRVerification: Record<string, unknown>;
  let mockDIDResolution: Record<string, unknown>;

  beforeEach(() => {
    mockIndexService = {
      queryContentRegistrations: vi.fn(),
      findSimilarByPerceptualHash: vi.fn(),
    };
    mockObjectStorage = {
      getEnvelope: vi.fn(),
    };
    mockDLRVerification = {
      verifyDLR: vi.fn(),
    };
    mockDIDResolution = {
      resolveDID: vi.fn(),
      extractServiceEndpoints: vi.fn(),
      constructContentUrl: vi.fn(),
    };

    service = new DuplicateQueryService({
      indexService: mockIndexService as unknown as IIndexService,
      objectStorage: mockObjectStorage as unknown as IObjectStorageService,
      dlrVerification: mockDLRVerification as unknown as IDLRVerificationService,
      didResolution: mockDIDResolution as unknown as IDIDResolutionService,
    });
  });

  describe('findExactMatches', () => {
    it('should find exact matches by hash', async () => {
      const indexEntry: ContentRegistrationIndexEntry = {
        id: 'test-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        storage_uri: 's3://bucket/key',
        dlr_id: 'did:cheqd:testnet:collection/resource',
        resource_id: 'resource',
        is_publicly_accessible: true,
        public_url: 'https://example.com/content',
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const envelope: OVEEnvelope = {
        id: 'envelope-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        schema_uri: 'https://schemas.ove.dev/content-registration/v1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        status: 'active',
        payload_b64: Buffer.from(JSON.stringify({ credentialSubject: {} })).toString('base64'),
        crypto: {
          enc_alg: 'A256GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-id',
          key_binding: 'proof',
          aad: 'aad',
        },
      };

      vi.mocked(mockIndexService.queryContentRegistrations as any).mockResolvedValue([indexEntry]);
      vi.mocked(mockObjectStorage.getEnvelope as any).mockResolvedValue(envelope);

      const matches = await service.findExactMatches('abc123');

      expect(matches).toHaveLength(1);
      expect(matches[0].assetHash).toBe('abc123');
      expect(matches[0].evidenceType).toBe('hash.match');
      expect(matches[0].similarity).toBe(1.0);
      expect(matches[0].did).toBe('did:web:test');
    });

    it('should handle missing envelopes gracefully', async () => {
      const indexEntry: ContentRegistrationIndexEntry = {
        id: 'test-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        storage_uri: 's3://bucket/key',
        dlr_id: 'did:cheqd:testnet:collection/resource',
        resource_id: 'resource',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      vi.mocked(mockIndexService.queryContentRegistrations as any).mockResolvedValue([indexEntry]);
      vi.mocked(mockObjectStorage.getEnvelope as any).mockRejectedValue(new Error('Not found'));

      const matches = await service.findExactMatches('abc123');

      expect(matches).toHaveLength(0);
    });

    it('should verify DLRs when requested', async () => {
      const indexEntry: ContentRegistrationIndexEntry = {
        id: 'test-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        storage_uri: 's3://bucket/key',
        dlr_id: 'did:cheqd:testnet:collection/resource',
        resource_id: 'resource',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const envelope: OVEEnvelope = {
        id: 'envelope-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        schema_uri: 'https://schemas.ove.dev/content-registration/v1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        status: 'active',
        payload_b64: Buffer.from(JSON.stringify({ credentialSubject: {} })).toString('base64'),
        crypto: {
          enc_alg: 'A256GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-id',
          key_binding: 'proof',
          aad: 'aad',
        },
      };

      vi.mocked(mockIndexService.queryContentRegistrations as any).mockResolvedValue([indexEntry]);
      vi.mocked(mockObjectStorage.getEnvelope as any).mockResolvedValue(envelope);
      vi.mocked(mockDLRVerification.verifyDLR as any).mockResolvedValue({
        exists: true,
        metadata: { resourceId: 'resource' },
      });

      const matches = await service.findExactMatches('abc123', { verifyDLR: true });

      expect(matches[0].dlrVerified).toBe(true);
      expect(mockDLRVerification.verifyDLR).toHaveBeenCalledWith('did:cheqd:testnet:collection/resource');
    });

    it('should resolve DIDs when requested', async () => {
      const indexEntry: ContentRegistrationIndexEntry = {
        id: 'test-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        storage_uri: 's3://bucket/key',
        dlr_id: 'did:cheqd:testnet:collection/resource',
        resource_id: 'resource',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const envelope: OVEEnvelope = {
        id: 'envelope-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        schema_uri: 'https://schemas.ove.dev/content-registration/v1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        status: 'active',
        payload_b64: Buffer.from(JSON.stringify({ credentialSubject: {} })).toString('base64'),
        crypto: {
          enc_alg: 'A256GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-id',
          key_binding: 'proof',
          aad: 'aad',
        },
      };

      const didDocument = {
        id: 'did:web:test',
        service: [
          {
            id: '#storage',
            type: 'Storage',
            serviceEndpoint: 'https://storage.example.com',
          },
        ],
      };

      vi.mocked(mockIndexService.queryContentRegistrations as any).mockResolvedValue([indexEntry]);
      vi.mocked(mockObjectStorage.getEnvelope as any).mockResolvedValue(envelope);
      vi.mocked(mockDIDResolution.resolveDID as any).mockResolvedValue({ didDocument });
      vi.mocked(mockDIDResolution.extractServiceEndpoints as any).mockReturnValue(didDocument.service);
      vi.mocked(mockDIDResolution.constructContentUrl as any).mockResolvedValue('https://storage.example.com/resource');

      const matches = await service.findExactMatches('abc123', { resolveDIDs: true });

      expect(matches[0].serviceEndpoints).toEqual(['https://storage.example.com']);
      expect(matches[0].contentUrl).toBe('https://storage.example.com/resource');
    });
  });

  describe('findSimilarMatches', () => {
    it('should find similar matches by perceptual hash', async () => {
      const indexEntry: ContentRegistrationIndexEntry = {
        id: 'test-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        perceptual_hash_soft: 'a1b2c3d4',
        storage_uri: 's3://bucket/key',
        dlr_id: 'did:cheqd:testnet:collection/resource',
        resource_id: 'resource',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const envelope: OVEEnvelope = {
        id: 'envelope-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        schema_uri: 'https://schemas.ove.dev/content-registration/v1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        status: 'active',
        payload_b64: Buffer.from(JSON.stringify({ credentialSubject: {} })).toString('base64'),
        crypto: {
          enc_alg: 'A256GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-id',
          key_binding: 'proof',
          aad: 'aad',
        },
      };

      vi.mocked(mockIndexService.findSimilarByPerceptualHash as any).mockResolvedValue([indexEntry]);
      vi.mocked(mockObjectStorage.getEnvelope as any).mockResolvedValue(envelope);

      const matches = await service.findSimilarMatches('a1b2c3d4', 8);

      expect(matches).toHaveLength(1);
      expect(matches[0].evidenceType).toBe('phash.similarity');
      expect(matches[0].similarity).toBeGreaterThanOrEqual(0);
      expect(matches[0].similarity).toBeLessThanOrEqual(1);
    });

    it('should sort matches by similarity', async () => {
      const indexEntry1: ContentRegistrationIndexEntry = {
        id: 'test-id-1',
        entity_id: 'did:web:test1',
        custodian_id: 'did:web:storage',
        content_hash: 'abc123',
        perceptual_hash_soft: 'a1b2c3d4', // Exact match
        storage_uri: 's3://bucket/key1',
        dlr_id: 'did:cheqd:testnet:collection/resource1',
        resource_id: 'resource1',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const indexEntry2: ContentRegistrationIndexEntry = {
        id: 'test-id-2',
        entity_id: 'did:web:test2',
        custodian_id: 'did:web:storage',
        content_hash: 'def456',
        perceptual_hash_soft: 'a1b2c3ff', // Different (lower similarity)
        storage_uri: 's3://bucket/key2',
        dlr_id: 'did:cheqd:testnet:collection/resource2',
        resource_id: 'resource2',
        is_publicly_accessible: false,
        registered_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };

      const envelope: OVEEnvelope = {
        id: 'envelope-id',
        entity_id: 'did:web:test',
        custodian_id: 'did:web:storage',
        schema_uri: 'https://schemas.ove.dev/content-registration/v1',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        status: 'active',
        payload_b64: Buffer.from(JSON.stringify({ credentialSubject: {} })).toString('base64'),
        crypto: {
          enc_alg: 'A256GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-id',
          key_binding: 'proof',
          aad: 'aad',
        },
      };

      vi.mocked(mockIndexService.findSimilarByPerceptualHash as any).mockResolvedValue([indexEntry1, indexEntry2]);
      vi.mocked(mockObjectStorage.getEnvelope as any)
        .mockResolvedValueOnce({ ...envelope, id: 'envelope-1' })
        .mockResolvedValueOnce({ ...envelope, id: 'envelope-2' });

      const matches = await service.findSimilarMatches('a1b2c3d4', 8);

      expect(matches.length).toBeGreaterThan(0);
      // First match should have higher or equal similarity to second
      if (matches.length > 1) {
        expect(matches[0].similarity).toBeGreaterThanOrEqual(matches[1].similarity);
      }
    });
  });
});




