import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DLRVerificationService } from '../services/dlr-verification-service.js';
import { CheqdStudioClient } from '@ove/studio-client';

describe('DLRVerificationService', () => {
  let service: DLRVerificationService;
  let mockStudioClient: Record<string, unknown>;

  beforeEach(() => {
    mockStudioClient = {
      getResource: vi.fn(),
    };
    service = new DLRVerificationService({
      studioClient: mockStudioClient as unknown as CheqdStudioClient,
    });
  });

  describe('verifyDLR', () => {
    it('should verify existing DLR', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      vi.mocked(mockStudioClient.getResource as any).mockResolvedValue({
        resources: [
          {
            resourceId: 'resource456',
            name: 'test-resource',
            type: 'content-registration',
            version: '1.0',
            data: 'base64data',
          },
        ],
      });

      const result = await service.verifyDLR(dlrId);

      expect(result.exists).toBe(true);
      expect(result.metadata?.resourceId).toBe('resource456');
      expect(result.metadata?.name).toBe('test-resource');
      expect(mockStudioClient.getResource).toHaveBeenCalledWith(
        'did:cheqd:testnet:collection123',
        'resource456',
        undefined
      );
    });

    it('should return false for non-existent DLR', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      vi.mocked(mockStudioClient.getResource as any).mockResolvedValue({
        resources: [],
      });

      const result = await service.verifyDLR(dlrId);

      expect(result.exists).toBe(false);
      expect(result.error).toContain('Resource not found');
    });

    it('should handle invalid DLR ID format', async () => {
      const dlrId = 'invalid-format';
      const result = await service.verifyDLR(dlrId);

      expect(result.exists).toBe(false);
      expect(result.error).toContain('Invalid DLR ID format');
    });

    it('should handle DLR ID without resource ID', async () => {
      const dlrId = 'did:cheqd:testnet:collection123';
      const result = await service.verifyDLR(dlrId);

      expect(result.exists).toBe(false);
      expect(result.error).toContain('Invalid DLR ID format');
    });

    it('should handle API errors gracefully', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      vi.mocked(mockStudioClient.getResource as any).mockRejectedValue(new Error('Network error'));

      const result = await service.verifyDLR(dlrId);

      expect(result.exists).toBe(false);
      expect(result.error).toContain('Network error');
    });
  });

  describe('verifyDLRBatch', () => {
    it('should verify multiple DLRs in parallel', async () => {
      const dlrIds = [
        'did:cheqd:testnet:collection123/resource1',
        'did:cheqd:testnet:collection123/resource2',
      ];

      vi.mocked(mockStudioClient.getResource as any)
        .mockResolvedValueOnce({
          resources: [{ resourceId: 'resource1', name: 'resource-1' }],
        })
        .mockResolvedValueOnce({
          resources: [{ resourceId: 'resource2', name: 'resource-2' }],
        });

      const results = await service.verifyDLRBatch(dlrIds);

      expect(results.size).toBe(2);
      expect(results.get(dlrIds[0])?.exists).toBe(true);
      expect(results.get(dlrIds[1])?.exists).toBe(true);
    });

    it('should handle mixed success and failure', async () => {
      const dlrIds = [
        'did:cheqd:testnet:collection123/resource1',
        'did:cheqd:testnet:collection123/resource2',
      ];

      vi.mocked(mockStudioClient.getResource as any)
        .mockResolvedValueOnce({
          resources: [{ resourceId: 'resource1' }],
        })
        .mockResolvedValueOnce({
          resources: [],
        });

      const results = await service.verifyDLRBatch(dlrIds);

      expect(results.get(dlrIds[0])?.exists).toBe(true);
      expect(results.get(dlrIds[1])?.exists).toBe(false);
    });
  });

  describe('verifyDLRWithIndex', () => {
    it('should verify DLR and match index metadata', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      const dlrData = {
        content_hash: 'abc123',
        entity_id: 'did:web:test',
        storage_uri: 's3://bucket/key',
      };

      vi.mocked(mockStudioClient.getResource as any).mockResolvedValue({
        resources: [
          {
            resourceId: 'resource456',
            data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
          },
        ],
      });

      const result = await service.verifyDLRWithIndex(dlrId, {
        content_hash: 'abc123',
        entity_id: 'did:web:test',
        storage_uri: 's3://bucket/key',
      });

      expect(result.exists).toBe(true);
      expect(result.matches).toBe(true);
    });

    it('should detect mismatched metadata', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      const dlrData = {
        content_hash: 'abc123',
        entity_id: 'did:web:test',
      };

      vi.mocked(mockStudioClient.getResource as any).mockResolvedValue({
        resources: [
          {
            resourceId: 'resource456',
            data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
          },
        ],
      });

      const result = await service.verifyDLRWithIndex(dlrId, {
        content_hash: 'different-hash',
      });

      expect(result.exists).toBe(true);
      expect(result.matches).toBe(false);
    });

    it('should handle missing DLR data', async () => {
      const dlrId = 'did:cheqd:testnet:collection123/resource456';
      vi.mocked(mockStudioClient.getResource as any).mockResolvedValue({
        resources: [
          {
            resourceId: 'resource456',
            // No data field
          },
        ],
      });

      const result = await service.verifyDLRWithIndex(dlrId, {
        content_hash: 'abc123',
      });

      expect(result.exists).toBe(true);
      expect(result.matches).toBe(false);
    });
  });
});




