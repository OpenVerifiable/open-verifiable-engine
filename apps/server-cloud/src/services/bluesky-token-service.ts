// @ts-nocheck
/**
 * Bluesky Token Service
 * 
 * Manages storage and retrieval of Bluesky OAuth tokens and DPoP key pairs
 * All tokens and keys are stored in Vault with encryption
 */

import { getConfig, putConfig } from '../config.js';

/**
 * DPoP Key Pair interface (matches connector types)
 */
export interface DPoPKeyPair {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}

export interface BlueskyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  did: string;
  handle: string;
  pds: string;
  authServerIssuer: string;
  authServerNonce?: string;
  pdsNonce?: string;
}

export interface BlueskyTokenData extends BlueskyTokens {
  dpopKeyPair?: {
    publicKeyJwk: string; // Serialized JWK
    privateKeyJwk: string; // Serialized JWK (encrypted in Vault)
  };
}

/**
 * Store Bluesky tokens and DPoP key pair in Vault
 * All sensitive data is stored with secret=true (encrypted)
 */
export async function storeBlueskyTokens(
  userId: string,
  tokens: BlueskyTokens,
  dpopKeyPair?: DPoPKeyPair
): Promise<void> {
  // Store tokens (all encrypted)
  await putConfig(`user/${userId}/bluesky/access_token`, tokens.accessToken, true);
  await putConfig(`user/${userId}/bluesky/refresh_token`, tokens.refreshToken, true);
  await putConfig(`user/${userId}/bluesky/expires_at`, tokens.expiresAt.toString(), true);
  
  // Store identity info (non-secret)
  await putConfig(`user/${userId}/bluesky/did`, tokens.did, false);
  await putConfig(`user/${userId}/bluesky/handle`, tokens.handle, false);
  await putConfig(`user/${userId}/bluesky/pds`, tokens.pds, false);
  await putConfig(`user/${userId}/bluesky/auth_server_issuer`, tokens.authServerIssuer, false);
  
  // Store nonces (non-secret, but user-specific)
  if (tokens.authServerNonce) {
    await putConfig(`user/${userId}/bluesky/auth_server_nonce`, tokens.authServerNonce, false);
  }
  if (tokens.pdsNonce) {
    await putConfig(`user/${userId}/bluesky/pds_nonce`, tokens.pdsNonce, false);
  }
  
  // Store DPoP key pair if provided (encrypted)
  if (dpopKeyPair) {
    const crypto = globalThis.crypto || (await import('crypto')).webcrypto;
    
    // Export keys as JWK
    const publicKeyJwk = await crypto.subtle.exportKey('jwk', dpopKeyPair.publicKey);
    const privateKeyJwk = await crypto.subtle.exportKey('jwk', dpopKeyPair.privateKey);
    
    // Store as JSON strings (encrypted in Vault)
    await putConfig(`user/${userId}/bluesky/dpop_public_key`, JSON.stringify(publicKeyJwk), true);
    await putConfig(`user/${userId}/bluesky/dpop_private_key`, JSON.stringify(privateKeyJwk), true);
  }
}

/**
 * Retrieve Bluesky tokens from Vault
 */
export async function getBlueskyTokens(userId: string): Promise<BlueskyTokenData | null> {
  const accessToken = await getConfig(`user/${userId}/bluesky/access_token`, undefined, true);
  
  if (!accessToken) {
    return null;
  }
  
  const refreshToken = await getConfig(`user/${userId}/bluesky/refresh_token`, undefined, true) || '';
  const expiresAtStr = await getConfig(`user/${userId}/bluesky/expires_at`, undefined, false) || '0';
  const did = await getConfig(`user/${userId}/bluesky/did`, undefined, false) || '';
  const handle = await getConfig(`user/${userId}/bluesky/handle`, undefined, false) || '';
  const pds = await getConfig(`user/${userId}/bluesky/pds`, undefined, false) || '';
  const authServerIssuer = await getConfig(`user/${userId}/bluesky/auth_server_issuer`, undefined, false) || '';
  const authServerNonce = await getConfig(`user/${userId}/bluesky/auth_server_nonce`, undefined, false);
  const pdsNonce = await getConfig(`user/${userId}/bluesky/pds_nonce`, undefined, false);
  
  // Try to load DPoP key pair
  let dpopKeyPair: { publicKeyJwk: string; privateKeyJwk: string } | undefined;
  const publicKeyJwkStr = await getConfig(`user/${userId}/bluesky/dpop_public_key`, undefined, true);
  const privateKeyJwkStr = await getConfig(`user/${userId}/bluesky/dpop_private_key`, undefined, true);
  
  if (publicKeyJwkStr && privateKeyJwkStr) {
    dpopKeyPair = {
      publicKeyJwk: publicKeyJwkStr,
      privateKeyJwk: privateKeyJwkStr,
    };
  }
  
  return {
    accessToken,
    refreshToken,
    expiresAt: parseInt(expiresAtStr, 10),
    did,
    handle,
    pds,
    authServerIssuer,
    authServerNonce,
    pdsNonce,
    dpopKeyPair,
  };
}

/**
 * Refresh Bluesky access token
 * Uses refresh token to get new access token from authorization server
 */
export async function refreshBlueskyToken(userId: string): Promise<string> {
  const tokenData = await getBlueskyTokens(userId);
  
  if (!tokenData || !tokenData.refreshToken) {
    throw new Error('No refresh token available for user');
  }
  
  // Get authorization server metadata to find token endpoint
  const authServerIssuer = tokenData.authServerIssuer;
  if (!authServerIssuer) {
    throw new Error('Authorization server issuer not found');
  }
  
  // Fetch authorization server metadata
  const metadataUrl = `${authServerIssuer}/.well-known/oauth-authorization-server`;
  const response = await fetch(metadataUrl);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch auth server metadata: ${response.status}`);
  }
  
  const metadata = await response.json();
  const tokenEndpoint = metadata.token_endpoint;
  
  if (!tokenEndpoint) {
    throw new Error('Token endpoint not found in auth server metadata');
  }
  
  // Get client config
  const clientId = await getConfig('BLUESKY_CLIENT_ID', undefined, false);
  if (!clientId) {
    throw new Error('BLUESKY_CLIENT_ID not configured');
  }
  
  // Reconstruct DPoP key pair from stored JWK
  let dpopKeyPair: DPoPKeyPair | undefined;
  
  if (tokenData.dpopKeyPair) {
    const crypto = globalThis.crypto || (await import('crypto')).webcrypto;
    const { importJWK } = await import('jose');
    
    try {
      const publicKeyJwk = JSON.parse(tokenData.dpopKeyPair.publicKeyJwk);
      const privateKeyJwk = JSON.parse(tokenData.dpopKeyPair.privateKeyJwk);
      
      const publicKey = await importJWK(publicKeyJwk, 'ES256');
      const privateKey = await importJWK(privateKeyJwk, 'ES256');
      
      dpopKeyPair = {
        publicKey: publicKey as CryptoKey,
        privateKey: privateKey as CryptoKey,
      };
    } catch (error) {
      throw new Error(`Failed to reconstruct DPoP key pair: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  if (!dpopKeyPair) {
    throw new Error('DPoP key pair not found');
  }
  
  // Create DPoP proof for token refresh
  // Note: In production, you'd import from the connector package
  // For now, we'll create a simplified DPoP proof
  const { SignJWT } = await import('jose');
  const crypto = globalThis.crypto || (await import('crypto')).webcrypto;
  
  // Export public key as JWK
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', dpopKeyPair.publicKey);
  const { d, ...publicJwk } = publicKeyJwk;
  
  // Create DPoP proof JWT
  const jti = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  
  const dpopJwt = new SignJWT({
    jti,
    htm: 'POST',
    htu: tokenEndpoint,
    iat: now,
    exp: now + 60,
    ...(tokenData.authServerNonce && { nonce: tokenData.authServerNonce }),
  })
    .setProtectedHeader({
      typ: 'dpop+jwt',
      alg: 'ES256',
      jwk: publicJwk,
    });
  
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', dpopKeyPair.privateKey);
  const { importJWK } = await import('jose');
  const signingKey = await importJWK(privateKeyJwk, 'ES256');
  const dpopProof = await dpopJwt.sign(signingKey);
  
  // Get client assertion for private_key_jwt
  const { createClientAssertion } = await import('./bluesky-key-service.js');
  const kid = await getConfig('bluesky/client/kid', undefined, false);
  const clientAssertion = await createClientAssertion(clientId, tokenEndpoint, kid || undefined);
  
  // Make refresh token request with client assertion
  const refreshParams = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: tokenData.refreshToken,
    client_assertion: clientAssertion,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
  });
  
  const refreshResponse = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'DPoP': dpopProof,
    },
    body: refreshParams.toString(),
  });
  
  if (!refreshResponse.ok) {
    const errorText = await refreshResponse.text();
    throw new Error(`Token refresh failed: ${refreshResponse.status} ${errorText}`);
  }
  
  const newTokens = await refreshResponse.json();
  
  // Extract nonce from response
  const newNonce = refreshResponse.headers.get('dpop-nonce') || undefined;
  
  // Update stored tokens
  await storeBlueskyTokens(
    userId,
    {
      accessToken: newTokens.access_token,
      refreshToken: newTokens.refresh_token || tokenData.refreshToken,
      expiresAt: Date.now() + (newTokens.expires_in * 1000),
      did: tokenData.did,
      handle: tokenData.handle,
      pds: tokenData.pds,
      authServerIssuer: tokenData.authServerIssuer,
      authServerNonce: newNonce,
      pdsNonce: tokenData.pdsNonce,
    },
    dpopKeyPair
  );
  
  return newTokens.access_token;
}

/**
 * Get valid access token (refresh if expired)
 */
export async function getValidAccessToken(userId: string): Promise<string> {
  const tokenData = await getBlueskyTokens(userId);
  
  if (!tokenData) {
    throw new Error('Bluesky not connected for user');
  }
  
  // Check if token is expired (with 5 minute buffer)
  const now = Date.now();
  const expiresAt = tokenData.expiresAt;
  const buffer = 5 * 60 * 1000; // 5 minutes
  
  if (expiresAt < now + buffer) {
    // Token expired or about to expire, refresh it
    return await refreshBlueskyToken(userId);
  }
  
  return tokenData.accessToken;
}

