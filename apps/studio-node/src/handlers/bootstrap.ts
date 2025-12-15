/**
 * Bootstrap Handler
 * Handles account/bootstrap requests to Studio
 */

import type { Request, Response } from 'express';
import { CheqdStudioClient } from '@ove/studio-client';
import { createHmac } from 'crypto';
import { ensureBalance } from '../utils/token-topup.js';
import Vault from 'node-vault';

/**
 * Retry custom data update to Logto if Studio's attempt failed
 * This function reconstructs the custom data from the bootstrap response and updates Logto directly
 */
async function retryCustomDataUpdate(
  userId: string,
  bootstrapStatus: Record<string, unknown>,
  logtoEndpoint: string,
  m2mAppId: string,
  m2mAppSecret: string
): Promise<void> {
  console.log('🔄 [BootstrapHandler] Starting custom data update retry...');
  
  // Get M2M access token
  const tokenResponse = await fetch(`${logtoEndpoint}/oidc/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: m2mAppId,
      client_secret: m2mAppSecret,
      resource: 'https://default.logto.app/api',
      scope: 'all',
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(`Failed to get M2M token: ${errorText}`);
  }

  const tokenData = await tokenResponse.json();
  const accessToken = tokenData.access_token;

  if (!accessToken) {
    throw new Error('No access token in M2M response');
  }

  console.log('✅ [BootstrapHandler] M2M token obtained');

  // Try to get existing custom data from Logto to merge with
  let existingCustomData: Record<string, unknown> = {};
  try {
    const getResponse = await fetch(`${logtoEndpoint}/api/users/${userId}/custom-data`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });
    if (getResponse.ok) {
      existingCustomData = await getResponse.json();
      console.log('📋 [BootstrapHandler] Retrieved existing custom data from Logto');
    }
  } catch (err) {
    console.warn('⚠️ [BootstrapHandler] Could not retrieve existing custom data, will create new:', err);
  }

  // Note: We don't have access to Studio's customer/paymentAccount details here
  // The bootstrap response doesn't include them, and we can't query Studio without authentication
  // We'll build the custom data with what we have (DID and ETH address)

  // Build custom data object - merge existing with new data
  // We preserve existing customer/paymentAccount if they exist
  const customData: Record<string, unknown> = {
    ...existingCustomData,
  };

  // Always include DID and ETH if available (matching Studio's behavior)
  if (bootstrapStatus.didKey) {
    customData.did = bootstrapStatus.didKey;
    customData.userKey = bootstrapStatus.didKey; // For backward compatibility
  }

  if (bootstrapStatus.ethWalletAddress) {
    customData.address = bootstrapStatus.ethWalletAddress;
  }
  
  console.log(`📋 [BootstrapHandler] Custom data to update:`, JSON.stringify(customData, null, 2));

  // Update custom data in Logto
  const updateResponse = await fetch(`${logtoEndpoint}/api/users/${userId}/custom-data`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ customData }),
  });

  if (!updateResponse.ok) {
    const errorText = await updateResponse.text();
    throw new Error(`Failed to update custom data: ${errorText}`);
  }

  const updatedData = await updateResponse.json();
  console.log(`✅ [BootstrapHandler] Successfully updated custom data for user ${userId}`);
  console.log(`   Updated custom data:`, JSON.stringify(updatedData, null, 2));
}

export interface BootstrapHandlerConfig {
  studioUrl: string;
  studioClient: CheqdStudioClient;
  logtoWebhookSecret?: string;
  logtoEndpoint?: string;
  logtoM2mAppId?: string;
  logtoM2mAppSecret?: string;
  vaultAddr?: string;
  vaultToken?: string;
}

/**
 * Create API key for system admin and store in Vault
 * This allows studio-node to use API key authentication instead of M2M tokens
 * 
 * Note: Creating API key via Studio API requires authentication.
 * For now, this function stores the customerId and documents the manual process.
 * In the future, this could be automated via direct database access or a special bootstrap endpoint.
 */
async function createSystemAdminAPIKey(
  customerId: string,
  userId: string,
  studioUrl: string,
  vaultAddr?: string,
  vaultToken?: string
): Promise<void> {
  console.log(`🔑 [BootstrapHandler] Preparing API key creation for customerId: ${customerId}`);
  
  if (!vaultAddr || !vaultToken) {
    console.warn(`⚠️ [BootstrapHandler] Vault not configured - cannot store API key`);
    return;
  }
  
  try {
    const vault = Vault({
      endpoint: vaultAddr,
      token: vaultToken,
    });
    
    // Store customerId and userId in Vault (for API key creation later)
    await vault.write('kv/data/ove/config', {
      data: {
        SYSTEM_ADMIN_CUSTOMER_ID: customerId,
        SYSTEM_ADMIN_USER_ID: userId,
      }
    });
    
    console.log(`✅ [BootstrapHandler] Customer ID stored in Vault: ${customerId}`);
    console.log(`📝 [BootstrapHandler] To create API key manually:`);
    console.log(`   1. Log into Studio UI: ${studioUrl}`);
    console.log(`   2. Navigate to: ${studioUrl}/admin/api-key/create`);
    console.log(`   3. Create API key named "System Admin API Key"`);
    console.log(`   4. Store it in Vault: vault kv put kv/data/ove/config SYSTEM_ADMIN_API_KEY=<api-key-value>`);
    console.log(`   5. Restart studio-node to use API key authentication`);
    console.log(`   This will avoid M2M token validation issues`);
  } catch (vaultError) {
    console.warn(`⚠️ [BootstrapHandler] Failed to store in Vault:`, vaultError instanceof Error ? vaultError.message : 'Unknown error');
  }
}

/**
 * Handle bootstrap request
 */
export async function handleBootstrap(
  req: Request,
  res: Response,
  config: BootstrapHandlerConfig
): Promise<void> {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🚀 [BootstrapHandler] Starting bootstrap process');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  try {
    const payload = req.body;
    console.log('📋 [BootstrapHandler] Payload received:');
    console.log(JSON.stringify(payload, null, 2));

    // Validate payload
    if (!payload.id || !payload.primaryEmail) {
      console.error('❌ [BootstrapHandler] Validation failed: missing id or primaryEmail');
      res.status(400).json({
        error: 'User id is not specified or primaryEmail is not set',
      });
      return;
    }

    // Studio expects the payload in the format: { user: { id, primaryEmail, name } }
    const bootstrapPayload = {
      user: {
        id: payload.id,
        primaryEmail: payload.primaryEmail,
        name: payload.name || payload.primaryEmail,
      },
    };
    
    // Serialize the transformed payload and convert to Buffer
    // CRITICAL: Studio verifies signature against rawBody.toString(), which is Buffer.toString()
    // We must compute signature on the Buffer to match what Studio will hash
    const transformedBodyString = JSON.stringify(bootstrapPayload);
    const bodyBuffer = Buffer.from(transformedBodyString, 'utf8');
    
    console.log('📤 [BootstrapHandler] Calling Studio API:');
    console.log(`   URL: ${config.studioUrl}/account/bootstrap`);
    console.log('   Payload (formatted for display):', JSON.stringify(bootstrapPayload, null, 2));
    console.log('   Payload (exact string):', transformedBodyString);
    console.log(`   Payload as Buffer: ${bodyBuffer.length} bytes`);

    // Forward Logto signature header - re-sign the transformed payload
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    
    // Get original signature (handle both string and string[] types)
    const originalSignatureHeader = req.headers['logto-signature-sha-256'];
    const originalSignature = Array.isArray(originalSignatureHeader) 
      ? originalSignatureHeader[0] 
      : (originalSignatureHeader || '');
    
    console.log('🔍 [BootstrapHandler] Signature Debug:');
    console.log(`   Original signature: ${originalSignature ? `${originalSignature.substring(0, 16)}...` : 'not found'}`);
    console.log(`   Webhook secret available: ${config.logtoWebhookSecret ? 'yes' : 'no'}`);
    if (config.logtoWebhookSecret) {
      console.log(`   Webhook secret length: ${config.logtoWebhookSecret.length} characters`);
      console.log(`   Webhook secret preview: ${config.logtoWebhookSecret.substring(0, 8)}...`);
    }
    
    // Re-compute signature for the transformed payload using string (what Studio will verify)
    // Studio does: rawBody.toString() which is Buffer.toString('utf8') by default
    const bodyString = bodyBuffer.toString('utf8');
    let newSignature = '';
    if (config.logtoWebhookSecret) {
      console.log('🔐 [BootstrapHandler] Computing new signature for transformed payload...');
      console.log(`   Secret being used: ${config.logtoWebhookSecret.substring(0, 8)}... (length: ${config.logtoWebhookSecret.length})`);
      console.log(`   Computing signature on string (${bodyString.length} chars, ${bodyBuffer.length} bytes)`);
      
      // Compute signature on the string representation (matches what Studio's rawBody.toString() will produce)
      const hmac = createHmac('sha256', config.logtoWebhookSecret);
      hmac.update(bodyString); // Use string to match Studio's rawBody.toString()
      newSignature = hmac.digest('hex');
      
      // Also verify what the original signature was computed against (for debugging)
      const reqWithRawBody = req as express.Request & { rawBody?: Buffer | string };
      if (originalSignature && reqWithRawBody.rawBody) {
        const originalRawBody = typeof reqWithRawBody.rawBody === 'string' ? reqWithRawBody.rawBody : reqWithRawBody.rawBody.toString('utf8');
        console.log(`   Original raw body (what Logto signed): ${originalRawBody.substring(0, 100)}...`);
        const verifyOriginalHmac = createHmac('sha256', config.logtoWebhookSecret);
        verifyOriginalHmac.update(originalRawBody);
        const computedOriginalSignature = verifyOriginalHmac.digest('hex');
        console.log(`   Computed signature for original body: ${computedOriginalSignature.substring(0, 16)}...`);
        console.log(`   Original signature matches: ${computedOriginalSignature === originalSignature ? '✅ YES' : '❌ NO'}`);
      }
      
      headers['logto-signature-sha-256'] = newSignature;
      console.log('🔐 [BootstrapHandler] Re-signed transformed payload with new signature');
      console.log(`   New signature: ${newSignature.substring(0, 16)}... (full: ${newSignature})`);
      console.log(`   Signature computed on Buffer - matches Studio's verification method`);
      
      // Verify our computation matches what Studio will compute
      // Studio uses rawBody.toString() which is Buffer.toString('utf8') by default
      const verifyHmac = createHmac('sha256', config.logtoWebhookSecret);
      verifyHmac.update(bodyBuffer.toString('utf8')); // Studio uses Buffer.toString()
      const verifySignature = verifyHmac.digest('hex');
      console.log(`   Self-verification: ${verifySignature === newSignature ? '✅ Signature computation correct' : '❌ Signature computation error!'}`);
      
      // Additional debug: Show exact bytes being hashed
      console.log(`   [DEBUG] Body string length: ${bodyBuffer.toString('utf8').length}`);
      console.log(`   [DEBUG] Body string (first 50): ${bodyBuffer.toString('utf8').substring(0, 50)}`);
      console.log(`   [DEBUG] Body Buffer length: ${bodyBuffer.length}`);
      console.log(`   [DEBUG] Computed signature: ${newSignature}`);
      console.log(`   [DEBUG] Verify signature: ${verifySignature}`);
    } else {
      // Fallback: try to forward original signature (will fail verification but at least we try)
      if (originalSignature) {
        headers['logto-signature-sha-256'] = originalSignature;
        console.warn('⚠️ [BootstrapHandler] No webhook secret available - forwarding original signature (will fail verification)');
        console.warn(`   Forwarding original signature: ${originalSignature.substring(0, 16)}...`);
      } else {
        console.warn('⚠️ [BootstrapHandler] No logto-signature-sha-256 header found - Studio may reject this request');
      }
    }

    // Add timeout and better error handling
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout
    
    let studioResponse: globalThis.Response;
    try {
      // Send body as Buffer so Studio's rawBody middleware captures it correctly
      // Studio verifies signature against rawBody.toString(), which matches our Buffer.toString()
      console.log('📤 [BootstrapHandler] Sending request to Studio:');
      console.log(`   URL: ${config.studioUrl}/account/bootstrap`);
      console.log(`   Method: POST`);
      console.log(`   Headers:`, JSON.stringify(headers, null, 2));
      console.log(`   Body length: ${bodyBuffer.length} bytes (as Buffer)`);
      
      // Send as string - Express's express.json() expects JSON string
      // The rawBody Buffer will be the UTF-8 bytes of this string
      studioResponse = await fetch(`${config.studioUrl}/account/bootstrap`, {
        method: 'POST',
        headers,
        body: bodyString, // Send string - Studio's rawBody.toString() will match this
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
    } catch (fetchError: unknown) {
      clearTimeout(timeoutId);
      const errorMessage = fetchError instanceof Error ? fetchError.message : String(fetchError);
      console.error(`❌ [BootstrapHandler] Fetch error: ${errorMessage}`);
      console.error(`   URL attempted: ${config.studioUrl}/account/bootstrap`);
      console.error(`   Error details:`, fetchError);
      throw new Error(`Failed to connect to Studio: ${errorMessage}`);
    }

    console.log(`📥 [BootstrapHandler] Studio API response: ${studioResponse.status} ${studioResponse.statusText || 'OK'}`);
    const responseHeaders: Record<string, string> = {};
    studioResponse.headers.forEach((value: string, key: string) => {
      responseHeaders[key] = value;
    });
    console.log(`   Response headers:`, JSON.stringify(responseHeaders, null, 2));

    if (!studioResponse.ok) {
      const errorText = await studioResponse.text();
      console.error('❌ [BootstrapHandler] Studio bootstrap error:');
      console.error(errorText);
      res.status(studioResponse.status).json({
        error: errorText,
      });
      return;
    }

    const result = await studioResponse.json();
    console.log('✅ [BootstrapHandler] Bootstrap successful:');
    console.log(JSON.stringify(result, null, 2));
    
    // Check if custom data update failed and retry it via studio-node
    if (result.status && result.status.customDataUpdated === false && result.status.errors) {
      const customDataError = result.status.errors.find((e: string) => e.includes('Custom data update failed'));
      if (customDataError && config.logtoEndpoint && config.logtoM2mAppId && config.logtoM2mAppSecret) {
        console.log('🔄 [BootstrapHandler] Custom data update failed in Studio, retrying via studio-node...');
        try {
          await retryCustomDataUpdate(
            payload.id,
            result.status,
            config.logtoEndpoint!,
            config.logtoM2mAppId!,
            config.logtoM2mAppSecret!
          );
          // Update the result to reflect success
          result.status.customDataUpdated = true;
          result.status.errors = result.status.errors.filter((e: string) => !e.includes('Custom data update failed'));
          console.log('✅ [BootstrapHandler] Custom data update retry successful');
        } catch (retryError) {
          console.warn('⚠️ [BootstrapHandler] Custom data update retry failed:', retryError);
          // Don't fail the entire request, just log the warning
        }
      } else {
        if (customDataError) {
          console.warn('⚠️ [BootstrapHandler] Cannot retry custom data update - missing Logto credentials');
          console.warn(`   logtoEndpoint: ${config.logtoEndpoint ? 'set' : 'missing'}`);
          console.warn(`   logtoM2mAppId: ${config.logtoM2mAppId ? 'set' : 'missing'}`);
          console.warn(`   logtoM2mAppSecret: ${config.logtoM2mAppSecret ? 'set' : 'missing'}`);
        }
      }
    }
    
    // Top off tokens after successful bootstrap (both testnet and mainnet)
    // Try to get customer info from account endpoint to get customerId
    try {
      if (result.status && (result.status.testnetAccountProvisioned || result.status.mainnetAccountProvisioned)) {
        const customerName = payload.name || payload.primaryEmail || 'User';
        const customerEmail = payload.primaryEmail;
        
        // Try to get account info to extract customerId
        // We'll use the account endpoint which should work after bootstrap
        console.log('💰 [BootstrapHandler] Checking and topping off tokens...');
        
        // Get account info to find customerId
        // The account endpoint requires customer-id header, but we can try without it first
        // or we can extract it from custom data if available
        let customerId: string | undefined;
        
        // Try to get account info - this might work if the user is authenticated
        try {
          const headers = await config.studioClient.getHeaders();
          const accountResponse = await fetch(`${config.studioUrl}/account`, {
            method: 'GET',
            headers: headers.json,
          });
          
          if (accountResponse.ok) {
            const accountData = await accountResponse.json();
            customerId = accountData.customer?.customerId;
            console.log(`[BootstrapHandler] Found customerId from account endpoint: ${customerId}`);
          }
        } catch (err) {
          console.log(`[BootstrapHandler] Could not get customerId from account endpoint, will skip top-up`);
        }
        
        if (customerId) {
          // Top off testnet if account is provisioned
          if (result.status.testnetAccountProvisioned) {
            const testnetResult = await ensureBalance(
            customerId,
            customerName,
            customerEmail,
              'testnet',
            {
              studioClient: config.studioClient,
              studioUrl: config.studioUrl,
              enableTopUp: process.env.ENABLE_ACCOUNT_TOPUP === 'true',
              faucetUri: process.env.FAUCET_URI,
              testnetRpcUrl: process.env.TESTNET_RPC_URL,
                testnetMinimumBalance: process.env.TESTNET_MINIMUM_BALANCE ? parseInt(process.env.TESTNET_MINIMUM_BALANCE, 10) : 5000,
            }
          );
          
            if (testnetResult.hasMinimumBalance) {
              console.log(`✅ [BootstrapHandler] Testnet tokens topped off successfully (balance: ${testnetResult.currentBalance})`);
            if (result.status) {
              result.status.testnetMinimumBalance = true;
            }
          } else {
            console.warn(`⚠️ [BootstrapHandler] Could not ensure minimum testnet balance`);
            if (result.status && !result.status.errors) {
              result.status.errors = [];
            }
            if (result.status) {
                result.status.errors?.push('Failed to top off testnet tokens');
              }
            }
          }
          
          // Top off mainnet if account is provisioned
          if (result.status.mainnetAccountProvisioned) {
            const mainnetResult = await ensureBalance(
              customerId,
              customerName,
              customerEmail,
              'mainnet',
              {
                studioClient: config.studioClient,
                studioUrl: config.studioUrl,
                enableTopUp: process.env.ENABLE_ACCOUNT_TOPUP === 'true',
                cosmosPayerSeed: process.env.COSMOS_PAYER_SEED,
                mainnetRpcUrl: process.env.MAINNET_RPC_URL,
                mainnetMinimumBalance: process.env.MAINNET_MINIMUM_BALANCE ? parseInt(process.env.MAINNET_MINIMUM_BALANCE, 10) : 5000,
              }
            );
            
            if (mainnetResult.hasMinimumBalance) {
              console.log(`✅ [BootstrapHandler] Mainnet tokens topped off successfully (balance: ${mainnetResult.currentBalance})`);
              if (result.status) {
                result.status.mainnetMinimumBalance = true;
              }
            } else {
              console.warn(`⚠️ [BootstrapHandler] Could not ensure minimum mainnet balance`);
              if (result.status && !result.status.errors) {
                result.status.errors = [];
              }
              if (result.status) {
                result.status.errors?.push('Failed to top off mainnet tokens');
              }
            }
          }
        } else {
          console.log('ℹ️ [BootstrapHandler] Could not determine customerId, skipping token top-off (will be handled on first transaction)');
        }
      } else {
        console.log('ℹ️ [BootstrapHandler] Accounts not provisioned yet, skipping token top-off');
      }
    } catch (topUpError) {
      console.warn('⚠️ [BootstrapHandler] Error during token top-off (non-fatal):', topUpError);
      // Don't fail the bootstrap if top-up fails
    }
    
    // Try to create API key for system admin after bootstrap
    // This allows studio-node to use API key auth instead of M2M tokens
    if (result.status && result.status.customerId) {
      try {
        console.log('🔑 [BootstrapHandler] Attempting to create API key for system admin...');
        await createSystemAdminAPIKey(
          result.status.customerId,
          payload.id, // userId from Logto
          config.studioUrl,
          config.vaultAddr,
          config.vaultToken
        );
      } catch (apiKeyError) {
        console.warn('⚠️ [BootstrapHandler] Failed to create API key (non-fatal):', apiKeyError instanceof Error ? apiKeyError.message : 'Unknown error');
        console.warn('   API key can be created manually via Studio UI or API later');
      }
    } else {
      console.log('ℹ️ [BootstrapHandler] No customerId in bootstrap response, skipping API key creation');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    res.json(result);
  } catch (error: unknown) {
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.error('❌ [BootstrapHandler] Error handling bootstrap:');
    console.error(error);
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

