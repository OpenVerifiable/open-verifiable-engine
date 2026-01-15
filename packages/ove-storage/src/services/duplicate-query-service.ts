import type {
  IDuplicateQueryService,
  IIndexService,
  IObjectStorageService,
  IDLRVerificationService,
  IDIDResolutionService,
  DuplicateMatch,
  DuplicateQueryOptions,
  ContentRegistrationIndexEntry,
  OVEEnvelope,
} from '../interfaces.js';
import { hammingDistance, calculateSimilarity } from '../utils/hamming-distance.js';

export interface DuplicateQueryServiceConfig {
  indexService: IIndexService;
  objectStorage: IObjectStorageService;
  dlrVerification?: IDLRVerificationService;
  didResolution?: IDIDResolutionService;
}

/**
 * Duplicate Query Service
 * Orchestrates duplicate detection queries using Postgres index and object storage
 */
export class DuplicateQueryService implements IDuplicateQueryService {
  private indexService: IIndexService;
  private objectStorage: IObjectStorageService;
  private dlrVerification?: IDLRVerificationService;
  private didResolution?: IDIDResolutionService;

  constructor(config: DuplicateQueryServiceConfig) {
    this.indexService = config.indexService;
    this.objectStorage = config.objectStorage;
    this.dlrVerification = config.dlrVerification;
    this.didResolution = config.didResolution;
  }

  /**
   * Find exact matches by content hash
   */
  async findExactMatches(
    assetHash: string,
    options: DuplicateQueryOptions = {}
  ): Promise<DuplicateMatch[]> {
    // 1. Query Postgres index for exact hash matches
    const indexMatches = await this.indexService.queryContentRegistrations(
      { content_hash: assetHash },
      100, // limit
      0 // offset
    );

    if (indexMatches.length === 0) {
      return [];
    }

    // 2. Fetch full envelopes from object storage in parallel
    const envelopePromises = indexMatches.map(async (indexMatch) => {
      try {
        const envelope = await this.objectStorage.getEnvelope(indexMatch.storage_uri);
        return { indexMatch, envelope };
      } catch (error) {
        console.warn(`Failed to fetch envelope for ${indexMatch.storage_uri}:`, error);
        return { indexMatch, envelope: null };
      }
    });

    const envelopeResults = await Promise.all(envelopePromises);

    // 3. Parse credentials from envelopes
    const matches: DuplicateMatch[] = [];

    for (const { indexMatch, envelope } of envelopeResults) {
      if (!envelope) {
        continue; // Skip if envelope fetch failed
      }

      // Parse credential from envelope payload
      let credential: Record<string, unknown> | null = null;
      try {
        const payload = Buffer.from(envelope.payload_b64, 'base64').toString('utf-8');
        credential = JSON.parse(payload);
      } catch (error) {
        console.warn(`Failed to parse credential from envelope ${envelope.id}:`, error);
        continue;
      }

      // Build match result
      const match: DuplicateMatch = {
        did: indexMatch.entity_id,
        resourceId: indexMatch.resource_id,
        assetHash: indexMatch.content_hash,
        perceptualHashes: {
          soft: indexMatch.perceptual_hash_soft,
          medium: indexMatch.perceptual_hash_medium,
          precise: indexMatch.perceptual_hash_precise,
        },
        evidenceType: 'hash.match',
        similarity: 1.0, // Exact match = 100% similarity
        registeredAt: indexMatch.registered_at,
        isPubliclyAccessible: indexMatch.is_publicly_accessible,
        publicUrl: indexMatch.public_url,
        storageUri: indexMatch.storage_uri,
      };

      // 4. Optionally verify DLR
      if (options.verifyDLR && this.dlrVerification) {
        try {
          const verification = await this.dlrVerification.verifyDLR(indexMatch.dlr_id);
          match.dlrVerified = verification.exists;
          match.dlrMetadata = verification.metadata;
        } catch (error) {
          console.warn(`Failed to verify DLR ${indexMatch.dlr_id}:`, error);
          match.dlrVerified = false;
        }
      }

      // 5. Optionally resolve DIDs and extract service endpoints
      if (options.resolveDIDs && this.didResolution) {
        try {
          const resolution = await this.didResolution.resolveDID(indexMatch.entity_id);
          if (resolution.didDocument) {
            const endpoints = this.didResolution.extractServiceEndpoints(resolution.didDocument);
            match.serviceEndpoints = (endpoints as Array<Record<string, unknown>>).map((ep: Record<string, unknown>) =>
              typeof ep.serviceEndpoint === 'string'
                ? ep.serviceEndpoint
                : Array.isArray(ep.serviceEndpoint)
                  ? ep.serviceEndpoint[0]
                  : String(ep.serviceEndpoint)
            );

            // Construct content URL
            const contentUrl = await this.didResolution.constructContentUrl(
              indexMatch.entity_id,
              indexMatch.resource_id
            );
            match.contentUrl = contentUrl || undefined;
          }
        } catch (error) {
          console.warn(`Failed to resolve DID ${indexMatch.entity_id}:`, error);
        }
      }

      matches.push(match);
    }

    return matches;
  }

  /**
   * Find similar matches by perceptual hash
   */
  async findSimilarMatches(
    perceptualHash: string,
    threshold: number = 8,
    options: DuplicateQueryOptions = {}
  ): Promise<DuplicateMatch[]> {
    // Determine which hash type to use based on length
    // This is a heuristic - in practice, the caller should specify
    let hashType: 'soft' | 'medium' | 'precise' = 'soft';
    if (perceptualHash.length > 32) {
      hashType = 'medium';
    }
    if (perceptualHash.length > 64) {
      hashType = 'precise';
    }

    // Use threshold from options if provided
    const effectiveThreshold = options.threshold ?? threshold;

    // 1. Query Postgres index with Hamming distance
    const indexMatches = await this.indexService.findSimilarByPerceptualHash(
      perceptualHash,
      hashType,
      effectiveThreshold
    );

    if (indexMatches.length === 0) {
      return [];
    }

    // 2. Fetch full envelopes from object storage in parallel
    const envelopePromises = indexMatches.map(async (indexMatch) => {
      try {
        const envelope = await this.objectStorage.getEnvelope(indexMatch.storage_uri);
        return { indexMatch, envelope };
      } catch (error) {
        console.warn(`Failed to fetch envelope for ${indexMatch.storage_uri}:`, error);
        return { indexMatch, envelope: null };
      }
    });

    const envelopeResults = await Promise.all(envelopePromises);

    // 3. Parse credentials and calculate similarity scores
    const matches: DuplicateMatch[] = [];

    for (const { indexMatch, envelope } of envelopeResults) {
      if (!envelope) {
        continue;
      }

      // Calculate similarity from Hamming distance
      // The index service should return distance, but we'll calculate it here if needed
      const matchHash =
        hashType === 'soft'
          ? indexMatch.perceptual_hash_soft
          : hashType === 'medium'
            ? indexMatch.perceptual_hash_medium
            : indexMatch.perceptual_hash_precise;

      if (!matchHash) {
        continue;
      }

      // Calculate Hamming distance and similarity
      const distance = hammingDistance(perceptualHash, matchHash);
      if (distance === null) {
        continue;
      }

      const hashBitLength = perceptualHash.length * 4;
      const similarity = calculateSimilarity(distance, hashBitLength) ?? 0;

      // Build match result
      const match: DuplicateMatch = {
        did: indexMatch.entity_id,
        resourceId: indexMatch.resource_id,
        assetHash: indexMatch.content_hash,
        perceptualHashes: {
          soft: indexMatch.perceptual_hash_soft,
          medium: indexMatch.perceptual_hash_medium,
          precise: indexMatch.perceptual_hash_precise,
        },
        evidenceType: 'phash.similarity',
        similarity,
        registeredAt: indexMatch.registered_at,
        isPubliclyAccessible: indexMatch.is_publicly_accessible,
        publicUrl: indexMatch.public_url,
        storageUri: indexMatch.storage_uri,
      };

      // 4. Optionally verify DLR
      if (options.verifyDLR && this.dlrVerification) {
        try {
          const verification = await this.dlrVerification.verifyDLR(indexMatch.dlr_id);
          match.dlrVerified = verification.exists;
          match.dlrMetadata = verification.metadata;
        } catch (error) {
          console.warn(`Failed to verify DLR ${indexMatch.dlr_id}:`, error);
          match.dlrVerified = false;
        }
      }

      // 5. Optionally resolve DIDs
      if (options.resolveDIDs && this.didResolution) {
        try {
          const resolution = await this.didResolution.resolveDID(indexMatch.entity_id);
          if (resolution.didDocument) {
            const endpoints = this.didResolution.extractServiceEndpoints(resolution.didDocument);
            match.serviceEndpoints = (endpoints as Array<Record<string, unknown>>).map((ep: Record<string, unknown>) =>
              typeof ep.serviceEndpoint === 'string'
                ? ep.serviceEndpoint
                : Array.isArray(ep.serviceEndpoint)
                  ? ep.serviceEndpoint[0]
                  : String(ep.serviceEndpoint)
            );

            const contentUrl = await this.didResolution.constructContentUrl(
              indexMatch.entity_id,
              indexMatch.resource_id
            );
            match.contentUrl = contentUrl || undefined;
          }
        } catch (error) {
          console.warn(`Failed to resolve DID ${indexMatch.entity_id}:`, error);
        }
      }

      matches.push(match);
    }

    // Sort by similarity (highest first)
    return matches.sort((a, b) => (b.similarity || 0) - (a.similarity || 0));
  }
}

