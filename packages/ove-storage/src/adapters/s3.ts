import { IStorageProvider } from '../interfaces.js';
import { Readable } from 'stream';
import { CreateBucketCommand, HeadBucketCommand, S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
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
    } catch (error: any) {
      if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
        // Bucket doesn't exist, create it
        console.log(`🪣 Creating S3 bucket: ${this.bucket}`);
        await this.s3Client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } else {
        throw error;
      }
    }
  }

  async put(key: string, data: Buffer | Readable): Promise<void> {
    await this.sdkAdapter.put(key, data);
  }

  async get(key: string): Promise<Buffer | Readable> {
    return await this.sdkAdapter.get(key);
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

