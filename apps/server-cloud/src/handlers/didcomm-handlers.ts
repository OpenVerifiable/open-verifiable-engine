/**
 * DIDComm Message Handlers
 * 
 * Individual handlers for each message type
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import { Readable } from 'stream';
import { createHash } from 'crypto';
import type { MessageHandler } from '../middleware/didcomm-router.js';
import type { DIDCommData } from '../middleware/didcomm.js';
import { packDIDCommResponse } from '../middleware/didcomm.js';
import { handleRelationshipInit as relationshipInit } from '../middleware/relationship.js';
import { validateMimeType } from '../middleware/validation.js';
import { generateSnowflakeId } from '@ove/storage';
import {
  PresignRequestMessageSchema,
  IngestRequestMessageSchema,
  VerifyRequestMessageSchema,
  ContentListRequestMessageSchema,
} from '@ove/schemas';

/**
 * Handle relationship initialization
 */
export const handleRelationshipInit: MessageHandler = async (
  data,
  req,
  reply,
  deps
) => {
  const { senderDid, body } = data;
  const { didcommManager } = deps;

  req.log.info(`📨 [Relationship] Init from ${senderDid}`);

  const { response, accepted } = await relationshipInit(
    body,
    senderDid,
    didcommManager
  );

  reply.header('content-type', 'application/didcomm-encrypted+json');
  return { message: response };
};

/**
 * Handle presigned URL request
 */
export const handlePresignRequest: MessageHandler = async (
  data,
  req,
  reply,
  deps
) => {
  const { senderDid, body } = data;
  const { s3, didcommManager, uploadMetadata } = deps;

  try {
    // Validate schema
    const messageData = PresignRequestMessageSchema.parse({
      type: 'https://openverifiable.org/presign/1.0/request',
      id: `msg-${Date.now()}`,
      body,
    });

    const { fileName, mimeType, contentLength, expiresIn = 3600 } = messageData.body;

    if (!fileName || !mimeType) {
      throw new Error('fileName and mimeType are required');
    }

    // Validate file size if provided
    const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
    if (contentLength && contentLength > MAX_FILE_SIZE) {
      const responseBody = {
        status: 'error' as const,
        error: `File size ${contentLength} exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`,
        code: 'FILE_TOO_LARGE',
      };
      const packedResponse = await packDIDCommResponse(
        responseBody,
        'https://openverifiable.org/presign/1.0/response',
        senderDid,
        didcommManager
      );
      reply.code(413);
      reply.header('content-type', 'application/didcomm-encrypted+json');
      return { message: packedResponse };
    }

    // Generate object key using snowflake ID
    const snowflakeId = generateSnowflakeId(senderDid);
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `didcomm/${senderDid.replace(/:/g, '_')}/${snowflakeId}-${sanitizedFileName}`;

    // Store metadata for later retrieval
    const UPLOAD_METADATA_TTL = 2 * 60 * 60 * 1000; // 2 hours
    uploadMetadata.set(objectKey, {
      mimeType,
      fileName: sanitizedFileName,
      expiresAt: Date.now() + (expiresIn * 1000) + UPLOAD_METADATA_TTL
    });

    // Generate presigned URL
    const uploadUrl = await s3.getPresignedUploadUrl(objectKey, expiresIn, mimeType);

    const responseBody = {
      status: 'success' as const,
      uploadUrl,
      objectKey,
      expiresIn,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/presign/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'PRESIGN_ERROR',
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/presign/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
};

/**
 * Handle content ingestion
 */
export const handleIngestRequest: MessageHandler = async (
  data,
  req,
  reply,
  deps
) => {
  const { senderDid, body } = data;
  const { engine, s3, didcommManager, uploadMetadata } = deps;

  try {
    // Validate message schema
    const messageData = IngestRequestMessageSchema.parse({
      type: 'https://openverifiable.org/ingest/1.0/request',
      id: `msg-${Date.now()}`,
      body,
    });

    let fileStream: Readable;
    let fileSize: number;
    let mimeType: string;

    // Handle either objectKey (S3) or file (base64 legacy)
    if (messageData.body.objectKey) {
      // New flow: file uploaded to S3 via presigned URL
      const objectKey = messageData.body.objectKey;
      
      // Retrieve stored metadata
      const metadata = uploadMetadata.get(objectKey);
      if (!metadata) {
        throw new Error('Upload metadata not found. Upload may have expired or objectKey is invalid.');
      }
      
      // Clean up metadata after retrieval
      uploadMetadata.delete(objectKey);
      
      // Fetch file from S3
      const fileData = await s3.get(objectKey);
      mimeType = metadata.mimeType;
      
      // Convert to Readable stream if needed
      if (fileData instanceof Readable) {
        fileStream = fileData;
        fileSize = 0; // Size unknown for streams
      } else {
        const buffer = fileData as Buffer;
        fileStream = Readable.from([buffer]);
        fileSize = buffer.length;
      }
    } else if (messageData.body.file) {
      // Legacy flow: base64 encoded file data
      const fileBuffer = Buffer.from(messageData.body.file, 'base64');
      fileStream = Readable.from([fileBuffer]);
      fileSize = messageData.body.size;
      mimeType = messageData.body.mimeType;
    } else {
      throw new Error('Either file (base64) or objectKey (S3) must be provided');
    }

    // Process through engine
    const result = await engine.ingest(
      fileStream,
      messageData.body.entityId,
      mimeType,
      fileSize
    );

    // Verify C2PA hash match if provided
    if (messageData.body.clientC2paHash) {
      const serverC2paHash = result.record.c2paSummary?.hash;
      if (serverC2paHash && messageData.body.clientC2paHash !== serverC2paHash) {
        req.log.warn({
          clientHash: messageData.body.clientC2paHash,
          serverHash: serverC2paHash
        }, 'C2PA hash mismatch detected');
      }
    }

    // Pack response as DIDComm message
    const responseBody = {
      status: 'success' as const,
      hash: result.record.assetHash,
      flags: result.flags,
      trustPoints: result.trustPoints,
      vc: result.signedVc,
      anonCredsOffer: result.anonCredsOffer,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/ingest/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'INGESTION_ERROR',
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/ingest/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
};

/**
 * Handle content verification
 */
export const handleVerifyRequest: MessageHandler = async (
  data,
  req,
  reply,
  deps
) => {
  const { senderDid, body } = data;
  const { engine, s3, didcommManager, uploadMetadata, db } = deps;

  // Import tenant context
  const { tenantContext } = await import('../middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  try {
    // Validate message schema
    const messageData = VerifyRequestMessageSchema.parse({
      type: 'https://openverifiable.org/verify/1.0/request',
      id: `msg-${Date.now()}`,
      body,
    });

    let hash: string;
    let existingRecord = null;
    let analysisResult = null;

    // Handle file upload case (via S3 objectKey)
    if (messageData.body.objectKey) {
      const objectKey = messageData.body.objectKey;
      
      // Retrieve stored metadata for this upload
      const metadata = uploadMetadata.get(objectKey);
      if (!metadata) {
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: 'Upload metadata not found. Upload may have expired or objectKey is invalid.',
        };
        const packedResponse = await packDIDCommResponse(
          responseBody,
          'https://openverifiable.org/verify/1.0/response',
          senderDid,
          didcommManager
        );
        reply.code(404);
        reply.header('content-type', 'application/didcomm-encrypted+json');
        return { message: packedResponse };
      }

      const mimeType = metadata.mimeType;
      
      // Validate MIME type
      const mimeValidation = validateMimeType(mimeType);
      if (!mimeValidation.valid && mimeValidation.error) {
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: mimeValidation.error.message,
        };
        const packedResponse = await packDIDCommResponse(
          responseBody,
          'https://openverifiable.org/verify/1.0/response',
          senderDid,
          didcommManager
        );
        reply.code(mimeValidation.error.statusCode as 415);
        reply.header('content-type', 'application/didcomm-encrypted+json');
        return { message: packedResponse };
      }

      // Fetch file from S3
      const fileData = await s3.get(objectKey);
      
      // Convert to buffer for hash calculation
      let fileBuffer: Buffer;
      let fileSize: number;
      
      if (fileData instanceof Readable) {
        // Stream to buffer
        const chunks: Buffer[] = [];
        for await (const chunk of fileData) {
          chunks.push(chunk);
        }
        fileBuffer = Buffer.concat(chunks);
        fileSize = fileBuffer.length;
      } else {
        fileBuffer = fileData as Buffer;
        fileSize = fileBuffer.length;
      }

      // Calculate hash from file
      hash = createHash('sha256').update(fileBuffer).digest('hex');
      
      // Check if record exists
      existingRecord = await engine.verify(hash);
      
      if (!existingRecord) {
        // Record doesn't exist - analyze the file without storing
        const fileStream = Readable.from([fileBuffer]);
        analysisResult = await engine.analyze(fileStream, mimeType, fileSize);
      }
      
      // Clean up metadata after processing
      uploadMetadata.delete(objectKey);
    } else if (messageData.body.hash) {
      // Hash-only lookup
      hash = messageData.body.hash;
      existingRecord = await engine.verify(hash);
    } else {
      throw new Error('Either hash or objectKey must be provided');
    }

    // Build response
    let responseBody: any;

    if (existingRecord) {
      // Return existing record data
      responseBody = {
        found: true,
        analyzed: false,
        assetHash: existingRecord.assetHash,
        record: {
          assetHash: existingRecord.assetHash,
          entityId: existingRecord.entityId,
          pouVcId: existingRecord.pouVcId,
          c2paPresent: !!existingRecord.c2paSummary?.hasManifest,
          c2paSummary: existingRecord.c2paSummary,
          metadata: {
            mimeType: existingRecord.metadata?.mimeType,
            size: existingRecord.metadata?.size,
            width: existingRecord.metadata?.width,
            height: existingRecord.metadata?.height,
            format: existingRecord.metadata?.format,
          },
          flags: existingRecord.metadata?.publicFlags || [],
          encrypted: !!existingRecord.encryptedData,
        },
      };
    } else if (analysisResult) {
      // Return analysis results (file was analyzed, not previously stored)
      responseBody = {
        found: false,
        analyzed: true,
        assetHash: analysisResult.assetHash,
        c2paPresent: analysisResult.c2paInfo.hasManifest || false,
        c2paSummary: analysisResult.c2paInfo,
        metadata: analysisResult.metadata,
        flags: analysisResult.flags,
        trustPoints: analysisResult.trustPoints,
        formatSupport: analysisResult.c2paInfo.formatSupport,
      };
    } else {
      // Hash lookup returned nothing
      responseBody = {
        found: false,
        analyzed: false,
        assetHash: hash,
        error: 'Record not found',
      };
    }

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/verify/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    req.log.error({ err: error }, 'DIDComm verify error');
    
    const responseBody = {
      found: false,
      analyzed: false,
      assetHash: '',
      error: errorMessage,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/verify/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
};

/**
 * Handle content listing
 */
export const handleContentListRequest: MessageHandler = async (
  data,
  req,
  reply,
  deps
) => {
  const { senderDid, body } = data;
  const { indexService, didcommManager, db } = deps;

  // Import tenant context
  const { tenantContext } = await import('../middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  try {
    // Validate message schema
    const messageData = ContentListRequestMessageSchema.parse({
      type: 'https://openverifiable.org/content/1.0/list-request',
      id: `msg-${Date.now()}`,
      body,
    });

    const { limit = 50, offset = 0 } = messageData.body;

    // Use senderDid as entityId (they ARE the same in DIDComm)
    const entityId = senderDid;

    // Query content registrations
    const registrations = await indexService.queryContentRegistrations(
      { entity_id: entityId },
      limit,
      offset
    );

    // Format response
    const items = registrations.map((reg: any) => ({
      contentHash: reg.content_hash,
      contentHashMnemonic: reg.content_hash_mnemonic || undefined,
      registeredAt: reg.registered_at.toISOString(),
      storageUri: reg.storage_uri,
      c2paPresent: !!reg.dlr_id,
      mimeType: undefined,
      dlrId: reg.dlr_id || undefined
    }));

    const responseBody = {
      status: 'success' as const,
      items,
      total: registrations.length,
      limit,
      offset,
    };

    req.log.info(`📦 [ContentList] Packing response for ${senderDid.substring(0, 30)}...`);
    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/content/1.0/list-response',
      senderDid,
      didcommManager
    );

    if (!packedResponse || typeof packedResponse !== 'string') {
      req.log.error(`❌ [ContentList] packDIDCommResponse returned invalid result:`, typeof packedResponse);
      throw new Error(`packDIDCommResponse returned ${typeof packedResponse} instead of string`);
    }

    req.log.info(`✅ [ContentList] Response packed successfully (length: ${packedResponse.length})`);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    req.log.error({ err: error }, '❌ [ContentList] Error handling content list request');
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'CONTENT_LIST_ERROR',
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    };

    try {
      const packedResponse = await packDIDCommResponse(
        responseBody,
        'https://openverifiable.org/content/1.0/list-response',
        senderDid,
        didcommManager
      );

      if (!packedResponse || typeof packedResponse !== 'string') {
        req.log.error(`❌ [ContentList] Error response packing returned invalid result`);
        // Fall back to plain JSON error response
        reply.code(500);
        reply.header('content-type', 'application/json');
        return { 
          error: errorMessage,
          code: 'CONTENT_LIST_ERROR',
          didcommPackingFailed: true
        };
      }

      reply.code(500);
      reply.header('content-type', 'application/didcomm-encrypted+json');
      return { message: packedResponse };
    } catch (packError: unknown) {
      const packErrorMessage = packError instanceof Error ? packError.message : String(packError);
      req.log.error({ err: packError }, '❌ [ContentList] Failed to pack error response');
      // Fall back to plain JSON error response when DIDComm packing fails
      reply.code(500);
      reply.header('content-type', 'application/json');
      return { 
        error: errorMessage,
        code: 'CONTENT_LIST_ERROR',
        didcommPackingError: packErrorMessage
      };
    }
  }
};

