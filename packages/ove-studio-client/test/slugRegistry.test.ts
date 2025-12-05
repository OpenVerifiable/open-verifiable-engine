/**
 * Tests for SlugRegistry utilities
 */

import { describe, it, expect, vi } from 'vitest';
import {
  loadSlugRegistry,
  type SlugRegistry,
  type SlugRegistryEntry,
  type SlugRegistryEntryResource
} from '../src/slugRegistry.js';
import type { ResourceResolver } from '../src/resolver.js';

describe('SlugRegistry', () => {
  describe('loadSlugRegistry', () => {
    it('should load slug registry from resolver', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: [
          {
            slug: 'test-page',
            pageDid: 'did:cheqd:testnet:page123',
            resources: [
              { id: 'resource1', type: 'vc-creativework-v1' }
            ],
            canonical: true,
            updatedAt: '2024-01-01T00:00:00Z'
          }
        ]
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root123', mockResolver);

      expect(result).toEqual(mockRegistry);
      expect(mockResolver.resolve).toHaveBeenCalledWith(
        'did:cheqd:testnet:root123;resource=SlugRegistry@v1'
      );
    });

    it('should handle registry with multiple entries', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: [
          {
            slug: 'page1',
            pageDid: 'did:cheqd:testnet:page1',
            resources: [{ id: 'r1', type: 'vc-creativework-v1' }]
          },
          {
            slug: 'page2',
            pageDid: 'did:cheqd:testnet:page2',
            resources: [{ id: 'r2', type: 'vc-creativework-v1' }],
            canonical: true
          }
        ]
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root', mockResolver);

      expect(result.entries).toHaveLength(2);
      expect(result.entries[0].slug).toBe('page1');
      expect(result.entries[1].slug).toBe('page2');
    });

    it('should handle registry with empty entries', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: []
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root', mockResolver);

      expect(result.entries).toHaveLength(0);
      expect(result.version).toBe('1.0');
    });

    it('should handle entry with multiple resources', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: [
          {
            slug: 'multi-resource',
            pageDid: 'did:cheqd:testnet:page123',
            resources: [
              { id: 'resource1', type: 'vc-creativework-v1' },
              { id: 'resource2', type: 'schema-v1' },
              { id: 'resource3', type: 'ui-schema-v1' }
            ]
          }
        ]
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root', mockResolver);

      expect(result.entries[0].resources).toHaveLength(3);
      expect(result.entries[0].resources[0].type).toBe('vc-creativework-v1');
      expect(result.entries[0].resources[1].type).toBe('schema-v1');
    });

    it('should handle entry without canonical flag', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: [
          {
            slug: 'non-canonical',
            pageDid: 'did:cheqd:testnet:page123',
            resources: [{ id: 'r1', type: 'vc-creativework-v1' }]
            // canonical is optional
          }
        ]
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root', mockResolver);

      expect(result.entries[0].canonical).toBeUndefined();
    });

    it('should handle entry without updatedAt', async () => {
      const mockRegistry: SlugRegistry = {
        version: '1.0',
        entries: [
          {
            slug: 'no-timestamp',
            pageDid: 'did:cheqd:testnet:page123',
            resources: [{ id: 'r1', type: 'vc-creativework-v1' }]
            // updatedAt is optional
          }
        ]
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockRegistry
        })
      };

      const result = await loadSlugRegistry('did:cheqd:testnet:root', mockResolver);

      expect(result.entries[0].updatedAt).toBeUndefined();
    });

    it('should propagate resolver errors', async () => {
      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockRejectedValue(new Error('Resolver error'))
      };

      await expect(
        loadSlugRegistry('did:cheqd:testnet:root', mockResolver)
      ).rejects.toThrow('Resolver error');
    });

    it('should construct correct resource URI', async () => {
      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: { version: '1.0', entries: [] }
        })
      };

      await loadSlugRegistry('did:cheqd:mainnet:my-did', mockResolver);

      expect(mockResolver.resolve).toHaveBeenCalledWith(
        'did:cheqd:mainnet:my-did;resource=SlugRegistry@v1'
      );
    });
  });
});

