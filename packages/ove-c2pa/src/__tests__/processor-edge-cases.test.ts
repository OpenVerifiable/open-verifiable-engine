/**
 * Tests for processor edge cases and error handling
 * Covers uncovered lines in processor.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { AssetProcessor } from '../processor.js';
import { C2paSigner } from '../signer.js';
import { createMinimalTestImage, getCertPaths, createTestSigner } from './test-helpers.js';

describe('Processor Edge Cases', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdir(path.join(tmpdir(), 'processor-test-'), { recursive: true });
  });

  afterEach(async () => {
    if (tempDir && existsSync(tempDir)) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  describe('computeAssetHash with path-based asset', () => {
    it('should compute hash from file path', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificates not available');
        return;
      }

      const signer = await createTestSigner().catch(() => null);
      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      // Create a temporary image file
      const testImageBuffer = createMinimalTestImage();
      const imagePath = path.join(tempDir, 'test-image.jpg');
      await writeFile(imagePath, testImageBuffer);

      // Sign asset using path
      const result = await AssetProcessor.signAsset({
        asset: { path: imagePath, mimeType: 'image/jpeg' },
        signer,
      });

      expect(result.assetHash).toBeDefined();
      expect(result.signedAsset).toBeDefined();
    });
  });

  describe('resolveSignedAssetBuffer', () => {
    it('should read signed asset from file path', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificates not available');
        return;
      }

      const signer = await createTestSigner().catch(() => null);
      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const testImageBuffer = createMinimalTestImage();
      const imagePath = path.join(tempDir, 'test-image.jpg');
      const outputPath = path.join(tempDir, 'signed-image.jpg');
      await writeFile(imagePath, testImageBuffer);

      // Sign with file output
      const result = await AssetProcessor.signAsset({
        asset: { path: imagePath, mimeType: 'image/jpeg' },
        output: { path: outputPath },
        signer,
      });

      expect(result.signedAsset).toBeDefined();
      expect(result.signedAsset.length).toBeGreaterThan(0);
    });

    it('should throw error when destination buffer is empty', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificates not available');
        return;
      }

      // Create a signer that returns empty buffer
      const signer = await createTestSigner().catch(() => null);
      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const testImageBuffer = createMinimalTestImage();

      // Mock signAsset to return empty buffer
      const originalSignAsset = signer.signAsset.bind(signer);
      vi.spyOn(signer, 'signAsset').mockResolvedValueOnce({
        assetHash: 'test-hash',
        manifestBytes: Buffer.from('test'),
        signedAsset: null as any, // Force null to test error path
      });

      await expect(
        AssetProcessor.signAsset({
          asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
          output: { buffer: null } as any,
          signer,
        })
      ).rejects.toThrow('Destination buffer is empty after signing operation');
    });
  });

  describe('prepareManifestOptions', () => {
    it('should handle undefined options', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificates not available');
        return;
      }

      const signer = await createTestSigner().catch(() => null);
      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const testImageBuffer = createMinimalTestImage();

      // Sign with undefined manifestOptions
      const result = await AssetProcessor.signAsset({
        asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
        manifestOptions: undefined,
        signer,
      });

      expect(result.assetHash).toBeDefined();
      expect(result.signedAsset).toBeDefined();
    });

    it('should handle empty options object', async () => {
      const { certPath } = getCertPaths();
      
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping test - certificates not available');
        return;
      }

      const signer = await createTestSigner().catch(() => null);
      if (!signer) {
        console.warn('⚠️  Skipping test - could not create signer');
        return;
      }

      const testImageBuffer = createMinimalTestImage();

      // Sign with empty manifestOptions
      const result = await AssetProcessor.signAsset({
        asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
        manifestOptions: {},
        signer,
      });

      expect(result.assetHash).toBeDefined();
      expect(result.signedAsset).toBeDefined();
    });
  });
});

