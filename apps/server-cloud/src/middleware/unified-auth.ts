import type { FastifyRequest, FastifyReply } from 'fastify';
import { jwtVerify, createRemoteJWKSet } from 'jose';
import { APIKeyService } from '@ove/storage';
import type { CredoIssuer } from '@openverifiable/open-verifiable-id-sdk';

export interface AuthContext {
  userId?: string;
  tenantId?: string;
  scopes?: string[];
  tier?: string;
  roles?: string[];
  type: 'vp_api_key' | 'studio_api_key' | 'jwt';
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

/**
 * Unified Authentication Middleware
 * 
 * Accepts ANY of:
 * 1. Verifiable Presentation (VP <base64>) - PREFERRED (privacy-preserving)
 * 2. Studio API Key (Bearer zkp_*) - LEGACY/COMPATIBILITY
 * 3. Logto JWT (Bearer ey*) - USER AUTH
 */
export async function unifiedAuth(
  req: FastifyRequest,
  reply: FastifyReply,
  apiKeyService: APIKeyService,
  vpVerifier?: CredoIssuer,
  logtoIssuer?: string
): Promise<AuthContext | null> {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    reply.code(401).send({ 
      error: 'Authentication required',
      code: 'AUTH_REQUIRED'
    });
    return null;
  }

  // Method 1: VP-based (privacy-preserving)
  if (authHeader.startsWith('VP ')) {
    return await requireVPAuth(req, reply, vpVerifier);
  }

  // Method 2: Studio API Key (legacy, for backward compat)
  if (authHeader.startsWith('Bearer zkp_')) {
    return await requireAPIKey(req, reply, apiKeyService, authHeader.substring(7));
  }

  // Method 3: Logto JWT (user sessions)
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    // Check if it's a JWT (starts with 'ey')
    if (token.startsWith('ey')) {
      return await requireJWT(req, reply, token, logtoIssuer);
    }
    // Otherwise treat as API key
    return await requireAPIKey(req, reply, apiKeyService, token);
  }

  reply.code(401).send({ 
    error: 'Invalid authorization format',
    code: 'INVALID_AUTH_FORMAT',
    hint: 'Use: VP <base64> OR Bearer zkp_<key> OR Bearer <JWT>'
  });
  return null;
}

/**
 * Accept Verifiable Presentation instead of raw API key
 * 
 * User presents VP proving they have valid API Key Credential
 * without revealing the credential itself or user ID.
 */
async function requireVPAuth(
  req: FastifyRequest,
  reply: FastifyReply,
  vpVerifier?: APIKeyCredentialIssuer
): Promise<AuthContext | null> {
  if (!vpVerifier) {
    reply.code(503).send({
      error: 'VP verification not available',
      code: 'VP_VERIFIER_UNAVAILABLE'
    });
    return null;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('VP ')) {
    reply.code(401).send({
      error: 'Invalid VP format',
      code: 'INVALID_VP_FORMAT'
    });
    return null;
  }

  const vpBase64 = authHeader.substring(3);
  let presentation: Record<string, unknown>;

  try {
    presentation = JSON.parse(Buffer.from(vpBase64, 'base64').toString('utf-8'));
  } catch {
    reply.code(400).send({
      error: 'Invalid VP encoding',
      code: 'INVALID_VP_ENCODING'
    });
    return null;
  }

  // Verify presentation via Credo
  const verification = await vpVerifier.verifyPresentation(presentation);

  if (!verification.verified) {
    reply.code(401).send({ 
      error: 'Invalid verifiable presentation',
      code: 'VP_VERIFICATION_FAILED',
      errors: verification.errors
    });
    return null;
  }

  // Check that VP contains API Key Credential or AccessCredential
  const verifiableCredential = presentation.verifiableCredential as Array<{ type?: string[]; credentialSubject?: Record<string, unknown> }> | undefined;
  const apiKeyCred = verifiableCredential?.find(
    (vc) => vc.type?.includes('APIKeyCredential')
  );
  const accessCred = verifiableCredential?.find(
    (vc) => vc.type?.includes('AccessCredential')
  );

  if (!apiKeyCred && !accessCred) {
    reply.code(401).send({
      error: 'Presentation must include API Key Credential or AccessCredential',
      code: 'MISSING_CREDENTIAL'
    });
    return null;
  }

  // Extract revealed attributes (zero-knowledge proof)
  const revealed = verification.revealedAttributes || {};

  // If AccessCredential is present, extract tenantId and roles from it
  if (accessCred) {
    const subject = accessCred.credentialSubject as { tenantId?: string; roles?: string[]; capabilities?: string[] } | undefined;
    
    // Check expiry (if revealed or in credential)
    const expiresAt = revealed.expiresAt || (subject as { expiresAt?: string })?.expiresAt;
    if (expiresAt && new Date(expiresAt) < new Date()) {
      reply.code(401).send({ 
        error: 'Access credential expired',
        code: 'CREDENTIAL_EXPIRED'
      });
      return null;
    }

    // Grant access based on AccessCredential
    const auth: AuthContext = {
      userId: revealed.userId || subject?.id as string || 'anonymous',
      tenantId: revealed.tenantId || subject?.tenantId,
      scopes: revealed.capabilities ? JSON.parse(revealed.capabilities as string) : (subject?.capabilities || []),
      tier: revealed.tier || (subject?.roles?.includes('admin') ? 'admin' : 'user'),
      type: 'vp_api_key' // Keep same type for compatibility
    };

    req.auth = auth;
    return auth;
  }

  // Fallback to API Key Credential logic (backward compatibility)
  // Check expiry (if revealed)
  if (revealed.expiresAt && new Date(revealed.expiresAt) < new Date()) {
    reply.code(401).send({ 
      error: 'API key credential expired',
      code: 'CREDENTIAL_EXPIRED'
    });
    return null;
  }

  // Grant access
  const auth: AuthContext = {
    userId: revealed.userId || 'anonymous',  // May not be revealed
    tenantId: revealed.tenantId,
    scopes: revealed.scopes ? JSON.parse(revealed.scopes) : [],
    tier: revealed.tier,
    type: 'vp_api_key'
  };

  req.auth = auth;
  return auth;
}

/**
 * Verify Studio-compatible API Key
 */
async function requireAPIKey(
  req: FastifyRequest,
  reply: FastifyReply,
  apiKeyService: APIKeyService,
  apiKey: string
): Promise<AuthContext | null> {
  try {
    const keyEntity = await apiKeyService.get(apiKey, { decryptionNeeded: false });

    const auth: AuthContext = {
      userId: keyEntity.userId,
      tenantId: keyEntity.tenantId,
      scopes: [], // API keys don't have scopes in Studio format
      tier: 'pro', // Default tier
      type: 'studio_api_key'
    };

    req.auth = auth;
    return auth;
  } catch (error) {
    reply.code(401).send({
      error: 'Invalid API key',
      code: 'INVALID_API_KEY',
      message: (error as Error).message
    });
    return null;
  }
}

/**
 * Verify Logto JWT
 */
async function requireJWT(
  req: FastifyRequest,
  reply: FastifyReply,
  token: string,
  logtoIssuer?: string
): Promise<AuthContext | null> {
  if (!logtoIssuer) {
    reply.code(503).send({
      error: 'JWT verification not configured',
      code: 'JWT_NOT_CONFIGURED'
    });
    return null;
  }

  try {
    // Create JWKS client for Logto
    const JWKS = createRemoteJWKSet(new URL(`${logtoIssuer}/oidc/jwks`));

    // Verify JWT
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: logtoIssuer,
    });

    // Extract roles from JWT payload
    // Logto includes roles in the token claims (may be in 'roles' or 'role' field)
    const roles = (payload.roles as string[]) || 
                  (payload.role ? [payload.role as string] : []) ||
                  (Array.isArray(payload.role_names) ? payload.role_names as string[] : []);

    const auth: AuthContext = {
      userId: payload.sub as string,
      tenantId: (payload.tenant_id as string) || undefined,
      scopes: (payload.scope as string)?.split(' ') || [],
      tier: (payload.tier as string) || 'free',
      roles: roles.length > 0 ? roles : undefined,
      type: 'jwt'
    };

    req.auth = auth;
    return auth;
  } catch (error) {
    reply.code(401).send({
      error: 'Invalid JWT',
      code: 'INVALID_JWT',
      message: (error as Error).message
    });
    return null;
  }
}

