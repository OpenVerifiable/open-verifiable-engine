import { RiskFlag } from '@ove/schemas';
import type { AssetMetadata } from '../../types/metadata.js';
import type { C2paManifestResult } from '@ove/c2pa';
import type { IDuplicateQueryService, DuplicateMatch } from '@ove/storage';

/**
 * Duplicate Detection Evidence Types
 * Based on querying DLRs (DID-Linked Resources) anchored on cheqd
 */
export type DuplicateEvidenceType = 
  | 'hash.match'           // Exact SHA-256/BLAKE3 hash match
  | 'phash.similarity'     // Perceptual hash similarity
  | 'c2pa.ingredientMatch' // C2PA claim chain match
  | 'metadata.similarity'   // Metadata fingerprint match
  | 'vc.lineageReference'; // Content lineage credential reference

export interface DuplicateEvidence {
  type: DuplicateEvidenceType;
  confidence: number; // 0-1, how confident we are this is a duplicate
  metadata: Record<string, unknown>; // Type-specific evidence data
  referencedAsset?: string; // DID or hash of the duplicate asset
}

export interface DuplicateDetectionResult {
  isDuplicate: boolean;
  evidence: DuplicateEvidence[];
  matchCount: number; // Number of matching assets found
}

/**
 * Duplicate Detection Analyzer
 * 
 * Implements 5 distinct evidence-based methods for detecting duplicates:
 * 1. Exact Hash Match (SHA-256/BLAKE3)
 * 2. Perceptual Hash Match (pHash, dHash)
 * 3. C2PA Claim Chain Match
 * 4. Metadata Fingerprint Match
 * 5. Content Lineage Credential Reference
 */
export class DuplicateDetectionAnalyzer {
  /**
   * Analyze for duplicates using all available evidence methods
   */
  async analyze(
    assetHash: string,
    metadata: AssetMetadata,
    c2paInfo: C2paManifestResult | null,
    context?: {
      duplicateQueryService?: IDuplicateQueryService; // New: Use DuplicateQueryService if available
      trustStore?: {
        getRecord(hash: string): Promise<{ assetHash: string; metadata?: Record<string, unknown> } | null>;
        findSimilarByPHash(pHash: string, threshold: number): Promise<Array<{ assetHash: string; metadata?: Record<string, unknown> }>>;
      };
      veramoAgent?: unknown; // For querying VCs
    }
  ): Promise<{ flags: RiskFlag[]; evidence: DuplicateEvidence[] }> {
    const flags: RiskFlag[] = [];
    const allEvidence: DuplicateEvidence[] = [];

    // 1. Exact Hash Match
    // Prefer DuplicateQueryService if available (Phase 3 implementation)
    if (context?.duplicateQueryService) {
      const matches = await context.duplicateQueryService.findExactMatches(assetHash);
      if (matches.length > 0) {
        const evidence = this.convertMatchesToEvidence(matches, 'hash.match');
        allEvidence.push(...evidence);
      }
    } else if (context?.trustStore) {
      const exactMatch = await this.checkExactHashMatch(assetHash, context.trustStore);
      if (exactMatch) {
        allEvidence.push(exactMatch);
      }
    }

    // 2. Perceptual Hash Match
    // Prefer DuplicateQueryService if available (Phase 3 implementation)
    if (metadata.pHash && context?.duplicateQueryService) {
      const matches = await context.duplicateQueryService.findSimilarMatches(metadata.pHash, 8);
      if (matches.length > 0) {
        const evidence = this.convertMatchesToEvidence(matches, 'phash.similarity');
        allEvidence.push(...evidence);
      }
    } else if (metadata.pHash && context?.trustStore) {
      const phashMatches = await this.checkPerceptualHashMatch(metadata.pHash, context.trustStore);
      allEvidence.push(...phashMatches);
    }

    // 3. C2PA Claim Chain Match
    if (c2paInfo?.hasManifest && c2paInfo.summary?.history && Array.isArray(c2paInfo.summary.history) && c2paInfo.summary.history.length > 0) {
      const c2paMatches = await this.checkC2PAIngredientMatch(c2paInfo, context?.trustStore);
      allEvidence.push(...c2paMatches);
    }

    // 4. Metadata Fingerprint Match
    if (metadata.exif || metadata.deviceAttestation) {
      const metadataMatches = await this.checkMetadataFingerprint(metadata, context?.trustStore);
      allEvidence.push(...metadataMatches);
    }

    // 5. Content Lineage Credential Reference
    if (context?.veramoAgent) {
      const lineageMatches = await this.checkLineageReference(assetHash, context.veramoAgent);
      allEvidence.push(...lineageMatches);
    }

    // Generate flag if any evidence found
    if (allEvidence.length > 0) {
      // Determine primary evidence type (highest confidence)
      const primaryEvidence = allEvidence.reduce((prev, curr) => 
        curr.confidence > prev.confidence ? curr : prev
      );

      flags.push({
        flagId: 'duplicate_detected',
        severity: primaryEvidence.confidence > 0.95 ? 'warning' : 'info',
        category: 'integrity',
        scope: 'public',
        details: `Found ${allEvidence.length} evidence type(s) suggesting duplicate content`,
        metadata: {
          evidenceTypes: allEvidence.map(e => e.type),
          evidenceCount: allEvidence.length,
          primaryEvidenceType: primaryEvidence.type,
          confidence: primaryEvidence.confidence,
          matchCount: allEvidence.reduce((sum, e) => sum + (e.metadata.matchCount as number || 1), 0),
          evidence: allEvidence.map(e => ({
            type: e.type,
            confidence: e.confidence,
            referencedAsset: e.referencedAsset,
            ...e.metadata
          }))
        }
      });
    }

    return { flags, evidence: allEvidence };
  }

  /**
   * 1. Exact Hash Match
   * Compare SHA-256 or BLAKE3 hash with previously registered hashes
   */
  private async checkExactHashMatch(
    assetHash: string,
    trustStore: { getRecord(hash: string): Promise<{ assetHash: string } | null> }
  ): Promise<DuplicateEvidence | null> {
    const existingRecord = await trustStore.getRecord(assetHash);
    
    if (existingRecord) {
      return {
        type: 'hash.match',
        confidence: 1.0, // Exact match = 100% confidence
        metadata: {
          hashAlgorithm: 'SHA-256',
          matchType: 'exact',
          matchCount: 1
        },
        referencedAsset: existingRecord.assetHash
      };
    }

    return null;
  }

  /**
   * 2. Perceptual Hash Match
   * Compare perceptual hashes (pHash, dHash) for visual/audio similarity
   */
  private async checkPerceptualHashMatch(
    pHash: string,
    trustStore: { findSimilarByPHash(pHash: string, threshold: number): Promise<Array<{ assetHash: string }>> }
  ): Promise<DuplicateEvidence[]> {
    const similar = await trustStore.findSimilarByPHash(pHash, 8); // Hamming distance <= 8
    
    if (similar.length === 0) {
      return [];
    }

    // Calculate similarity scores (inverse of Hamming distance)
    return similar.map(record => {
      // For now, assume similarity based on threshold
      // In production, calculate actual Hamming distance
      const estimatedSimilarity = 0.9; // Placeholder - should calculate from actual distance
      
      return {
        type: 'phash.similarity',
        confidence: estimatedSimilarity,
        metadata: {
          matchType: 'pHash',
          score: estimatedSimilarity,
          threshold: 8,
          matchCount: similar.length
        },
        referencedAsset: record.assetHash
      };
    });
  }

  /**
   * 3. C2PA Claim Chain Match
   * Compare C2PA manifest chains to see if they derive from the same or similar roots
   */
  private async checkC2PAIngredientMatch(
    c2paInfo: C2paManifestResult,
    trustStore?: { getRecord(hash: string): Promise<{ assetHash: string; c2paSummary?: Record<string, unknown> } | null> }
  ): Promise<DuplicateEvidence[]> {
    const evidence: DuplicateEvidence[] = [];

    const ingredients = (c2paInfo.summary?.history || []) as Array<{ hash?: string; [key: string]: unknown }>;
    if (!ingredients || ingredients.length === 0) {
      return evidence;
    }

    // Check if any ingredients match existing assets
    for (let i = 0; i < ingredients.length; i++) {
      const ingredient = ingredients[i];
      const ingredientHash = ingredient.hash as string | undefined;
      if (ingredientHash && trustStore) {
        const existing = await trustStore.getRecord(ingredientHash);
        if (existing) {
          evidence.push({
            type: 'c2pa.ingredientMatch',
            confidence: 0.85, // High confidence - ingredient match suggests derivation
            metadata: {
              ingredientHash,
              ingredientIndex: i,
              matchCount: 1
            },
            referencedAsset: ingredientHash
          });
        }
      }
    }

    return evidence;
  }

  /**
   * 4. Metadata Fingerprint Match
   * Compare device metadata, timestamps, EXIF fields, GPS, and claim generators
   */
  private async checkMetadataFingerprint(
    _metadata: AssetMetadata,
    _trustStore?: { 
      getRecord(hash: string): Promise<{ assetHash: string; metadata?: Record<string, unknown> } | null>;
      // Would need a method to query by metadata fingerprint
    }
  ): Promise<DuplicateEvidence[]> {
    // This would require a metadata fingerprinting system
    // For now, return empty - to be implemented when metadata indexing is available
    return [];
  }

  /**
   * 5. Content Lineage Credential Reference
   * Check if a prior Proof of Upload (PoU) VC or other content lineage credential is referenced
   */
  private async checkLineageReference(
    _assetHash: string,
    _veramoAgent: unknown
  ): Promise<DuplicateEvidence[]> {
    // This would query Veramo for VCs that reference this asset hash
    // For now, return empty - to be implemented when VC querying is integrated
    return [];
  }

  /**
   * Convert DuplicateMatch results to DuplicateEvidence format
   * Used when DuplicateQueryService is available (Phase 3)
   */
  private convertMatchesToEvidence(
    matches: DuplicateMatch[],
    evidenceType: 'hash.match' | 'phash.similarity'
  ): DuplicateEvidence[] {
    return matches.map((match) => ({
      type: evidenceType,
      confidence: match.similarity,
      metadata: {
        matchType: evidenceType,
        score: match.similarity,
        matchCount: matches.length,
        dlrVerified: match.dlrVerified,
        isPubliclyAccessible: match.isPubliclyAccessible,
        publicUrl: match.publicUrl,
        serviceEndpoints: match.serviceEndpoints,
        contentUrl: match.contentUrl,
      },
      referencedAsset: match.assetHash,
    }));
  }
}






