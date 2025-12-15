import type { FastifyInstance } from 'fastify';
import { 
  DuplicateQueryService,
  IndexService,
  ObjectStorageService,
  type DuplicateMatch,
  type DuplicateQueryOptions
} from '@ove/storage';

/**
 * Duplicate Detection Routes
 * 
 * POST /api/v1/duplicates/search - Search for duplicate content registrations
 */
export async function registerDuplicateRoutes(
  fastify: FastifyInstance,
  indexService: IndexService,
  objectStorageService: ObjectStorageService
) {
  // Create duplicate query service
  const duplicateQueryService = new DuplicateQueryService({
    indexService,
    objectStorage: objectStorageService,
    // DLR verification and DID resolution are optional
    // Can be added later if needed
  });

  /**
   * Search for duplicate content registrations
   * Supports both exact hash matches and perceptual hash similarity searches
   */
  fastify.post('/api/v1/duplicates/search', {
    schema: {
      tags: ['duplicates'],
      description: 'Search for duplicate content registrations by hash or perceptual hash',
      body: {
        type: 'object',
        required: [],
        properties: {
          assetHash: { 
            type: 'string',
            description: 'SHA-256 hash for exact match search'
          },
          perceptualHash: {
            type: 'string',
            description: 'Perceptual hash for similarity search'
          },
          threshold: {
            type: 'number',
            description: 'Hamming distance threshold for perceptual hash (default: 8)',
            default: 8
          },
          verifyDLR: {
            type: 'boolean',
            description: 'Verify DLR exists on Cheqd',
            default: false
          },
          resolveDIDs: {
            type: 'boolean',
            description: 'Resolve DIDs to get service endpoints',
            default: true
          }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            matches: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  did: { type: 'string' },
                  resourceId: { type: 'string' },
                  assetHash: { type: 'string' },
                  perceptualHashes: {
                    type: 'object',
                    properties: {
                      soft: { type: 'string' },
                      medium: { type: 'string' },
                      precise: { type: 'string' }
                    }
                  },
                  evidenceType: { 
                    type: 'string',
                    enum: ['hash.match', 'phash.similarity']
                  },
                  similarity: { type: 'number' },
                  dlrVerified: { type: 'boolean' },
                  serviceEndpoints: {
                    type: 'array',
                    items: { type: 'string' }
                  },
                  contentUrl: { type: 'string' },
                  registeredAt: { type: 'string' },
                  isPubliclyAccessible: { type: 'boolean' },
                  publicUrl: { type: 'string' },
                  storageUri: { type: 'string' }
                }
              }
            },
            count: { type: 'number' }
          }
        },
        400: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' }
          }
        },
        500: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' }
          }
        }
      }
    }
  }, async (req, reply) => {
    const body = req.body as {
      assetHash?: string;
      perceptualHash?: string;
      threshold?: number;
      verifyDLR?: boolean;
      resolveDIDs?: boolean;
    };

    // Validate that at least one search parameter is provided
    if (!body.assetHash && !body.perceptualHash) {
      return reply.code(400).send({
        error: 'Either assetHash or perceptualHash must be provided',
        code: 'MISSING_SEARCH_PARAMETER'
      });
    }

    try {
      const options: DuplicateQueryOptions = {
        verifyDLR: body.verifyDLR ?? false,
        resolveDIDs: body.resolveDIDs ?? true,
        threshold: body.threshold ?? 8
      };

      let matches: DuplicateMatch[] = [];

      if (body.assetHash) {
        // Exact hash match search
        matches = await duplicateQueryService.findExactMatches(body.assetHash, options);
      } else if (body.perceptualHash) {
        // Perceptual hash similarity search
        matches = await duplicateQueryService.findSimilarMatches(
          body.perceptualHash,
          options.threshold ?? 8,
          options
        );
      }

      // Convert Date objects to ISO strings for JSON serialization
      const serializedMatches = matches.map(match => ({
        ...match,
        registeredAt: match.registeredAt instanceof Date 
          ? match.registeredAt.toISOString() 
          : match.registeredAt
      }));

      return {
        matches: serializedMatches,
        count: serializedMatches.length
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to search duplicates';
      fastify.log.error({ err: error }, 'Error searching duplicates:');
      return reply.code(500).send({
        error: message,
        code: 'DUPLICATE_SEARCH_ERROR'
      });
    }
  });
}

