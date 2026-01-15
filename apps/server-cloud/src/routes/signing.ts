// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import { AssetProcessor, C2paSigner, CheqdAnchorService } from '@ove/c2pa';
import type { CheqdStudioClient } from '@ove/studio-client';
import { Engine } from '@ove/engine-core';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { error } from 'node:console';
import { unifiedAuth } from '../middleware/unified-auth.js';
import type { PostgresAdapter } from '@ove/storage';

export async function registerSigningRoutes(
  fastify: FastifyInstance,
  engine: Engine,
  issuerDid: string,
  studioClient?: CheqdStudioClient,
  dbAdapter?: PostgresAdapter,
  logtoIssuer?: string
) {
  // Get API key service for unifiedAuth (if needed)
  let apiKeyService: Record<string, unknown> | undefined = undefined;
  if (dbAdapter) {
    const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                         process.env.ENCRYPTION_KEY || 
                         '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);
  }
  // Initialize C2PA Signer with local keys
  // In a real deployment, these would come from secrets/env
  const certPath = process.env.OVE_C2PA_CERT_PATH || join(process.cwd(), 'certs/certificate.pem');
  const keyPath = process.env.OVE_C2PA_KEY_PATH || join(process.cwd(), 'certs/private_key.pk8.pem');
  
  let signer: C2paSigner | undefined;
  let anchorService: CheqdAnchorService | undefined;

  if (existsSync(certPath) && existsSync(keyPath)) {
    try {
      // Detect key type to use correct algorithm
      // RSA keys use ps256, EC keys use es256/es384/es512
      const { spawn } = await import('child_process');
      const keyType = await new Promise<'rsa' | 'ec'>((resolve, reject) => {
        const proc = spawn('openssl', ['pkey', '-in', keyPath, '-text', '-noout']);
        let stdout = '';
        let stderr = '';
        proc.stdout?.on('data', (data) => { stdout += data.toString(); });
        proc.stderr?.on('data', (data) => { stderr += data.toString(); });
        proc.on('close', (code) => {
          if (code !== 0) {
            console.error('⚠️ openssl key detection failed (exit code', code, '):', stderr);
            // Default to EC on error, but log it
            resolve('ec');
            return;
          }
          const text = (stdout + stderr).toLowerCase();
          // RSA keys show "modulus" and "(2048 bit" or "rsa" or "prime"
          // EC keys show "pub:" and "priv:" without "modulus"
          const isRSA = text.includes('modulus') || 
                        text.includes('private-key: (2048 bit') ||
                        text.includes('private-key: (4096 bit') ||
                        text.includes('private-key: (3072 bit') ||
                        (text.includes('prime') && !text.includes('pub:')) ||
                        text.includes('rsa private key') ||
                        text.includes('rsa-pss');
          resolve(isRSA ? 'rsa' : 'ec');
        });
        proc.on('error', (error) => {
          console.error('⚠️ Failed to spawn openssl:', error);
          resolve('ec'); // Default to EC on error
        });
      });

      const algorithm = keyType === 'rsa' ? 'ps256' : 'es256';
      // Use TSA if configured, default to freeTSA.org but allow empty string to disable
      const tsaUrlEnv = process.env.OVE_C2PA_TSA_URL;
      const tsaUrl = tsaUrlEnv === '' ? undefined : (tsaUrlEnv || 'https://freetsa.org/tsr');
      signer = await C2paSigner.create({
        certificatePath: certPath,
        privateKeyPath: keyPath,
        algorithm,
        ...(tsaUrl && { tsaUrl }), // Only include tsaUrl if it's set
      });
      if (tsaUrl) {
        console.log(`✅ C2PA Signer initialized (${algorithm.toUpperCase()} / ${keyType.toUpperCase()} key) with TSA: ${tsaUrl}`);
      } else {
        console.log(`✅ C2PA Signer initialized (${algorithm.toUpperCase()} / ${keyType.toUpperCase()} key) without TSA (no timestamp)`);
      }
    } catch (err) {
      console.warn('⚠️ Failed to initialize C2PA Signer:', err);
    }
  } else {
    console.warn('⚠️ C2PA certs not found, signing disabled');
  }

  if (studioClient) {
    try {
        // Re-use config from environment if possible
        const studioBaseUrl = process.env.CHEQD_STUDIO_URL || 'http://cheqd-studio:3000';
        anchorService = new CheqdAnchorService({
            baseUrl: studioBaseUrl,
            apiKey: process.env.CHEQD_STUDIO_API_KEY
        });
    } catch (e) {
        console.warn('⚠️ Failed to initialize Anchor Service', e);
    }
  }

  fastify.post('/api/v1/c2pa/sign', {
    schema: {
      tags: ['c2pa'],
      description: 'Sign an asset with C2PA credentials and optionally anchor to Cheqd',
      body: {
        type: 'object',
        required: ['assetHash', 'mimeType'],
        properties: {
          assetHash: { type: 'string' },
          mimeType: { type: 'string' },
          manifest: { 
            type: 'object',
            description: 'Manifest builder options (title, creativeWork, identity, etc.)' 
          },
          publish: { type: 'boolean', default: true }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            assetHash: { type: 'string' },
            signedAssetBase64: { type: 'string' },
            anchor: { type: 'object', nullable: true },
            mimeType: { type: 'string' }
          }
        },
        400: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        },
        404: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        },
        500: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        },
        503: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        }
      }
    },
    preHandler: async (request, reply) => {
      // Optional authentication - only required if identity assertion is requested
      // Try to authenticate if authorization header is present
      if (request.headers.authorization && apiKeyService) {
        // Create a wrapper that doesn't send error responses
        // We'll check auth manually in the handler
        const authHeader = request.headers.authorization;
        if (authHeader.startsWith('Bearer ')) {
          const token = authHeader.substring(7);
          if (token.startsWith('ey') && logtoIssuer) {
            // Try to verify JWT without failing the request
            try {
              const { jwtVerify, createRemoteJWKSet } = await import('jose');
              const JWKS = createRemoteJWKSet(new URL(`${logtoIssuer}/oidc/jwks`));
              const { payload } = await jwtVerify(token, JWKS, {
                issuer: logtoIssuer,
              });
              
              // Set auth context manually
              (request as FastifyRequest & { auth?: { userId?: string; tenantId?: string } }).auth = {
                userId: payload.sub as string,
                tenantId: (payload.tenant_id as string) || undefined,
                scopes: (payload.scope as string)?.split(' ') || [],
                tier: (payload.tier as string) || 'free',
                type: 'jwt'
              };
            } catch (err) {
              // Auth failed, but continue without auth context
              fastify.log.debug('Optional JWT auth failed, continuing without auth context');
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    if (!signer) {
      return reply.status(503).send({ error: 'Signing service unavailable' });
    }

    const { 
        assetHash, 
        mimeType, 
        manifest,
        publish = true
    } = request.body as { 
        assetHash: string; 
        mimeType: string; 
        manifest: Record<string, unknown>;
        publish?: boolean;
    };

    if (!assetHash) {
        return reply.status(400).send({ error: 'Missing assetHash' });
    }

    // Retrieve file from engine/storage using asset hash
    const assetBuffer = await engine.getAsset(assetHash);
    if (!assetBuffer) {
        return reply.status(404).send({ error: 'Asset not found' });
    }

    try {
      // Handle identity assertion if requested
      if (manifest?.identityAssertion?.includeIdentity && request.auth?.userId) {
        const baseUrl = process.env.OVE_PUBLIC_ENDPOINT || 
                       `http://localhost:${process.env.PORT || 3000}`;
        
        try {
          // Fetch verified identities from Logto
          const identitiesResponse = await fetch(`${baseUrl}/api/v1/identity/verified-identities`, {
            headers: { 
              'Authorization': request.headers.authorization || '',
              'ngrok-skip-browser-warning': 'true'
            }
          });
          
          if (identitiesResponse.ok) {
            const { verifiedIdentities } = await identitiesResponse.json() as { verifiedIdentities?: Array<Record<string, unknown>> };
            
            // Add identity assertion to manifest options
            // The assetHash will be set by AssetProcessor.prepareManifestOptions after computing the hash
            manifest.identityAssertion = {
              issuer: issuerDid,  // Engine's DID for now
              subjectId: request.auth.userId,
              validFrom: new Date().toISOString(),
              verifiedIdentities,
              // assetHash will be set by prepareManifestOptions
              assetAlgorithm: 'sha256',
              assetUrl: `self#jumbf=c2pa.assertions/c2pa.hash.data`,
              signatureType: 'cawg.x509.cose',  // Using existing X.509 cert for now
              role: manifest.identityAssertion.roles?.[0] || 'cawg.creator'
            };
          } else {
            fastify.log.warn('Failed to fetch verified identities, proceeding without identity assertion');
            delete manifest.identityAssertion;
          }
        } catch (error: unknown) {
          fastify.log.warn('Error fetching verified identities:', error);
          // Continue without identity assertion rather than failing
          delete manifest.identityAssertion;
        }
      }

      // 1. Sign Asset
      const result = await AssetProcessor.signAsset({
        asset: { buffer: assetBuffer, mimeType },
        signer,
        manifestOptions: manifest // Pass manifest options directly
      });

      // 2. Anchor to Cheqd (optional)
      // Only anchor if we have a valid cheqd DID (Studio requires cheqd DIDs for anchoring)
      let anchorResult;
      if (publish && anchorService && issuerDid && issuerDid.startsWith('did:cheqd:')) {
        try {
            anchorResult = await anchorService.anchor({
                assetHash: result.assetHash,
                issuerDid: issuerDid,
                type: 'c2pa'
            });
        } catch (e) {
            console.warn('Anchoring failed:', e);
            // Don't fail the signing request if anchoring fails
        }
      } else if (publish && anchorService && issuerDid && !issuerDid.startsWith('did:cheqd:')) {
        console.warn(`⚠️ Skipping anchoring: issuer DID ${issuerDid} is not a cheqd DID (must start with did:cheqd:)`);
      }

      // 3. Return signed buffer (base64) and metadata
      // In production, you might upload this to S3/IPFS and return a URL
      return {
        success: true,
        assetHash: result.assetHash,
        signedAssetBase64: result.signedAsset.toString('base64'),
        anchor: anchorResult,
        mimeType
      };

    } catch (error: unknown) {
      request.log.error(error);
      return reply.status(500).send({ error: `Signing failed: ${error.message}` });
    }
  });
}
