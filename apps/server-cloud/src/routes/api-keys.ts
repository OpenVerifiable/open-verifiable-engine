// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';
import { CredoIssuer, createCredoAgent } from '@openverifiable/open-verifiable-id-sdk';
import { DataSource } from 'typeorm';
import { Entities } from '@veramo/data-store';
import type { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';

/**
 * API Key Credential Routes
 * 
 * POST /api-keys/issue-credential - Issue API Key as AnonCred credential (DIDComm)
 * POST /api-keys/credential-request - Handle credential request from holder (DIDComm)
 * POST /api-keys - Create traditional API key (Studio-compatible)
 * GET /api-keys - List user's API keys
 * DELETE /api-keys/:fingerprint - Revoke API key
 */
export async function registerAPIKeyRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter,
  dbConnection: DataSource,
  didcommManager?: DIDCommManager | null
) {
  // Use EXTERNAL_DB_ENCRYPTION_KEY or fall back to ENCRYPTION_KEY, or use dev default
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'; // Dev default
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  // Initialize Credo agent for API key credential issuance
  // This uses the same Postgres connection as Veramo
  let credoAgent: Awaited<ReturnType<typeof createCredoAgent>> | null = null;
  const kmsSecretKey = process.env.OVE_KMS_SECRET_KEY || process.env.ENCRYPTION_KEY || '';

  try {
    credoAgent = await createCredoAgent({
      // dbConnection, // Use SQLite for now to avoid conflicts
      kmsSecretKey,
      walletId: 'ove_wallet_sqlite_api_keys',
      label: 'OVE-Engine-API-Keys',
      endpoint: process.env.OVE_PUBLIC_ENDPOINT,
    } as Record<string, unknown>);
    fastify.log.info('Credo agent initialized for API key credentials');
  } catch (error) {
    fastify.log.warn({ err: error }, 'Failed to initialize Credo agent, VP-based API keys will be unavailable:');
  }

  /**
   * Issue API Key Credential (AnonCred)
   * 
   * Instead of generating a traditional API key, issue an AnonCreds credential.
   * User stores this in their wallet and presents VP when calling API.
   */
  fastify.post('/api-keys/issue-credential', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth || auth.type !== 'jwt') {
        return reply.code(403).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['api-keys'],
      description: 'Issue API Key Credential (AnonCred) via DIDComm',
      body: {
        type: 'object',
        required: ['name', 'scopes'],
        properties: {
          name: { type: 'string' },
          scopes: { 
            type: 'array',
            items: { type: 'string' }
          },
          tier: { 
            type: 'string',
            enum: ['free', 'pro', 'enterprise']
          },
          expiresInDays: { type: 'number' },
          connectionId: { 
            type: 'string',
            description: 'Optional DIDComm connection ID if connection already established'
          }
        }
      }
    }
  }, async (req, reply) => {
    if (!credoAgent) {
      return reply.code(503).send({
        error: 'Credo agent not available',
        code: 'CREDO_UNAVAILABLE',
        hint: 'VP-based API keys require Credo agent initialization'
      });
    }

    const { name, scopes, tier = 'free', expiresInDays = 30 } = req.body as {
      name: string;
      scopes: string[];
      tier?: 'free' | 'pro' | 'enterprise';
      expiresInDays?: number;
    };

    const userId = req.auth?.userId;
    const tenantId = req.auth?.tenantId;

    if (!userId) {
      return reply.code(400).send({
        error: 'User ID not found in auth context',
        code: 'USER_ID_MISSING'
      });
    }

    try {
      // For now, we need a credential definition ID
      // In production, this would be pre-registered on cheqd
      const credentialDefinitionId = process.env.API_KEY_CRED_DEF_ID || '';

      if (!credentialDefinitionId) {
        return reply.code(503).send({
          error: 'API Key credential definition not configured',
          code: 'CRED_DEF_NOT_CONFIGURED',
          hint: 'Set API_KEY_CRED_DEF_ID environment variable'
        });
      }

      // Get issuer DID from environment or use service DID
      const issuerDid = process.env.OVE_SERVICE_DID || 
                       process.env.CHEQD_DID || 
                       'did:example:issuer';
      
      const issuer = new CredoIssuer(credoAgent, credentialDefinitionId, issuerDid);
      
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresInDays);

      // Get optional connection ID from request (if DIDComm connection already established)
      const connectionId = (req.body as { connectionId?: string }).connectionId;

      // Create credential offer using DIDComm protocol
      const result = await issuer.createCredentialOffer(
        userId,
        tenantId || 'default',
        scopes,
        tier,
        expiresAt,
        connectionId
      );

      // If connectionId provided, we could send the offer via DIDComm immediately
      // For now, return the offer for the client to handle
      return {
        credentialId: result.credentialId,
        offer: result.offer,
        offerUrl: result.offerUrl,
        message: 'Accept this credential offer in your Credo wallet to receive API access. The offer is formatted for DIDComm Issue Credential v2 protocol.',
        expiresAt: expiresAt.toISOString(),
        connectionId: result.connectionId,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to issue credential';
      fastify.log.error({ err: error }, 'Error issuing API key credential:');
      return reply.code(500).send({
        error: message,
        code: 'CREDENTIAL_ISSUE_ERROR'
      });
    }
  });

  /**
   * Handle Credential Request (DIDComm Protocol)
   * 
   * Called when holder sends a credential request after receiving an offer.
   * Issues the credential and returns it via DIDComm.
   */
  fastify.post('/api-keys/credential-request', {
    schema: {
      tags: ['api-keys'],
      description: 'Handle credential request from holder (DIDComm Issue Credential v2)',
      body: {
        type: 'object',
        required: ['credentialId', 'credentialRequest'],
        properties: {
          credentialId: { type: 'string' },
          credentialRequest: { type: 'object' },
          connectionId: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    if (!credoAgent) {
      return reply.code(503).send({
        error: 'Credo agent not available',
        code: 'CREDO_UNAVAILABLE',
        hint: 'VP-based API keys require Credo agent initialization'
      });
    }

    const { credentialId, credentialRequest, connectionId } = req.body as {
      credentialId: string;
      credentialRequest: Record<string, unknown>;
      connectionId?: string;
    };

    try {
      const credentialDefinitionId = process.env.API_KEY_CRED_DEF_ID || '';
      if (!credentialDefinitionId) {
        return reply.code(503).send({
          error: 'API Key credential definition not configured',
          code: 'CRED_DEF_NOT_CONFIGURED'
        });
      }

      const issuerDid = process.env.OVE_SERVICE_DID || 
                       process.env.CHEQD_DID || 
                       'did:example:issuer';
      
      const issuer = new CredoIssuer(credoAgent, credentialDefinitionId, issuerDid);

      // Process the credential request and issue the credential
      const issueMessage = await issuer.processCredentialRequest(credentialId, credentialRequest);

      // If DIDComm manager available and connectionId provided, send via DIDComm
      if (didcommManager && connectionId) {
        // TODO: Send issue message via DIDComm to the connection
        // For now, return the message for client to handle
        fastify.log.info(`Credential issued for ${credentialId}, ready for DIDComm delivery`);
      }

      return {
        success: true,
        credentialId,
        issueMessage,
        message: 'Credential issued successfully. Ready for DIDComm delivery.',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to process credential request';
      fastify.log.error({ err: error }, 'Error processing credential request:');
      return reply.code(500).send({
        error: message,
        code: 'CREDENTIAL_REQUEST_ERROR'
      });
    }
  });

  /**
   * Create traditional API key (Studio-compatible)
   */
  fastify.post('/api-keys', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth) {
        return; // Error already sent
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['api-keys'],
      description: 'Create traditional API key (Studio-compatible)',
      body: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          expiresInDays: { type: 'number' }
        }
      }
    }
  }, async (req, reply) => {
    const { name, expiresInDays = 30 } = req.body as {
      name: string;
      expiresInDays?: number;
    };

    const userId = req.auth?.userId;
    const tenantId = req.auth?.tenantId;

    if (!userId) {
      return reply.code(400).send({
        error: 'User ID not found in auth context',
        code: 'USER_ID_MISSING'
      });
    }

    try {
      // Generate API key
      const { APIKeyService } = await import('@ove/storage');
      const apiKey = APIKeyService.generateAPIKey(userId);
      
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresInDays);

      // Create API key entity
      const keyEntity = await apiKeyService.create(
        apiKey,
        name,
        userId,
        tenantId,
        undefined, // customerId
        expiresAt
      );

      return {
        apiKey,
        fingerprint: keyEntity.fingerprint,
        name: keyEntity.name,
        expiresAt: keyEntity.expiresAt.toISOString(),
        tenantId: keyEntity.tenantId
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create API key';
      fastify.log.error({ err: error }, 'Error creating API key:');
      return reply.code(500).send({
        error: message,
        code: 'API_KEY_CREATE_ERROR'
      });
    }
  });

  /**
   * List user's API keys
   */
  fastify.get('/api-keys', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth) {
        return; // Error already sent
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['api-keys'],
      description: 'List user\'s API keys'
    }
  }, async (req) => {
    const userId = req.auth?.userId;
    const tenantId = req.auth?.tenantId;

    const keys = await apiKeyService.find(
      { userId, tenantId },
      { decryptionNeeded: false }
    );

    // Don't expose full API keys, just metadata
    return {
      keys: keys.map(k => ({
        fingerprint: k.fingerprint,
        name: k.name,
        revoked: k.revoked,
        expiresAt: k.expiresAt.toISOString(),
        createdAt: k.createdAt.toISOString(),
        tenantId: k.tenantId
      }))
    };
  });

  /**
   * Revoke API key
   */
  fastify.delete('/api-keys/:fingerprint', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth) {
        return; // Error already sent
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['api-keys'],
      description: 'Revoke API key',
      params: {
        type: 'object',
        properties: {
          fingerprint: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { fingerprint } = req.params as { fingerprint: string };
    const userId = req.auth?.userId;

    // Find the key to verify ownership
    const keys = await apiKeyService.find(
      { userId },
      { decryptionNeeded: false }
    );

    const key = keys.find(k => k.fingerprint === fingerprint);

    if (!key) {
      return reply.code(404).send({
        error: 'API key not found',
        code: 'API_KEY_NOT_FOUND'
      });
    }

    // Revoke the key by updating directly
    // Since we can't decrypt the stored key, we'll use a direct query
    const pool = dbAdapter.getPool();
    await pool.query(
      'UPDATE "apiKey" SET "revoked" = true, "updatedAt" = NOW() WHERE "fingerprint" = $1',
      [fingerprint]
    );

    return { success: true, message: 'API key revoked' };
  });
}

