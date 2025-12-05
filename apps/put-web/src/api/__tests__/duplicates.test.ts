import { describe, it, expect, beforeEach, vi } from 'vitest';
import { searchDuplicates, type DuplicateSearchRequest, type DuplicateSearchResponse } from '../duplicates';

// Mock fetch globally
global.fetch = vi.fn();

describe('Duplicates API Client', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset environment variable
    import.meta.env.VITE_API_URL = baseUrl;
  });

  describe('searchDuplicates', () => {
    it('should search duplicates by asset hash', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test1',
            resourceId: 'res-123',
            assetHash: 'abc123',
            evidenceType: 'hash.match',
            similarity: 1.0,
            registeredAt: '2024-01-01T00:00:00Z',
            isPubliclyAccessible: true,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        assetHash: 'abc123',
      };

      const result = await searchDuplicates(request);

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/duplicates/search`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request),
        })
      );
    });

    it('should search duplicates by perceptual hash', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test2',
            resourceId: 'res-456',
            assetHash: 'def456',
            perceptualHashes: {
              soft: 'phash-soft',
              medium: 'phash-medium',
            },
            evidenceType: 'phash.similarity',
            similarity: 0.95,
            registeredAt: '2024-01-02T00:00:00Z',
            isPubliclyAccessible: false,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        perceptualHash: 'phash-soft',
        threshold: 0.9,
      };

      const result = await searchDuplicates(request);

      expect(result).toEqual(mockResponse);
      expect(result.matches[0].similarity).toBe(0.95);
    });

    it('should include verifyDLR option', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test3',
            resourceId: 'res-789',
            assetHash: 'ghi789',
            evidenceType: 'hash.match',
            similarity: 1.0,
            dlrVerified: true,
            dlrMetadata: { verified: true },
            registeredAt: '2024-01-03T00:00:00Z',
            isPubliclyAccessible: true,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        assetHash: 'ghi789',
        verifyDLR: true,
      };

      const result = await searchDuplicates(request);

      expect(result.matches[0].dlrVerified).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({ ...request, verifyDLR: true }),
        })
      );
    });

    it('should include resolveDIDs option', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test4',
            resourceId: 'res-101',
            assetHash: 'jkl012',
            evidenceType: 'hash.match',
            similarity: 1.0,
            serviceEndpoints: ['https://example.com/service'],
            contentUrl: 'https://example.com/content',
            registeredAt: '2024-01-04T00:00:00Z',
            isPubliclyAccessible: true,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        assetHash: 'jkl012',
        resolveDIDs: true,
      };

      const result = await searchDuplicates(request);

      expect(result.matches[0].serviceEndpoints).toBeDefined();
      expect(result.matches[0].contentUrl).toBeDefined();
    });

    it('should handle empty results', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [],
        count: 0,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        assetHash: 'nonexistent',
      };

      const result = await searchDuplicates(request);

      expect(result.matches).toEqual([]);
      expect(result.count).toBe(0);
    });

    it('should handle multiple matches', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test1',
            resourceId: 'res-1',
            assetHash: 'abc123',
            evidenceType: 'hash.match',
            similarity: 1.0,
            registeredAt: '2024-01-01T00:00:00Z',
            isPubliclyAccessible: true,
          },
          {
            did: 'did:key:test2',
            resourceId: 'res-2',
            assetHash: 'abc123',
            evidenceType: 'hash.match',
            similarity: 1.0,
            registeredAt: '2024-01-02T00:00:00Z',
            isPubliclyAccessible: false,
          },
        ],
        count: 2,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await searchDuplicates({ assetHash: 'abc123' });

      expect(result.matches).toHaveLength(2);
      expect(result.count).toBe(2);
    });

    it('should throw error on failed request', async () => {
      const errorResponse = { error: 'Invalid search parameters' };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: async () => errorResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        assetHash: '',
      };

      await expect(searchDuplicates(request)).rejects.toThrow('Invalid search parameters');
    });

    it('should throw error on network failure', async () => {
      vi.mocked(global.fetch).mockRejectedValueOnce(new Error('Network error'));

      await expect(searchDuplicates({ assetHash: 'test' })).rejects.toThrow();
    });

    it('should handle threshold parameter', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test5',
            resourceId: 'res-202',
            assetHash: 'mno345',
            evidenceType: 'phash.similarity',
            similarity: 0.92,
            registeredAt: '2024-01-05T00:00:00Z',
            isPubliclyAccessible: true,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const request: DuplicateSearchRequest = {
        perceptualHash: 'phash-test',
        threshold: 0.9,
      };

      const result = await searchDuplicates(request);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({ ...request, threshold: 0.9 }),
        })
      );
    });

    it('should handle matches with public URLs', async () => {
      const mockResponse: DuplicateSearchResponse = {
        matches: [
          {
            did: 'did:key:test6',
            resourceId: 'res-303',
            assetHash: 'pqr678',
            evidenceType: 'hash.match',
            similarity: 1.0,
            publicUrl: 'https://public.example.com/content',
            storageUri: 's3://bucket/key',
            registeredAt: '2024-01-06T00:00:00Z',
            isPubliclyAccessible: true,
          },
        ],
        count: 1,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await searchDuplicates({ assetHash: 'pqr678' });

      expect(result.matches[0].publicUrl).toBe('https://public.example.com/content');
      expect(result.matches[0].storageUri).toBe('s3://bucket/key');
    });
  });
});

