import { IStorageProvider } from '../interfaces.js';
import { Readable } from 'stream';
import { CreateBucketCommand, HeadBucketCommand, S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand, PutBucketCorsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * S3Adapter - S3-compatible storage adapter
 * 
 * This adapter provides S3-compatible storage using AWS SDK v3.
 * Compatible with AWS S3, MinIO, Garage, and other S3-compatible services.
 */

/**
 * Configuration for S3 storage adapter
 */
export interface S3StorageConfig {
  /** S3 endpoint URL (e.g., 'http://localhost:3900' for Garage) */
  endpoint: string;
  /** AWS region (e.g., 'us-east-1') */
  region: string;
  /** Access key ID */
  accessKeyId: string;
  /** Secret access key */
  secretAccessKey: string;
  /** S3 bucket name */
  bucket: string;
  /** Optional: Force path-style addressing (required for MinIO/Garage) */
  forcePathStyle?: boolean;
  /** Optional: Connection timeout in milliseconds */
  connectionTimeout?: number;
  /** Optional: Request timeout in milliseconds */
  requestTimeout?: number;
}

export class S3Adapter implements IStorageProvider {
  private s3Client: S3Client;
  private s3ClientForPresigning: S3Client;  // Separate client for presigned URLs
  private bucket: string;
  private publicEndpoint?: string;  // Optional public endpoint for presigned URLs

  constructor(config: S3StorageConfig & { publicEndpoint?: string }) {
    this.bucket = config.bucket;
    this.publicEndpoint = config.publicEndpoint;
    
    // Store config for error messages
    (this as Record<string, unknown> & { __config?: S3StorageConfig }).__config = config;
    
    // Debug: Log the credentials being used (first 10 chars only for security)
    console.log(`🔑 S3Adapter initialized with:`);
    console.log(`   Internal Endpoint: ${config.endpoint}`);
    if (config.publicEndpoint) {
      console.log(`   Public Endpoint: ${config.publicEndpoint} (for presigned URLs)`);
    }
    console.log(`   Access Key: ${config.accessKeyId?.substring(0, 10)}...`);
    console.log(`   Region: ${config.region}`);
    console.log(`   Bucket: ${config.bucket}`);
    
    // Client for management ops (uses internal endpoint - localhost)
    this.s3Client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      },
      forcePathStyle: config.forcePathStyle ?? true,
      // Disable automatic checksum calculation - Garage validates them strictly
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
    
    // Client for presigned URLs (uses public endpoint - ngrok if available)
    this.s3ClientForPresigning = new S3Client({
      endpoint: config.publicEndpoint || config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      },
      forcePathStyle: config.forcePathStyle ?? true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
  }

  /**
   * Initialize S3 resources (ensure bucket exists)
   */
  async init(): Promise<void> {
    try {
      await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      // Bucket exists, configure CORS if not already configured
      console.log(`✓ S3 bucket '${this.bucket}' exists`);
      try {
        await this.configureBucketCors();
        console.log(`✓ CORS configured for bucket '${this.bucket}'`);
      } catch (corsError: unknown) {
        // CORS configuration failure is not critical - log warning but continue
        console.warn(`⚠️  Could not configure CORS for bucket '${this.bucket}':`, corsError);
        const corsMessage = corsError instanceof Error ? corsError.message : (corsError as { message?: string })?.message;
        const corsName = corsError instanceof Error ? corsError.name : (corsError as { name?: string })?.name;
        console.warn(`   Error details: ${corsMessage || corsName || 'Unknown error'}`);
      }
      return;
    } catch (error: unknown) {
      console.log(`⚠️  HeadBucket failed for '${this.bucket}':`, error);
      const errorObj = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
      console.log(`   Error name: ${errorObj.name}, code: ${errorObj.Code}, status: ${errorObj.$metadata?.httpStatusCode}`);
      // Check if bucket doesn't exist (404) or if it's a different error
      const isNotFound = errorObj.name === 'NotFound' || 
                        errorObj.$metadata?.httpStatusCode === 404 ||
                        errorObj.Code === 'NoSuchBucket';
      
      if (isNotFound) {
        // Bucket doesn't exist, create it
        console.log(`🪣 Creating S3 bucket: ${this.bucket}`);
        try {
          await this.s3Client.send(new CreateBucketCommand({ Bucket: this.bucket }));
          console.log(`✓ S3 bucket '${this.bucket}' created successfully`);
          
          // Configure CORS for the newly created bucket
          try {
            await this.configureBucketCors();
            console.log(`✓ CORS configured for bucket '${this.bucket}'`);
          } catch (corsError: unknown) {
            // CORS configuration failure is not critical - log warning but continue
            const corsMsg = corsError instanceof Error ? corsError.message : (corsError as { message?: string })?.message;
            const corsNm = corsError instanceof Error ? corsError.name : (corsError as { name?: string })?.name;
            console.warn(`⚠️  Could not configure CORS for bucket '${this.bucket}': ${corsMsg || corsNm || 'Unknown error'}`);
            console.warn(`   CORS can be configured manually via S3 API or using -allowedOrigins flag`);
          }
        } catch (createError: unknown) {
          // Handle various bucket creation errors gracefully
          // Bucket might already exist (race condition) or we might not have permissions
          const createErr = createError as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number }; message?: string };
          const isAlreadyExists = 
            createErr.name === 'BucketAlreadyOwnedByYou' ||
            createErr.Code === 'BucketAlreadyOwnedByYou' ||
            createErr.$metadata?.httpStatusCode === 409 || // Conflict
            createErr.message?.toLowerCase().includes('already exists') ||
            createErr.message?.toLowerCase().includes('already owned');
          
          if (isAlreadyExists) {
            // Bucket already exists, that's fine - verify it's accessible
            console.log(`✓ S3 bucket '${this.bucket}' already exists`);
            try {
              await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
              return;
            } catch (verifyError: unknown) {
              // If we can't verify, log warning but continue
              const verifyMsg = verifyError instanceof Error ? verifyError.message : (verifyError as { message?: string })?.message;
              console.warn(`⚠️  Could not verify bucket '${this.bucket}': ${verifyMsg || 'Unknown error'}`);
              return;
            }
          }
          
          // If it's an XML parsing error, S3-compatible storage might be returning a non-XML response
          // This often happens when the bucket already exists or there's a configuration issue
          // Common with ngrok proxies or when S3 services return HTML/text error pages
          const createErrMsg = createErr.message;
          if (createErrMsg?.includes('char') && createErrMsg?.includes('is not expected')) {
            // Try to get the actual endpoint for better error message
            let endpointStr = 'S3 endpoint';
            try {
              // Get endpoint from the config passed to constructor
              const config = (this as Record<string, unknown> & { __config?: S3StorageConfig }).__config || {};
              const configTyped = config as { endpoint?: string };
              if (configTyped.endpoint) {
                endpointStr = configTyped.endpoint;
              } else {
                // Fallback: try to get from client config
                const endpoint = (this.s3Client.config as unknown as Record<string, unknown>).endpoint;
                if (typeof endpoint === 'string') {
                  endpointStr = endpoint;
                } else if (endpoint && typeof endpoint === 'function') {
                  // Endpoint might be a provider function, try to resolve it
                  const resolved = await endpoint();
                  if (resolved && typeof resolved === 'object') {
                    endpointStr = resolved.url || resolved.hostname || String(resolved);
                  } else if (resolved) {
                    endpointStr = String(resolved);
                  }
                }
              }
            } catch {
              // Ignore endpoint resolution errors
            }
            
            // Try to inspect the raw response if available
            let rawResponseHint = '';
            try {
              const response = (createError as Record<string, unknown> & { $response?: { body?: string | { text?: () => Promise<string> } } }).$response;
              if (response?.body) {
                const bodyText = typeof response.body === 'string' 
                  ? response.body 
                  : await response.body.text?.() || 'Unable to read response body';
                // Show first 100 chars to help debug
                rawResponseHint = ` Response preview: ${bodyText.substring(0, 100)}...`;
              }
            } catch {
              // Ignore response inspection errors
            }
            
            // Log warning but don't crash - the bucket might already exist
            // This is common with ngrok proxies or when using S3-compatible storage through a reverse proxy
            console.warn(
              `⚠️  Could not create S3 bucket '${this.bucket}'. ` +
              `The S3 service at ${endpointStr} returned an unexpected response format. ` +
              `This may indicate the bucket already exists, or S3-compatible storage is behind a proxy (ngrok) that's modifying responses. ` +
              `The server will continue, but S3 operations may fail.${rawResponseHint}`
            );
            
            // Try to verify the bucket exists anyway (this might work even if creation failed)
            try {
              await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
              console.log(`✓ S3 bucket '${this.bucket}' is accessible (bucket exists)`);
              return;
            } catch (verifyError: unknown) {
              // If verification also fails, it might be a different issue
              // Check if it's also an XML parsing error (proxy issue) or a real 404
              const verifyErr = verifyError as { message?: string; name?: string; $metadata?: { httpStatusCode?: number } };
              const isXmlError = verifyErr.message?.includes('char') && verifyErr.message?.includes('is not expected');
              const isNotFound = verifyErr.name === 'NotFound' || verifyErr.$metadata?.httpStatusCode === 404;
              
              if (isXmlError) {
                console.warn(
                  `⚠️  Could not verify bucket '${this.bucket}': XML parsing error. ` +
                  `This suggests the S3 service at ${endpointStr} is not returning proper S3 responses. ` +
                  `Check if S3-compatible storage is properly configured behind the ngrok proxy.`
                );
              } else if (isNotFound) {
                console.warn(
                  `⚠️  Bucket '${this.bucket}' does not exist and could not be created. ` +
                  `S3 operations will fail. Please create the bucket manually or check S3-compatible storage configuration.`
                );
              } else {
                const verifyMsg = verifyErr.message || verifyErr.name || 'Unknown error';
                console.warn(`⚠️  Could not verify bucket '${this.bucket}': ${verifyMsg}`);
              }
              return; // Continue anyway - let actual operations fail later if needed
            }
          }
          
          // For other errors, log and continue (don't crash the server)
          console.warn(`⚠️  Failed to create S3 bucket '${this.bucket}': ${createErr.message || createErr.name || 'Unknown error'}`);
          // Try to verify bucket exists anyway
          try {
            await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
            console.log(`✓ S3 bucket '${this.bucket}' is accessible`);
          } catch {
            // Ignore verification errors
          }
          return; // Don't throw - allow server to start
        }
      } else {
        // Other errors (permissions, network, etc.) - might be temporary, log and continue
        const errMsg = error instanceof Error ? error.message : (error as { message?: string })?.message;
        const errName = error instanceof Error ? error.name : (error as { name?: string })?.name;
        console.warn(`⚠️  Could not check S3 bucket '${this.bucket}': ${errMsg || errName || 'Unknown error'}`);
        // Don't throw - allow the service to start even if bucket check fails
        // The actual operations will fail later if there's a real problem
      }
    }
  }

  /**
   * Configure CORS for the S3 bucket to allow cross-origin uploads
   * This is essential for browser-based direct uploads to presigned URLs
   */
  private async configureBucketCors(): Promise<void> {
    const corsConfig = {
      Bucket: this.bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: ['*'],
            AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD', 'OPTIONS'],
            AllowedHeaders: ['*'],
            ExposeHeaders: ['ETag', 'x-amz-server-side-encryption', 'x-amz-request-id', 'x-amz-id-2'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    };

    await this.s3Client.send(new PutBucketCorsCommand(corsConfig));
  }

  async put(key: string, data: Buffer | Readable): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: data,
    });
    await this.s3Client.send(command);
  }

  async get(key: string): Promise<Buffer | Readable> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    const response = await this.s3Client.send(command);
    // Return as Readable stream for compatibility
    return response.Body as Buffer | Readable;
  }

  /**
   * Delete an object from S3
   */
  async delete(key: string): Promise<void> {
    await this.s3Client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    }));
  }

  /**
   * Check if an object exists in S3
   */
  async exists(key: string): Promise<boolean> {
    try {
      await this.s3Client.send(new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }));
      return true;
    } catch (error: unknown) {
      const err = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Generate a presigned URL for uploading a file
   * @param key S3 object key
   * @param expiresIn Expiration time in seconds (default: 3600 = 1 hour)
   * @param contentType Optional content type for the upload
   * @returns Presigned URL string
   */
  async getPresignedUploadUrl(key: string, expiresIn: number = 3600, contentType?: string): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(contentType && { ContentType: contentType }),
      // Note: Do NOT include ChecksumAlgorithm here - it causes Garage to validate
      // the checksum strictly, and the SDK sends placeholder values that fail
    });
    // Use the client configured for public endpoint (ngrok) for presigned URLs
    return await getSignedUrl(this.s3ClientForPresigning, command, { 
      expiresIn,
      // Only sign essential headers to avoid checksum validation issues
      signableHeaders: new Set(['host']),
    });
  }

  /**
   * Generate a presigned URL for downloading a file
   * @param key S3 object key
   * @param expiresIn Expiration time in seconds (default: 3600 = 1 hour)
   * @returns Presigned URL string
   */
  async getPresignedDownloadUrl(key: string, expiresIn: number = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return await getSignedUrl(this.s3Client, command, { expiresIn });
  }
}

