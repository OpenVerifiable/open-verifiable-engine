// @ts-nocheck
import { BasicMessageEventTypes, BasicMessageRole, CredentialEventTypes } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';
import type { Engine } from '@ove/engine-core';
import type { FastifyInstance } from 'fastify';

type AnyRecord = Record<string, any>;
type ConnectionRecord = AnyRecord & {
  id?: string;
  state?: string;
  theirDid?: string;
  outOfBandId?: string;
  alias?: string;
  metadata?: AnyRecord;
};
type BasicMessageRecord = AnyRecord & { role?: string; content?: string; connectionId?: string };
type CredentialRecord = AnyRecord & { state?: string; id?: string; connectionId?: string };

/**
 * Set up connection event listeners for the Autonomous OVE Agent
 * Handles:
 * - Welcome messages
 * - Metadata linking (Upload -> Connection)
 * - Automatic credential issuance
 * - Chat commands (help, offer, status)
 */
export function setupConnectionListeners(
  agent: Record<string, unknown> & {
    events?: { on: (event: string, handler: (event: { payload: Record<string, unknown> }) => void | Promise<void>) => void };
  },
  connectionService: CredoConnectionManager,
  engine: Engine,
  fastify: FastifyInstance
): void {
  if (!agent.events) return;

  fastify.log.info('🔌 [Agent] Setting up connection listeners...');

  // 1. Listen for connection state changes (DID Exchange)
  // Note: Credo emits 'ConnectionStateChanged' for all connection types
  agent.events.on('ConnectionStateChanged', async (event: { payload: Record<string, unknown> }) => {
    const { connectionRecord: rawConnectionRecord, previousState } = event.payload as {
      connectionRecord: ConnectionRecord;
      previousState?: string;
    };
    const connectionRecord = rawConnectionRecord || ({} as ConnectionRecord);
    const connectionId = (connectionRecord.id as string) || '';
    
    fastify.log.info(`Connection state changed: ${previousState ?? 'unknown'} -> ${connectionRecord.state ?? 'unknown'}`);
    fastify.log.info(
      `Connection Record Debug: ID=${connectionRecord.id}, OOB=${connectionRecord.outOfBandId}, Invitation=${
        (connectionRecord as AnyRecord & { invitationId?: string }).invitationId
      }, Alias=${connectionRecord.alias}`
    );

    // --------------------------------------------------------
    // 🔗 Autonomous Agent Logic: Link Upload -> Connection
    // --------------------------------------------------------
    let metadata = connectionService.getConnection(connectionId)?.metadata as AnyRecord | undefined;

    // If we don't have metadata yet, try to recover it from the Invitation (via OOB record)
    if (!metadata && connectionRecord.outOfBandId) {
      try {
        // Use the OOB ID directly to look up metadata (much more reliable than invitation lookup)
        const oobMetadata = connectionService.getMetadataForOutOfBandId(connectionRecord.outOfBandId);
        
        if (oobMetadata) {
          metadata = oobMetadata;
          fastify.log.info(
            `🔗 [Agent] Linked connection ${connectionRecord.id} to upload: ${
              (metadata as AnyRecord & { uploadHash?: string }).uploadHash
            }`
          );
        } else {
          fastify.log.debug(`🔍 [Agent] No metadata found for OOB ID: ${connectionRecord.outOfBandId}`);
        }
      } catch (e) {
        fastify.log.warn({ err: e }, '⚠️ [Agent] Failed to link connection to invitation metadata');
      }
    }

    // Persist the connection state + metadata in our service
    connectionService.storeConnection(connectionId, {
      connectionId: connectionId,
      state: connectionRecord.state,
      theirDid: connectionRecord.theirDid,
      metadata
    });
    
    // When connection is completed, trigger the Welcome flow
    if (connectionRecord.state === 'completed') {
      // A. Send Welcome Message
      try {
        const connection = connectionService.getConnection(connectionId);
        const uploadHash = connection?.metadata?.uploadHash as string | undefined;
        await sendWelcomeAndMenu(agent, connectionId, uploadHash);
      } catch (e) {
        fastify.log.error({ err: e }, 'Failed to send welcome message');
      }

      // B. Check for pending upload/credential issuance (Auto-Issue)
      if (connectionId) {
        const connection = connectionService.getConnection(connectionId);
        if (connection && connection.metadata?.uploadHash) {
          const uploadHash = connection.metadata.uploadHash as string;
          fastify.log.info(`Connection completed for upload hash: ${uploadHash}`);
          
          // Trigger credential issuance
          try {
            await issueCredentialOnConnection(
              agent,
              connectionService,
              engine,
              connectionId,
              uploadHash,
              fastify
            );
          } catch (error) {
            fastify.log.error({ err: error }, 'Failed to issue credential on connection');
          }
        }
      }
    }
  });

  // 2. Listen for Basic Messages (Chat Commands)
  agent.events.on(BasicMessageEventTypes.BasicMessageStateChanged, async (event: { payload: Record<string, unknown> }) => {
    const { basicMessageRecord: rawBasicMessage } = event.payload as { basicMessageRecord: BasicMessageRecord };
    const basicMessageRecord = rawBasicMessage || ({} as BasicMessageRecord);

    if (
      basicMessageRecord.role === BasicMessageRole.Receiver &&
      typeof basicMessageRecord.content === 'string' &&
      !basicMessageRecord.content.startsWith('Welcome to')
    ) {
      try {
        await handleBasicMessage(agent, connectionService, engine, basicMessageRecord, fastify);
      } catch (e) {
        fastify.log.error({ err: e }, 'Failed to handle basic message');
      }
    }
  });

  // 3. Listen for Credential State Changes (Debugging)
  agent.events.on(CredentialEventTypes.CredentialStateChanged, (event: { payload: Record<string, unknown> }) => {
    const { credentialRecord: rawCred } = event.payload as { credentialRecord: CredentialRecord };
    const credentialRecord = rawCred || ({} as CredentialRecord);
    fastify.log.info(
      `🎫 [Cred] State change: ${credentialRecord.state}, ID: ${credentialRecord.id}, Connection: ${credentialRecord.connectionId}`
    );
  });
}

/**
 * Send the Welcome Message and Command Menu
 */
export async function sendWelcomeAndMenu(agent: Record<string, unknown> & { basicMessages?: { sendMessage: (connectionId: string, message: string) => Promise<void> } }, connectionId: string, uploadHash?: string) {
  const engineName = process.env.OVE_ENGINE_NAME || 'Open Verifiable Engine';
  let message = `👋 Welcome to the ${engineName}!
  
I am your autonomous agent for provenance and verification.`;

  if (uploadHash) {
    message += `\n\n✅ I see you connected for upload: ${uploadHash.substring(0, 8)}...`;
    message += `\n\nI am preparing your "Proof of Upload" credential now. You should receive an offer momentarily.`;
  } else {
    message += `\n\nI don't see an active upload session right now.`;
  }

  message += `\n\n💬 Commands:
- "help"   → Show this menu
- "offer"  → Retry credential offer
- "status" → Check upload status
- "list"   → View your credentials`;

  // Use the correct API access pattern (agent.basicMessages)
  await agent.basicMessages.sendMessage(connectionId, message);
}

/**
 * Handle incoming chat commands
 */
export async function handleBasicMessage(
  agent: Record<string, unknown> & { basicMessages?: { sendMessage: (connectionId: string, message: string) => Promise<void> } },
  connectionService: CredoConnectionManager,
  engine: Engine,
  record: Record<string, unknown>,
  fastify: FastifyInstance
) {
  const rawContent = typeof record.content === 'string' ? record.content : '';
  const raw = rawContent.trim();
  const [command] = raw.split(/\s+/);
  const normalized = command.toLowerCase();
  const connectionId = (record as AnyRecord).connectionId as string;

  fastify.log.info(`Received command: ${normalized} from connection ${connectionId}`);

  switch (normalized) {
    case 'help':
    case 'menu': {
      const connHelp = connectionService.getConnection(connectionId);
      const hashHelp = connHelp?.metadata?.uploadHash as string | undefined;
      return sendWelcomeAndMenu(agent, connectionId, hashHelp);
    }

    case 'offer': {
      const connection = connectionService.getConnection(connectionId);
      fastify.log.info(`[Agent] Offer command. Connection metadata: ${JSON.stringify(connection?.metadata || {})}`);
      
      if (connection && connection.metadata?.uploadHash) {
        const uploadHash = connection.metadata.uploadHash as string;
        await agent.basicMessages.sendMessage(connectionId, `Here is your current upload session for ${uploadHash.substring(0, 8)}... Sending credential offer...`);
        await issueCredentialOnConnection(agent, connectionService, engine, connectionId, uploadHash, fastify);
      } else {
        await agent.basicMessages.sendMessage(connectionId, `No active upload session found for this connection. Start a new upload on the website to get a new offer.`);
      }
      break;
    }

    case 'status':
      await agent.basicMessages.sendMessage(connectionId, `Status check not yet implemented.`);
      break;

    case 'list':
      await agent.basicMessages.sendMessage(connectionId, `Credential listing not yet implemented.`);
      break;

    default:
      await agent.basicMessages.sendMessage(connectionId, `I don't recognize the command "${raw}".\n\nTry one of:\n- help\n- offer\n- status\n- list`);
      break;
  }
}

/**
 * Issue credential logic
 */
export async function issueCredentialOnConnection(
  agent: Record<string, unknown> & { credentials?: Record<string, unknown>; basicMessages?: { sendMessage: (connectionId: string, message: string) => Promise<void> } },
  connectionService: CredoConnectionManager,
  engine: Engine,
  connectionId: string,
  uploadHash: string,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info(`Issuing credential for upload hash ${uploadHash} via connection ${connectionId}`);
  
  // Check if Credentials module is available (access via agent.credentials)
  if (!agent.credentials) {
    fastify.log.warn('Credentials module not available (agent.credentials is undefined). Cannot issue credential.');
    return;
  }

  // Get upload record by hash
  const record = (await engine.verify(uploadHash)) as AnyRecord | null;
  if (!record) {
    fastify.log.warn(`Upload record not found for hash: ${uploadHash}`);
    return;
  }

  // Check configuration
  const pouCredDefId = process.env.POU_CRED_DEF_ID;
  if (!pouCredDefId) {
    fastify.log.warn('POU_CRED_DEF_ID not set. Cannot issue AnonCreds credential.');
    return;
  }

  try {
    // Construct attributes for the credential
    const attributes = [
      { name: 'assetSha256', value: record.assetHash },
      { name: 'mediaType', value: record.metadata?.mimeType || 'unknown' },
      { name: 'size', value: String(record.metadata?.size || 0) },
      { name: 'timestamp', value: record.createdAt || new Date().toISOString() },
      { name: 'trustPoints', value: String(record.trustPoints || 0) },
      { name: 'evidenceRef', value: record.pouVcId || '' },
      { name: 'riskFlags', value: JSON.stringify(record.metadata?.publicFlags || []) },
    ];

    // Send credential offer via DIDComm (V2)
    fastify.log.info(`Sending credential offer for ${uploadHash} to ${connectionId}`);
    
    await agent.credentials.offerCredential({
      protocolVersion: 'v2',
      connectionId,
      credentialFormats: {
        anoncreds: {
          credentialDefinitionId: pouCredDefId,
          attributes: attributes,
        },
      },
    });
    
    fastify.log.info(`✅ Credential offer sent successfully!`);
  } catch (e) {
    fastify.log.error({ err: e }, 'Failed to issue credential');
  }
}
