/**
 * Tests for PageBundle utilities
 */

import { describe, it, expect, vi } from 'vitest';
import {
  loadPageBundle,
  type PageBundle
} from '../src/pageBundle.js';
import type { ResourceResolver } from '../src/resolver.js';

describe('PageBundle', () => {
  describe('loadPageBundle', () => {
    it('should load page bundle with VC only', async () => {
      const mockVc = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential', 'CreativeWork'],
        credentialSubject: {
          id: 'test-page'
        }
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({
          data: mockVc
        })
      };

      const result = await loadPageBundle(
        'did:cheqd:testnet:page123',
        mockResolver
      );

      expect(result.pageDid).toBe('did:cheqd:testnet:page123');
      expect(result.vc).toEqual(mockVc);
      expect(result.schema).toBeUndefined();
      expect(result.uiSchema).toBeUndefined();
      expect(mockResolver.resolve).toHaveBeenCalledWith(
        'did:cheqd:testnet:page123;resource=vc-creativework-v1'
      );
    });

    it('should load page bundle with VC, schema, and uiSchema when rootDid provided', async () => {
      const mockVc = { type: 'VerifiableCredential' };
      const mockSchema = {
        type: 'object',
        properties: {
          title: { type: 'string' }
        }
      };
      const mockUiSchema = {
        title: {
          'ui:widget': 'textarea'
        }
      };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn()
          .mockResolvedValueOnce({ data: mockVc })
          .mockResolvedValueOnce({ data: mockSchema })
          .mockResolvedValueOnce({ data: mockUiSchema })
      };

      const result = await loadPageBundle(
        'did:cheqd:testnet:page123',
        mockResolver,
        { rootDid: 'did:cheqd:testnet:root456' }
      );

      expect(result.pageDid).toBe('did:cheqd:testnet:page123');
      expect(result.vc).toEqual(mockVc);
      expect(result.schema).toEqual(mockSchema);
      expect(result.uiSchema).toEqual(mockUiSchema);

      expect(mockResolver.resolve).toHaveBeenCalledTimes(3);
      expect(mockResolver.resolve).toHaveBeenNthCalledWith(
        1,
        'did:cheqd:testnet:page123;resource=vc-creativework-v1'
      );
      expect(mockResolver.resolve).toHaveBeenNthCalledWith(
        2,
        'did:cheqd:testnet:root456;resource=PageContent@1.0'
      );
      expect(mockResolver.resolve).toHaveBeenNthCalledWith(
        3,
        'did:cheqd:testnet:root456;resource=PageContent.ui@1.0'
      );
    });

    it('should handle resolver errors for VC', async () => {
      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockRejectedValue(new Error('VC not found'))
      };

      await expect(
        loadPageBundle('did:cheqd:testnet:page123', mockResolver)
      ).rejects.toThrow('VC not found');
    });

    it('should handle resolver errors for schema when rootDid provided', async () => {
      const mockVc = { type: 'VerifiableCredential' };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn()
          .mockResolvedValueOnce({ data: mockVc })
          .mockRejectedValueOnce(new Error('Schema not found'))
      };

      await expect(
        loadPageBundle(
          'did:cheqd:testnet:page123',
          mockResolver,
          { rootDid: 'did:cheqd:testnet:root456' }
        )
      ).rejects.toThrow('Schema not found');
    });

    it('should handle resolver errors for uiSchema when rootDid provided', async () => {
      const mockVc = { type: 'VerifiableCredential' };
      const mockSchema = { type: 'object' };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn()
          .mockResolvedValueOnce({ data: mockVc })
          .mockResolvedValueOnce({ data: mockSchema })
          .mockRejectedValueOnce(new Error('UISchema not found'))
      };

      await expect(
        loadPageBundle(
          'did:cheqd:testnet:page123',
          mockResolver,
          { rootDid: 'did:cheqd:testnet:root456' }
        )
      ).rejects.toThrow('UISchema not found');
    });

    it('should not load schema/uiSchema when rootDid not provided', async () => {
      const mockVc = { type: 'VerifiableCredential' };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({ data: mockVc })
      };

      const result = await loadPageBundle(
        'did:cheqd:testnet:page123',
        mockResolver
      );

      expect(result.schema).toBeUndefined();
      expect(result.uiSchema).toBeUndefined();
      expect(mockResolver.resolve).toHaveBeenCalledTimes(1);
    });

    it('should handle empty opts object', async () => {
      const mockVc = { type: 'VerifiableCredential' };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({ data: mockVc })
      };

      const result = await loadPageBundle(
        'did:cheqd:testnet:page123',
        mockResolver,
        {}
      );

      expect(result.vc).toEqual(mockVc);
      expect(result.schema).toBeUndefined();
    });

    it('should handle different DID formats', async () => {
      const mockVc = { type: 'VerifiableCredential' };

      const mockResolver: ResourceResolver = {
        resolve: vi.fn().mockResolvedValue({ data: mockVc })
      };

      const result = await loadPageBundle(
        'did:peer:2.Ez6LSbysY2xFMRpGMhb7tFTmxpeHm2HaHktNQLt2N7q4mxd9M',
        mockResolver
      );

      expect(result.pageDid).toBe('did:peer:2.Ez6LSbysY2xFMRpGMhb7tFTmxpeHm2HaHktNQLt2N7q4mxd9M');
      expect(mockResolver.resolve).toHaveBeenCalledWith(
        'did:peer:2.Ez6LSbysY2xFMRpGMhb7tFTmxpeHm2HaHktNQLt2N7q4mxd9M;resource=vc-creativework-v1'
      );
    });
  });
});

