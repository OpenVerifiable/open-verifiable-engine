/**
 * TDD Unit Tests for Metadata Assertion Encoding
 * 
 * Tests buildMetadataAssertion function to ensure it returns proper object (map) structure
 * for CBOR encoding, not a sequence (array).
 * 
 * TDD Cycle:
 * - RED: Write failing test
 * - GREEN: Implement minimal fix
 * - REFACTOR: Improve code quality
 */

import { describe, it, expect } from 'vitest';
import { ManifestBuilderFactory, type ManifestBuilderInput } from '../builder.js';

describe('Metadata Assertion Encoding - TDD Unit Tests', () => {
  describe('buildMetadataAssertion structure verification', () => {
    it('Step 1: should return an object (map), not an array', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:genre': 'news'
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      // The data should be an object, not an array
      if (metadataAssertion?.data) {
        const data = metadataAssertion.data;
        expect(Array.isArray(data)).toBe(false);
        expect(typeof data).toBe('object');
      }
    });

    it('Step 2: should handle context as array (converts to object)', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          context: ['https://schema.org', 'https://example.org'],
          metadata: {
            '@type': 'CreativeWork'
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      if (metadataAssertion?.data && typeof metadataAssertion.data === 'object') {
        const data = metadataAssertion.data as Record<string, unknown>;
        // @context should be converted to object format for c2pa-rs compatibility
        expect(typeof data['@context']).toBe('object');
        expect(Array.isArray(data['@context'])).toBe(false);
        const context = data['@context'] as Record<string, string>;
        expect(context.schema).toBe('https://schema.org');
      }
    });

    it('Step 3: should handle context as string (converts to object)', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          context: 'https://schema.org',
          metadata: {
            '@type': 'CreativeWork'
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      if (metadataAssertion?.data && typeof metadataAssertion.data === 'object') {
        const data = metadataAssertion.data as Record<string, unknown>;
        // @context should be converted to object format for c2pa-rs compatibility
        expect(typeof data['@context']).toBe('object');
        expect(Array.isArray(data['@context'])).toBe(false);
        const context = data['@context'] as Record<string, string>;
        expect(context.schema).toBe('https://schema.org');
      }
    });

    it('Step 4: should properly spread metadata properties', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:genre': 'news',
            'schema:keywords': ['test', 'c2pa']
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      if (metadataAssertion?.data && typeof metadataAssertion.data === 'object') {
        const data = metadataAssertion.data as Record<string, unknown>;
        expect(data['@type']).toBe('CreativeWork');
        expect(data['schema:genre']).toBe('news');
        expect(Array.isArray(data['schema:keywords'])).toBe(true);
      }
    });

    it('Step 5: should ensure result is always an object structure', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {}
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      if (metadataAssertion?.data) {
        // Should be an object, not an array or primitive
        expect(typeof metadataAssertion.data).toBe('object');
        expect(Array.isArray(metadataAssertion.data)).toBe(false);
        expect(metadataAssertion.data).not.toBeNull();
      }
    });

    it('Step 6: should handle empty metadata gracefully', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork'
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      if (metadataAssertion?.data && typeof metadataAssertion.data === 'object') {
        const data = metadataAssertion.data as Record<string, unknown>;
        // Should have at least @context
        expect(data['@context']).toBeDefined();
      }
    });

    it('Step 7: should not create array structure when metadata has array values', () => {
      const input: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:keywords': ['test', 'array', 'values']
          }
        }
      };

      const builder = ManifestBuilderFactory.create(input);
      const manifest = builder.getManifestDefinition();
      
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      // The assertion data itself should be an object, even if it contains arrays
      if (metadataAssertion?.data) {
        expect(Array.isArray(metadataAssertion.data)).toBe(false);
        expect(typeof metadataAssertion.data).toBe('object');
      }
    });
  });
});
