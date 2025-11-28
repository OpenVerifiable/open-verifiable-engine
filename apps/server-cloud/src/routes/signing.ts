import type { FastifyInstance } from 'fastify';
import { AssetProcessor, C2paSigner, CheqdAnchorService } from '@ove/c2pa';
import type { CheqdStudioClient } from '@ove/studio-client';
import { Engine } from '@ove/engine-core';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { error } from 'node:console';

export async function registerSigningRoutes(
  fastify: FastifyInstance,
  engine: Engine,
  serviceDid: string,
  studioClient?: CheqdStudioClient
) {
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
        anchorService = new CheqdAnchorService({
            baseUrl: process.env.CHEQD_STUDIO_URL || 'http://cheqd-studio:3000',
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
        manifest: any;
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
      // 1. Sign Asset
      const result = await AssetProcessor.signAsset({
        asset: { buffer: assetBuffer, mimeType },
        signer,
        manifestOptions: manifest // Pass manifest options directly
      });

      // 2. Anchor to Cheqd (optional)
      let anchorResult;
      if (publish && anchorService && serviceDid) {
        try {
            anchorResult = await anchorService.anchor({
                assetHash: result.assetHash,
                issuerDid: serviceDid,
                type: 'c2pa'
            });
        } catch (e) {
            console.warn('Anchoring failed:', e);
            // Don't fail the signing request if anchoring fails
        }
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

    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send({ error: `Signing failed: ${error.message}` });
    }
  });
}
