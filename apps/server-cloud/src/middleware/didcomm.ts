/**
 * DIDComm middleware - Authenticates and unpacks DIDComm messages
 */
import { FastifyRequest, FastifyReply } from 'fastify';
import { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { randomBytes } from 'crypto';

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
  veramoAgent: Record<string, unknown> & { didManagerFind?: () => Promise<Array<Record<string, unknown>>>; didManagerGet?: (args: { did: string }) => Promise<Record<string, unknown>>; unpackDIDCommMessage?: (args: Record<string, unknown>) => Promise<Record<string, unknown>> }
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

  // Declare variables outside try block so they're accessible in catch block
  let message: Record<string, unknown> | undefined;
  let senderDid: string = '';
  let recipientDid: string | null = null;
  let recipientKid: string | null = null;
  
  try {
    // Use Veramo's unpackDIDCommMessage as the PRIMARY method
    // This ensures full compatibility with ECDH-1PU+A256KW+A256GCM (authcrypt)
    // and ECDH-ES+A256KW+A256GCM (anoncrypt) from browser Veramo clients
    
    // Log managed DIDs and keys before unpacking, and ensure service DID is available
    try {
      const managedDIDs = await (veramoAgent.didManagerFind?.() || Promise.resolve([]));
      console.log(`📋 [Middleware] Veramo has ${Array.isArray(managedDIDs) ? managedDIDs.length : 0} managed DIDs:`, Array.isArray(managedDIDs) ? managedDIDs.map((d: Record<string, unknown>) => d.did as string) : []);
      
      // If we have a service DID from the manager, ensure it's in Veramo
      if (didcommManager) {
        const serviceDid = didcommManager.getServiceDID();
        if (serviceDid) {
          console.log(`🔍 [Middleware] Service DID from manager: ${serviceDid}`);
          const hasServiceDID = Array.isArray(managedDIDs) && managedDIDs.some((d: Record<string, unknown>) => d.did === serviceDid);
          if (!hasServiceDID) {
            console.warn(`⚠️ [Middleware] Service DID ${serviceDid} not found in Veramo agent!`);
            console.warn(`⚠️ [Middleware] This will prevent decryption. Attempting to refresh...`);
            // Try to refresh the service DID by getting it from the manager's agent
            try {
              const { agent } = didcommManager['agentWrapper'];
              const serviceIdentifier = await agent.didManagerGet({ did: serviceDid });
              console.log(`✅ [Middleware] Service DID refreshed from manager's agent`);
              
              // Force a refresh by querying the database directly
              // The DID should be in the database, so try to find it by alias
              const foundByIdentifier = await (veramoAgent.didManagerFind?.({ alias: 'server-cloud' }) || Promise.resolve([]));
              if (Array.isArray(foundByIdentifier) && foundByIdentifier.length > 0) {
                const firstDid = foundByIdentifier[0] as Record<string, unknown> & { did?: string };
                console.log(`✅ [Middleware] Found service DID by alias: ${firstDid.did}`);
                // Force refresh by getting it again
                if (firstDid.did) {
                  await veramoAgent.didManagerGet?.({ did: firstDid.did });
                }
              } else {
                console.warn(`⚠️ [Middleware] Service DID not found by alias either. This may indicate a database sync issue.`);
              }
            } catch (refreshError: unknown) {
              const errorMessage = refreshError instanceof Error ? refreshError.message : String(refreshError);
              console.error(`❌ [Middleware] Failed to refresh service DID: ${errorMessage}`);
              // Last resort: try to find by alias
              try {
                const foundByAlias = await (veramoAgent.didManagerFind?.({ alias: 'server-cloud' }) || Promise.resolve([]));
                if (Array.isArray(foundByAlias) && foundByAlias.length > 0) {
                  const firstDid = foundByAlias[0] as Record<string, unknown> & { did?: string };
                  console.log(`✅ [Middleware] Found service DID by alias as fallback: ${firstDid.did}`);
                }
              } catch (aliasError) {
                console.error(`❌ [Middleware] Failed to find service DID by alias: ${aliasError}`);
              }
            }
          } else {
            // Log keys for service DID
            try {
              const serviceIdentifier = await (veramoAgent.didManagerGet?.({ did: serviceDid }) || Promise.resolve({ keys: [] }));
              const keys = (serviceIdentifier as Record<string, unknown> & { keys?: Array<Record<string, unknown>> }).keys || [];
              console.log(`🔑 [Middleware] Service DID has ${keys.length} keys:`, 
                keys.map((k: Record<string, unknown>) => ({ kid: k.kid, type: k.type, kms: k.kms })));
              
              // Verify X25519 key is present (required for decryption)
              const x25519Key = keys.find((k: Record<string, unknown>) => k.type === 'X25519');
              if (!x25519Key) {
                console.warn(`⚠️ [Middleware] Service DID missing X25519 key! This will prevent decryption.`);
              } else {
                console.log(`✅ [Middleware] Service DID has X25519 key: ${x25519Key.kid}`);
              }
            } catch (getError: unknown) {
              const errorMessage = getError instanceof Error ? getError.message : String(getError);
              console.error(`❌ [Middleware] Failed to get service DID from Veramo: ${errorMessage}`);
            }
          }
        }
      }
    } catch (logError: unknown) {
      const errorMessage = logError instanceof Error ? logError.message : String(logError);
      console.warn(`⚠️ [Middleware] Could not log managed DIDs:`, errorMessage);
    }
    
    // Parse JWE to extract recipient DID and verify it matches service DID
    
    try {
      const jwe = JSON.parse(packedMessage);
      if (jwe.recipients && Array.isArray(jwe.recipients) && jwe.recipients.length > 0) {
        console.log(`📦 [Middleware] JWE has ${jwe.recipients.length} recipient(s)`);
        jwe.recipients.forEach((recipient: { header?: { kid?: string } }, idx: number) => {
          const kid = recipient.header?.kid || 'missing';
          console.log(`📦 [Middleware] Recipient ${idx} kid:`, kid);
          if (idx === 0) {
            recipientKid = kid;
            // Extract DID from kid (format: did:peer:...)#key-1
            const didMatch = kid.match(/^(did:[^#]+)/);
            if (didMatch) {
              recipientDid = didMatch[1];
              console.log(`🔍 [Middleware] Extracted recipient DID from kid: ${recipientDid}`);
            }
          }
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
    
    // Check if recipient DID matches service DID or is a relationship-specific pairwise DID
    // and ensure encryption key is set up BEFORE unpacking
    if (recipientDid && didcommManager) {
      const serviceDid = didcommManager.getServiceDID();
      
      if (serviceDid && recipientDid === serviceDid) {
        // General operations - use SERVICE_DID
        console.log(`✅ [Middleware] Recipient DID matches service DID`);
        // CRITICAL: Ensure service DID encryption key is set up BEFORE unpacking
        // This is required for Veramo's mapIdentifierKeysToDoc to match keys correctly
        try {
          const serviceIdentifier = await veramoAgent.didManagerGet({ did: serviceDid });
          // Call ensureServiceEncryptionKey to set up the X25519 key metadata
          await didcommManager['ensureServiceEncryptionKey'](serviceIdentifier);
          // Refresh the identifier after ensuring the key is set up
          const refreshedIdentifier = await veramoAgent.didManagerGet({ did: serviceDid });
          console.log(`✅ [Middleware] Service DID encryption key ensured, has ${refreshedIdentifier.keys.length} keys`);
        } catch (keyError: unknown) {
          const keyErrorMessage = keyError instanceof Error ? keyError.message : String(keyError);
          console.warn(`⚠️ [Middleware] Could not ensure service DID encryption key: ${keyErrorMessage}`);
        }
      } else {
        // Check if this is a relationship-specific pairwise DID
        const relationship = didcommManager.findRelationshipByServerDid(recipientDid);
        
        if (relationship) {
          console.log(`✅ [Middleware] Recipient DID is pairwise DID for relationship with ${relationship.peerDid}`);
          console.log(`   → Relationship alias: ${relationship.alias}`);
          console.log(`   → Relationship status: ${relationship.status}`);
          
          // Ensure pairwise DID is available in Veramo and has encryption keys
          try {
            const pairwiseIdentifier = await (veramoAgent.didManagerGet?.({ did: recipientDid }) || Promise.resolve({ keys: [] }));
            const pairwiseKeysCount = (pairwiseIdentifier as Record<string, unknown> & { keys?: Array<unknown> }).keys?.length || 0;
            console.log(`✅ [Middleware] Pairwise DID found in Veramo with ${pairwiseKeysCount} keys`);
            
            // Ensure encryption key is set up (similar to service DID)
            const pairwiseKeys = (pairwiseIdentifier as Record<string, unknown> & { keys?: Array<Record<string, unknown>> }).keys || [];
            const x25519Key = pairwiseKeys.find((k: Record<string, unknown>) => k.type === 'X25519');
            if (!x25519Key) {
              console.warn(`⚠️ [Middleware] Pairwise DID missing X25519 key! This will prevent decryption.`);
            } else {
              console.log(`✅ [Middleware] Pairwise DID has X25519 key: ${x25519Key.kid}`);
            }
          } catch (pairwiseError: unknown) {
            const errorMessage = pairwiseError instanceof Error ? pairwiseError.message : String(pairwiseError);
            console.warn(`⚠️ [Middleware] Pairwise DID not found in Veramo: ${errorMessage}`);
            console.warn(`   → This may indicate the DID was not properly created or was deleted`);
          }
        } else {
          // Neither SERVICE_DID nor pairwise DID
          console.warn(`⚠️ [Middleware] Recipient DID (${recipientDid}) is not SERVICE_DID and not a known pairwise DID`);
          console.warn(`   → SERVICE_DID: ${serviceDid || 'not set'}`);
          console.warn(`   → This may indicate the client is encrypting to an invalid or deleted DID`);
        }
      }
    }
    
    try {
      console.log('🔓 [Middleware] Unpacking with Veramo agent (supports ECDH-1PU and ECDH-ES)...');
      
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
      
      // Enhanced error diagnostics and recovery
      let retrySucceeded = false;
      
      if (errorMsg.includes('unable to decrypt') || errorMsg.includes('unable to parse')) {
        // Try to provide more specific error information
        const diagnosticInfo: Record<string, unknown> = {
          error: errorMsg,
          recipientDid: recipientDid || 'unknown',
        };
        
        if (didcommManager && recipientDid) {
          const serviceDid = didcommManager.getServiceDID();
          const relationship = didcommManager.findRelationshipByServerDid(recipientDid);
          
          diagnosticInfo.serviceDid = serviceDid || 'not set';
          diagnosticInfo.isServiceDid = recipientDid === serviceDid;
          diagnosticInfo.isPairwiseDid = !!relationship;
          
          if (relationship) {
            diagnosticInfo.relationship = {
              peerDid: relationship.peerDid,
              alias: relationship.alias,
              status: relationship.status,
            };
          }
          
          // If recipient DID matches service DID but decryption failed, try to refresh service DID
          if (recipientDid === serviceDid && serviceDid) {
            console.log(`🔄 [Middleware] Recipient DID matches service DID but decryption failed. Refreshing service DID...`);
            try {
              // Ensure the service DID is initialized - this will refresh keys if needed
              await didcommManager.initialize();
              
              // Refresh the identifier from the database to ensure Veramo has the latest key data
              const { agent } = didcommManager['agentWrapper'];
              const serviceIdentifier = await agent.didManagerGet({ did: serviceDid });
              console.log(`✅ [Middleware] Service DID refreshed with ${serviceIdentifier.keys.length} keys`);
              
              // CRITICAL: Ensure the encryption key is properly set up before retry
              // This ensures Veramo's mapIdentifierKeysToDoc can match keys correctly
              await didcommManager['ensureServiceEncryptionKey'](serviceIdentifier);
              
              // Refresh again after ensuring the key is set up
              const refreshedIdentifier = await veramoAgent.didManagerGet({ did: serviceDid });
              console.log(`✅ [Middleware] Service DID encryption key ensured, retrying decryption...`);
              
              // Retry decryption once
              try {
                const unpacked = await veramoAgent.unpackDIDCommMessage({
                  message: packedMessage,
                });
                message = unpacked.message;
                senderDid = unpacked.message.from || '';
                
                if (!senderDid) {
                  throw new Error('Message does not contain sender DID');
                }
                
                console.log(`✅ [Middleware] Veramo unpack successful after retry from ${senderDid}`);
                retrySucceeded = true;
              } catch (retryError: unknown) {
                const retryErrorMsg = retryError instanceof Error ? retryError.message : 'Unknown error';
                console.error(`❌ [Middleware] Retry also failed: ${retryErrorMsg}`);
                diagnosticInfo.retryFailed = true;
                diagnosticInfo.retryError = retryErrorMsg;
              }
            } catch (setupError: unknown) {
              const setupErrorMsg = setupError instanceof Error ? setupError.message : String(setupError);
              console.error(`❌ [Middleware] Failed to refresh service DID: ${setupErrorMsg}`);
              diagnosticInfo.setupError = setupErrorMsg;
            }
          }
        }
        
        // If retry didn't succeed, return error
        if (!retrySucceeded) {
          reply.code(400);
          reply.send({
            error: 'Unable to decrypt or parse message. Ensure the message is valid and the recipient DID is registered.',
            code: 'DECRYPTION_FAILED',
            details: errorMsg,
            diagnostics: diagnosticInfo,
          });
          return null;
        }
        // If retry succeeded, continue processing below (skip other error handlers)
      } else if (errorMsg.includes('not found') || errorMsg.includes('identifier not found')) {
        reply.code(400);
        reply.send({
          error: 'Recipient DID not found. Please register via /didcomm/register-peer first, or ensure relationship is initialized.',
          code: 'DID_NOT_REGISTERED',
          details: errorMsg,
          recipientDid: recipientDid || 'unknown',
        });
        return null;
      } else {
        // Re-throw other errors (will be caught by outer catch)
        throw unpackError;
      }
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
  try {
    const message = {
      type: messageType,
      id: createMessageId(),
      body: responseBody,
      created_time: new Date().toISOString(),
    };

    console.log(`📤 [packDIDCommResponse] Packing ${messageType} for ${recipientDid.substring(0, 30)}...`);

    // Get the pairwise server DID for this relationship
    // Falls back to service DID if pairwise DID doesn't exist (for backward compatibility)
    const pairwiseDid = didcommManager.getPairwiseDid(recipientDid);
    if (pairwiseDid) {
      console.log(`📤 [Response] Using pairwise DID ${pairwiseDid.substring(0, 30)}... for response to ${recipientDid.substring(0, 30)}...`);
    }

    // Pack message (skip relationship check for responses)
    // Note: packMessage internally uses the service DID, but for pairwise relationships
    // we should ideally use the pairwise DID. This is handled in the SDK's packMessage.
    const packed = await didcommManager.packMessage(message, recipientDid, true);
    
    if (!packed || typeof packed !== 'string') {
      console.error(`❌ [packDIDCommResponse] packMessage returned invalid result:`, typeof packed, packed);
      throw new Error(`packMessage returned ${typeof packed} instead of string`);
    }
    
    console.log(`✅ [packDIDCommResponse] Successfully packed message (length: ${packed.length})`);
    return packed;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [packDIDCommResponse] Failed to pack message:`, errorMessage);
    console.error('Response body:', responseBody);
    console.error('Message type:', messageType);
    console.error('Recipient DID:', recipientDid);
    throw error;
  }
}
