import { describe, it, expect } from 'vitest';
import {
  SCHEMAS,
  validateC2PAManifestStore,
  assertC2PAManifestStore,
  SchemaName,
} from '../generated/validation.js';
import type { C2PAManifestStore } from '../generated/types.js';

describe('Generated Validation Helpers', () => {
  describe('SCHEMAS registry', () => {
    it('should export SCHEMAS constant', () => {
      expect(SCHEMAS).toBeDefined();
      expect(typeof SCHEMAS).toBe('object');
    });

    it('should contain C2PAManifestStore schema', () => {
      expect(SCHEMAS.C2PAManifestStore).toBeDefined();
      expect(SCHEMAS.C2PAManifestStore).toHaveProperty('$schema');
      expect(SCHEMAS.C2PAManifestStore).toHaveProperty('title', 'C2PAManifestStore');
      expect(SCHEMAS.C2PAManifestStore).toHaveProperty('type', 'object');
    });

    it('should have required properties in schema', () => {
      const schema = SCHEMAS.C2PAManifestStore;
      expect(schema.required).toContain('active_manifest');
      expect(schema.required).toContain('manifests');
    });
  });

  describe('validateC2PAManifestStore', () => {
    it('should validate a valid C2PA manifest store', () => {
      const validManifest: C2PAManifestStore = {
        active_manifest: 'urn:c2pa:test-urn',
        manifests: {
          'urn:c2pa:test-urn': {
            label: 'urn:c2pa:test-urn',
            title: 'test.jpg',
          },
        },
      };

      expect(validateC2PAManifestStore(validManifest)).toBe(true);
    });

    it('should reject invalid manifest store (missing required fields)', () => {
      const invalidManifest = {
        manifests: {}, // missing active_manifest
      };

      expect(validateC2PAManifestStore(invalidManifest)).toBe(false);
    });

    it('should reject invalid manifest store (wrong type)', () => {
      const invalidManifest = {
        active_manifest: 123, // should be string
        manifests: {},
      };

      expect(validateC2PAManifestStore(invalidManifest)).toBe(false);
    });

    it('should validate manifest store with validation_results', () => {
      const manifest: C2PAManifestStore = {
        active_manifest: 'urn:c2pa:test-urn',
        manifests: {
          'urn:c2pa:test-urn': {
            label: 'urn:c2pa:test-urn',
            title: 'test.jpg',
          },
        },
        validation_results: {
          activeManifest: {
            success: [
              {
                code: 'claimSignature.validated',
                explanation: 'Signature valid',
              },
            ],
            informational: [],
            failure: [],
          },
        },
        validation_state: 'Valid',
      };

      expect(validateC2PAManifestStore(manifest)).toBe(true);
    });

    it('should validate manifest store with ingredients', () => {
      const manifest: C2PAManifestStore = {
        active_manifest: 'urn:c2pa:test-urn',
        manifests: {
          'urn:c2pa:test-urn': {
            label: 'urn:c2pa:test-urn',
            title: 'test.jpg',
            ingredients: [
              {
                title: 'ingredient.jpg',
                format: 'jpeg',
                relationship: 'parentOf',
              },
            ],
          },
        },
      };

      expect(validateC2PAManifestStore(manifest)).toBe(true);
    });

    it('should validate manifest store with assertions', () => {
      const manifest: C2PAManifestStore = {
        active_manifest: 'urn:c2pa:test-urn',
        manifests: {
          'urn:c2pa:test-urn': {
            label: 'urn:c2pa:test-urn',
            title: 'test.jpg',
            assertions: [
              {
                label: 'c2pa.actions.v2',
                data: {
                  actions: [
                    {
                      action: 'c2pa.created',
                    },
                  ],
                },
              },
            ],
          },
        },
      };

      expect(validateC2PAManifestStore(manifest)).toBe(true);
    });
  });

  describe('assertC2PAManifestStore', () => {
    it('should not throw for valid manifest store', () => {
      const validManifest: C2PAManifestStore = {
        active_manifest: 'urn:c2pa:test-urn',
        manifests: {
          'urn:c2pa:test-urn': {
            label: 'urn:c2pa:test-urn',
            title: 'test.jpg',
          },
        },
      };

      expect(() => assertC2PAManifestStore(validManifest)).not.toThrow();
    });

    it('should throw for invalid manifest store', () => {
      const invalidManifest = {
        manifests: {}, // missing active_manifest
      };

      expect(() => assertC2PAManifestStore(invalidManifest)).toThrow();
    });

    it('should throw with descriptive error message', () => {
      const invalidManifest = {
        active_manifest: 123, // wrong type
        manifests: {},
      };

      expect(() => assertC2PAManifestStore(invalidManifest)).toThrow(/Invalid C2PAManifestStore/);
    });
  });

  describe('SchemaName type', () => {
    it('should allow accessing schema names', () => {
      const schemaName: SchemaName = 'C2PAManifestStore';
      expect(SCHEMAS[schemaName]).toBeDefined();
    });
  });
});

