import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Readable } from 'stream';
import { ObjectStorageService } from '../services/object-storage-service.js';
import type { OVEEnvelope } from '../interfaces.js';
import { S3Adapter } from '../adapters/s3.js';

// Mock the S3Adapter
vi.mock('../adapters/s3.js', () => {
  const mockPut = vi.fn();
  const mockGet = vi.fn();
  const mockDelete = vi.fn();
  const mockExists = vi.fn();
  const mockInit = vi.fn();

  class MockS3Adapter {
    async init() {
      return mockInit();
    }
    async put(key: string, data: Buffer | Readable) {
      return mockPut(key, data);
    }
    async get(key: string) {
      return mockGet(key);
    }
    async delete(key: string) {
      return mockDelete(key);
    }
    async exists(key: string) {
      return mockExists(key);
    }
  }

  return {
    S3Adapter: MockS3Adapter,
    __mocks: {
      mockPut,
      mockGet,
      mockDelete,
      mockExists,
      mockInit,
    },
  };
});

describe('ObjectStorageService', () => {
  let service: ObjectStorageService;
  let mockAdapter: S3Adapter;
  let mocks: Record<string, unknown> | undefined;

  beforeEach(async () => {
    const module = await import('../adapters/s3.js');
    mocks = (module as { __mocks?: Record<string, unknown> }).__mocks;
    Object.values(mocks || {}).forEach((mock: unknown) => {
      if (mock && typeof mock === 'object' && 'mockClear' in mock && typeof (mock as { mockClear: unknown }).mockClear === 'function') {
        (mock as { mockClear: () => void }).mockClear();
      }
    });
    
    mockAdapter = new S3Adapter({
      endpoint: 'http://localhost:8333',
      region: 'us-east-1',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      bucket: 'test-bucket',
    });
    service = new ObjectStorageService(mockAdapter, 'ove-envelopes');
  });

  describe('storeEnvelope', () => {
    it('should store an envelope and return storage URI', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      vi.mocked((mocks?.mockPut as any)).mockResolvedValueOnce(undefined);

      const result = await service.storeEnvelope('did:example:entity', 'urn:ove:object:test-123', envelope);

      expect(result.storageUri).toMatch(/^s3:\/\/ove-envelopes\/entities\//);
      // Storage URI will have sanitized keys (colons replaced with underscores)
      expect(result.storageUri).toContain('urn_ove_object_test-123');
      expect(vi.mocked(mocks?.mockPut as any)).toHaveBeenCalledWith(
        expect.stringContaining('entities/did_example_entity/urn_ove_object_test-123.json'),
        expect.any(Buffer)
      );
    });

    it('should validate entity_id matches', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      await expect(
        service.storeEnvelope('did:example:different', 'urn:ove:object:test-123', envelope)
      ).rejects.toThrow('Envelope entity_id');
    });

    it('should validate object id matches', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      await expect(
        service.storeEnvelope('did:example:entity', 'urn:ove:object:different', envelope)
      ).rejects.toThrow('Envelope id');
    });

    it('should validate required fields', async () => {
      const incompleteEnvelope = {
        id: 'urn:ove:object:test-123',
      } as OVEEnvelope;

      await expect(
        service.storeEnvelope('did:example:entity', 'urn:ove:object:test-123', incompleteEnvelope)
      ).rejects.toThrow('Envelope missing required fields');
    });
  });

  describe('getEnvelope', () => {
    it('should retrieve an envelope from storage', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      const envelopeJson = JSON.stringify(envelope);
      const buffer = Buffer.from(envelopeJson, 'utf-8');

      vi.mocked((mocks?.mockGet as any)).mockResolvedValueOnce(buffer);

      const storageUri = 's3://ove-envelopes/entities/did:example:entity/urn:ove:object:test-123.json';
      const result = await service.getEnvelope(storageUri);

      expect(result).toEqual(envelope);
      expect(vi.mocked(mocks?.mockGet as any)).toHaveBeenCalledWith(
        'entities/did:example:entity/urn:ove:object:test-123.json'
      );
    });

    it('should handle Readable stream from adapter', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      const envelopeJson = JSON.stringify(envelope);
      const buffer = Buffer.from(envelopeJson, 'utf-8');
      const stream = Readable.from([buffer]);

      vi.mocked((mocks?.mockGet as any)).mockResolvedValueOnce(stream);

      const storageUri = 's3://ove-envelopes/entities/did:example:entity/urn:ove:object:test-123.json';
      const result = await service.getEnvelope(storageUri);

      expect(result).toEqual(envelope);
    });

    it('should throw error for invalid storage URI', async () => {
      await expect(service.getEnvelope('')).rejects.toThrow('storageUri is required');
    });
  });

  describe('deleteEnvelope', () => {
    it('should delete an envelope from storage', async () => {
      vi.mocked((mocks?.mockDelete as any)).mockResolvedValueOnce(undefined);

      const storageUri = 's3://ove-envelopes/entities/did:example:entity/urn:ove:object:test-123.json';
      await service.deleteEnvelope(storageUri);

      expect(vi.mocked(mocks?.mockDelete as any)).toHaveBeenCalledWith(
        'entities/did:example:entity/urn:ove:object:test-123.json'
      );
    });

    it('should throw error for empty storage URI', async () => {
      await expect(service.deleteEnvelope('')).rejects.toThrow('storageUri is required');
    });
  });

  describe('envelopeExists', () => {
    it('should return true if envelope exists', async () => {
      vi.mocked((mocks?.mockExists as any)).mockResolvedValueOnce(true);

      const storageUri = 's3://ove-envelopes/entities/did:example:entity/urn:ove:object:test-123.json';
      const exists = await service.envelopeExists(storageUri);

      expect(exists).toBe(true);
      expect(vi.mocked(mocks?.mockExists as any)).toHaveBeenCalledWith(
        'entities/did:example:entity/urn:ove:object:test-123.json'
      );
    });

    it('should return false if envelope does not exist', async () => {
      vi.mocked((mocks?.mockExists as any)).mockResolvedValueOnce(false);

      const storageUri = 's3://ove-envelopes/entities/did:example:entity/urn:ove:object:test-123.json';
      const exists = await service.envelopeExists(storageUri);

      expect(exists).toBe(false);
    });

    it('should return false for empty storage URI', async () => {
      const exists = await service.envelopeExists('');
      expect(exists).toBe(false);
    });
  });

  describe('storage key generation', () => {
    it('should sanitize entity_id and object_id in storage keys', async () => {
      const envelope: OVEEnvelope = {
        id: 'urn:ove:object:test-123',
        entity_id: 'did:example:entity/with/slashes',
        custodian_id: 'did:example:custodian',
        schema_uri: 'https://schemas.example.com/test/v1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        status: 'active',
        payload_b64: 'encrypted-payload',
        crypto: {
          enc_alg: 'AES-256-GCM',
          kdf: 'PBKDF2',
          dek_id: 'key-123',
          key_binding: 'binding-123',
          aad: 'aad-123',
        },
      };

      vi.mocked((mocks?.mockPut as any)).mockResolvedValueOnce(undefined);

      await service.storeEnvelope('did:example:entity/with/slashes', 'urn:ove:object:test-123', envelope);

      expect(vi.mocked(mocks?.mockPut as any)).toHaveBeenCalledWith(
        expect.stringMatching(/^entities\/did_example_entity_with_slashes\//),
        expect.any(Buffer)
      );
    });
  });
});

