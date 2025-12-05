import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';

export async function registerIdentityRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter,
  logtoIssuer?: string
) {
  // Get Logto Management API URL and M2M token from environment
  const logtoManagementUrl = process.env.LOGTO_ENDPOINT || process.env.LOGTO_API_URL || 'http://localhost:3001';
  const logtoM2MToken = process.env.LOGTO_M2M_TOKEN || process.env.LOGTO_ADMIN_SECRET || '';

  // Get API key service for unifiedAuth
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  fastify.get('/api/v1/identity/verified-identities', {
    schema: {
      tags: ['identity'],
      description: 'Get verified identities from Logto for the authenticated user',
      response: {
        200: {
          type: 'object',
          properties: {
            verifiedIdentities: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  name: { type: 'string', nullable: true },
                  address: { type: 'string', nullable: true },
                  verifiedAt: { type: 'string' },
                  provider: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      type: { type: 'string' }
                    }
                  },
                  username: { type: 'string', nullable: true },
                  method: { type: 'string' }
                }
              }
            }
          }
        },
        401: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        },
        503: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        }
      }
    },
    preHandler: async (request, reply) => {
      // Requires JWT authentication
      const auth = await unifiedAuth(request, reply, apiKeyService, undefined, logtoIssuer);
      if (!auth || auth.type !== 'jwt') {
        return; // unifiedAuth already sent the error response
      }
    }
  }, async (request, reply) => {
    if (!request.auth || request.auth.type !== 'jwt') {
      return reply.status(401).send({ error: 'Authentication required' });
    }

    const userId = request.auth.userId;

    if (!logtoM2MToken) {
      fastify.log.warn('⚠️ LOGTO_M2M_TOKEN not configured, cannot fetch user identities');
      return reply.status(503).send({ error: 'Identity service not configured' });
    }

    try {
      // Fetch user from Logto Management API
      const userResponse = await fetch(`${logtoManagementUrl}/api/users/${userId}`, {
        headers: { 
          'Authorization': `Bearer ${logtoM2MToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (!userResponse.ok) {
        fastify.log.error(`Failed to fetch user from Logto: ${userResponse.status} ${userResponse.statusText}`);
        return reply.status(userResponse.status).send({ 
          error: `Failed to fetch user from Logto: ${userResponse.statusText}` 
        });
      }

      const user = await userResponse.json();

      // Transform Logto identities to CAWG format
      const verifiedIdentities = Object.entries(user.identities || {}).map(([key, identity]: [string, any]) => ({
        type: 'cawg.social_media' as const,
        name: identity.details?.name,
        address: identity.details?.rawData?.address || identity.details?.email,
        verifiedAt: new Date().toISOString(),
        provider: {
          id: key,
          name: key.charAt(0).toUpperCase() + key.slice(1),
          type: 'OAuthProvider'
        },
        username: identity.details?.rawData?.username,
        method: 'OAuth'
      }));

      return { verifiedIdentities };
    } catch (error: any) {
      fastify.log.error('Error fetching verified identities:', error);
      return reply.status(500).send({ 
        error: `Failed to fetch verified identities: ${error.message}` 
      });
    }
  });
}

