/**
 * DIDComm Message Router
 * 
 * Routes unpacked DIDComm messages to appropriate handlers based on message type
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { DIDCommData } from './didcomm.js';
import type { Engine } from '@ove/engine-core';
import type { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import type { PostgresAdapter, S3Adapter, IndexService } from '@ove/storage';
import { getConfig } from '../config.js';

export interface DIDCommRouterDependencies {
  engine: Engine;
  didcommManager: DIDCommManager;
  db: PostgresAdapter;
  s3: S3Adapter;
  uploadMetadata: Map<string, Record<string, unknown>>;
  indexService: IndexService;
}

export type MessageHandler = (
  data: DIDCommData,
  req: FastifyRequest,
  reply: FastifyReply,
  deps: DIDCommRouterDependencies
) => Promise<{ message: string } | { error: string; code: string; [key: string]: unknown }>;

/**
 * Message Router Registry
 * Maps message types to their handlers
 */
export class DIDCommMessageRouter {
  private handlers: Map<string, MessageHandler> = new Map();
  private deps: DIDCommRouterDependencies;

  constructor(deps: DIDCommRouterDependencies) {
    this.deps = deps;
  }

  /**
   * Register a message handler
   */
  register(messageType: string, handler: MessageHandler): void {
    this.handlers.set(messageType, handler);
  }

  /**
   * Route a message to its handler
   */
  async route(
    data: DIDCommData,
    req: FastifyRequest,
    reply: FastifyReply
  ): Promise<{ message: string } | { error: string; code: string; [key: string]: unknown }> {
    const { messageType } = data;

    // Extract user ID from X-User-Id header (sent by frontend) or from Authorization header JWT
    // Following OriginVault pattern: prefer direct user ID, fallback to JWT verification
    const userIdFromHeader = req.headers['x-user-id'] as string | undefined;
    if (userIdFromHeader) {
      (req as FastifyRequest & { userId?: string }).userId = userIdFromHeader;
      console.log(`[DIDCommRouter] ✅ Extracted user ID from X-User-Id header: ${userIdFromHeader}`);
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      // Fallback: verify JWT token using JWKS (like OriginVault does)
      const token = req.headers.authorization.substring(7);
      
      // Only attempt JWT verification if it looks like a JWT (starts with 'ey')
      if (token.startsWith('ey')) {
        try {
          // Read from Vault (with fallback to env for backward compatibility)
          let logtoIssuer = await getConfig('LOGTO_ISSUER') || (await getConfig('LOGTO_ENDPOINT'))?.replace('/api', '/oidc');
          if (logtoIssuer) {
            // Ensure issuer doesn't have trailing slash and construct JWKS URL correctly
            logtoIssuer = logtoIssuer.replace(/\/$/, '');
            const jwksUrl = logtoIssuer.endsWith('/oidc') ? `${logtoIssuer}/jwks` : `${logtoIssuer}/oidc/jwks`;
            
            // Verify JWT with JWKS (like OriginVault auth.middleware.ts)
            const { jwtVerify, createRemoteJWKSet } = await import('jose');
            const JWKS = createRemoteJWKSet(new URL(jwksUrl));
            
            const { payload } = await jwtVerify(token, JWKS, {
              issuer: logtoIssuer,
            });
            
            if (payload?.sub) {
              const userId = payload.sub as string;
              (req as FastifyRequest & { userId?: string }).userId = userId;
              console.log(`[DIDCommRouter] ✅ Verified JWT and extracted user ID: ${userId}`);
            } else {
              console.log(`[DIDCommRouter] ⚠️ JWT verified but no 'sub' claim found`);
            }
          } else {
            console.log(`[DIDCommRouter] ⚠️ LOGTO_ISSUER not configured, cannot verify JWT`);
          }
        } catch (e) {
          const errorMsg = e instanceof Error ? e.message : String(e);
          console.log(`[DIDCommRouter] ⚠️ Failed to verify JWT: ${errorMsg}`);
          // Ignore verification errors - auth is optional for DIDComm
        }
      } else {
        console.log(`[DIDCommRouter] ⚠️ Token does not look like a JWT (should start with 'ey')`);
      }
    } else {
      console.log(`[DIDCommRouter] ⚠️ No X-User-Id header or Authorization header found`);
    }

    // Find handler for this message type
    const handler = this.handlers.get(messageType);

    if (!handler) {
      throw new Error(`No handler registered for message type: ${messageType}`);
    }

    return handler(data, req, reply, this.deps);
  }

  /**
   * Check if message type should be handled by Credo (Aries protocol)
   */
  isCredoMessage(messageType: string): boolean {
    return (
      messageType.includes('didcomm.org/') || // Standard DIDComm protocols
      messageType.includes('didexchange') ||
      messageType.includes('issue-credential') ||
      messageType.includes('present-proof') ||
      messageType.includes('messagepickup')
    );
  }
}

