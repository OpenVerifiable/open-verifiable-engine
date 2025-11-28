/**
 * Relationship middleware - Handles DIDComm relationship initialization
 */
import { FastifyRequest, FastifyReply } from 'fastify';
import { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { RelationshipInitRequestSchema } from '@ove/schemas';

/**
 * Check if message type is a relationship message
 */
export function isRelationshipMessage(messageType: string): boolean {
  return messageType.includes('relationship/1.0/init');
}

/**
 * Handle relationship initialization request
 * 
 * @param body - Request body (already validated)
 * @param senderDid - Sender's DID
 * @param didcommManager - DIDComm manager instance
 * @returns Response message and acceptance status
 */
export async function handleRelationshipInit(
  body: Record<string, unknown>,
  senderDid: string,
  didcommManager: DIDCommManager
): Promise<{ response: string; accepted: boolean }> {
  console.log(`🔄 [Relationship Init] Processing init request from ${senderDid}`);
  console.log(`📦 [Relationship Init] Request body:`, JSON.stringify(body, null, 2));
  
  // Validate request schema - throw on validation errors
  let request;
  try {
    request = RelationshipInitRequestSchema.parse({
      type: 'https://openverifiable.org/relationship/1.0/init-request',
      id: `rel-init-${Date.now()}`,
      body,
      created_time: new Date().toISOString(),
    });
    console.log(`✅ [Relationship Init] Schema validation passed`);
  } catch (validationError: unknown) {
    const errorMessage = validationError instanceof Error ? validationError.message : String(validationError);
    console.error(`❌ [Relationship Init] Schema validation failed:`, validationError);
    throw new Error(`Invalid relationship init request: ${errorMessage}`);
  }

  // Extract requester info
  const requesterDid = request.body.requesterDid || senderDid;
  const alias = request.body.requesterAlias || 'unknown';
  const capabilities = request.body.capabilities || [];

  // Accept the relationship (auto-accept for now)
  // In production, you might want to add approval logic here
  const responseMessage = await didcommManager.acceptRelationship(
    requesterDid,
    alias,
    capabilities
  );

  return {
    response: responseMessage,
    accepted: true,
  };
}

/**
 * Require active relationship for a request
 * 
 * @param request - Fastify request
 * @param reply - Fastify reply
 * @param didcommManager - DIDComm manager instance
 * @param senderDid - Sender's DID (from didcommAuthMiddleware)
 * @returns true if relationship is active, false otherwise
 */
export async function requireActiveRelationship(
  request: FastifyRequest,
  reply: FastifyReply,
  didcommManager: DIDCommManager | null,
  senderDid: string
): Promise<boolean> {
  if (!didcommManager) {
    reply.code(503);
    reply.send({
      error: 'DIDComm service not available',
      code: 'SERVICE_UNAVAILABLE',
    });
    return false;
  }

  const isActive = await didcommManager.isTrustedPeer(senderDid);
  
  if (!isActive) {
    reply.code(403);
    reply.send({
      error: 'No active relationship with this service',
      code: 'RELATIONSHIP_REQUIRED',
    });
  return false;
}

  return true;
}
