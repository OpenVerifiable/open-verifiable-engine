// @ts-nocheck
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
import { getConfig, isVaultAvailable } from '../config.js';
import { existsSync, readFileSync } from 'fs';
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
 * Normalize Logto endpoint URL for local vs Docker environments
 * If running locally (not in Docker), replace 'logto:' with 'localhost:'
 */
function normalizeLogtoEndpoint(endpoint: string): string {
  if (!endpoint) return endpoint;
  
  // Check if we're running in Docker by checking for /.dockerenv or /proc/self/cgroup
  const isInDocker = existsSync('/.dockerenv') || 
                    (existsSync('/proc/self/cgroup') && 
                     readFileSync('/proc/self/cgroup', 'utf-8').includes('docker'));
  
  // If not in Docker and endpoint contains 'logto:' (Docker service name), replace with 'localhost:'
  if (!isInDocker && endpoint.includes('logto:')) {
    const normalized = endpoint.replace(/logto:/g, 'localhost:');
    console.log(`[IngestHandler] Normalized Logto endpoint from ${endpoint} to ${normalized} (running locally)`);
    return normalized;
  }
  
  return endpoint;
}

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

  // Fetch customer ID from Logto using user ID from JWT
  let customerId: string | undefined = undefined;
  let customerName: string | undefined = undefined;
  let customerEmail: string | undefined = undefined;
  
  const userId = (req as FastifyRequest & { userId?: string }).userId;
  req.log.info(`[IngestHandler] Checking for user ID: ${userId || 'NOT FOUND'}`);
  
  if (userId) {
    try {
      // Fetch user data from Logto Management API to get customer ID
      // Read from Vault (with fallback to env for backward compatibility)
      let logtoEndpoint = await getConfig('LOGTO_ENDPOINT', undefined, true) || (await getConfig('LOGTO_ISSUER'))?.replace('/oidc', '') || ''; // secret=true
      // Normalize endpoint for local vs Docker environments
      logtoEndpoint = normalizeLogtoEndpoint(logtoEndpoint);
      const logtoM2MToken = await getConfig('LOGTO_M2M_TOKEN', undefined, true); // secret=true
      
      req.log.info(`[IngestHandler] Logto config: endpoint=${logtoEndpoint ? 'SET' : 'NOT SET'}, m2mToken=${logtoM2MToken ? 'SET' : 'NOT SET'}`);
      
      if (logtoEndpoint && logtoM2MToken) {
        req.log.info(`[IngestHandler] Fetching user from Logto: ${logtoEndpoint}/api/users/${userId}`);
        const userResponse = await fetch(`${logtoEndpoint}/api/users/${userId}`, {
          headers: {
            'Authorization': `Bearer ${logtoM2MToken}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (userResponse.ok) {
          const user = await userResponse.json() as Record<string, unknown>;
          // Customer ID is typically stored in customData.customer.id
          customerId = user.customData?.customer?.id;
          customerName = user.name || user.username || '';
          customerEmail = user.primaryEmail || user.email || '';
          
          req.log.info({
            userId,
            customerId: customerId || 'NOT FOUND',
            customerName: customerName || 'NOT FOUND',
            customerEmail: customerEmail || 'NOT FOUND',
            customDataKeys: user.customData ? Object.keys(user.customData) : [],
            customDataCustomer: user.customData?.customer ? Object.keys(user.customData.customer) : []
          }, `[IngestHandler] Logto user data:`);
          
          if (customerId) {
            req.log.info(`✅ Fetched customer ID ${customerId} for user ${userId}`);
          } else {
            req.log.warn(`⚠️ No customer ID found in Logto user data for user ${userId}`);
            req.log.warn(`⚠️ User customData: ${JSON.stringify(user.customData, null, 2)}`);
          }
        } else {
          req.log.warn(`⚠️ Failed to fetch user from Logto: ${userResponse.status} ${userResponse.statusText}`);
        }
      } else {
        req.log.warn('⚠️ LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured, cannot fetch customer ID');
      }
    } catch (error) {
      req.log.error({ err: error }, '❌ Error fetching customer ID from Logto');
      // Continue without customer ID - operation may still work
    }
  } else {
    req.log.warn(`[IngestHandler] ⚠️ No user ID found in request - using system admin account`);
    
    // Use system admin customer ID for unauthenticated requests
    // Try multiple methods: Vault config, then fetch from Logto
    try {
      // First, try to get from Vault config (secret=true to read from base path, not public)
      req.log.info(`[IngestHandler] Attempting to retrieve SYSTEM_ADMIN_CUSTOMER_ID from Vault...`);
      customerId = await getConfig('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true);
      
      if (customerId) {
        req.log.info(`[IngestHandler] ✅ Found SYSTEM_ADMIN_CUSTOMER_ID in Vault: ${customerId.substring(0, 8)}...`);
      } else {
        req.log.info(`[IngestHandler] SYSTEM_ADMIN_CUSTOMER_ID not in Vault, fetching from Logto...`);
      }
      
      // If not in Vault, try to fetch from Logto system admin user's customData
      if (!customerId) {
        
        // Get system admin user ID from config or search by username
        const systemAdminUserId = await getConfig('SYSTEM_ADMIN_USER_ID', undefined, true);
        const systemAdminUsername = await getConfig('LOGTO_ADMIN_USERNAME') || 'admin';
        
        req.log.info({
          systemAdminUserId: systemAdminUserId ? 'SET' : 'NOT SET',
          systemAdminUsername: systemAdminUsername || 'NOT SET',
        }, `[IngestHandler] System admin lookup config:`);
        
        let logtoEndpoint = await getConfig('LOGTO_ENDPOINT', undefined, true) || (await getConfig('LOGTO_ISSUER'))?.replace('/oidc', '') || ''; // secret=true
        logtoEndpoint = normalizeLogtoEndpoint(logtoEndpoint);
        const logtoM2MToken = await getConfig('LOGTO_M2M_TOKEN', undefined, true); // secret=true
        
        req.log.info({
          logtoEndpoint: logtoEndpoint ? `${logtoEndpoint.substring(0, 30)}...` : 'NOT SET',
          logtoM2MToken: logtoM2MToken ? 'SET' : 'NOT SET',
          vaultAvailable: isVaultAvailable(),
        }, `[IngestHandler] Logto config for system admin lookup:`);
        
        if (logtoEndpoint && logtoM2MToken) {
          let adminUserId = systemAdminUserId;
          
          // If we don't have the user ID, search by username
          if (!adminUserId) {
            req.log.info(`[IngestHandler] Searching for system admin user by username: ${systemAdminUsername}`);
            const searchResponse = await fetch(`${logtoEndpoint}/api/users?search=${encodeURIComponent(systemAdminUsername)}`, {
              headers: {
                'Authorization': `Bearer ${logtoM2MToken}`,
                'Content-Type': 'application/json'
              }
            });
            
            if (searchResponse.ok) {
              const users = await searchResponse.json();
              const adminUser = Array.isArray(users) 
                ? users.find((u: Record<string, unknown>) => u.username === systemAdminUsername || u.primaryEmail === 'admin@originvault.io')
                : null;
              
              if (adminUser) {
                adminUserId = adminUser.id;
                req.log.info(`[IngestHandler] Found system admin user ID: ${adminUserId}`);
              }
            }
          }
          
          // Fetch system admin user data to get customer ID from customData
          if (adminUserId) {
            req.log.info(`[IngestHandler] Fetching system admin user from Logto: ${logtoEndpoint}/api/users/${adminUserId}`);
            const userResponse = await fetch(`${logtoEndpoint}/api/users/${adminUserId}`, {
              headers: {
                'Authorization': `Bearer ${logtoM2MToken}`,
                'Content-Type': 'application/json'
              }
            });
            
            if (userResponse.ok) {
              const user = await userResponse.json() as Record<string, unknown>;
              customerId = user.customData?.customer?.id;
              customerName = user.name || 'System Admin';
              customerEmail = user.primaryEmail || 'admin@originvault.io';
              
              req.log.info({
                userId: adminUserId,
                customerId: customerId || 'NOT FOUND',
                customerName: customerName || 'NOT FOUND',
                customerEmail: customerEmail || 'NOT FOUND',
                customDataKeys: user.customData ? Object.keys(user.customData) : [],
                customDataCustomer: user.customData?.customer ? Object.keys(user.customData.customer) : []
              }, `[IngestHandler] Logto system admin user data:`);
              
              if (customerId) {
                req.log.info(`✅ Fetched system admin customer ID ${customerId} from Logto`);
              } else {
                req.log.warn(`⚠️ No customer ID found in system admin user customData`);
              }
            } else {
              req.log.warn(`⚠️ Failed to fetch system admin user from Logto: ${userResponse.status} ${userResponse.statusText}`);
            }
          } else {
            req.log.warn(`⚠️ Could not determine system admin user ID`);
          }
        } else {
          req.log.warn('⚠️ LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured, cannot fetch system admin customer ID from Logto');
        }
      }
      
      // Set defaults if we still don't have customer info
      if (!customerName) {
        customerName = 'System Admin';
      }
      if (!customerEmail) {
        customerEmail = 'admin@originvault.io';
      }
      
      if (!customerId) {
        req.log.error(`[IngestHandler] ⚠️ SYSTEM_ADMIN_CUSTOMER_ID not found in Vault or Logto - operations may fail`);
        req.log.error(`[IngestHandler] ⚠️ This will cause Studio API authentication to fail`);
        req.log.error(`[IngestHandler] ⚠️ Please ensure SYSTEM_ADMIN_CUSTOMER_ID is set in Vault or system admin user has customer ID in Logto customData`);
      } else {
        req.log.info(`[IngestHandler] ✅ Using system admin customer ID: ${customerId}`);
        req.log.info(`[IngestHandler] ✅ System admin customer name: ${customerName}`);
        req.log.info(`[IngestHandler] ✅ System admin customer email: ${customerEmail}`);
      }
    } catch (error) {
      req.log.error({ err: error }, '❌ Error fetching system admin customer ID');
      // Continue without customer ID - operation may still work
    }
  }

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
      let fileData: Buffer | Readable;
      try {
        fileData = await s3.get(objectKey);
      } catch (error: unknown) {
        const isNotFound = error.name === 'NotFound' || 
                          error.name === 'NoSuchKey' || 
                          error.$metadata?.httpStatusCode === 404;
        if (isNotFound) {
          req.log.error(`[IngestHandler] File not found in S3 for objectKey: ${objectKey}`);
          throw new Error(`File not found in S3 storage. The file may not have been uploaded successfully, or the objectKey is invalid: ${objectKey}`);
        }
        // Re-throw other errors
        req.log.error(`[IngestHandler] Error fetching file from S3 for objectKey: ${objectKey}`, error);
        throw error;
      }
      
      if (!fileData) {
        req.log.error(`[IngestHandler] File data is null/undefined for objectKey: ${objectKey}`);
        throw new Error(`File data is null or undefined from S3 storage. The file may not have been uploaded successfully, or the objectKey is invalid: ${objectKey}`);
      }
      
      mimeType = metadata.mimeType;
      
      // Convert to Readable stream if needed
      if (fileData instanceof Readable) {
        fileStream = fileData;
        fileSize = 0; // Size unknown for streams
      } else if (Buffer.isBuffer(fileData)) {
        const buffer = fileData;
        fileStream = Readable.from([buffer]);
        fileSize = buffer.length;
      } else {
        req.log.error(`[IngestHandler] Unexpected fileData type: ${typeof fileData}, objectKey: ${objectKey}`);
        throw new Error(`Unexpected file data type from S3 storage. Expected Readable stream or Buffer, got: ${typeof fileData}`);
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
    req.log.info({
      customerId: customerId || 'NOT PROVIDED',
      customerName: customerName || 'NOT PROVIDED',
      customerEmail: customerEmail || 'NOT PROVIDED'
    }, `[IngestHandler] Calling engine.ingest with:`);
    
    req.log.info({
      isReadable: fileStream instanceof Readable,
      mimeType,
      fileSize,
      entityId: messageData.body.entityId
    }, `[IngestHandler] File stream details:`);
    
    let result;
    try {
      result = await engine.ingest(
        fileStream,
        messageData.body.entityId,
        mimeType,
        fileSize,
        undefined, // tenantId
        undefined, // controllerUserId
        customerId, // Pass customer ID for Studio API authentication
        customerName, // Pass customer name for token top-up if needed
        customerEmail // Pass customer email for token top-up if needed
      );
      req.log.info(`[IngestHandler] Engine.ingest completed successfully`);
    } catch (ingestError: unknown) {
      const ingestErrorMessage = ingestError instanceof Error ? ingestError.message : String(ingestError);
      req.log.error({ err: ingestError }, `[IngestHandler] Engine.ingest failed: ${ingestErrorMessage}`);
      throw ingestError; // Re-throw to be caught by outer catch block
    }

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
    req.log.error({ err: error }, '❌ [IngestHandler] Error handling ingest request');
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'INGESTION_ERROR',
    };

    try {
      const packedResponse = await packDIDCommResponse(
        responseBody,
        'https://openverifiable.org/ingest/1.0/response',
        senderDid,
        didcommManager
      );

      if (!packedResponse || typeof packedResponse !== 'string') {
        req.log.error(`❌ [IngestHandler] Error response packing returned invalid result`);
        // Fall back to plain JSON error response
        reply.code(500);
        reply.header('content-type', 'application/json');
        return { 
          error: errorMessage,
          code: 'INGESTION_ERROR',
          didcommPackingFailed: true
        };
      }

      reply.code(500);
      reply.header('content-type', 'application/didcomm-encrypted+json');
      return { message: packedResponse };
    } catch (packError: unknown) {
      const packErrorMessage = packError instanceof Error ? packError.message : String(packError);
      req.log.error({ err: packError }, '❌ [IngestHandler] Failed to pack error response');
      // Fall back to plain JSON error response when DIDComm packing fails
      reply.code(500);
      reply.header('content-type', 'application/json');
      return { 
        error: errorMessage,
        code: 'INGESTION_ERROR',
        didcommPackingError: packErrorMessage
      };
    }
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
      let fileData: Buffer | Readable;
      try {
        fileData = await s3.get(objectKey);
      } catch (error: unknown) {
        const isNotFound = error.name === 'NotFound' || 
                          error.name === 'NoSuchKey' || 
                          error.$metadata?.httpStatusCode === 404;
        if (isNotFound) {
          req.log.error(`[VerifyHandler] File not found in S3 for objectKey: ${objectKey}`);
          const responseBody = {
            found: false,
            analyzed: false,
            assetHash: '',
            error: `File not found in S3 storage. The file may not have been uploaded successfully, or the objectKey is invalid: ${objectKey}`,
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
        // Re-throw other errors
        req.log.error(`[VerifyHandler] Error fetching file from S3 for objectKey: ${objectKey}`, error);
        throw error;
      }
      
      if (!fileData) {
        req.log.error(`[VerifyHandler] File data is null/undefined for objectKey: ${objectKey}`);
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: `File data is null or undefined from S3 storage. The file may not have been uploaded successfully, or the objectKey is invalid: ${objectKey}`,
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
      
      // Convert to buffer for hash calculation
      let fileBuffer: Buffer;
      let fileSize: number;
      
      if (fileData instanceof Readable) {
        // Stream to buffer
        const chunks: Buffer[] = [];
        for await (const chunk of fileData) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        fileBuffer = Buffer.concat(chunks);
        fileSize = fileBuffer.length;
      } else if (Buffer.isBuffer(fileData)) {
        fileBuffer = fileData;
        fileSize = fileBuffer.length;
      } else {
        req.log.error(`[VerifyHandler] Unexpected fileData type: ${typeof fileData}, objectKey: ${objectKey}`);
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: `Unexpected file data type from S3 storage. Expected Readable stream or Buffer, got: ${typeof fileData}`,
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
    let responseBody: Record<string, unknown>;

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
    const items = registrations.map((reg: Record<string, unknown>) => ({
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
      req.log.error({ resultType: typeof packedResponse }, `❌ [ContentList] packDIDCommResponse returned invalid result:`);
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

