/**
 * DIDComm Credential Handler
 * Handles credential issuance requests via DIDComm
 */

import { Message } from '@veramo/message-handler';
import type { CheqdStudioClient } from '@ove/studio-client';
import { ensureBalance, isInsufficientBalanceError } from '../utils/token-topup.js';

export interface CredentialHandlerConfig {
  studioClient: CheqdStudioClient;
  studioUrl: string;
  logtoEndpoint?: string;
  logtoM2mAppId?: string;
  logtoM2mAppSecret?: string;
}

/**
 * Creates a DIDComm message handler for credential issuance
 */
export function createCredentialHandler(config: CredentialHandlerConfig) {
  return async (message: Message, context: { from?: string; to?: string }): Promise<Message> => {
    // Extract data from message body (DIDComm messages have body field)
    const messageBody = (message as Message & { body?: unknown }).body || message.data || {};
    const messageData = messageBody as {
      issuerDid?: string;
      subjectDid?: string;
      attributes?: Record<string, unknown>;
      context?: string[];
      types?: string[];
      customerId?: string;
      customerName?: string;
      customerEmail?: string;
    };

    if (!messageData.issuerDid || !messageData.subjectDid || !messageData.attributes) {
      throw new Error('Missing required fields: issuerDid, subjectDid, attributes');
    }

    console.log(`[CredentialHandler] Processing credential issuance request`);
    console.log(`[CredentialHandler] From: ${context.from}`);
    console.log(`[CredentialHandler] Issuer: ${messageData.issuerDid}`);
    console.log(`[CredentialHandler] Subject: ${messageData.subjectDid}`);
    console.log(`[CredentialHandler] Customer ID: ${messageData.customerId || 'NOT PROVIDED'}`);
    console.log(`[CredentialHandler] Customer Name: ${messageData.customerName || 'NOT PROVIDED'}`);
    console.log(`[CredentialHandler] Customer Email: ${messageData.customerEmail || 'NOT PROVIDED'}`);

    // If customerId is missing but we have customerEmail, try to fetch it from Logto
    let resolvedCustomerId = messageData.customerId;
    if (!resolvedCustomerId && messageData.customerEmail && config.logtoEndpoint && config.logtoM2mAppId && config.logtoM2mAppSecret) {
      try {
        console.log(`[CredentialHandler] Customer ID missing, fetching from Logto using email: ${messageData.customerEmail}`);
        
        // Get M2M token first (for Logto Management API to query users)
        // Note: This uses Management API resource, not Studio API resource
        const tokenResponse = await fetch(`${config.logtoEndpoint}/oidc/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'client_credentials',
            client_id: config.logtoM2mAppId!,
            client_secret: config.logtoM2mAppSecret!,
            resource: 'https://default.logto.app/api', // Management API resource (for querying users)
            scope: 'all',
          }),
        });

        if (tokenResponse.ok) {
          const tokenData = await tokenResponse.json();
          const m2mToken = tokenData.access_token;

          // Query Logto API for user by email
          const userResponse = await fetch(`${config.logtoEndpoint}/api/users?search=${encodeURIComponent(messageData.customerEmail)}`, {
            headers: {
              'Authorization': `Bearer ${m2mToken}`,
              'Content-Type': 'application/json',
            },
          });

          if (userResponse.ok) {
            const users = await userResponse.json();
            // Find user with matching email
            const user = Array.isArray(users) 
              ? users.find((u: Record<string, unknown>) => u.primaryEmail === messageData.customerEmail || u.email === messageData.customerEmail)
              : null;

            if (user?.customData?.customer?.id) {
              resolvedCustomerId = user.customData.customer.id;
              console.log(`[CredentialHandler] ✅ Found customer ID in Logto: ${resolvedCustomerId ? resolvedCustomerId.substring(0, 8) + '...' : 'unknown'}`);
            } else {
              console.warn(`[CredentialHandler] ⚠️ User found in Logto but no customer ID in customData.customer.id`);
              console.warn(`[CredentialHandler] User customData: ${JSON.stringify(user?.customData || {}, null, 2)}`);
            }
          } else {
            console.warn(`[CredentialHandler] ⚠️ Failed to fetch user from Logto: ${userResponse.status} ${userResponse.statusText}`);
          }
        } else {
          console.warn(`[CredentialHandler] ⚠️ Failed to get M2M token from Logto: ${tokenResponse.status} ${tokenResponse.statusText}`);
        }
      } catch (error) {
        console.error(`[CredentialHandler] ❌ Error fetching customer ID from Logto:`, error instanceof Error ? error.message : 'Unknown error');
        // Continue without customer ID - will use system admin fallback if configured
      }
    }

    // Helper function to attempt credential issuance with retry on insufficient balance
    const attemptIssueCredential = async (retryCount = 0): Promise<unknown> => {
      try {
        console.log(`[CredentialHandler] Attempting credential issuance (retry: ${retryCount})`);
        console.log(`[CredentialHandler] Using customer ID: ${resolvedCustomerId || 'NONE (will use default)'}`);
        
        // Call Studio HTTP API with resolved customer ID
    const credential = await config.studioClient.issueCredential({
          issuerDid: messageData.issuerDid!,
          subjectDid: messageData.subjectDid!,
          attributes: messageData.attributes!,
      context: messageData.context,
      types: messageData.types,
          customerId: resolvedCustomerId, // Pass resolved customer ID for Studio API authentication
    });

    console.log(`[CredentialHandler] ✅ Credential issued successfully`);
        return credential;
      } catch (error) {
        // Check if this is an insufficient balance error and we haven't retried yet
        if (isInsufficientBalanceError(error) && retryCount === 0 && resolvedCustomerId) {
          console.log(`[CredentialHandler] ⚠️ Insufficient balance detected, attempting to top off tokens...`);
          
          try {
            // Determine network from issuerDid
            const network = messageData.issuerDid?.includes(':testnet:') ? 'testnet' : 'mainnet';
            console.log(`[CredentialHandler] Detected network: ${network} from issuerDid: ${messageData.issuerDid}`);
            
            // Top off tokens
            const customerName = messageData.customerName || 'User';
            const customerEmail = messageData.customerEmail || '';
            
            await ensureBalance(
              resolvedCustomerId,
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
            
            console.log(`[CredentialHandler] ✅ Tokens topped off, retrying credential issuance...`);
            // Wait a moment for tokens to be available
            await new Promise((resolve) => setTimeout(resolve, 2000));
            
            // Retry the operation
            return attemptIssueCredential(1);
          } catch (topUpError) {
            console.error(`[CredentialHandler] ❌ Failed to top off tokens:`, topUpError);
            // Re-throw original error if top-up fails
            throw error;
          }
        }
        
        // Re-throw if not an insufficient balance error or retry already attempted
        throw error;
      }
    };

    const credential = await attemptIssueCredential();

    console.log(`[CredentialHandler] Credential received from Studio API`);
    console.log(`[CredentialHandler] Credential type: ${typeof credential}`);
    console.log(`[CredentialHandler] Credential is null: ${credential === null}`);
    console.log(`[CredentialHandler] Credential is undefined: ${credential === undefined}`);
    
    if (!credential) {
      console.error(`[CredentialHandler] ❌ Credential is null or undefined!`);
      console.error(`[CredentialHandler] This means the Studio API call failed or returned invalid data`);
      throw new Error('Credential issuance failed: Studio API returned null or undefined credential');
    }
    
    const credentialObj = credential as Record<string, unknown>;
    console.log(`[CredentialHandler] Credential has id: ${!!credentialObj.id}`);
    console.log(`[CredentialHandler] Credential has issuer: ${!!credentialObj.issuer}`);

    // Create response message
    const response = new Message();
    response.type = 'https://openverifiable.org/credential/issue/1.0/response';
    response.id = `response-${Date.now()}`;
    response.from = message.to;
    response.to = message.from;
    response.threadId = message.id;
    // Use body field for DIDComm messages
    (response as Message & { body?: unknown }).body = { credential };
    response.data = { credential };

    console.log(`[CredentialHandler] Response message created`);
    const responseWithBody = response as Message & { body?: Record<string, unknown> };
    console.log(`[CredentialHandler] Response body keys:`, Object.keys(responseWithBody.body || {}));
    console.log(`[CredentialHandler] Response data keys:`, Object.keys(response.data || {}));

    return response;
  };
}

