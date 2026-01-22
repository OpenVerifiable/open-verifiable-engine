#!/usr/bin/env tsx
/**
 * Minimal C2PA API Server
 * 
 * Provides HTTP endpoints for C2PA signing and validation.
 * Uses example SSL.com certificates from examples/ directory.
 */

import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import { C2paSigner, C2paReader, AssetProcessor } from './packages/ove-c2pa/dist/index.js';
import { existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = parseInt(process.env.PORT || '3000');
const HOST = process.env.HOST || '0.0.0.0';

// Paths to example certificates
const CERT_PATH = join(process.cwd(), 'examples', 'certificate.pem');
const KEY_PATH = join(process.cwd(), 'examples', 'private_key.pk8.pem');

async function startServer() {
  const fastify = Fastify({
    logger: {
      level: 'info'
    }
  });

  // Register multipart for file uploads
  await fastify.register(multipart, {
    limits: {
      fileSize: 100 * 1024 * 1024 // 100MB max
    }
  });

  // Check if certificates are available
  if (!existsSync(CERT_PATH) || !existsSync(KEY_PATH)) {
    fastify.log.error('❌ Example certificates not found');
    fastify.log.error('   Expected: examples/certificate.pem and examples/private_key.pk8.pem');
    fastify.log.error('   Run: npm run conformance:provision-cert to get certificates');
    process.exit(1);
  }

  // Initialize C2PA signer with Vault or encrypted keys
  fastify.log.info('🔐 Initializing C2PA signer...');
  
  let signer;
  
  // Check if Vault is configured (production/Level 1 compliant)
  if (process.env.VAULT_ADDR && process.env.VAULT_TOKEN) {
    fastify.log.info('   Using HashiCorp Vault (Level 1 compliant)');
    const { VaultConfigManager } = await import('./packages/ove-hashicorp-vault/dist/index.js');
    
    const vault = new VaultConfigManager({
      vaultAddr: process.env.VAULT_ADDR,
      vaultToken: process.env.VAULT_TOKEN
    });
    
    await vault.initialize();
    
    signer = await C2paSigner.create({
      vaultKeyId: process.env.VAULT_KEY_ID || 'example-cert',
      vaultManager: vault,
      algorithm: 'es256'
    });
    
    fastify.log.info('✅ Using Vault keys (Level 1 compliant)');
  }
  // Fallback: Use encrypted file (Level 1 compliant)
  else if (existsSync('./examples/private_key.encrypted.json') && process.env.C2PA_KEY_PASSWORD) {
    fastify.log.info('   Using encrypted key file (Level 1 compliant)');
    
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      encryptedKeyPath: './examples/private_key.encrypted.json',
      algorithm: 'es256'
    });
    
    fastify.log.info('✅ Using encrypted key file (Level 1 compliant)');
  }
  // Development fallback: Use plain PEM files (NOT Level 1 compliant)
  else if (existsSync(KEY_PATH)) {
    fastify.log.warn('⚠️  Using plain PEM key (NOT Level 1 compliant - for development only)');
    
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      privateKeyPath: KEY_PATH,
      algorithm: 'es256',
      allowPlaintextKeys: true  // Enable for development/testing
    });
    
    fastify.log.warn('⚠️  For production, use Vault or encrypted keys');
  }
  // Error: No key source
  else {
    throw new Error(
      'No key source found. Options:\n' +
      '1. Set VAULT_ADDR and VAULT_TOKEN to use Vault (Level 1 compliant)\n' +
      '2. Set C2PA_KEY_PASSWORD and ensure examples/private_key.encrypted.json exists (Level 1 compliant)\n' +
      '3. Ensure examples/private_key.pk8.pem exists (development only)\n' +
      '\nC2PA Level 1 requires encrypted keys (O.2 requirement)'
    );
  }

  const reader = new C2paReader();

  fastify.log.info('✅ C2PA signer initialized');

  // Health check
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      service: 'ove-c2pa-minimal',
      version: '1.0.0',
      c2pa: {
        library: '@contentauth/c2pa-node',
        version: '0.5.0'
      }
    };
  });

  // Sign endpoint
  fastify.post('/v1/sign', async (request, reply) => {
    const data = await request.file();
    
    if (!data) {
      return reply.status(400).send({
        error: 'No file provided',
        message: 'Please upload a file using multipart/form-data'
      });
    }

    const buffer = await data.toBuffer();
    const mimeType = data.mimetype;

    fastify.log.info(`📝 Signing ${data.filename} (${buffer.length} bytes, ${mimeType})`);

    try {
      // Check format support
      const { getFormatSupport } = await import('./packages/ove-c2pa/dist/format-support.js');
      const formatSupport = getFormatSupport(mimeType);
      
      if (!formatSupport.librarySupported) {
        return reply.status(400).send({
          error: 'Unsupported format',
          message: `Format ${mimeType} is not supported. Minimal build supports images only.`,
          supported: ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
        });
      }

      // Sign the asset
      const result = await AssetProcessor.signAsset({
        asset: { buffer, mimeType },
        signer,
        manifestOptions: {
          title: data.filename,
          format: mimeType,
          claimGenerator: 'Open Verifiable Engine',
          vendor: 'open-verifiable'
        }
      });

      fastify.log.info(`✅ Signed successfully (hash: ${result.assetHash.substring(0, 16)}...)`);

      // Return signed asset
      return reply
        .type(mimeType)
        .header('Content-Disposition', `attachment; filename="signed-${data.filename}"`)
        .send(result.signedAsset);
        
    } catch (error) {
      fastify.log.error('❌ Signing failed:', error);
      return reply.status(500).send({
        error: 'Signing failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Validate endpoint
  fastify.post('/v1/validate', async (request, reply) => {
    const data = await request.file();
    
    if (!data) {
      return reply.status(400).send({
        error: 'No file provided'
      });
    }

    const buffer = await data.toBuffer();
    const mimeType = data.mimetype;

    fastify.log.info(`🔍 Validating ${data.filename} (${buffer.length} bytes)`);

    try {
      const result = await reader.read(buffer, mimeType);

      fastify.log.info(`${result.hasManifest ? '✅' : '❌'} Manifest: ${result.hasManifest}`);

      return {
        hasManifest: result.hasManifest,
        valid: result.hasManifest,
        signer: result.signerInfo,
        summary: result.summary
      };
      
    } catch (error) {
      fastify.log.error('❌ Validation failed:', error);
      return reply.status(500).send({
        error: 'Validation failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Start server
  try {
    await fastify.listen({ port: PORT, host: HOST });
    console.log('');
    console.log('🚀 C2PA Minimal Server Running');
    console.log('================================');
    console.log(`📍 URL: http://localhost:${PORT}`);
    console.log(`📋 Health: http://localhost:${PORT}/health`);
    console.log('');
    console.log('📤 Sign endpoint: POST /v1/sign');
    console.log('   curl -F "file=@image.png" http://localhost:3000/v1/sign -o signed-image.png');
    console.log('');
    console.log('🔍 Validate endpoint: POST /v1/validate');
    console.log('   curl -F "file=@signed-image.png" http://localhost:3000/v1/validate');
    console.log('');
    console.log('🔐 Using certificates: examples/certificate.pem');
    console.log('');
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    fastify.log.error(err);
    process.exit(1);
  }
}

// Handle shutdown gracefully
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down gracefully...');
  process.exit(0);
});

startServer();

