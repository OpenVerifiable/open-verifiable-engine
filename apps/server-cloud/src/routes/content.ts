import type { FastifyInstance } from 'fastify';
import type { IndexService } from '@ove/storage';
import type { PostgresAdapter } from '@ove/storage';
import { generateDidKeyFromUserId } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';

/**
 * Content Routes
 * 
 * GET /api/v1/content/my-uploads - List authenticated user's uploaded content
 */
export async function registerContentRoutes(
  fastify: FastifyInstance,
  indexService: IndexService,
  db: PostgresAdapter,
  logtoIssuer?: string
) {
  // Get API key service for unifiedAuth
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const apiKeyService = db.getAPIKeyService(encryptionKey);
  /**
   * List all content uploaded by the authenticated user
   * 
   * @deprecated This HTTP endpoint is deprecated. Use DIDComm message type
   * 'https://openverifiable.org/content/1.0/list-request' via /didcomm endpoint instead.
   */
  fastify.get('/api/v1/content/my-uploads', {
    schema: {
      tags: ['content'],
      description: '[DEPRECATED] List all content uploaded by the authenticated user. Use DIDComm instead.',
      deprecated: true,
      querystring: {
        type: 'object',
        properties: {
          limit: { 
            type: 'number', 
            default: 50, 
            minimum: 1, 
            maximum: 100,
            description: 'Maximum number of items to return'
          },
          offset: { 
            type: 'number', 
            default: 0, 
            minimum: 0,
            description: 'Number of items to skip'
          }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  contentHash: { type: 'string' },
                  contentHashMnemonic: { type: 'string' },
                  registeredAt: { type: 'string' },
                  storageUri: { type: 'string' },
                  c2paPresent: { type: 'boolean' },
                  mimeType: { type: 'string' },
                  dlrId: { type: 'string' }
                }
              }
            },
            total: { type: 'number' },
            limit: { type: 'number' },
            offset: { type: 'number' }
          }
        },
        401: {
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
    },
    preHandler: async (request, reply) => {
      // Log deprecation warning
      fastify.log.warn('⚠️ [DEPRECATED] /api/v1/content/my-uploads endpoint called. Use DIDComm message type "https://openverifiable.org/content/1.0/list-request" via /didcomm endpoint instead.');
      
      // Require JWT authentication
      const auth = await unifiedAuth(request, reply, apiKeyService, undefined, logtoIssuer);
      if (!auth || auth.type !== 'jwt') {
        return; // unifiedAuth already sent the error response
      }
    }
  }, async (request, reply) => {
    const { tenantContext } = await import('../middleware/tenant-context.js');
    await tenantContext(request, reply, db);

    // Verify auth is set (should be set by preHandler)
    if (!request.auth || request.auth.type !== 'jwt') {
      return reply.code(401).send({
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }

    const userId = request.auth.userId;
    if (!userId) {
      return reply.code(401).send({
        error: 'User ID not found in authentication context',
        code: 'AUTH_REQUIRED'
      });
    }
    const { limit = 50, offset = 0 } = request.query as { limit?: number; offset?: number };

    try {
      // Derive entityId from userId using the same method used during upload
      const entityId = generateDidKeyFromUserId(userId);

      // Query content registrations by entity_id
      const registrations = await indexService.queryContentRegistrations(
        { entity_id: entityId },
        limit,
        offset
      );

      // Format response
      const items = registrations.map(reg => ({
        contentHash: reg.content_hash,
        contentHashMnemonic: reg.content_hash_mnemonic || undefined,
        registeredAt: reg.registered_at.toISOString(),
        storageUri: reg.storage_uri,
        c2paPresent: !!reg.dlr_id, // Has DLR = was registered/signed
        mimeType: undefined, // Could join with ove_objects_index if needed
        dlrId: reg.dlr_id || undefined
      }));

      // For now, use the length as total (approximate)
      // In the future, we could add a count method to IndexService
      const total = registrations.length;

      return {
        items,
        total,
        limit,
        offset
      };
    } catch (error: unknown) {
      fastify.log.error(error);
      const message = error instanceof Error ? error.message : 'Failed to retrieve user content';
      return reply.code(500).send({
        error: message,
        code: 'QUERY_ERROR'
      });
    }
  });
}

