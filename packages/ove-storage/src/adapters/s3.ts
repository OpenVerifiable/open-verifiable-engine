import { IStorageProvider } from '../interfaces.js';
import { Readable } from 'stream';
import { CreateBucketCommand, HeadBucketCommand, S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand, PutBucketCorsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * S3Adapter - Compatibility wrapper for SDK's S3StorageAdapter
 * 
 * This adapter wraps the SDK's S3StorageAdapter to maintain compatibility
 * with the engine's IStorageProvider interface while using the consolidated
 * SDK implementation.
 * 
 * Uses direct source import to avoid SDK build dependency issues during development.
 * In production, this should use: @openverifiable/open-verifiable-id-sdk
 */
import { S3StorageAdapter, type S3StorageConfig } from '../../../../../open-verifiable-id-sdk/src/core/storage/adapters/adapter-s3.js';

// Re-export SDK's S3 adapter config type for convenience
export type { S3StorageConfig };

export class S3Adapter implements IStorageProvider {
  private sdkAdapter: S3StorageAdapter;
  private s3Client: S3Client;
  private bucket: string;

  constructor(config: S3StorageConfig) {
    this.sdkAdapter = new S3StorageAdapter(config);
    this.bucket = config.bucket;
    
    // Store config for error messages
    (this as any).__config = config;
    
    // Re-create client for management ops (create bucket) not exposed by SDK adapter yet
    // TODO: Expose management ops in SDK adapter
    this.s3Client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      },
      forcePathStyle: config.forcePathStyle ?? true,
    });
  }

  /**
   * Initialize S3 resources (ensure bucket exists)
   */
  async init(): Promise<void> {
    try {
      await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      // Bucket exists, we're good
      return;
    } catch (error: any) {
      // Check if bucket doesn't exist (404) or if it's a different error
      const isNotFound = error.name === 'NotFound' || 
                        error.$metadata?.httpStatusCode === 404 ||
                        error.Code === 'NoSuchBucket';
      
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
          } catch (corsError: any) {
            // CORS configuration failure is not critical - log warning but continue
            console.warn(`⚠️  Could not configure CORS for bucket '${this.bucket}': ${corsError.message || corsError.name || 'Unknown error'}`);
            console.warn(`   CORS can be configured manually via S3 API or using -allowedOrigins flag`);
          }
        } catch (createError: any) {
          // Handle various bucket creation errors gracefully
          // Bucket might already exist (race condition) or we might not have permissions
          const isAlreadyExists = 
            createError.name === 'BucketAlreadyOwnedByYou' ||
            createError.Code === 'BucketAlreadyOwnedByYou' ||
            createError.$metadata?.httpStatusCode === 409 || // Conflict
            createError.message?.toLowerCase().includes('already exists') ||
            createError.message?.toLowerCase().includes('already owned');
          
          if (isAlreadyExists) {
            // Bucket already exists, that's fine - verify it's accessible
            console.log(`✓ S3 bucket '${this.bucket}' already exists`);
            try {
              await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
              return;
            } catch (verifyError: any) {
              // If we can't verify, log warning but continue
              console.warn(`⚠️  Could not verify bucket '${this.bucket}': ${verifyError.message}`);
              return;
            }
          }
          
          // If it's an XML parsing error, MinIO might be returning a non-XML response
          // This often happens when the bucket already exists or there's a configuration issue
          // Common with ngrok proxies or when MinIO returns HTML/text error pages
          if (createError.message?.includes('char') && createError.message?.includes('is not expected')) {
            // Try to get the actual endpoint for better error message
            let endpointStr = 'S3 endpoint';
            try {
              // Get endpoint from the config passed to constructor
              const config = (this as any).__config || {};
              if (config.endpoint) {
                endpointStr = config.endpoint;
              } else {
                // Fallback: try to get from client config
                const endpoint = (this.s3Client.config as any).endpoint;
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
              const response = (createError as any).$response;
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
            // This is common with ngrok proxies or when using MinIO through a reverse proxy
            console.warn(
              `⚠️  Could not create S3 bucket '${this.bucket}'. ` +
              `The S3 service at ${endpointStr} returned an unexpected response format. ` +
              `This may indicate the bucket already exists, or MinIO/S3 is behind a proxy (ngrok) that's modifying responses. ` +
              `The server will continue, but S3 operations may fail.${rawResponseHint}`
            );
            
            // Try to verify the bucket exists anyway (this might work even if creation failed)
            try {
              await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
              console.log(`✓ S3 bucket '${this.bucket}' is accessible (bucket exists)`);
              return;
            } catch (verifyError: any) {
              // If verification also fails, it might be a different issue
              // Check if it's also an XML parsing error (proxy issue) or a real 404
              const isXmlError = verifyError.message?.includes('char') && verifyError.message?.includes('is not expected');
              const isNotFound = verifyError.name === 'NotFound' || verifyError.$metadata?.httpStatusCode === 404;
              
              if (isXmlError) {
                console.warn(
                  `⚠️  Could not verify bucket '${this.bucket}': XML parsing error. ` +
                  `This suggests the S3 service at ${endpointStr} is not returning proper S3 responses. ` +
                  `Check if MinIO is properly configured behind the ngrok proxy.`
                );
              } else if (isNotFound) {
                console.warn(
                  `⚠️  Bucket '${this.bucket}' does not exist and could not be created. ` +
                  `S3 operations will fail. Please create the bucket manually or check S3/MinIO configuration.`
                );
              } else {
                console.warn(`⚠️  Could not verify bucket '${this.bucket}': ${verifyError.message || verifyError.name || 'Unknown error'}`);
              }
              return; // Continue anyway - let actual operations fail later if needed
            }
          }
          
          // For other errors, log and continue (don't crash the server)
          console.warn(`⚠️  Failed to create S3 bucket '${this.bucket}': ${createError.message || createError.name}`);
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
        console.warn(`⚠️  Could not check S3 bucket '${this.bucket}': ${error.message || error.name || 'Unknown error'}`);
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
    await this.sdkAdapter.put(key, data);
  }

  async get(key: string): Promise<Buffer | Readable> {
    return await this.sdkAdapter.get(key);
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
    } catch (error: any) {
      if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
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
    });
    return await getSignedUrl(this.s3Client, command, { expiresIn });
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

