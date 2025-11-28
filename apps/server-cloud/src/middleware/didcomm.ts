/**
 * DIDComm middleware - Authenticates and unpacks DIDComm messages
 */
import { FastifyRequest, FastifyReply } from 'fastify';
import { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { randomBytes } from 'crypto';
import type { IDIDComm } from '@veramo/core-types';

/**
 * Create a DIDComm message ID
 */
function createMessageId(): string {
  return randomBytes(16).toString('hex');
}

export interface DIDCommData {
  senderDid: string;
  body: Record<string, unknown>;
  messageType: string;
}

/**
 * Middleware to authenticate and unpack DIDComm messages
 * 
 * @param request - Fastify request
 * @param reply - Fastify reply
 * @param didcommManager - DIDComm manager instance
 * @param veramoAgent - Optional Veramo agent for direct unpacking (for FE compatibility)
 * @returns Unpacked message data or null if error
 */
export async function didcommAuthMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
  didcommManager: DIDCommManager | null,
  veramoAgent: IDIDComm
): Promise<DIDCommData | null> {
  // Check if DIDComm is enabled
  if (!didcommManager) {
    reply.code(503);
    reply.send({
      error: 'DIDComm service not available',
      code: 'SERVICE_UNAVAILABLE',
    });
    return null;
  }

  // Veramo agent is REQUIRED for unpacking (supports ECDH-1PU and ECDH-ES)
  if (!veramoAgent) {
    reply.code(503);
    reply.send({
      error: 'Veramo agent not available for DIDComm unpacking',
      code: 'VERAMO_UNAVAILABLE',
    });
    return null;
  }

  // Check content type
  const contentType = request.headers['content-type'];
  if (contentType !== 'application/didcomm-encrypted+json') {
    // Not a DIDComm message, return null to allow other handlers
    return null;
  }

  // Extract message from body
  // Body can be:
  // 1. A string that's JSON like '{"message": "..."}' - from our content-type parser (parseAs: 'string')
  // 2. A string that's the packed message itself - direct message
  // 3. An object with { message: string } - from JSON parsing (if parser changed)
  let packedMessage: string;
  
  if (typeof request.body === 'string') {
    // Body is a string - try to parse as JSON first (frontend sends JSON.stringify({ message: ... }))
    try {
      const parsed = JSON.parse(request.body);
      if (parsed && typeof parsed === 'object' && typeof parsed.message === 'string') {
        // It's a JSON object with a message property
        packedMessage = parsed.message;
      } else {
        // It's the packed message string itself (not wrapped in JSON)
        packedMessage = request.body;
      }
    } catch {
      // Not valid JSON, assume it's the packed message string itself
      packedMessage = request.body;
    }
  } else if (request.body && typeof request.body === 'object') {
    // Body is already an object, try to extract message property
    const body = request.body as { message?: string };
    if (!body.message || typeof body.message !== 'string') {
      reply.code(400);
      reply.send({
        error: 'Missing DIDComm message in request body',
        code: 'MISSING_MESSAGE',
      });
      return null;
    }
    packedMessage = body.message;
  } else {
    reply.code(400);
    reply.send({
      error: 'Missing DIDComm message in request body',
      code: 'MISSING_MESSAGE',
    });
    return null;
  }

  try {
    // Use Veramo's unpackDIDCommMessage as the PRIMARY method
    // This ensures full compatibility with ECDH-1PU+A256KW+A256GCM (authcrypt)
    // and ECDH-ES+A256KW+A256GCM (anoncrypt) from browser Veramo clients
    let message, senderDid;
    
    // Log managed DIDs and keys before unpacking
    try {
      const managedDIDs = await veramoAgent.didManagerFind();
      console.log(`📋 [Middleware] Veramo has ${managedDIDs.length} managed DIDs:`, managedDIDs.map(d => d.did));
      
      // If we have a service DID from the manager, ensure it's in Veramo
      if (didcommManager) {
        const serviceDid = didcommManager.getServiceDID();
        if (serviceDid) {
          console.log(`🔍 [Middleware] Service DID from manager: ${serviceDid}`);
          const hasServiceDID = managedDIDs.some(d => d.did === serviceDid);
          if (!hasServiceDID) {
            console.warn(`⚠️ [Middleware] Service DID ${serviceDid} not found in Veramo agent!`);
          } else {
            // Log keys for service DID
            const serviceIdentifier = await veramoAgent.didManagerGet({ did: serviceDid });
            console.log(`🔑 [Middleware] Service DID has ${serviceIdentifier.keys.length} keys:`, 
              serviceIdentifier.keys.map(k => ({ kid: k.kid, type: k.type, kms: k.kms })));
          }
        }
      }
    } catch (logError: unknown) {
      const errorMessage = logError instanceof Error ? logError.message : String(logError);
      console.warn(`⚠️ [Middleware] Could not log managed DIDs:`, errorMessage);
    }
    
    try {
      console.log('🔓 [Middleware] Unpacking with Veramo agent (supports ECDH-1PU and ECDH-ES)...');
      
      // Parse JWE to see recipient info
      try {
        const jwe = JSON.parse(packedMessage);
        if (jwe.recipients && Array.isArray(jwe.recipients)) {
          console.log(`📦 [Middleware] JWE has ${jwe.recipients.length} recipient(s)`);
          jwe.recipients.forEach((recipient: { header?: { kid?: string } }, idx: number) => {
            console.log(`📦 [Middleware] Recipient ${idx} kid:`, recipient.header?.kid || 'missing');
          });
        }
        if (jwe.protected) {
          const protectedHeader = JSON.parse(Buffer.from(jwe.protected, 'base64url').toString());
          console.log(`📦 [Middleware] JWE protected header:`, {
            alg: protectedHeader.alg,
            enc: protectedHeader.enc,
            skid: protectedHeader.skid,
            typ: protectedHeader.typ,
          });
        }
      } catch (parseError: unknown) {
        const errorMessage = parseError instanceof Error ? parseError.message : String(parseError);
        console.warn(`⚠️ [Middleware] Could not parse JWE for inspection:`, errorMessage);
      }
      
      const unpacked = await veramoAgent.unpackDIDCommMessage({
        message: packedMessage,
      });
      message = unpacked.message;
      senderDid = unpacked.message.from || '';
      
      if (!senderDid) {
        throw new Error('Message does not contain sender DID');
      }
      
      console.log(`✅ [Middleware] Veramo unpack successful from ${senderDid}`);
    } catch (unpackError: unknown) {
      const errorMsg = unpackError instanceof Error ? unpackError.message : 'Unknown error';
      console.error(`❌ [Middleware] Veramo unpack failed: ${errorMsg}`);
      
      // Provide helpful error messages based on Veramo error types
      if (errorMsg.includes('unable to decrypt') || errorMsg.includes('unable to parse')) {
        reply.code(400);
        reply.send({
          error: 'Unable to decrypt or parse message. Ensure the message is valid and the recipient DID is registered.',
          code: 'DECRYPTION_FAILED',
          details: errorMsg,
        });
        return null;
      }
      
      if (errorMsg.includes('not found') || errorMsg.includes('identifier not found')) {
        reply.code(400);
        reply.send({
          error: 'Recipient DID not found. Please register via /didcomm/register-peer first, or ensure relationship is initialized.',
          code: 'DID_NOT_REGISTERED',
          details: errorMsg,
        });
        return null;
      }
      
      // Re-throw other errors (will be caught by outer catch)
      throw unpackError;
    }

    // Check if this is a relationship initialization message
    const isRelationshipMsg = isRelationshipMessage(message.type);

    // For non-relationship messages, require active relationship
    if (!isRelationshipMsg) {
      const isTrusted = await didcommManager.isTrustedPeer(senderDid);
      if (!isTrusted) {
        reply.code(403);
        reply.send({
          error: 'No active relationship with this service',
          code: 'RELATIONSHIP_REQUIRED',
        });
        return null;
      }
    }

    return {
      senderDid,
      body: message.body as Record<string, unknown>,
      messageType: message.type,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    reply.code(400);
    reply.send({
      error: `Failed to process DIDComm message: ${errorMessage}`,
      code: 'DIDCOMM_ERROR',
    });
    return null;
  }
}

/**
 * Check if message type is a relationship message
 */
export function isRelationshipMessage(messageType: string): boolean {
  return messageType.includes('relationship/1.0/init');
}

/**
 * Pack a DIDComm response message using the pairwise DID for the relationship
 * 
 * @param responseBody - Response body to pack
 * @param messageType - Message type (e.g., 'https://openverifiable.org/ingest/1.0/response')
 * @param recipientDid - Recipient's DID
 * @param didcommManager - DIDComm manager instance
 * @returns Packed message string
 */
export async function packDIDCommResponse(
  responseBody: Record<string, unknown>,
  messageType: string,
  recipientDid: string,
  didcommManager: DIDCommManager
): Promise<string> {
  const message = {
    type: messageType,
    id: createMessageId(),
    body: responseBody,
    created_time: new Date().toISOString(),
  };

  // Get the pairwise server DID for this relationship
  // Falls back to service DID if pairwise DID doesn't exist (for backward compatibility)
  const pairwiseDid = didcommManager.getPairwiseDid(recipientDid);
  if (pairwiseDid) {
    console.log(`📤 [Response] Using pairwise DID ${pairwiseDid.substring(0, 30)}... for response to ${recipientDid.substring(0, 30)}...`);
  }

  // Pack message (skip relationship check for responses)
  // Note: packMessage internally uses the service DID, but for pairwise relationships
  // we should ideally use the pairwise DID. This is handled in the SDK's packMessage.
  return await didcommManager.packMessage(message, recipientDid, true);
}
