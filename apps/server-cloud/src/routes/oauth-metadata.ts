// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import { getConfig } from '../config.js';

/**
 * Validate URL to prevent SSRF and ensure HTTPS in production
 */
function validateUrl(url: string, allowLocalhost: boolean = false): void {
  try {
    const parsed = new URL(url);
    
    // In production, require HTTPS
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      throw new Error('URL must use HTTPS in production');
    }
    
    // Check for localhost/private IPs (unless explicitly allowed)
    if (!allowLocalhost) {
      const hostname = parsed.hostname.toLowerCase();
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.startsWith('192.168.') ||
        hostname.startsWith('10.') ||
        hostname.startsWith('172.16.')
      ) {
        throw new Error('URL must not point to localhost or private IP addresses');
      }
    }
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Invalid URL format: ${url}`);
    }
    throw error;
  }
}

/**
 * Register OAuth client metadata endpoints for AT Protocol OAuth
 * These endpoints must be publicly accessible for OAuth client discovery
 */
export async function registerOAuthMetadataRoutes(fastify: FastifyInstance) {
  const baseUrl = process.env.OVE_PUBLIC_ENDPOINT || 
                  process.env.NGROK_BACKEND_URL || 
                  'http://localhost:3000';
  
  // Validate base URL (allow localhost in dev)
  const allowLocalhost = process.env.NODE_ENV !== 'production';
  try {
    validateUrl(baseUrl, allowLocalhost);
  } catch (error) {
    fastify.log.warn(`Invalid base URL for OAuth metadata: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  // Add client ID endpoint (AT Protocol OAuth client ID discovery)
  fastify.get('/client-id', async (request, reply) => {
    try {
      const clientMetadataUri = await getConfig('BLUESKY_CLIENT_METADATA_URI', undefined, false);
      const clientId = await getConfig('BLUESKY_CLIENT_ID', undefined, false) || 
                       clientMetadataUri || 
                       `${baseUrl}/client-id`;
      
      // Return client ID as plain text (AT Protocol expects URL-form client IDs)
      reply.type('text/plain');
      return clientId;
    } catch (error) {
      fastify.log.error('Error getting client ID:', error);
      return reply.status(500).send('Internal Server Error');
    }
  });
  
  // Serve client metadata for AT Protocol OAuth
  fastify.get('/.well-known/oauth-client-metadata.json', async (request, reply) => {
    try {
      // Get Bluesky client config from Vault/env
      const clientMetadataUri = await getConfig('BLUESKY_CLIENT_METADATA_URI', undefined, false);
      const clientId = await getConfig('BLUESKY_CLIENT_ID', undefined, false) || clientMetadataUri || `${baseUrl}/client-id`;
      const scope = await getConfig('BLUESKY_SCOPE', 'atproto transition:generic', false);
      const tokenEndpointAuthMethod = await getConfig('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt', false);
      
      // Validate client metadata URI if provided
      if (clientMetadataUri) {
        try {
          validateUrl(clientMetadataUri, allowLocalhost);
        } catch (error) {
          fastify.log.warn(`Invalid BLUESKY_CLIENT_METADATA_URI: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
      
      // Validate client ID
      if (clientId) {
        try {
          validateUrl(clientId, allowLocalhost);
        } catch (error) {
          fastify.log.warn(`Invalid BLUESKY_CLIENT_ID: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
      
      // Build redirect URIs
      const frontendUrl = process.env.NGROK_FRONTEND_URL || 
                         process.env.VITE_PUBLIC_ENDPOINT || 
                         'http://localhost:5173';
      
      const redirectUris: string[] = [];
      
      // Validate and add redirect URIs
      try {
        validateUrl(`${baseUrl}/auth/callback`, allowLocalhost);
        redirectUris.push(`${baseUrl}/auth/callback`);
      } catch {
        // Skip invalid redirect URI
      }
      
      try {
        validateUrl(`${frontendUrl}/auth/callback`, allowLocalhost);
        redirectUris.push(`${frontendUrl}/auth/callback`);
      } catch {
        // Skip invalid redirect URI
      }
      
      if (redirectUris.length === 0) {
        return reply.status(500).send({ 
          error: 'No valid redirect URIs configured' 
        });
      }
    
      const metadata = {
      client_id: clientId,
      client_name: 'OriginVault',
      client_uri: baseUrl,
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: scope,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      application_type: 'web',
      dpop_bound_access_tokens: true,
    };
    
      // For confidential clients, require JWKS URI
      if (tokenEndpointAuthMethod === 'private_key_jwt') {
        const jwksUri = await getConfig('BLUESKY_JWKS_URI', undefined, false);
        if (!jwksUri) {
          return reply.status(500).send({ 
            error: 'JWKS URI required for private_key_jwt but not configured' 
          });
        }
        
        try {
          validateUrl(jwksUri, allowLocalhost);
          return {
            ...metadata,
            token_endpoint_auth_method: 'private_key_jwt',
            jwks_uri: jwksUri,
            token_endpoint_auth_signing_alg: 'ES256',
          };
        } catch (error) {
          fastify.log.error(`Invalid BLUESKY_JWKS_URI: ${error instanceof Error ? error.message : 'Unknown error'}`);
          return reply.status(500).send({ 
            error: 'Invalid JWKS URI configuration' 
          });
        }
      }
      
      return metadata;
    } catch (error) {
      fastify.log.error('Error generating OAuth client metadata:', error);
      return reply.status(500).send({ 
        error: 'Failed to generate client metadata' 
      });
    }
  });

  // Serve JWKS (public keys) - check if keypair exists
  fastify.get('/.well-known/jwks.json', async (request, reply) => {
    try {
      const { getJWKS } = await import('../services/bluesky-key-service.js');
      const jwks = await getJWKS();
      
      // If JWKS has keys, serve it (regardless of auth method config)
      if (jwks.keys && jwks.keys.length > 0) {
        fastify.log.info('[BLUESKY JWKS] Serving JWKS:', JSON.stringify(jwks, null, 2));
        
        // Set cache headers
        reply.header('Cache-Control', 'public, max-age=3600'); // 1 hour
        reply.header('Content-Type', 'application/json');
        
        return jwks;
      }
      
      // No keys available
      fastify.log.warn('[BLUESKY JWKS] No keys available, returning empty JWKS');
      return { keys: [] };
    } catch (error) {
      fastify.log.error('[BLUESKY JWKS] Error generating JWKS:', error);
      // Return empty JWKS on error (non-blocking)
      return { keys: [] };
    }
  });
  
  // Endpoint for connector to get client assertion (server-side only)
  fastify.post('/api/v1/bluesky/client-assertion', async (request, reply) => {
    // This endpoint should be protected by internal auth or API key
    // Check BLUESKY_ASSERTION_API_KEY first, fall back to SYSTEM_ADMIN_API_KEY
    const apiKey = request.headers['x-api-key'] as string;
    let expectedKey = await getConfig('BLUESKY_ASSERTION_API_KEY', undefined, true);
    
    // Fall back to system admin API key if BLUESKY_ASSERTION_API_KEY not set
    if (!expectedKey) {
      expectedKey = await getConfig('SYSTEM_ADMIN_API_KEY', undefined, true);
    }
    
    if (!expectedKey || apiKey !== expectedKey) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
    
    const { clientId, issuer, tokenEndpoint } = request.body as { clientId: string; issuer?: string; tokenEndpoint?: string };
    
    fastify.log.info('[BLUESKY ASSERTION] Incoming request:', { clientId, issuer, tokenEndpoint });
    
    // Support both issuer (new) and tokenEndpoint (legacy) for backward compatibility
    // Extract issuer from tokenEndpoint if issuer not provided
    let effectiveIssuer: string;
    if (issuer) {
      effectiveIssuer = issuer;
    } else if (tokenEndpoint) {
      // Extract issuer origin from tokenEndpoint URL for backward compatibility
      try {
        effectiveIssuer = new URL(tokenEndpoint).origin;
      } catch {
        return reply.status(400).send({ error: 'Invalid tokenEndpoint URL format' });
      }
    } else {
      return reply.status(400).send({ error: 'clientId and issuer (or tokenEndpoint) required' });
    }
    
    if (!clientId) {
      return reply.status(400).send({ error: 'clientId required' });
    }
    
    fastify.log.info('[BLUESKY ASSERTION] Using issuer:', effectiveIssuer);
    
    try {
      const { createClientAssertion } = await import('../services/bluesky-key-service.js');
      const kid = await getConfig('bluesky/client/kid', undefined, false);
      fastify.log.info('[BLUESKY ASSERTION] Using kid:', kid || 'none');
      
      const assertion = await createClientAssertion(clientId, effectiveIssuer, kid || undefined);
      
      // Decode JWT for logging
      if (assertion) {
        try {
          const parts = assertion.split('.');
          if (parts.length === 3) {
            const header = JSON.parse(Buffer.from(parts[0]!, 'base64url').toString());
            const payload = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString());
            fastify.log.info('[BLUESKY ASSERTION] Generated JWT Header:', JSON.stringify(header, null, 2));
            fastify.log.info('[BLUESKY ASSERTION] Generated JWT Payload:', JSON.stringify(payload, null, 2));
          }
        } catch (decodeError) {
          fastify.log.warn('[BLUESKY ASSERTION] Could not decode JWT for logging:', decodeError);
        }
      }
      
      return { client_assertion: assertion };
    } catch (error) {
      fastify.log.error('Error generating client assertion:', error);
      return reply.status(500).send({ 
        error: 'Failed to generate client assertion' 
      });
    }
  });
  
  // Endpoint for connector to store/retrieve OAuth state (PKCE, DPoP, etc.)
  fastify.post('/api/v1/bluesky/state', async (request, reply) => {
    // Check BLUESKY_ASSERTION_API_KEY first, fall back to SYSTEM_ADMIN_API_KEY
    const apiKey = request.headers['x-api-key'] as string;
    let expectedKey = await getConfig('BLUESKY_ASSERTION_API_KEY', undefined, true);
    
    // Fall back to system admin API key if BLUESKY_ASSERTION_API_KEY not set
    if (!expectedKey) {
      expectedKey = await getConfig('SYSTEM_ADMIN_API_KEY', undefined, true);
    }
    
    if (!expectedKey || apiKey !== expectedKey) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
    
    const { state, action, data } = request.body as { 
      state: string; 
      action: 'store' | 'get' | 'delete';
      data?: unknown;
    };
    
    if (!state || !action) {
      return reply.status(400).send({ error: 'state and action required' });
    }
    
    try {
      const { storeOAuthState, getOAuthState, deleteOAuthState } = await import('../services/bluesky-state-store.js');
      
      if (action === 'store') {
        if (!data) {
          return reply.status(400).send({ error: 'data required for store action' });
        }
        await storeOAuthState(state, data as Parameters<typeof storeOAuthState>[1]);
        return { success: true };
      } else if (action === 'get') {
        const stateData = await getOAuthState(state);
        if (!stateData) {
          return reply.status(404).send({ error: 'State not found or expired' });
        }
        return stateData;
      } else if (action === 'delete') {
        await deleteOAuthState(state);
        return { success: true };
      } else {
        return reply.status(400).send({ error: 'Invalid action' });
      }
    } catch (error) {
      fastify.log.error('Error handling OAuth state:', error);
      return reply.status(500).send({ 
        error: 'Failed to handle OAuth state' 
      });
    }
  });
}

