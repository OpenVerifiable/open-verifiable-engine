// @ts-nocheck
/**
 * Bluesky OAuth State Store
 * 
 * Persists PKCE verifier, DPoP keypair, PAR request_uri, and nonces
 * keyed by OAuth state parameter. Used during authorization flow.
 */

import { getConfig, putConfig } from '../config.js';
import type { PKCECodePair } from '@openverifiable/connector-bluesky/src/types.js';

export interface OAuthState {
  pkce: PKCECodePair;
  dpopKeyPair: {
    publicKeyJwk: string;
    privateKeyJwk: string;
  };
  requestUri: string;
  authServerNonce?: string;
  expiresAt: number;
}

const STATE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Store OAuth state (PKCE, DPoP, PAR request_uri, nonces)
 */
export async function storeOAuthState(
  state: string,
  oauthState: Omit<OAuthState, 'expiresAt'>
): Promise<void> {
  const expiresAt = Date.now() + STATE_EXPIRY_MS;
  
  const stateData: OAuthState = {
    ...oauthState,
    expiresAt,
  };
  
  // Store as JSON (encrypted in Vault)
  await putConfig(`bluesky/state/${state}`, JSON.stringify(stateData), true);
}

/**
 * Get OAuth state by state parameter
 */
export async function getOAuthState(state: string): Promise<OAuthState | null> {
  const stateDataStr = await getConfig(`bluesky/state/${state}`, undefined, true);
  
  if (!stateDataStr) {
    return null;
  }
  
  try {
    const stateData = JSON.parse(stateDataStr) as OAuthState;
    
    // Check expiry
    if (stateData.expiresAt < Date.now()) {
      // Expired, delete it
      await deleteOAuthState(state);
      return null;
    }
    
    return stateData;
  } catch {
    return null;
  }
}

/**
 * Delete OAuth state (after use)
 */
export async function deleteOAuthState(state: string): Promise<void> {
  // Vault doesn't have a delete operation in our config manager
  // We'll set it to empty string to mark as deleted
  // In production, you might want to use Vault's delete API directly
  await putConfig(`bluesky/state/${state}`, '', true);
}





