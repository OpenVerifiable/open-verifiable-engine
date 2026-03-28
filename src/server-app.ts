/**
 * Fastify app factory — used by server.ts and HTTP E2E tests.
 */

import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import type { MultipartFile } from '@fastify/multipart';

import { C2paSigner, C2paReader, AssetProcessor } from '../packages/ove-c2pa/dist/index.js';
import type { TrustReportInput } from '../packages/ove-c2pa/dist/trust-report.js';
import { ErrorCodes } from './errors/api-errors.js';
import {
  buildSizeLimitErrorBody,
  isMultipartFileTooLarge,
  MAX_MULTIPART_FILE_BYTES,
} from './lib/engine-error-handler.js';
import { validateMimeMagic } from './lib/magic-bytes.js';
import { authMiddleware } from './middleware/auth.js';
import { rateLimitMiddleware } from './middleware/rate-limit.js';
import {
  assignRequestId,
  logOnResponse,
} from './middleware/request-logger.js';
import { clientHasScope, hydrateApiKeyStore } from './lib/api-key-store.js';

const CERT_PATH = join(process.cwd(), 'examples', 'certificate.pem');
const KEY_PATH = join(process.cwd(), 'examples', 'private_key.pk8.pem');

let deepHealthCache: { at: number; payload: Record<string, unknown> } | null =
  null;
const DEEP_HEALTH_TTL_MS = 30_000;

function fileNameForAudit(filename: string): string {
  if (process.env.NODE_ENV === 'production') {
    return createHash('sha256').update(filename, 'utf8').digest('hex').slice(0, 16);
  }
  return filename;
}

export async function createEngineServer(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: { level: 'info' },
    genReqId: () => randomUUID(),
  });

  await hydrateApiKeyStore();

  await fastify.register(multipart, {
    limits: { fileSize: MAX_MULTIPART_FILE_BYTES },
  });

  fastify.addHook('onRequest', assignRequestId);
  fastify.addHook('preHandler', authMiddleware);
  fastify.addHook('preHandler', rateLimitMiddleware);
  fastify.addHook('onResponse', logOnResponse);

  fastify.setErrorHandler((error, request, reply) => {
    const prod = process.env.NODE_ENV === 'production';
    request.log.error(error);
    if (reply.sent) {
      return;
    }
    if (isMultipartFileTooLarge(error)) {
      return reply
        .status(413)
        .send(buildSizeLimitErrorBody(request.requestId));
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    reply.status(status).send({
      error: {
        code: ErrorCodes.INTERNAL_001,
        message: prod ? 'Internal server error' : error.message,
        requestId: request.requestId,
        retryable: status >= 500,
        ...(prod ? {} : { stack: error.stack }),
      },
    });
  });

  const useVault = Boolean(process.env.VAULT_ADDR && process.env.VAULT_TOKEN);

  // Vault mode loads cert + key from KV; no local PEM files required.
  if (!useVault && !existsSync(CERT_PATH)) {
    throw new Error(
      'examples/certificate.pem not found — required for encrypted or plaintext key modes',
    );
  }

  fastify.log.info('Initializing C2PA signer...');

  const isProduction = process.env.NODE_ENV === 'production';
  let signer: C2paSigner;

  if (useVault) {
    const { VaultConfigManager } = await import(
      '../packages/ove-hashicorp-vault/dist/index.js'
    );
    const vault = new VaultConfigManager({
      vaultAddr: process.env.VAULT_ADDR,
      vaultToken: process.env.VAULT_TOKEN,
    });
    await vault.initialize();

    const vaultKeyId = process.env.VAULT_KEY_ID || 'test-cert';
    const { ensureVaultSigningKeys, vaultBootstrapOptionsFromEnv } = await import(
      '../packages/ove-c2pa/dist/index.js'
    );
    const bootstrapOpts = vaultBootstrapOptionsFromEnv(process.cwd());
    await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId,
      log: {
        info: (msg: string) => fastify.log.info(msg),
        warn: (msg: string) => fastify.log.warn(msg),
      },
      ...bootstrapOpts,
    });

    signer = await C2paSigner.create({
      vaultKeyId,
      vaultManager: vault,
      algorithm: 'es256',
    });
    fastify.log.info('Using Vault keys');
  } else if (
    existsSync('./examples/private_key.encrypted.json') &&
    process.env.C2PA_KEY_PASSWORD
  ) {
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      encryptedKeyPath: './examples/private_key.encrypted.json',
      algorithm: 'es256',
    });
    fastify.log.info('Using encrypted key file');
  } else if (!isProduction && existsSync(KEY_PATH)) {
    fastify.log.warn('Using plain PEM key (development only)');
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      privateKeyPath: KEY_PATH,
      algorithm: 'es256',
    });
  } else if (isProduction) {
    throw new Error(
      'Production signing requires Vault (set VAULT_ADDR and VAULT_TOKEN) or an encrypted key ' +
        '(set C2PA_KEY_PASSWORD for examples/private_key.encrypted.json, or mount your own encrypted key). ' +
        'Plaintext PEM keys are not permitted in production (C2PA Generator / Level 1 alignment).',
    );
  } else {
    throw new Error(
      'No key source found. Configure Vault, encrypted key (C2PA_KEY_PASSWORD), or examples/private_key.pk8.pem',
    );
  }

  const reader = new C2paReader();

  const { getFormatSupport, getSupportedFormats } = await import(
    '../packages/ove-c2pa/dist/format-support.js',
  );

  fastify.get('/health', async () => {
    return {
      status: 'ok',
      service: 'open-verifiable-engine',
      version: '1.0.0',
      time: new Date().toISOString(),
      c2pa: {
        library: '@contentauth/c2pa-node',
        version: '0.5.0',
      },
      signing: { ready: true },
      limits: {
        maxMultipartFileBytes: MAX_MULTIPART_FILE_BYTES,
      },
      vault: process.env.VAULT_ADDR
        ? { configured: true }
        : { configured: false },
    };
  });

  fastify.get('/health/deep', async (_request, reply) => {
    const now = Date.now();
    if (
      deepHealthCache &&
      now - deepHealthCache.at < DEEP_HEALTH_TTL_MS
    ) {
      return reply.send(deepHealthCache.payload);
    }
    let certs = 0;
    try {
      certs = signer.getCertificates().length;
    } catch {
      certs = 0;
    }
    const payload = {
      status: 'ok',
      signing: { certificateChainLength: certs },
      engine: { reader: true, signer: true },
      cached: false,
      checkedAt: new Date().toISOString(),
    };
    deepHealthCache = { at: now, payload };
    return reply.send(payload);
  });

  fastify.post('/v1/sign', async (request, reply) => {
    if (!request.isMultipart()) {
      return reply.status(400).send({
        error: {
          code: ErrorCodes.FORMAT_001,
          message: 'Expected multipart/form-data',
          requestId: request.requestId,
        },
      });
    }
    if (!request.apiClient || !clientHasScope(request.apiClient, 'sign')) {
      return reply.status(403).send({
        error: {
          code: ErrorCodes.AUTH_003,
          message: 'Missing sign scope',
          requestId: request.requestId,
        },
      });
    }

    let fileBuffer: Buffer | null = null;
    let mimeType = '';
    let filename = 'upload.bin';
    let trustReport: TrustReportInput | undefined;

    const parts = request.parts();
    for await (const part of parts) {
      if (part.type === 'file' && part.fieldname === 'file') {
        const f = part as MultipartFile;
        fileBuffer = await f.toBuffer();
        mimeType = f.mimetype;
        filename = f.filename || filename;
      } else if (part.type === 'field' && part.fieldname === 'trustReport') {
        const v = part.value as string | Buffer;
        const raw = typeof v === 'string' ? v : v.toString('utf8');
        trustReport = JSON.parse(raw) as TrustReportInput;
      }
    }

    if (!fileBuffer) {
      return reply.status(400).send({
        error: {
          code: ErrorCodes.FORMAT_001,
          message: 'No file provided (multipart field "file")',
          requestId: request.requestId,
        },
      });
    }

    request.audit = {
      inputSha256: createHash('sha256').update(fileBuffer).digest('hex'),
      inputBytes: fileBuffer.length,
      fileNameHint: fileNameForAudit(filename),
      trustReportPresent: !!trustReport,
      mimeType,
    };

    const formatSupport = getFormatSupport(mimeType);
    if (!formatSupport.librarySupported) {
      return reply.status(400).send({
        error: {
          code: ErrorCodes.FORMAT_001,
          message:
            formatSupport.message ??
            `Format ${mimeType} is not supported by this engine`,
          supported: getSupportedFormats(),
          requestId: request.requestId,
        },
      });
    }

    const magic = validateMimeMagic(fileBuffer, mimeType);
    if (!magic.ok) {
      return reply.status(400).send({
        error: {
          code: magic.code,
          message: magic.message,
          requestId: request.requestId,
        },
      });
    }

    try {
      const result = await AssetProcessor.signAsset({
        asset: { buffer: fileBuffer, mimeType },
        signer,
        manifestOptions: {
          title: filename,
          format: mimeType,
          claimGenerator: 'Open Verifiable Engine',
          vendor: 'open-verifiable',
          ...(trustReport ? { trustReport } : {}),
        },
      });

      const manifestHash = createHash('sha256')
        .update(result.manifestBytes)
        .digest('hex');
      request.manifestHash = manifestHash;

      return reply
        .type(mimeType)
        .header('Content-Disposition', `attachment; filename="signed-${filename}"`)
        .header('X-OVE-Manifest-SHA256', manifestHash)
        .send(result.signedAsset);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: {
          code: ErrorCodes.SIGN_001,
          message:
            error instanceof Error ? error.message : 'Signing failed',
          requestId: request.requestId,
        },
      });
    }
  });

  fastify.post('/v1/validate', async (request, reply) => {
    if (!request.apiClient || !clientHasScope(request.apiClient, 'validate')) {
      return reply.status(403).send({
        error: {
          code: ErrorCodes.AUTH_003,
          message: 'Missing validate scope',
          requestId: request.requestId,
        },
      });
    }

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({
        error: {
          code: ErrorCodes.VALIDATE_001,
          message: 'No file provided',
          requestId: request.requestId,
        },
      });
    }

    const buffer = await data.toBuffer();
    const mimeType = data.mimetype;
    const vf = data.filename ?? 'upload.bin';
    request.audit = {
      inputSha256: createHash('sha256').update(buffer).digest('hex'),
      inputBytes: buffer.length,
      fileNameHint: fileNameForAudit(vf),
      mimeType,
    };

    const magic = validateMimeMagic(buffer, mimeType);
    if (!magic.ok) {
      return reply.status(400).send({
        error: {
          code: magic.code,
          message: magic.message,
          requestId: request.requestId,
        },
      });
    }

    try {
      const result = await reader.read(buffer, mimeType);
      return {
        hasManifest: result.hasManifest,
        valid: result.hasManifest,
        signer: result.signerInfo,
        summary: result.summary,
        requestId: request.requestId,
      };
    } catch (error) {
      return reply.status(500).send({
        error: {
          code: ErrorCodes.VALIDATE_001,
          message:
            error instanceof Error ? error.message : 'Validation failed',
          requestId: request.requestId,
        },
      });
    }
  });

  return fastify;
}
