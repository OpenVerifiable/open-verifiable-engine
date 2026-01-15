// @ts-nocheck
/**
 * Bluesky Client Key Service
 * 
 * Manages ES256 keypair for OAuth client assertion (private_key_jwt)
 * Keys are stored in Vault and used to sign client assertion JWTs
 */

import { getConfig, putConfig } from '../config.js';
import { SignJWT, importJWK } from 'jose';
import { randomBytes } from 'crypto';

export interface ClientKeyPair {
  publicKeyJwk: Record<string, unknown>;
  privateKeyJwk: Record<string, unknown>;
  kid?: string;
}

/**
 * Generate ES256 keypair for client assertion
 */
export async function generateClientKeyPair(): Promise<ClientKeyPair> {
  const crypto = globalThis.crypto || (await import('crypto')).webcrypto;
  
  // Generate ES256 key pair
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256', // ES256 uses P-256
    },
    true, // extractable
    ['sign']
  );
  
  // Export as JWK
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  
  // Generate key ID
  const kid = randomBytes(16).toString('base64url');
  
  // Remove private key field from public key
  const { d, ...publicJwk } = publicKeyJwk;
  
  return {
    publicKeyJwk: publicJwk,
    privateKeyJwk: privateKeyJwk,
    kid,
  };
}

/**
 * Store client keypair in Vault
 */
export async function storeClientKeyPair(keyPair: ClientKeyPair): Promise<void> {
  await putConfig('bluesky/client/public_key', JSON.stringify(keyPair.publicKeyJwk), true);
  await putConfig('bluesky/client/private_key', JSON.stringify(keyPair.privateKeyJwk), true);
  if (keyPair.kid) {
    await putConfig('bluesky/client/kid', keyPair.kid, false);
  }
}

/**
 * Get client keypair from Vault
 * Auto-generates if not found
 */
export async function getClientKeyPair(): Promise<ClientKeyPair> {
  const publicKeyJwkStr = await getConfig('bluesky/client/public_key', undefined, true);
  const privateKeyJwkStr = await getConfig('bluesky/client/private_key', undefined, true);
  const kid = await getConfig('bluesky/client/kid', undefined, false);
  
  if (publicKeyJwkStr && privateKeyJwkStr) {
    try {
      return {
        publicKeyJwk: JSON.parse(publicKeyJwkStr),
        privateKeyJwk: JSON.parse(privateKeyJwkStr),
        kid: kid || undefined,
      };
    } catch {
      // Invalid JSON, regenerate
    }
  }
  
  // Keys don't exist or are invalid - generate new ones
  console.log('Generating new Bluesky client keypair...');
  const keyPair = await generateClientKeyPair();
  await storeClientKeyPair(keyPair);
  console.log('Bluesky client keypair generated and stored in Vault');
  
  return keyPair;
}

/**
 * Create client assertion JWT for token endpoint
 * RFC 7523: https://datatracker.ietf.org/doc/html/rfc7523
 */
export async function createClientAssertion(
  clientId: string,
  tokenEndpoint: string,
  kid?: string
): Promise<string> {
  const keyPair = await getClientKeyPair();
  
  if (!keyPair) {
    throw new Error('Client keypair not found. Generate keys first.');
  }
  
  console.error('[BLUESKY ASSERTION] Creating assertion for:', { clientId, tokenEndpoint, providedKid: kid, keyPairKid: keyPair.kid });
  
  // Import private key
  const privateKey = await importJWK(keyPair.privateKeyJwk, 'ES256');
  
  // Create JWT
  const now = Math.floor(Date.now() / 1000);
  const jti = randomBytes(16).toString('base64url');
  
  // Use provided kid or fall back to keyPair.kid
  const assertionKid = kid || keyPair.kid;
  
  const payload = {
    iss: clientId,
    sub: clientId,
    aud: tokenEndpoint,
    jti,
    exp: now + 600, // 10 minutes
    iat: now,
  };
  
  const header = {
    alg: 'ES256' as const,
    typ: 'JWT' as const,
    ...(assertionKid && { kid: assertionKid }),
  };
  
  console.error('[BLUESKY ASSERTION] JWT Payload:', JSON.stringify(payload, null, 2));
  console.error('[BLUESKY ASSERTION] JWT Header:', JSON.stringify(header, null, 2));
  
  const jwt = new SignJWT(payload).setProtectedHeader(header);
  
  const signedJwt = await jwt.sign(privateKey);
  console.error('[BLUESKY ASSERTION] Signed JWT length:', signedJwt.length);
  
  return signedJwt;
}

/**
 * Get JWKS for public key exposure
 */
export async function getJWKS(): Promise<{ keys: Array<Record<string, unknown>> }> {
  const keyPair = await getClientKeyPair();
  
  if (!keyPair) {
    console.error('[BLUESKY JWKS] No keypair found');
    return { keys: [] };
  }
  
  const publicKey = keyPair.publicKeyJwk as {
    kty: string;
    crv: string;
    x: string;
    y: string;
    kid?: string;
  };
  
  const jwks = {
    keys: [
      {
        kty: publicKey.kty,
        crv: publicKey.crv,
        x: publicKey.x,
        y: publicKey.y,
        use: 'sig',
        alg: 'ES256',
        ...(keyPair.kid && { kid: keyPair.kid }),
      },
    ],
  };
  
  console.error('[BLUESKY JWKS] Generated JWKS:', JSON.stringify(jwks, null, 2));
  console.error('[BLUESKY JWKS] Keypair kid:', keyPair.kid || 'none');
  
  return jwks;
}

