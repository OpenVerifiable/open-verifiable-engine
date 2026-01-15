// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';
import { existsSync, readFileSync } from 'fs';

/**
 * Normalize Logto endpoint URL for local vs Docker environments
 * If running locally (not in Docker), replace 'logto:' with 'localhost:'
 */
function normalizeLogtoEndpoint(endpoint: string): string {
  if (!endpoint) return endpoint;
  
  // Check if we're running in Docker by checking for /.dockerenv or /proc/self/cgroup
  const isInDocker = existsSync('/.dockerenv') || 
                    (existsSync('/proc/self/cgroup') && 
                     readFileSync('/proc/self/cgroup', 'utf-8').includes('docker'));
  
  // If not in Docker and endpoint contains 'logto:' (Docker service name), replace with 'localhost:'
  if (!isInDocker && endpoint.includes('logto:')) {
    const normalized = endpoint.replace(/logto:/g, 'localhost:');
    console.log(`[IdentityRoutes] Normalized Logto endpoint from ${endpoint} to ${normalized} (running locally)`);
    return normalized;
  }
  
  return endpoint;
}

export async function registerIdentityRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter,
  logtoIssuer?: string
) {
  // Get Logto Management API URL and M2M token from environment
  let logtoManagementUrl = process.env.LOGTO_ENDPOINT || process.env.LOGTO_API_URL || 'http://localhost:3001';
  // Normalize endpoint for local vs Docker environments
  logtoManagementUrl = normalizeLogtoEndpoint(logtoManagementUrl);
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

      const user = await userResponse.json() as Record<string, unknown>;

      // Transform Logto identities to CAWG format
      const verifiedIdentities = Object.entries((user.identities as Record<string, unknown>) || {}).map(([key, identity]: [string, unknown]) => {
        const id = identity as Record<string, unknown>;
        const details = id.details as Record<string, unknown> | undefined;
        const rawData = details?.rawData as Record<string, unknown> | undefined;
        return {
          type: 'cawg.social_media' as const,
          name: details?.name as string | undefined,
          address: (rawData?.address || details?.email) as string | undefined,
          verifiedAt: new Date().toISOString(),
          provider: {
            id: key,
            name: key.charAt(0).toUpperCase() + key.slice(1),
            type: 'OAuthProvider'
          },
          username: rawData?.username as string | undefined,
          method: 'OAuth'
        };
      });

      return { verifiedIdentities };
    } catch (error: unknown) {
      fastify.log.error('Error fetching verified identities:', error);
      return reply.status(500).send({ 
        error: `Failed to fetch verified identities: ${error instanceof Error ? error.message : 'Unknown error'}` 
      });
    }
  });

  // Bluesky profile endpoint
  fastify.get('/api/v1/identity/bluesky-profile', {
    schema: {
      tags: ['identity'],
      description: 'Get Bluesky profile information for the authenticated user',
      response: {
        200: {
          type: 'object',
          properties: {
            connected: { type: 'boolean' },
            did: { type: 'string', nullable: true },
            handle: { type: 'string', nullable: true },
            pds: { type: 'string', nullable: true },
            displayName: { type: 'string', nullable: true },
            avatar: { type: 'string', nullable: true },
          }
        },
        401: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        },
        404: {
          type: 'object',
          properties: {
            connected: { type: 'boolean' },
            error: { type: 'string', nullable: true }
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

    try {
      const { getBlueskyTokens, getValidAccessToken } = await import('../services/bluesky-token-service.js');
      
      // Check if user has Bluesky connected
      const tokenData = await getBlueskyTokens(userId);
      
      if (!tokenData) {
        return reply.status(404).send({ 
          connected: false,
          error: 'Bluesky not connected'
        });
      }

      // Get valid access token (refresh if needed)
      try {
        const accessToken = await getValidAccessToken(userId);
        
        // Return profile information
        return {
          connected: true,
          did: tokenData.did,
          handle: tokenData.handle,
          pds: tokenData.pds,
          displayName: tokenData.handle, // Could fetch from PDS if needed
          avatar: undefined, // Could fetch from PDS if needed
        };
      } catch (refreshError) {
        fastify.log.error('Error refreshing Bluesky token:', refreshError);
        return reply.status(401).send({ 
          connected: true,
          error: 'Token expired and refresh failed. Please reconnect Bluesky account.'
        });
      }
    } catch (error: unknown) {
      fastify.log.error('Error fetching Bluesky profile:', error);
      return reply.status(500).send({ 
        error: `Failed to fetch Bluesky profile: ${error instanceof Error ? error.message : 'Unknown error'}` 
      });
    }
  });
}

