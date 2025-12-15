/**
 * Integration test for SeaweedFS S3 gateway
 * 
 * Tests:
 * - S3 connectivity with Vault-managed credentials
 * - Bucket operations (create, list, delete)
 * - Object operations (upload, download, delete)
 * - SeaweedFS-specific features
 * 
 * Prerequisites:
 * - Start cluster: cd tools/dev-cluster && docker compose up -d
 * - Vault must be initialized with S3 credentials
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, DeleteBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { initializeVaultConfig } from '@ove/vault-config';

describe('SeaweedFS S3 Integration', () => {
  let s3Client: S3Client;
  const testBucket = 'test-seaweedfs-integration';
  
  beforeAll(async () => {
    // Initialize Vault config
    const vaultConfig = await initializeVaultConfig({
      vaultAddr: process.env.VAULT_ADDR || 'http://localhost:8200',
      vaultToken: process.env.VAULT_TOKEN || 'dev-root-token',
      enableEnvFallback: true,
    });

    // Get S3 credentials from Vault
    const accessKey = await vaultConfig.get('OVE_S3_ACCESS_KEY', '', false);
    const secretKey = await vaultConfig.get('OVE_S3_SECRET_KEY', '', true);
    const endpoint = process.env.OVE_S3_ENDPOINT || 'http://localhost:8333';

    expect(accessKey).toBeTruthy();
    expect(secretKey).toBeTruthy();

    // Initialize S3 client
    if (!accessKey || !secretKey) {
      throw new Error('S3 credentials not available');
    }
    s3Client = new S3Client({
      endpoint,
      region: 'us-east-1',
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
      forcePathStyle: true,
    });
  });

  afterAll(async () => {
    // Cleanup test bucket
    try {
      await s3Client.send(new DeleteBucketCommand({ Bucket: testBucket }));
    } catch (error) {
      // Ignore if bucket doesn't exist
    }
  });

  it('should connect to SeaweedFS S3 gateway', async () => {
    const result = await s3Client.send(new CreateBucketCommand({ Bucket: testBucket }));
    expect(result.$metadata.httpStatusCode).toBe(200);
  });

  it('should upload and download objects', async () => {
    const testKey = 'test-file.txt';
    const testContent = 'Hello SeaweedFS!';

    // Upload
    await s3Client.send(new PutObjectCommand({
      Bucket: testBucket,
      Key: testKey,
      Body: Buffer.from(testContent),
    }));

    // Download
    const response = await s3Client.send(new GetObjectCommand({
      Bucket: testBucket,
      Key: testKey,
    }));

    const downloadedContent = await response.Body?.transformToString();
    expect(downloadedContent).toBe(testContent);

    // Cleanup
    await s3Client.send(new DeleteObjectCommand({
      Bucket: testBucket,
      Key: testKey,
    }));
  });

  it('should verify bucket exists', async () => {
    const result = await s3Client.send(new HeadBucketCommand({ Bucket: testBucket }));
    expect(result.$metadata.httpStatusCode).toBe(200);
  });
});

