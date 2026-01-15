// @ts-nocheck
/**
 * Connect Routes - Aries Out-of-Band Invitations and Connection Management
 * 
 * Enables Bifold wallet users to connect and receive Proof of Upload credentials
 */
import type { FastifyInstance } from 'fastify';
import type { Agent } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';
import type { Engine } from '@ove/engine-core';

export interface ConnectRoutesDependencies {
  credoAgent: Agent | null;
  engine: Engine;
  connectionService?: CredoConnectionManager | null;
}

/**
 * Register connection and invitation routes
 */
export async function registerConnectRoutes(
  fastify: FastifyInstance,
  deps: ConnectRoutesDependencies
) {
  const { credoAgent, engine, connectionService: providedConnectionService } = deps;

  if (!credoAgent) {
    fastify.log.warn('Credo agent not available. Connect routes will be disabled.');
    return;
  }

  // Use provided connection service if available, otherwise create new one
  // This ensures we use the same instance created in server.ts
  const connectionService = providedConnectionService || new CredoConnectionManager(credoAgent);
  
  // Debug: Log agent identity and modules at route registration time
  const agentModules = (credoAgent as Record<string, unknown> & { modules?: Record<string, unknown> }).modules;
  const agentId = (credoAgent as Record<string, unknown> & { config?: { label?: string } }).config?.label || 'unknown';
  fastify.log.info(`🔍 [Connect Routes] Agent ID: ${agentId}`);
  fastify.log.info(`🔍 [Connect Routes] Available modules: ${agentModules ? Object.keys(agentModules).join(', ') : 'none'}`);
  fastify.log.info(`🔍 [Connect Routes] ConnectionService instance: ${providedConnectionService ? 'provided (shared)' : 'new (isolated)'}`);

  /**
   * POST /api/v1/connect/invitation
   * 
   * Create an Out-of-Band invitation for wallet connection
   * Associates the invitation with an uploadId for credential issuance
   */
  fastify.post('/api/v1/connect/invitation', {
    schema: {
      tags: ['connect'],
      description: 'Create an Aries Out-of-Band invitation for wallet connection',
      body: {
        type: 'object',
        properties: {
          uploadHash: { type: 'string', description: 'Optional asset hash to correlate with credential issuance' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            invitationUrl: { type: 'string' },
            invitationId: { type: 'string' },
            uploadHash: { type: 'string', nullable: true },
            qrCode: { type: 'string', description: 'Base64-encoded QR code image (optional)' },
          },
        },
        500: {
          type: 'object',
          properties: {
            error: { type: 'string' },
          },
        },
      },
    },
  }, async (req, reply) => {
    try {
      const { uploadHash } = req.body as { uploadHash?: string };

      // Create invitation with metadata
      const metadata = uploadHash ? { uploadHash } : undefined;
      const invitation = await connectionService.createInvitation(metadata);

      // Generate QR code (optional - can be done client-side)
      // For now, return the URL and let the frontend generate QR

      return {
        invitationUrl: invitation.invitationUrl,
        invitationId: invitation.invitationId,
        uploadHash: invitation.metadata?.uploadHash,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to create invitation';
      fastify.log.error({ error }, 'Failed to create invitation');
      return (reply as any).code(500).send({ error: errorMessage });
    }
  });

  /**
   * GET /api/v1/connect/invitation/:id
   * 
   * Retrieve invitation by ID (for QR code scanning)
   * Also handles ?oob=<base64> parameter format
   */
  fastify.get('/api/v1/connect/invitation/:id', {
    schema: {
      tags: ['connect'],
      description: 'Get invitation by ID',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          oob: { type: 'string' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            invitation: { type: 'object' },
          },
        },
        404: {
          type: 'object',
          properties: {
            error: { type: 'string' },
          },
        },
      },
    },
  }, async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { oob } = req.query as { oob?: string };
      
      // If oob parameter is provided, decode it and return directly
      if (oob) {
        try {
          const decoded = Buffer.from(oob, 'base64url').toString('utf-8');
          const invitation = JSON.parse(decoded);
          fastify.log.info('Returning invitation from oob parameter');
          return { invitation };
        } catch (e: unknown) {
          const errorMsg = e instanceof Error ? e.message : String(e);
          fastify.log.warn({ errorMsg }, 'Failed to decode oob parameter:');
          // Fall through to ID lookup
        }
      }
      
      const stored = connectionService.getInvitation(id);

      if (!stored) {
        fastify.log.warn(`Invitation not found for ID: ${id}`);
        return (reply as any).code(404).send({ error: 'Invitation not found or expired' });
      }

      // Log what we're about to return
      fastify.log.info(`Returning invitation for ID: ${id}`);
      fastify.log.info(`Invitation type: ${typeof stored.invitation}`);
      fastify.log.info(`Invitation keys: ${stored.invitation ? Object.keys(stored.invitation).join(', ') : 'null'}`);
      
      // Ensure it's a plain object
      const invitation = stored.invitation;
      
      // If invitation is null or undefined, return error
      if (!invitation) {
        fastify.log.error('Invitation is null or undefined');
        (reply as any).code(500);
        return { error: 'Invitation data is missing' };
      }
      
      const response = { invitation };
      
      // Verify it can be serialized
      try {
        const serialized = JSON.stringify(response);
        fastify.log.info(`Serialized invitation length: ${serialized.length}`);
      } catch (e: unknown) {
        const errorMsg = e instanceof Error ? e.message : String(e);
        fastify.log.error({ errorMsg }, 'Failed to serialize invitation:');
        (reply as any).code(500);
        return { error: 'Failed to serialize invitation' };
      }

      return response;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to get invitation';
      const errorDetails = error instanceof Error ? error.stack : String(error);
      fastify.log.error({ errorDetails }, 'Failed to get invitation:');
      (reply as any).code(500);
      return { error: errorMessage };
    }
  });

  /**
   * GET /api/v1/connect/status/:uploadHash
   * 
   * Check connection status for an upload
   */
  fastify.get('/api/v1/connect/status/:uploadHash', {
    schema: {
      tags: ['connect'],
      description: 'Get connection status for an upload',
      params: {
        type: 'object',
        properties: {
          uploadHash: { type: 'string' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            connected: { type: 'boolean' },
            connectionId: { type: 'string', nullable: true },
            state: { type: 'string', nullable: true },
            credentialIssued: { type: 'boolean' },
          },
        },
      },
    },
  }, async (req) => {
    const { uploadHash } = req.params as { uploadHash: string };
    const connection = connectionService.getConnectionByMetadata({ uploadHash });

    return {
      connected: connection?.state === 'completed',
      connectionId: connection?.connectionId || null,
      state: connection?.state || null,
      credentialIssued: false, // TODO: Track credential issuance status
    };
  });

  // Cleanup expired invitations periodically
  setInterval(() => {
    connectionService.cleanupExpiredInvitations();
  }, 60 * 60 * 1000); // Every hour

  fastify.log.info('Connect routes registered');
}

