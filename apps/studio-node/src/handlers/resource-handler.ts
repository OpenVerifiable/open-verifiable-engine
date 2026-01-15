/**
 * DIDComm Resource Handler
 * Handles DID-Linked Resource (DLR) creation requests via DIDComm
 */

import { Message } from '@veramo/message-handler';
import type { CheqdStudioClient } from '@ove/studio-client';
import { ensureBalance, isInsufficientBalanceError } from '../utils/token-topup.js';

export interface ResourceHandlerConfig {
  studioClient: CheqdStudioClient;
  studioUrl: string;
}

/**
 * Creates a DIDComm message handler for resource creation (DLR anchoring)
 */
export function createResourceHandler(config: ResourceHandlerConfig) {
  return async (message: Message, context: { from?: string; to?: string }): Promise<Message> => {
    // Extract data from message body (DIDComm messages have body field)
    const messageBody = (message as Message & { body?: unknown }).body || message.data || {};
    const messageData = messageBody as {
      did?: string;
      name?: string;
      type?: string;
      data?: string;
      encoding?: 'base64' | 'hex';
      network?: string;
      customerId?: string;
      customerName?: string;
      customerEmail?: string;
    };

    if (!messageData.did || !messageData.name || !messageData.type || !messageData.data) {
      throw new Error('Missing required fields: did, name, type, data');
    }

    console.log(`[ResourceHandler] Processing resource creation request`);
    console.log(`[ResourceHandler] From: ${context.from}`);
    console.log(`[ResourceHandler] DID: ${messageData.did}`);
    console.log(`[ResourceHandler] Resource: ${messageData.name} (${messageData.type})`);

    // Helper function to attempt resource creation with retry on insufficient balance
    const attemptCreateResource = async (retryCount = 0): Promise<Record<string, unknown>> => {
      try {
        // Call Studio HTTP API
        // Studio client only accepts 'base64' encoding
        const encoding = messageData.encoding === 'base64' ? 'base64' : 'base64';
        const resource = await config.studioClient.createResource(
          messageData.did!,
          {
            name: messageData.name!,
            type: messageData.type!,
            data: messageData.data!,
            encoding,
            network: messageData.network,
          },
          messageData.customerId
        );

        console.log(`[ResourceHandler] ✅ Resource created successfully: ${resource.resourceId}`);
        return resource as unknown as Record<string, unknown>;
      } catch (error) {
        // Check if this is an insufficient balance error and we haven't retried yet
        if (isInsufficientBalanceError(error) && retryCount === 0 && messageData.customerId) {
          console.log(`[ResourceHandler] ⚠️ Insufficient balance detected, attempting to top off tokens...`);
          
          try {
            // Determine network from message data or DID
            const network = messageData.network === 'testnet' || messageData.did?.includes(':testnet:') 
              ? 'testnet' 
              : 'mainnet';
            console.log(`[ResourceHandler] Detected network: ${network} from network: ${messageData.network}, did: ${messageData.did}`);
            
            // Top off tokens
            const customerName = messageData.customerName || 'User';
            const customerEmail = messageData.customerEmail || '';
            
            await ensureBalance(
              messageData.customerId,
              customerName,
              customerEmail,
              network,
              {
                studioClient: config.studioClient,
                studioUrl: config.studioUrl,
                enableTopUp: process.env.ENABLE_ACCOUNT_TOPUP === 'true',
                faucetUri: process.env.FAUCET_URI,
                testnetRpcUrl: process.env.TESTNET_RPC_URL,
                testnetMinimumBalance: process.env.TESTNET_MINIMUM_BALANCE ? parseInt(process.env.TESTNET_MINIMUM_BALANCE, 10) : 5000,
                cosmosPayerSeed: process.env.COSMOS_PAYER_SEED,
                mainnetRpcUrl: process.env.MAINNET_RPC_URL,
                mainnetMinimumBalance: process.env.MAINNET_MINIMUM_BALANCE ? parseInt(process.env.MAINNET_MINIMUM_BALANCE, 10) : 5000,
              }
            );
            
            console.log(`[ResourceHandler] ✅ Tokens topped off, retrying resource creation...`);
            // Wait a moment for tokens to be available
            await new Promise((resolve) => setTimeout(resolve, 2000));
            
            // Retry the operation
            return attemptCreateResource(1);
          } catch (topUpError) {
            console.error(`[ResourceHandler] ❌ Failed to top off tokens:`, topUpError);
            // Re-throw original error if top-up fails
            throw error;
          }
        }
        
        // Re-throw if not an insufficient balance error or retry already attempted
        throw error;
      }
    };

    const resource = await attemptCreateResource();

    // Create response message
    const response = new Message();
    response.type = 'https://openverifiable.org/resource/create/1.0/response';
    response.id = `response-${Date.now()}`;
    response.from = message.to;
    response.to = message.from;
    response.threadId = message.id;
    // Use body field for DIDComm messages
    (response as Message & { body?: unknown }).body = { resource };
    response.data = { resource };

    return response;
  };
}

