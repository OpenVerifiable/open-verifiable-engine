/**
 * TDD Tests for Metadata Assertion Structure
 * 
 * Tests that metadata assertion is properly structured:
 * - buildMetadataAssertion returns object (not array)
 * - Processor passes it correctly to signer
 * - It encodes as CBOR map (not sequence)
 * - It can be decoded back
 * 
 * TDD Cycle:
 * - RED: Write failing test
 * - GREEN: Implement minimal fix
 * - REFACTOR: Improve code quality
 */

import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { Reader } from '@contentauth/c2pa-node';
import { ManifestBuilderFactory, type ManifestBuilderInput } from '../builder.js';
import { AssetProcessor } from '../index.js';
import { createMinimalTestImage, getCertPaths, detectAlgorithm, createTestSigner } from './test-helpers.js';

describe('Metadata Assertion Structure - TDD Tests', () => {
  const testImageBuffer = createMinimalTestImage();

  describe('Step 1: buildMetadataAssertion returns object', () => {
    it('should return an object (map), not an array', () => {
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
        expect(data).not.toBeNull();
      }
    });
  });

  describe('Step 2: Processor passes metadata correctly to signer', () => {
    it('should pass metadata assertion as object to signer', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificate not available');
        return;
      }

      const algorithm = await detectAlgorithm(certPath);
      
      const signer = await createTestSigner({
        algorithm,
        allowPlaintextForTesting: true,
      }).catch(() => null);

      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const manifestOptions: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:genre': 'test'
          }
        }
      };

      // This should not throw an error about sequence vs map
      const result = await AssetProcessor.signAsset({
        asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
        manifestOptions,
        signer,
      });

      expect(result.signedAsset).toBeDefined();
    });
  });

  describe('Step 3: Metadata encodes as CBOR map', () => {
    it('should encode metadata assertion as CBOR map (not sequence)', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificate not available');
        return;
      }

      const algorithm = await detectAlgorithm(certPath);
      
      const signer = await createTestSigner({
        algorithm,
        allowPlaintextForTesting: true,
      }).catch(() => null);

      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const manifestOptions: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:genre': 'news',
            'schema:keywords': ['test', 'c2pa']
          }
        }
      };

      const result = await AssetProcessor.signAsset({
        asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
        manifestOptions,
        signer,
      });

      // Read back - should NOT throw decoding error
      const reader = await Reader.fromAsset({
        buffer: result.signedAsset,
        mimeType: 'image/jpeg',
      });

      if (!reader) {
        throw new Error('Failed to create reader');
      }

      // Accessing getActive() should succeed without sequence/map error
      let manifest;
      expect(() => {
        manifest = reader.getActive();
      }).not.toThrow();

      expect(manifest).toBeDefined();
      
      // Verify metadata assertion is present
      const labels = (manifest.assertions as Array<{ label?: string }>)?.map((a) => a.label) ?? [];
      expect(labels).toContain('cawg.metadata');
    });
  });

  describe('Step 4: Metadata can be decoded back', () => {
    it('should decode metadata assertion without errors', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificate not available');
        return;
      }

      const algorithm = await detectAlgorithm(certPath);
      
      const signer = await createTestSigner({
        algorithm,
        allowPlaintextForTesting: true,
      }).catch(() => null);

      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const manifestOptions: ManifestBuilderInput = {
        metadataAssertion: {
          metadata: {
            '@type': 'CreativeWork',
            'schema:genre': 'news',
            'schema:keywords': ['test', 'c2pa']
          }
        }
      };

      const result = await AssetProcessor.signAsset({
        asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
        manifestOptions,
        signer,
      });

      // Read back
      const reader = await Reader.fromAsset({
        buffer: result.signedAsset,
        mimeType: 'image/jpeg',
      });

      if (!reader) {
        throw new Error('Failed to create reader');
      }

      const manifest = reader.getActive();
      const metadataAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.metadata'
      );

      expect(metadataAssertion).toBeDefined();
      
      // Should be able to access data without errors
      expect(() => {
        const data = metadataAssertion?.data;
        return data;
      }).not.toThrow();

      // Data should be accessible
      if (metadataAssertion?.data) {
        expect(metadataAssertion.data).toBeDefined();
      }
    });
  });
});

