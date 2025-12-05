import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Pool } from 'pg';
import { IndexService } from '../services/index-service.js';
import type {
  OVEObjectIndexEntry,
  ContentRegistrationIndexEntry,
} from '../interfaces.js';

// Mock pg Pool
const poolQuerySpy = vi.fn();

vi.mock('pg', () => {
  class Pool {
    query(...args: unknown[]) {
      return poolQuerySpy(...args);
    }
  }
  return { Pool };
});

describe('IndexService', () => {
  let service: IndexService;
  let mockPool: Pool;

  beforeEach(() => {
    poolQuerySpy.mockReset();
    mockPool = new Pool();
    service = new IndexService(mockPool);
  });

  describe('OVE Objects Index', () => {
    describe('upsertOVEObject', () => {
      it('should insert a new OVE object', async () => {
        const entry: OVEObjectIndexEntry = {
          id: 'urn:ove:object:test-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          schema_uri: 'https://schemas.example.com/test/v1',
          created_at: new Date('2024-01-01T00:00:00Z'),
          updated_at: new Date('2024-01-01T00:00:00Z'),
          status: 'active',
          storage_uri: 's3://bucket/key',
          tags: ['tag1', 'tag2'],
          labels: { key: 'value' },
          projection: { field: 'data' },
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.upsertOVEObject(entry);

        expect(poolQuerySpy).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO ove_objects_index'),
          expect.arrayContaining([
            'urn:ove:object:test-123',
            'did:example:entity',
            'did:example:custodian',
            'https://schemas.example.com/test/v1',
          ])
        );
      });

      it('should handle optional fields', async () => {
        const entry: OVEObjectIndexEntry = {
          id: 'urn:ove:object:test-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          schema_uri: 'https://schemas.example.com/test/v1',
          created_at: new Date(),
          updated_at: new Date(),
          status: 'active',
          storage_uri: 's3://bucket/key',
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.upsertOVEObject(entry);

        expect(poolQuerySpy).toHaveBeenCalled();
        const callArgs = poolQuerySpy.mock.calls[0][1];
        expect(callArgs[4]).toBeNull(); // schema_version
        expect(callArgs[8]).toBeNull(); // content_type
      });
    });

    describe('getOVEObject', () => {
      it('should retrieve an OVE object by ID', async () => {
        const mockRow = {
          id: 'urn:ove:object:test-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          schema_uri: 'https://schemas.example.com/test/v1',
          schema_version: null,
          created_at: new Date('2024-01-01T00:00:00Z'),
          updated_at: new Date('2024-01-01T00:00:00Z'),
          status: 'active',
          content_type: 'application/json',
          size: 1024,
          content_hash: 'abc123',
          storage_uri: 's3://bucket/key',
          tags: ['tag1'],
          labels: { key: 'value' },
          projection: { field: 'data' },
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [mockRow] });

        const result = await service.getOVEObject('urn:ove:object:test-123');

        expect(result).toBeDefined();
        expect(result?.id).toBe('urn:ove:object:test-123');
        expect(result?.entity_id).toBe('did:example:entity');
        expect(poolQuerySpy).toHaveBeenCalledWith(
          'SELECT * FROM ove_objects_index WHERE id = $1',
          ['urn:ove:object:test-123']
        );
      });

      it('should return null if object not found', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        const result = await service.getOVEObject('urn:ove:object:missing');

        expect(result).toBeNull();
      });
    });

    describe('queryOVEObjects', () => {
      it('should query objects with entity_id filter', async () => {
        const mockRows = [
          {
            id: 'urn:ove:object:test-123',
            entity_id: 'did:example:entity',
            custodian_id: 'did:example:custodian',
            schema_uri: 'https://schemas.example.com/test/v1',
            created_at: new Date(),
            updated_at: new Date(),
            status: 'active',
            storage_uri: 's3://bucket/key',
          },
        ];

        poolQuerySpy.mockResolvedValueOnce({ rows: mockRows });

        const results = await service.queryOVEObjects({
          entity_id: 'did:example:entity',
        });

        expect(results).toHaveLength(1);
        expect(poolQuerySpy).toHaveBeenCalledWith(
          expect.stringContaining('WHERE entity_id = $1'),
          expect.arrayContaining(['did:example:entity'])
        );
      });

      it('should query objects with multiple filters', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.queryOVEObjects({
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          status: 'active',
          tags: ['tag1'],
        });

        const query = poolQuerySpy.mock.calls[0][0];
        expect(query).toContain('entity_id = $1');
        expect(query).toContain('custodian_id = $2');
        expect(query).toContain('status = $3');
        expect(query).toContain('tags && $4');
      });

      it('should support pagination', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.queryOVEObjects({}, 10, 20);

        const params = poolQuerySpy.mock.calls[0][1];
        expect(params[params.length - 2]).toBe(10); // limit
        expect(params[params.length - 1]).toBe(20); // offset
      });
    });

    describe('deleteOVEObject', () => {
      it('should delete an OVE object', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.deleteOVEObject('urn:ove:object:test-123');

        expect(poolQuerySpy).toHaveBeenCalledWith(
          'DELETE FROM ove_objects_index WHERE id = $1',
          ['urn:ove:object:test-123']
        );
      });
    });
  });

  describe('Content Registration Index', () => {
    describe('upsertContentRegistration', () => {
      it('should insert a new content registration', async () => {
        const entry: ContentRegistrationIndexEntry = {
          id: 'uuid-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          content_hash: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
          storage_uri: 's3://bucket/key',
          dlr_id: 'did:cheqd:resource:123',
          resource_id: 'resource-123',
          is_publicly_accessible: false,
          registered_at: new Date('2024-01-01T00:00:00Z'),
          created_at: new Date(),
          updated_at: new Date(),
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.upsertContentRegistration(entry);

        expect(poolQuerySpy).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO content_registration_index'),
          expect.arrayContaining([
            'uuid-123',
            'did:example:entity',
            'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
            'did:cheqd:resource:123',
          ])
        );
      });

      it('should handle perceptual hashes', async () => {
        const entry: ContentRegistrationIndexEntry = {
          id: 'uuid-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          content_hash: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
          perceptual_hash_soft: 'soft-hash',
          perceptual_hash_medium: 'medium-hash',
          perceptual_hash_precise: 'precise-hash',
          storage_uri: 's3://bucket/key',
          dlr_id: 'did:cheqd:resource:123',
          resource_id: 'resource-123',
          is_publicly_accessible: false,
          registered_at: new Date(),
          created_at: new Date(),
          updated_at: new Date(),
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.upsertContentRegistration(entry);

        const params = poolQuerySpy.mock.calls[0][1];
        // params[0]=id, [1]=entity_id, [2]=custodian_id, [3]=content_hash, [4]=content_hash_mnemonic
        // [5]=perceptual_hash_soft, [6]=perceptual_hash_medium, [7]=perceptual_hash_precise
        expect(params[5]).toBe('soft-hash'); // perceptual_hash_soft
        expect(params[6]).toBe('medium-hash'); // perceptual_hash_medium
        expect(params[7]).toBe('precise-hash'); // perceptual_hash_precise
      });
    });

    describe('getContentRegistrationByHash', () => {
      it('should retrieve a content registration by hash', async () => {
        const mockRow = {
          id: 'uuid-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          content_hash: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
          storage_uri: 's3://bucket/key',
          dlr_id: 'did:cheqd:resource:123',
          resource_id: 'resource-123',
          is_publicly_accessible: false,
          registered_at: new Date(),
          created_at: new Date(),
          updated_at: new Date(),
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [mockRow] });

        const hash = 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3';
        const result = await service.getContentRegistrationByHash(hash);

        expect(result).toBeDefined();
        expect(result?.content_hash).toBe(hash);
        expect(poolQuerySpy).toHaveBeenCalledWith(
          'SELECT * FROM content_registration_index WHERE content_hash = $1 LIMIT 1',
          [hash]
        );
      });

      it('should return null if not found', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        const result = await service.getContentRegistrationByHash('missing');

        expect(result).toBeNull();
      });
    });

    describe('getContentRegistrationByDLRId', () => {
      it('should retrieve a content registration by DLR ID', async () => {
        const mockRow = {
          id: 'uuid-123',
          entity_id: 'did:example:entity',
          custodian_id: 'did:example:custodian',
          content_hash: 'abc123',
          storage_uri: 's3://bucket/key',
          dlr_id: 'did:cheqd:resource:123',
          resource_id: 'resource-123',
          is_publicly_accessible: false,
          registered_at: new Date(),
          created_at: new Date(),
          updated_at: new Date(),
        };

        poolQuerySpy.mockResolvedValueOnce({ rows: [mockRow] });

        const result = await service.getContentRegistrationByDLRId('did:cheqd:resource:123');

        expect(result).toBeDefined();
        expect(result?.dlr_id).toBe('did:cheqd:resource:123');
      });
    });

    describe('queryContentRegistrations', () => {
      it('should query content registrations with filters', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.queryContentRegistrations({
          entity_id: 'did:example:entity',
          is_publicly_accessible: true,
        });

        const query = poolQuerySpy.mock.calls[0][0];
        expect(query).toContain('entity_id = $1');
        expect(query).toContain('is_publicly_accessible = $2');
      });

      it('should filter by perceptual hash', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.queryContentRegistrations({
          perceptual_hash_soft: 'soft-hash',
        });

        const query = poolQuerySpy.mock.calls[0][0];
        expect(query).toContain('perceptual_hash_soft = $1');
      });
    });

    describe('findSimilarByPerceptualHash', () => {
      it('should find content by perceptual hash (soft)', async () => {
        const mockRows = [
          {
            id: 'uuid-123',
            entity_id: 'did:example:entity',
            custodian_id: 'did:example:custodian',
            content_hash: 'abc123',
            perceptual_hash_soft: 'soft-hash',
            storage_uri: 's3://bucket/key',
            dlr_id: 'did:cheqd:resource:123',
            resource_id: 'resource-123',
            is_publicly_accessible: false,
            registered_at: new Date(),
            created_at: new Date(),
            updated_at: new Date(),
          },
        ];

        poolQuerySpy.mockResolvedValueOnce({ rows: mockRows });

        const results = await service.findSimilarByPerceptualHash('soft-hash', 'soft');

        expect(results).toHaveLength(1);
        // Updated to use Hamming distance function instead of exact match
        expect(poolQuerySpy).toHaveBeenCalledWith(
          expect.stringContaining('hamming_distance'),
          expect.arrayContaining(['soft-hash', 8, expect.any(Number)])
        );
      });

      it('should find content by perceptual hash (medium)', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.findSimilarByPerceptualHash('medium-hash', 'medium');

        const query = poolQuerySpy.mock.calls[0][0];
        // Updated to use Hamming distance function instead of exact match
        expect(query).toContain('hamming_distance');
        expect(query).toContain('perceptual_hash_medium');
      });

      it('should find content by perceptual hash (precise)', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.findSimilarByPerceptualHash('precise-hash', 'precise');

        const query = poolQuerySpy.mock.calls[0][0];
        // Updated to use Hamming distance function instead of exact match
        expect(query).toContain('hamming_distance');
        expect(query).toContain('perceptual_hash_precise');
      });
    });

    describe('deleteContentRegistration', () => {
      it('should delete a content registration', async () => {
        poolQuerySpy.mockResolvedValueOnce({ rows: [] });

        await service.deleteContentRegistration('uuid-123');

        expect(poolQuerySpy).toHaveBeenCalledWith(
          'DELETE FROM content_registration_index WHERE id = $1',
          ['uuid-123']
        );
      });
    });
  });
});

