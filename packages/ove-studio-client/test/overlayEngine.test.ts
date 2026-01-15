/**
 * Tests for OCA Overlay Engine
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OCAOverlayEngine } from '../src/oca/overlayEngine.js';
import type {
  OCABundle,
  UserContext,
  Overlay,
  CredentialBranding,
} from '../src/oca/types.js';

// Mock fetch
global.fetch = vi.fn();

describe('OCAOverlayEngine', () => {
  let engine: OCAOverlayEngine;

  const mockOCABundle: OCABundle = {
    capture_base: {
      '@context': 'https://schema.org',
      type: 'CaptureBase',
      classification: 'PII',
      attributes: {
        name: 'Text',
        email: 'Text',
        age: 'Number',
      },
      flagged_attributes: ['email'],
    },
    overlays: [
      {
        '@context': 'https://schema.org',
        type: 'spec/overlays/label/1.0',
        capture_base: 'test-base',
        attribute_labels: {
          name: 'Full Name',
          email: 'Email Address',
          age: 'Age',
        },
      },
      {
        '@context': 'https://schema.org',
        type: 'spec/overlays/information/1.0',
        capture_base: 'test-base',
        attribute_information: {
          name: 'Enter your full legal name',
          email: 'Your email address for verification',
        },
      },
      {
        '@context': 'https://schema.org',
        type: 'spec/overlays/format/1.0',
        capture_base: 'test-base',
        attribute_formats: {
          email: 'email',
          age: 'number',
        },
      },
      {
        '@context': 'https://schema.org',
        type: 'spec/overlays/credential_branding/1.0',
        capture_base: 'test-base',
        credential_branding: {
          logo: 'https://example.com/logo.png',
          primary_background_color: '#FF0000',
          secondary_background_color: '#00FF00',
          primary_attribute: 'name',
          secondary_attribute: 'email',
          issued_date_attribute: 'issuedDate',
        },
      },
    ],
  };

  const mockConditionalBundle: OCABundle = {
    ...mockOCABundle,
    overlays: [
      ...mockOCABundle.overlays,
      {
        '@context': 'https://schema.org',
        type: 'spec/overlays/conditional/1.0',
        capture_base: 'test-base',
        conditional_overlay: [
          {
            attribute_name: 'role',
            condition: 'role:creator',
            hidden_attributes: ['email'],
            required_attributes: ['name'],
          },
          {
            attribute_name: 'role',
            condition: 'role:institution',
            hidden_attributes: ['age'],
            required_attributes: ['email'],
          },
        ],
      },
    ],
  };

  const baseSchema = {
    $id: 'https://example.com/schema.json',
    type: 'object',
    properties: {
      name: { type: 'string' },
      email: { type: 'string' },
      age: { type: 'number' },
    },
  };

  const defaultContext: UserContext = {
    role: 'consumer',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en-US',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new OCAOverlayEngine();
  });

  describe('constructor', () => {
    it('should create engine with default config', () => {
      const defaultEngine = new OCAOverlayEngine();
      expect(defaultEngine).toBeInstanceOf(OCAOverlayEngine);
    });

    it('should create engine with custom config', () => {
      const customEngine = new OCAOverlayEngine({
        cache: false,
        timeout: 5000,
        verifySignature: true,
        fallbackToGitHub: false,
      });
      expect(customEngine).toBeInstanceOf(OCAOverlayEngine);
    });

    it('should merge partial config with defaults', () => {
      const partialEngine = new OCAOverlayEngine({
        timeout: 20000,
      });
      expect(partialEngine).toBeInstanceOf(OCAOverlayEngine);
    });
  });

  describe('loadOverlayBundle', () => {
    it('should return cached bundle if available', async () => {
      const schemaId = 'https://example.com/schema.json';
      
      // First load
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockOCABundle,
      });

      const firstResult = await engine.loadOverlayBundle(schemaId);
      expect(firstResult).toEqual(mockOCABundle);
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // Second load should use cache
      const secondResult = await engine.loadOverlayBundle(schemaId);
      expect(secondResult).toEqual(mockOCABundle);
      expect(global.fetch).toHaveBeenCalledTimes(1); // Still 1, cache used
    });

    it('should load bundle from DLR', async () => {
      const schemaId = 'https://example.com/schema.json';
      
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockOCABundle,
      });

      const result = await engine.loadOverlayBundle(schemaId);
      
      expect(result).toEqual(mockOCABundle);
      expect(global.fetch).toHaveBeenCalledWith(
        `${schemaId};resource=oca-bundle`,
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });

    it('should fallback to GitHub when DLR fails', async () => {
      const schemaId = 'https://example.com/test-schema/schema.json';
      
      // DLR fails
      (global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

      // GitHub succeeds
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockOCABundle,
      });

      const result = await engine.loadOverlayBundle(schemaId);
      
      expect(result).toEqual(mockOCABundle);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(global.fetch).toHaveBeenNthCalledWith(
        2,
        'https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/test-schema/oca-bundle.json',
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });

    it('should not fallback to GitHub when fallbackToGitHub is false', async () => {
      const noFallbackEngine = new OCAOverlayEngine({
        fallbackToGitHub: false,
      });
      
      const schemaId = 'https://example.com/schema.json';
      
      (global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

      const result = await noFallbackEngine.loadOverlayBundle(schemaId);
      
      expect(result).toBeNull();
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('should return null when bundle validation fails', async () => {
      const schemaId = 'https://example.com/schema.json';
      const invalidBundle = {
        capture_base: { type: 'InvalidType' },
        overlays: [],
      };
      
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => invalidBundle,
      });

      const result = await engine.loadOverlayBundle(schemaId);
      
      expect(result).toBeNull();
    });

    it('should handle fetch errors gracefully', async () => {
      const schemaId = 'https://example.com/schema.json';
      
      (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

      const result = await engine.loadOverlayBundle(schemaId);
      
      expect(result).toBeNull();
    });

    it('should handle timeout errors', async () => {
      const schemaId = 'https://example.com/schema.json';
      const timeoutEngine = new OCAOverlayEngine({ timeout: 10 });
      
      // Mock fetch to reject with AbortError when aborted
      (global.fetch as any).mockImplementationOnce((url: string, options: any) => {
        // Immediately abort the signal to simulate timeout
        setTimeout(() => {
          if (options?.signal) {
            options.signal.dispatchEvent(new Event('abort'));
          }
        }, 0);
        
        return new Promise((resolve, reject) => {
          // Simulate a slow response
          setTimeout(() => {
            const abortError = new Error('The operation was aborted');
            abortError.name = 'AbortError';
            reject(abortError);
          }, 50);
        });
      });

      const result = await timeoutEngine.loadOverlayBundle(schemaId);
      
      expect(result).toBeNull();
    });

    it('should not cache when cache is disabled', async () => {
      const noCacheEngine = new OCAOverlayEngine({ cache: false });
      const schemaId = 'https://example.com/schema.json';
      
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => mockOCABundle,
      });

      await noCacheEngine.loadOverlayBundle(schemaId);
      await noCacheEngine.loadOverlayBundle(schemaId);
      
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('applyOverlays', () => {
    it('should apply all overlay types', () => {
      const result = engine.applyOverlays(baseSchema, mockOCABundle, defaultContext);

      expect(result.uiSchema).toBeDefined();
      expect(result.branding).toBeDefined();
      expect(result.transformedSchema).toBeDefined();
      expect(result.hiddenFields).toEqual([]);
      expect(result.requiredFields).toEqual([]);
    });

    it('should cache applied overlays', () => {
      const context1: UserContext = { ...defaultContext, role: 'creator' };
      
      const result1 = engine.applyOverlays(baseSchema, mockOCABundle, context1);
      const result2 = engine.applyOverlays(baseSchema, mockOCABundle, context1);

      expect(result1).toBe(result2); // Same reference from cache
    });

    it('should not cache when cache is disabled', () => {
      const noCacheEngine = new OCAOverlayEngine({ cache: false });
      const context1: UserContext = { ...defaultContext, role: 'creator' };
      
      const result1 = noCacheEngine.applyOverlays(baseSchema, mockOCABundle, context1);
      const result2 = noCacheEngine.applyOverlays(baseSchema, mockOCABundle, context1);

      expect(result1).not.toBe(result2); // Different references
      expect(result1).toEqual(result2); // But same content
    });

    it('should apply label overlay', () => {
      const result = engine.applyOverlays(baseSchema, mockOCABundle, defaultContext);

      expect(result.uiSchema.name?.['ui:title']).toBe('Full Name');
      expect(result.uiSchema.email?.['ui:title']).toBe('Email Address');
      expect(result.uiSchema.age?.['ui:title']).toBe('Age');
    });

    it('should apply information overlay', () => {
      const result = engine.applyOverlays(baseSchema, mockOCABundle, defaultContext);

      expect(result.uiSchema.name?.['ui:description']).toBe('Enter your full legal name');
      expect(result.uiSchema.email?.['ui:description']).toBe('Your email address for verification');
    });

    it('should apply format overlay', () => {
      const result = engine.applyOverlays(baseSchema, mockOCABundle, defaultContext);

      expect(result.uiSchema.email?.['ui:format']).toBe('email');
      expect(result.uiSchema.age?.['ui:format']).toBe('number');
    });

    it('should apply credential branding overlay', () => {
      const result = engine.applyOverlays(baseSchema, mockOCABundle, defaultContext);

      expect(result.branding).toEqual({
        logo: 'https://example.com/logo.png',
        primary_background_color: '#FF0000',
        secondary_background_color: '#00FF00',
        primary_attribute: 'name',
        secondary_attribute: 'email',
        issued_date_attribute: 'issuedDate',
      });
    });

    it('should apply conditional overlay for creator role', () => {
      const creatorContext: UserContext = { ...defaultContext, role: 'creator' };
      const result = engine.applyOverlays(baseSchema, mockConditionalBundle, creatorContext);

      expect(result.hiddenFields).toContain('email');
      expect(result.requiredFields).toContain('name');
      expect(result.uiSchema.email?.['ui:widget']).toBe('hidden');
    });

    it('should apply conditional overlay for institution role', () => {
      const institutionContext: UserContext = { ...defaultContext, role: 'institution' };
      const result = engine.applyOverlays(baseSchema, mockConditionalBundle, institutionContext);

      expect(result.hiddenFields).toContain('age');
      expect(result.requiredFields).toContain('email');
      expect(result.uiSchema.age?.['ui:widget']).toBe('hidden');
    });

    it('should not apply conditional overlay for non-matching role', () => {
      const consumerContext: UserContext = { ...defaultContext, role: 'consumer' };
      const result = engine.applyOverlays(baseSchema, mockConditionalBundle, consumerContext);

      expect(result.hiddenFields).toEqual([]);
      expect(result.requiredFields).toEqual([]);
    });

    it('should handle schema without $id', () => {
      const schemaWithoutId = { ...baseSchema };
      // $id is optional in the schema type, so we can omit it
      const { $id, ...schemaWithoutIdField } = schemaWithoutId;

      const result = engine.applyOverlays(schemaWithoutIdField, mockOCABundle, defaultContext);

      expect(result).toBeDefined();
      // The transformed schema should match the input (without $id)
      // The function preserves the input schema structure
      expect(result.transformedSchema).toEqual(schemaWithoutIdField);
    });

    it('should deduplicate hidden and required fields', () => {
      const bundleWithDuplicates: OCABundle = {
        ...mockConditionalBundle,
        overlays: [
          ...mockConditionalBundle.overlays,
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/conditional/1.0',
            capture_base: 'test-base',
            conditional_overlay: [
              {
                attribute_name: 'role',
                condition: 'role:creator',
                hidden_attributes: ['email', 'name'],
                required_attributes: ['name', 'email'],
              },
            ],
          },
        ],
      };

      const creatorContext: UserContext = { ...defaultContext, role: 'creator' };
      const result = engine.applyOverlays(baseSchema, bundleWithDuplicates, creatorContext);

      expect(result.hiddenFields).toEqual(['email', 'name']);
      expect(result.requiredFields).toEqual(['name', 'email']);
    });
  });

  describe('getContextualLabel', () => {
    it('should transform labels for creator role', () => {
      const creatorContext: UserContext = { ...defaultContext, role: 'creator' };
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Asset Identifier',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, creatorContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Content Hash');
    });

    it('should transform labels for institution role', () => {
      const institutionContext: UserContext = { ...defaultContext, role: 'institution' };
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Content Hash',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, institutionContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Asset Identifier');
    });

    it('should transform labels for regulator role', () => {
      const regulatorContext: UserContext = { ...defaultContext, role: 'regulator' };
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Hash',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, regulatorContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Cryptographic Identifier');
    });

    it('should transform labels for consumer role', () => {
      const consumerContext: UserContext = { ...defaultContext, role: 'consumer' };
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Asset Identifier',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, consumerContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Item ID');
    });

    it('should return original label for unknown role', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Original Label',
            },
          },
        ],
      };

      // @ts-expect-error - testing with invalid role
      const invalidContext: UserContext = { ...defaultContext, role: 'unknown' };
      const result = engine.applyOverlays(baseSchema, bundle, invalidContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Original Label');
    });

    it('should handle multiple replacements in label', () => {
      const creatorContext: UserContext = { ...defaultContext, role: 'creator' };
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
            attribute_labels: {
              test: 'Asset Identifier Certificate',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, creatorContext);
      expect(result.uiSchema.test?.['ui:title']).toBe('Content Hash Badge');
    });
  });

  describe('validateOverlayBundle', () => {
    it('should validate valid bundle', () => {
      const result = engine.validateOverlayBundle(mockOCABundle);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should reject bundle with invalid capture base type', () => {
      const invalidBundle: OCABundle = {
        ...mockOCABundle,
        capture_base: {
          ...mockOCABundle.capture_base,
          type: 'InvalidType',
        },
      };

      const result = engine.validateOverlayBundle(invalidBundle);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid capture base type');
    });

    it('should reject bundle with invalid overlay type', () => {
      const invalidBundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'invalid/overlay/type' as any,
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.validateOverlayBundle(invalidBundle);
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Invalid overlay type'))).toBe(true);
    });

    it('should validate conditional overlay security', () => {
      const invalidConditionalBundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/conditional/1.0',
            capture_base: 'test-base',
            conditional_overlay: [
              {
                attribute_name: 'role',
                condition: 'role:institution',
                hidden_attributes: ['regulatory_info', 'compliance_metadata'],
                required_attributes: [],
              },
            ],
          },
        ],
      };

      const result = engine.validateOverlayBundle(invalidConditionalBundle);
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('compliance fields'))).toBe(true);
    });

    it('should allow conditional overlay without compliance fields', () => {
      const validConditionalBundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/conditional/1.0',
            capture_base: 'test-base',
            conditional_overlay: [
              {
                attribute_name: 'role',
                condition: 'role:institution',
                hidden_attributes: ['email', 'age'],
                required_attributes: ['name'],
              },
            ],
          },
        ],
      };

      const result = engine.validateOverlayBundle(validConditionalBundle);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should handle bundle without overlays', () => {
      const bundleWithoutOverlays: OCABundle = {
        capture_base: mockOCABundle.capture_base,
        overlays: [],
      };

      const result = engine.validateOverlayBundle(bundleWithoutOverlays);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });
  });

  describe('clearCache', () => {
    it('should clear overlay cache', async () => {
      const schemaId = 'https://example.com/schema.json';
      
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => mockOCABundle,
      });

      await engine.loadOverlayBundle(schemaId);
      engine.clearCache();
      
      // Should fetch again after clearing
      await engine.loadOverlayBundle(schemaId);
      
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should clear applied overlay cache', () => {
      const context: UserContext = { ...defaultContext, role: 'creator' };
      
      // First call - will cache
      const result0 = engine.applyOverlays(baseSchema, mockOCABundle, context);
      engine.clearCache();
      
      // After clearing, should not use old cache
      const result1 = engine.applyOverlays(baseSchema, mockOCABundle, context);
      const result2 = engine.applyOverlays(baseSchema, mockOCABundle, context);
      
      // result1 and result2 should be the same (new cache entry)
      expect(result1).toBe(result2);
      // But result0 should be different from result1 (cache was cleared)
      expect(result0).not.toBe(result1);
    });
  });

  describe('edge cases', () => {
    it('should handle overlay without attribute_labels', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/label/1.0',
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.uiSchema).toEqual({});
    });

    it('should handle overlay without attribute_information', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/information/1.0',
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.uiSchema).toEqual({});
    });

    it('should create new uiSchema entry when applying information overlay to new attribute', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/information/1.0',
            capture_base: 'test-base',
            attribute_information: {
              newField: 'This is a new field description',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.uiSchema.newField?.['ui:description']).toBe('This is a new field description');
    });

    it('should handle overlay without attribute_formats', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/format/1.0',
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.uiSchema).toEqual({});
    });

    it('should create new uiSchema entry when applying format overlay to new attribute', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/format/1.0',
            capture_base: 'test-base',
            attribute_formats: {
              newField: 'date',
            },
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.uiSchema.newField?.['ui:format']).toBe('date');
    });

    it('should handle overlay without credential_branding', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/credential_branding/1.0',
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.branding).toBeNull();
    });

    it('should handle conditional overlay without conditional_overlay', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/conditional/1.0',
            capture_base: 'test-base',
          },
        ],
      };

      const result = engine.applyOverlays(baseSchema, bundle, defaultContext);
      expect(result.hiddenFields).toEqual([]);
      expect(result.requiredFields).toEqual([]);
    });

    it('should handle empty bundle', () => {
      const emptyBundle: OCABundle = {
        capture_base: mockOCABundle.capture_base,
        overlays: [],
      };

      const result = engine.applyOverlays(baseSchema, emptyBundle, defaultContext);
      expect(result.uiSchema).toEqual({});
      expect(result.branding).toBeNull();
      expect(result.hiddenFields).toEqual([]);
      expect(result.requiredFields).toEqual([]);
    });

    it('should handle schema with nested properties', () => {
      const nestedSchema = {
        $id: 'https://example.com/nested-schema.json',
        type: 'object',
        properties: {
          user: {
            type: 'object',
            properties: {
              name: { type: 'string' },
            },
          },
        },
      };

      const result = engine.applyOverlays(nestedSchema, mockOCABundle, defaultContext);
      expect(result.transformedSchema).toEqual(nestedSchema);
    });

    it('should handle GitHub URL generation for various schema IDs', async () => {
      const testCases = [
        {
          schemaId: 'https://example.com/test-schema/schema.json',
          expected: 'https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/test-schema/oca-bundle.json',
        },
        {
          schemaId: 'https://example.com/my-credential/schema.json',
          expected: 'https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/my-credential/oca-bundle.json',
        },
        {
          schemaId: 'https://example.com/unknown',
          expected: 'https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/unknown/oca-bundle.json',
        },
      ];

      for (const { schemaId, expected } of testCases) {
        vi.clearAllMocks();
        const testEngine = new OCAOverlayEngine({ cache: false });
        
        (global.fetch as any).mockResolvedValueOnce({
          ok: false,
        });
        (global.fetch as any).mockResolvedValueOnce({
          ok: true,
          json: async () => mockOCABundle,
        });

        await testEngine.loadOverlayBundle(schemaId);
        
        const calls = (global.fetch as any).mock.calls;
        const githubCall = calls.find((call: any[]) => call[0].includes('githubusercontent.com'));
        expect(githubCall).toBeDefined();
        expect(githubCall[0]).toBe(expected);
      }
    });

    it('should handle multiple conditional overlays with same condition', () => {
      const bundle: OCABundle = {
        ...mockOCABundle,
        overlays: [
          {
            '@context': 'https://schema.org',
            type: 'spec/overlays/conditional/1.0',
            capture_base: 'test-base',
            conditional_overlay: [
              {
                attribute_name: 'role',
                condition: 'role:creator',
                hidden_attributes: ['field1'],
                required_attributes: ['field2'],
              },
              {
                attribute_name: 'role',
                condition: 'role:creator',
                hidden_attributes: ['field3'],
                required_attributes: ['field4'],
              },
            ],
          },
        ],
      };

      const creatorContext: UserContext = { ...defaultContext, role: 'creator' };
      const result = engine.applyOverlays(baseSchema, bundle, creatorContext);

      expect(result.hiddenFields).toContain('field1');
      expect(result.hiddenFields).toContain('field3');
      expect(result.requiredFields).toContain('field2');
      expect(result.requiredFields).toContain('field4');
    });
  });
});

