import { describe, it, expect, vi } from 'vitest';
import { DuplicateDetectionAnalyzer } from '../analyzers/integrity/duplicate-detection-analyzer.js';
import type { AssetMetadata } from '../types/metadata.js';
import type { C2paManifestResult } from '@ove/c2pa';

describe('DuplicateDetectionAnalyzer', () => {
  const analyzer = new DuplicateDetectionAnalyzer();

  describe('Exact Hash Match', () => {
    it('should detect exact hash match', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {};
      const mockTrustStore = {
        getRecord: vi.fn().mockResolvedValue({
          assetHash: 'abc123',
          metadata: {}
        }),
        findSimilarByPHash: vi.fn().mockResolvedValue([])
      };

      const result = await analyzer.analyze(assetHash, metadata, null, {
        trustStore: mockTrustStore
      });

      expect(result.flags.length).toBeGreaterThan(0);
      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag).toBeDefined();
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('hash.match');
      expect(duplicateFlag?.metadata?.confidence).toBe(1.0);
    });

    it('should not flag when no exact match found', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {};
      const mockTrustStore = {
        getRecord: vi.fn().mockResolvedValue(null),
        findSimilarByPHash: vi.fn().mockResolvedValue([])
      };

      const result = await analyzer.analyze(assetHash, metadata, null, {
        trustStore: mockTrustStore
      });

      expect(result.flags.length).toBe(0);
    });
  });

  describe('Perceptual Hash Match', () => {
    it('should detect perceptual hash similarity', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {
        pHash: 'similar-hash-123'
      };
      const mockTrustStore = {
        getRecord: vi.fn().mockResolvedValue(null),
        findSimilarByPHash: vi.fn().mockResolvedValue([
          { assetHash: 'existing-1', metadata: { pHash: 'similar-hash-124' } },
          { assetHash: 'existing-2', metadata: { pHash: 'similar-hash-125' } }
        ])
      };

      const result = await analyzer.analyze(assetHash, metadata, null, {
        trustStore: mockTrustStore
      });

      expect(result.flags.length).toBeGreaterThan(0);
      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag).toBeDefined();
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('phash.similarity');
      expect(mockTrustStore.findSimilarByPHash).toHaveBeenCalledWith('similar-hash-123', 8);
    });
  });

  describe('C2PA Ingredient Match', () => {
    it('should detect C2PA ingredient matches', async () => {
      const assetHash = 'new-asset-hash'; // Different from ingredient hashes
      const metadata: AssetMetadata = {};
      const c2paInfo: C2paManifestResult = {
        hasManifest: true,
        summary: {
          history: [
            { hash: 'ingredient-hash-1' },
            { hash: 'ingredient-hash-2' }
          ]
        }
      } as C2paManifestResult;
      const mockTrustStore = {
        getRecord: vi.fn()
          .mockResolvedValueOnce(null) // No exact match for assetHash
          .mockResolvedValueOnce({ assetHash: 'ingredient-hash-1', metadata: {} }) // Ingredient match
          .mockResolvedValueOnce(null), // No match for second ingredient
        findSimilarByPHash: vi.fn().mockResolvedValue([])
      };

      const result = await analyzer.analyze(assetHash, metadata, c2paInfo, {
        trustStore: mockTrustStore
      });

      expect(result.flags.length).toBeGreaterThan(0);
      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag).toBeDefined();
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('c2pa.ingredientMatch');
    });
  });

  describe('Multiple Evidence Types', () => {
    it('should combine multiple evidence types', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {
        pHash: 'similar-hash'
      };
      const c2paInfo: C2paManifestResult = {
        hasManifest: true,
        summary: {
          history: [{ hash: 'ingredient-hash' }]
        }
      } as C2paManifestResult;
      const mockTrustStore = {
        getRecord: vi.fn()
          .mockResolvedValueOnce({ assetHash: 'abc123', metadata: {} }) // Exact match
          .mockResolvedValueOnce({ assetHash: 'ingredient-hash', metadata: {} }), // Ingredient match
        findSimilarByPHash: vi.fn().mockResolvedValue([
          { assetHash: 'phash-match', metadata: {} }
        ])
      };

      const result = await analyzer.analyze(assetHash, metadata, c2paInfo, {
        trustStore: mockTrustStore
      });

      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag).toBeDefined();
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('hash.match');
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('phash.similarity');
      expect(duplicateFlag?.metadata?.evidenceTypes).toContain('c2pa.ingredientMatch');
      expect(duplicateFlag?.metadata?.evidenceCount).toBeGreaterThanOrEqual(3);
    });

    it('should use highest confidence evidence as primary', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {
        pHash: 'similar-hash'
      };
      const mockTrustStore = {
        getRecord: vi.fn().mockResolvedValue({ assetHash: 'abc123', metadata: {} }), // Exact match = 1.0 confidence
        findSimilarByPHash: vi.fn().mockResolvedValue([
          { assetHash: 'phash-match', metadata: {} } // pHash = ~0.9 confidence
        ])
      };

      const result = await analyzer.analyze(assetHash, metadata, null, {
        trustStore: mockTrustStore
      });

      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag?.metadata?.primaryEvidenceType).toBe('hash.match');
      expect(duplicateFlag?.metadata?.confidence).toBe(1.0);
    });
  });

  describe('Evidence Metadata Structure', () => {
    it('should include detailed evidence in metadata', async () => {
      const assetHash = 'abc123';
      const metadata: AssetMetadata = {
        pHash: 'test-phash'
      };
      const mockTrustStore = {
        getRecord: vi.fn().mockResolvedValue(null),
        findSimilarByPHash: vi.fn().mockResolvedValue([
          { assetHash: 'match-1', metadata: {} }
        ])
      };

      const result = await analyzer.analyze(assetHash, metadata, null, {
        trustStore: mockTrustStore
      });

      const duplicateFlag = result.flags.find(f => f.flagId === 'duplicate_detected');
      expect(duplicateFlag?.metadata?.evidence).toBeDefined();
      const evidence = duplicateFlag?.metadata?.evidence as Array<{ type: string; referencedAsset?: string; matchType?: string }>;
      expect(Array.isArray(evidence)).toBe(true);
      expect(evidence.length).toBeGreaterThan(0);
      
      const phashEvidence = evidence.find((e) => e.type === 'phash.similarity');
      expect(phashEvidence).toBeDefined();
      expect(phashEvidence?.referencedAsset).toBe('match-1');
      expect(phashEvidence?.matchType).toBe('pHash');
    });
  });
});

