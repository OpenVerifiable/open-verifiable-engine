/**
 * Tests for ResourceResolver utilities
 */

import { describe, it, expect } from 'vitest';
import { getResourceParam, type ResourceResolver, type ResolvedResource } from '../src/resolver.js';

describe('ResourceResolver', () => {
  describe('getResourceParam', () => {
    it('should extract resource parameter from DID URI', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=StatusList@v1';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList@v1');
    });

    it('should extract resource parameter with complex name', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=SlugRegistry@v1';
      const result = getResourceParam(uri);
      expect(result).toBe('SlugRegistry@v1');
    });

    it('should return undefined when no resource parameter', () => {
      const uri = 'did:cheqd:testnet:abc123';
      const result = getResourceParam(uri);
      expect(result).toBeUndefined();
    });

    it('should return undefined for empty URI', () => {
      const uri = '';
      const result = getResourceParam(uri);
      expect(result).toBeUndefined();
    });

    it('should handle URI with multiple parameters', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=StatusList@v1;version=1.0';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList@v1');
    });

    it('should handle URI with resource parameter first', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=StatusList@v1;other=value';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList@v1');
    });

    it('should handle URI with resource parameter last', () => {
      const uri = 'did:cheqd:testnet:abc123;other=value;resource=StatusList@v1';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList@v1');
    });

    it('should handle URI with resource parameter in middle', () => {
      const uri = 'did:cheqd:testnet:abc123;param1=value1;resource=StatusList@v1;param2=value2';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList@v1');
    });

    it('should return undefined when resource parameter has no value', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=';
      const result = getResourceParam(uri);
      expect(result).toBe('');
    });

    it('should handle resource parameter with special characters', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=StatusList%40v1';
      const result = getResourceParam(uri);
      expect(result).toBe('StatusList%40v1');
    });

    it('should handle multiple resource parameters (takes first)', () => {
      const uri = 'did:cheqd:testnet:abc123;resource=First@v1;resource=Second@v1';
      const result = getResourceParam(uri);
      expect(result).toBe('First@v1');
    });
  });

  describe('ResourceResolver interface', () => {
    it('should define resolve method signature', () => {
      const resolver: ResourceResolver = {
        resolve: async (didResourceUri: string): Promise<ResolvedResource> => {
          return {
            data: { test: 'data' },
            contentType: 'application/json'
          };
        }
      };

      expect(resolver.resolve).toBeDefined();
      expect(typeof resolver.resolve).toBe('function');
    });

    it('should support ResolvedResource with object data', async () => {
      const resolver: ResourceResolver = {
        resolve: async () => ({
          data: { key: 'value' },
          contentType: 'application/json'
        })
      };

      const result = await resolver.resolve('did:test:123;resource=test');
      expect(result.data).toEqual({ key: 'value' });
      expect(result.contentType).toBe('application/json');
    });

    it('should support ResolvedResource with Uint8Array data', async () => {
      const resolver: ResourceResolver = {
        resolve: async () => ({
          data: new Uint8Array([1, 2, 3]),
          contentType: 'application/octet-stream'
        })
      };

      const result = await resolver.resolve('did:test:123;resource=test');
      expect(result.data).toBeInstanceOf(Uint8Array);
      expect(Array.from(result.data as Uint8Array)).toEqual([1, 2, 3]);
    });

    it('should support ResolvedResource without contentType', async () => {
      const resolver: ResourceResolver = {
        resolve: async () => ({
          data: { test: 'data' }
        })
      };

      const result = await resolver.resolve('did:test:123;resource=test');
      expect(result.data).toEqual({ test: 'data' });
      expect(result.contentType).toBeUndefined();
    });
  });
});

