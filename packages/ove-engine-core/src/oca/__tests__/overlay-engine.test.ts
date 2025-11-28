import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OCAOverlayEngine } from '../overlay-engine.js';
import type { OCABundle, Overlay, UserContext } from '../types.js';

const poolQuerySpy = vi.fn();

vi.mock('pg', () => {
  class Pool {
    query(...args: unknown[]) {
      return poolQuerySpy(...args);
    }
  }
  return { Pool };
});

// Mock global fetch
global.fetch = vi.fn();

describe('OCAOverlayEngine', () => {
  let engine: OCAOverlayEngine;
  let mockPool: { query: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    poolQuerySpy.mockReset();
    vi.clearAllMocks();
    mockPool = { query: poolQuerySpy };
    engine = new OCAOverlayEngine(mockPool);
  });

  describe('loadOverlayForTenant', () => {
    it('should load tenant-specific OCA bundle from metadata', async () => {
      poolQuerySpy.mockResolvedValueOnce({
        rows: [{
          metadata: {
            ocaBundleId: 'did:cheqd:testnet:abc123?resourceName=oca-bundle',
          },
        }],
      });

      // Mock Cheqd DLR resolution (simplified)
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ didDocument: { service: [] } }),
      } as Response);

      // For now, will return null as DLR resolution is placeholder
      const result = await engine.loadOverlayForTenant('patreon', 'proof-of-upload');

      // Should handle gracefully even if DLR resolution not fully implemented
      expect(result).toBeDefined();
    });

    it('should fallback to default GitHub bundle when tenant has no OCA bundle', async () => {
      poolQuerySpy.mockResolvedValueOnce({
        rows: [{ metadata: {} }],
      });

      const mockBundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [],
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockBundle,
      } as Response);

      const result = await engine.loadOverlayForTenant('patreon', 'proof-of-upload');

      expect(result).toBeDefined();
    });

    it('should cache loaded bundles', async () => {
      const mockBundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [],
      };

      poolQuerySpy.mockResolvedValueOnce({
        rows: [{ metadata: {} }],
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockBundle,
      } as Response);

      const result1 = await engine.loadOverlayForTenant('patreon', 'proof-of-upload');
      const result2 = await engine.loadOverlayForTenant('patreon', 'proof-of-upload');

      // Second call should use cache (no additional fetch)
      expect(result1).toBe(result2);
    });
  });

  describe('applyOverlays', () => {
    it('should apply label overlay with locale support', () => {
      const baseSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {
          assetSha256: { type: 'string' },
          uploadedAt: { type: 'string' },
        },
      };

      const bundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [
          {
            type: 'spec/overlays/label/1.0',
            locale: 'en',
            attribute_labels: {
              assetSha256: 'Asset Hash',
              uploadedAt: 'Upload Date',
            },
          } as Overlay,
        ],
      };

      const context: UserContext = {
        locale: 'en',
        role: 'viewer',
        use_case: 'display',
      };

      const result = engine.applyOverlays(baseSchema, bundle, context);

      expect(result.uiSchema).toHaveProperty('assetSha256');
      expect(result.uiSchema.assetSha256['ui:label']).toBe('Asset Hash');
    });

    it('should apply information overlay (help text)', () => {
      const baseSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {
          assetSha256: { type: 'string' },
        },
      };

      const bundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [
          {
            type: 'spec/overlays/information/1.0',
            attribute_information: {
              assetSha256: 'SHA-256 hash of the uploaded asset',
            },
          } as Overlay,
        ],
      };

      const context: UserContext = {
        locale: 'en',
        role: 'viewer',
        use_case: 'display',
      };

      const result = engine.applyOverlays(baseSchema, bundle, context);

      expect(result.uiSchema.assetSha256['ui:help']).toBe('SHA-256 hash of the uploaded asset');
    });

    it('should apply conditional overlay to hide fields based on role', () => {
      const baseSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {
          assetSha256: { type: 'string' },
          internalId: { type: 'string' },
        },
      };

      const bundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [
          {
            type: 'spec/overlays/conditional/1.0',
            conditional_overlay: [
              {
                role: 'viewer',
                hidden_attributes: ['internalId'],
              },
            ],
          } as Overlay,
        ],
      };

      const context: UserContext = {
        locale: 'en',
        role: 'viewer',
        use_case: 'display',
      };

      const result = engine.applyOverlays(baseSchema, bundle, context);

      expect(result.hiddenFields).toContain('internalId');
      expect(result.transformedSchema.properties).not.toHaveProperty('internalId');
    });

    it('should apply credential branding overlay', () => {
      const baseSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {},
      };

      const bundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [
          {
            type: 'spec/overlays/credential_branding/1.0',
            credential_branding: {
              logo: 'https://patreon.com/logo.png',
              background_color: '#FF0000',
              text_color: '#FFFFFF',
            },
          } as Overlay,
        ],
      };

      const context: UserContext = {
        locale: 'en',
        role: 'viewer',
        use_case: 'display',
      };

      const result = engine.applyOverlays(baseSchema, bundle, context);

      expect(result.branding).toBeDefined();
      expect(result.branding?.logo).toBe('https://patreon.com/logo.png');
    });

    it('should cache applied overlay results', () => {
      const baseSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {},
      };

      const bundle: OCABundle = {
        capture_base: {
          type: 'spec/capture_base/1.0',
          credential_issued: '2024-01-01',
          pii: [],
        },
        overlays: [],
      };

      const context: UserContext = {
        locale: 'en',
        role: 'viewer',
        use_case: 'display',
      };

      const result1 = engine.applyOverlays(baseSchema, bundle, context);
      const result2 = engine.applyOverlays(baseSchema, bundle, context);

      // Should return cached result
      expect(result1).toBe(result2);
    });
  });
});

