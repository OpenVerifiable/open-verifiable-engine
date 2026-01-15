import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DIDResolutionService } from '../services/did-resolution-service.js';

// Mock fetch globally
global.fetch = vi.fn();

describe('DIDResolutionService', () => {
  let service: DIDResolutionService;

  beforeEach(() => {
    service = new DIDResolutionService();
    vi.clearAllMocks();
  });

  describe('resolveDID', () => {
    it('should resolve a valid DID', async () => {
      const mockDidDocument = {
        '@context': 'https://www.w3.org/ns/did/v1',
        id: 'did:web:example.com',
        service: [
          {
            id: 'did:web:example.com#storage',
            type: 'Storage',
            serviceEndpoint: 'https://storage.example.com',
          },
        ],
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ didDocument: mockDidDocument }),
      } as Response);

      const result = await service.resolveDID('did:web:example.com');

      expect(result.didDocument).toEqual(mockDidDocument);
      expect(result.error).toBeUndefined();
      // URL is encoded, so check for the encoded version or the base URL
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/did.*example\.com/),
        expect.objectContaining({
          headers: expect.objectContaining({
            Accept: 'application/did+ld+json,application/did+json',
          }),
        })
      );
    });

    it('should handle invalid DID format', async () => {
      const result = await service.resolveDID('invalid-did');

      expect(result.didDocument).toBeNull();
      expect(result.error).toContain('Invalid DID format');
    });

    it('should handle resolution errors', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      } as Response);

      const result = await service.resolveDID('did:web:example.com');

      expect(result.didDocument).toBeNull();
      expect(result.error).toContain('DID resolution failed');
    });

    it('should handle network errors', async () => {
      vi.mocked(global.fetch).mockRejectedValue(new Error('Network error'));

      const result = await service.resolveDID('did:web:example.com');

      expect(result.didDocument).toBeNull();
      expect(result.error).toContain('Network error');
    });

    it('should validate DID document ID matches', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          didDocument: {
            id: 'did:web:different.com',
          },
        }),
      } as Response);

      const result = await service.resolveDID('did:web:example.com');

      expect(result.didDocument).toBeNull();
      expect(result.error).toContain('DID document ID mismatch');
    });
  });

  describe('extractServiceEndpoints', () => {
    it('should extract service endpoints from DID document', () => {
      const didDocument = {
        id: 'did:web:example.com',
        service: [
          {
            id: '#storage',
            type: 'Storage',
            serviceEndpoint: 'https://storage.example.com',
          },
          {
            id: '#didcomm',
            type: 'DIDCommMessaging',
            serviceEndpoint: 'https://messaging.example.com',
          },
        ],
      };

      const endpoints = service.extractServiceEndpoints(didDocument);

      expect(endpoints).toHaveLength(2);
      expect(endpoints[0].type).toBe('Storage');
    });

    it('should handle missing service array', () => {
      const didDocument = {
        id: 'did:web:example.com',
      };

      const endpoints = service.extractServiceEndpoints(didDocument);

      expect(endpoints).toHaveLength(0);
    });

    it('should handle null DID document', () => {
      const endpoints = service.extractServiceEndpoints(null);

      expect(endpoints).toHaveLength(0);
    });
  });

  describe('extractStorageServiceEndpoints', () => {
    it('should extract storage service endpoints', () => {
      const didDocument = {
        id: 'did:web:example.com',
        service: [
          {
            id: '#storage',
            type: 'Storage',
            serviceEndpoint: 'https://storage.example.com',
          },
          {
            id: '#didcomm',
            type: 'DIDCommMessaging',
            serviceEndpoint: 'https://messaging.example.com',
          },
          {
            id: '#linked',
            type: 'LinkedResource',
            serviceEndpoint: 'https://linked.example.com',
          },
        ],
      };

      const endpoints = service.extractStorageServiceEndpoints(didDocument);

      expect(endpoints).toHaveLength(2);
      expect(endpoints[0].type).toBe('Storage');
      expect(endpoints[1].type).toBe('LinkedResource');
    });

    it('should handle case-insensitive type matching', () => {
      const didDocument = {
        id: 'did:web:example.com',
        service: [
          {
            id: '#storage',
            type: 'contentStorage',
            serviceEndpoint: 'https://storage.example.com',
          },
        ],
      };

      const endpoints = service.extractStorageServiceEndpoints(didDocument);

      expect(endpoints).toHaveLength(1);
    });
  });

  describe('constructContentUrl', () => {
    it('should construct content URL from DID and resource ID', async () => {
      const mockDidDocument = {
        id: 'did:web:example.com',
        service: [
          {
            id: '#storage',
            type: 'Storage',
            serviceEndpoint: 'https://storage.example.com',
          },
        ],
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ didDocument: mockDidDocument }),
      } as Response);

      const url = await service.constructContentUrl('did:web:example.com', 'resource123');

      expect(url).toBe('https://storage.example.com/resource123');
    });

    it('should handle missing storage endpoints', async () => {
      const mockDidDocument = {
        id: 'did:web:example.com',
        service: [
          {
            id: '#didcomm',
            type: 'DIDCommMessaging',
            serviceEndpoint: 'https://messaging.example.com',
          },
        ],
      };

      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ didDocument: mockDidDocument }),
      } as Response);

      const url = await service.constructContentUrl('did:web:example.com', 'resource123');

      expect(url).toBeNull();
    });

    it('should handle resolution failure', async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: false,
        status: 404,
      } as Response);

      const url = await service.constructContentUrl('did:web:example.com', 'resource123');

      expect(url).toBeNull();
    });
  });

  describe('resolveDIDs', () => {
    it('should resolve multiple DIDs in parallel', async () => {
      const mockDid1 = {
        id: 'did:web:example1.com',
        service: [],
      };
      const mockDid2 = {
        id: 'did:web:example2.com',
        service: [],
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ didDocument: mockDid1 }),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ didDocument: mockDid2 }),
        } as Response);

      const results = await service.resolveDIDs(['did:web:example1.com', 'did:web:example2.com']);

      expect(results.size).toBe(2);
      expect(results.get('did:web:example1.com')?.didDocument?.id).toBe('did:web:example1.com');
      expect(results.get('did:web:example2.com')?.didDocument?.id).toBe('did:web:example2.com');
    });
  });
});

