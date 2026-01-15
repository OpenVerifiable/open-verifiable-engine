// @ts-nocheck
/**
 * DIDComm Message Handler Route
 * 
 * Handles incoming Aries DIDComm messages for connection establishment
 * and credential issuance
 */
import type { FastifyInstance } from 'fastify';
import type { Agent } from '@credo-ts/core/build/index.js';
import { ConnectionsApi } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';
import type { Engine } from '@ove/engine-core';

export interface DIDCommRoutesDependencies {
  credoAgent: Agent | null;
  connectionService: CredoConnectionManager;
  engine: Engine;
}

/**
 * Register DIDComm message handler routes
 */
export async function registerDIDCommRoutes(
  fastify: FastifyInstance,
  deps: DIDCommRoutesDependencies
) {
  const { credoAgent, connectionService, engine } = deps;

  if (!credoAgent) {
    fastify.log.warn('Credo agent not available. DIDComm routes will be disabled.');
    return;
  }

  /**
   * POST /api/v1/didcomm/message
   * 
   * Handle incoming DIDComm messages (connection requests, credential requests, etc.)
   */
  fastify.post('/api/v1/didcomm/message', {
    schema: {
      tags: ['didcomm'],
      description: 'Handle incoming Aries DIDComm message',
      consumes: [
        'application/didcomm-encrypted+json', 
        'application/json', 
        'application/ssi-agent-wire',
        'application/didcomm-envelope-enc'
      ],
      body: {
        // Allow object (JSON) or string (parsed body)
        anyOf: [
          { type: 'object' },
          { type: 'string' }
        ]
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'object' },
          },
        },
        400: {
          type: 'object',
          properties: {
            error: { type: 'string' },
          },
        },
      },
    },
  }, async (req, reply) => {
    try {
      const contentType = req.headers['content-type'];
      let rawBody: unknown = req.body;

      // Normalize Buffer → string
      if (Buffer.isBuffer(rawBody)) {
        rawBody = rawBody.toString('utf-8');
      }

      const bodyType = typeof rawBody;
      const bodyPreview =
        bodyType === 'string'
          ? (rawBody as string).slice(0, 100)
          : bodyType === 'object'
          ? Object.keys(rawBody as object).join(', ')
          : '';

      fastify.log.info(
        `🔍 [DIDComm Debug] Content-Type: ${contentType}, Body Type: ${bodyType}, Preview: ${bodyPreview}`
      );

      let messageToProcess: Record<string, unknown> | undefined;

      if (typeof rawBody === 'string') {
        try {
          // Try parsing as JSON (JWE JSON format)
          const parsed = JSON.parse(rawBody);
          if (typeof parsed === 'object' && parsed !== null) {
             const keys = Object.keys(parsed);
             fastify.log.info(`🔍 [DIDComm Debug] JWE Keys: ${keys.join(', ')}`);
             
             // Check for required JWE fields
             const hasProtected = 'protected' in parsed;
             const hasIv = 'iv' in parsed;
             const hasCiphertext = 'ciphertext' in parsed;
             const hasTag = 'tag' in parsed;
             fastify.log.info(`🔍 [DIDComm Debug] JWE Check: protected=${hasProtected}, iv=${hasIv}, ciphertext=${hasCiphertext}, tag=${hasTag}`);
             
             // If it looks like a JWE, use the object
             messageToProcess = parsed;
          } else {
             messageToProcess = rawBody;
          }
        } catch {
          // Not JSON, treat as string (Compact JWE)
          messageToProcess = rawBody;
        }
      } else {
        messageToProcess = rawBody;
      }

      // Optional: try to infer something about the envelope for logs
      let debugType = 'unknown';
      if (typeof messageToProcess === 'string') {
        debugType = 'string-message';
      } else if (messageToProcess && typeof messageToProcess === 'object') {
         if ('protected' in messageToProcess) debugType = 'JWE-envelope';
         else if ('@type' in messageToProcess) debugType = messageToProcess['@type'];
      }

      fastify.log.info(`Processing DIDComm message envelope (${debugType})`);

      // Hand off to Credo; it will decrypt, route to DIDExchange/IssueCredential, etc.
      // We pass the parsed object (if JWE JSON) or string (if Compact JWE)
      await credoAgent.receiveMessage(messageToProcess);

      // Return acknowledgment
      return {
        message: {
          '@type': 'https://didcomm.org/messagepickup/2.0/status',
          '@id': `status-${Date.now()}`,
          message_count: 0,
        },
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to process DIDComm message';
      const errorStack = error instanceof Error ? error.stack : undefined;
      fastify.log.error({ stack: errorStack }, `Failed to process DIDComm message: ${errorMessage}`);
      return reply.code(400).send({ error: errorMessage });
    }
  });

  fastify.log.info('DIDComm routes registered');
}

/**
 * Handle connection establishment messages
 */
async function handleConnectionMessage(
  agent: Agent,
  connectionService: CredoConnectionManager,
  message: Record<string, unknown>,
  fastify: FastifyInstance
): Promise<void> {
  // Check if DIDExchange module is available
  if (!agent.modules.didExchange) {
    fastify.log.warn('DIDExchange module not available. Connection handling may be limited.');
    return;
  }

  // Handle connection request
  if (message['@type'] === 'https://didcomm.org/didexchange/1.0/request') {
    fastify.log.info('Received DID Exchange request');
    // Connection will be handled by Credo's DIDExchange module
    // We just need to track it
  }

  // Handle connection response
  if (message['@type'] === 'https://didcomm.org/didexchange/1.0/response') {
    fastify.log.info('Received DID Exchange response');
    // Connection established - trigger credential issuance if uploadId is correlated
  }
}

/**
 * Handle credential-related messages
 */
async function handleCredentialMessage(
  agent: Agent,
  connectionService: CredoConnectionManager,
  engine: Engine,
  message: Record<string, unknown>,
  fastify: FastifyInstance
): Promise<void> {
  // Check if IssueCredential module is available
  if (!agent.modules.issueCredential) {
    fastify.log.warn('IssueCredential module not available. Credential handling may be limited.');
    return;
  }

  // Handle credential request
  if (message['@type'] === 'https://didcomm.org/issue-credential/2.0/request-credential') {
    fastify.log.info('Received credential request');
    
    // Extract thread ID to find the original offer
    const threadId = message['~thread']?.thid;
    if (!threadId) {
      fastify.log.warn('Credential request missing thread ID');
      return;
    }

    // Find connection and uploadHash from metadata
    const connection = connectionService.getConnection(threadId);
    if (!connection || !connection.metadata?.uploadHash) {
      fastify.log.warn('No connection found for credential request');
      return;
    }

    const uploadHash = connection.metadata.uploadHash as string;
    // Issue credential using the engine
    // This would need to be implemented based on the upload record
    fastify.log.info(`Issuing credential for upload: ${uploadHash}`);
    // TODO: Implement credential issuance
  }
}
