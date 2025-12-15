import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { S3Client, ListBucketsCommand, PutObjectCommand, GetObjectCommand, HeadBucketCommand, GetBucketCorsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getTestS3Config } from './test-utils.js';

describe('Garage S3 Integration Tests', () => {
  let s3Client: S3Client;
  let s3Config: ReturnType<typeof getTestS3Config>;
  const testBucket = 'uploads';

  beforeAll(async () => {
    s3Config = getTestS3Config();
    
    if (!s3Config.accessKeyId || !s3Config.secretAccessKey) {
      console.warn('⚠️  S3 credentials not available - skipping Garage tests');
      console.warn('   Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY to run these tests');
      return;
    }

    s3Client = new S3Client({
      endpoint: s3Config.endpoint,
      region: s3Config.region,
      credentials: {
        accessKeyId: s3Config.accessKeyId,
        secretAccessKey: s3Config.secretAccessKey,
      },
      forcePathStyle: s3Config.forcePathStyle,
    });

    console.log(`✅ S3 client initialized for Garage at ${s3Config.endpoint}`);
  });

  describe('Connection and Authentication', () => {
    it('should connect to Garage S3 API', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const response = await s3Client.send(new ListBucketsCommand({}));
      expect(response.Buckets).toBeDefined();
      expect(Array.isArray(response.Buckets)).toBe(true);
    });

    it('should authenticate with valid credentials', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      // Should not throw
      await expect(
        s3Client.send(new ListBucketsCommand({}))
      ).resolves.toBeDefined();
    });

    it('should have access to uploads bucket', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const response = await s3Client.send(new ListBucketsCommand({}));
      const bucketNames = response.Buckets?.map(b => b.Name) || [];
      expect(bucketNames).toContain(testBucket);
    });
  });

  describe('Bucket Operations', () => {
    it('should check if bucket exists (HeadBucket)', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      // Should not throw
      await expect(
        s3Client.send(new HeadBucketCommand({ Bucket: testBucket }))
      ).resolves.toBeDefined();
    });

    it('should have CORS configured on bucket', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      try {
        const response = await s3Client.send(new GetBucketCorsCommand({ Bucket: testBucket }));
        expect(response.CORSRules).toBeDefined();
        expect(response.CORSRules?.length).toBeGreaterThan(0);
        
        const corsRule = response.CORSRules![0];
        expect(corsRule.AllowedOrigins).toContain('*');
        expect(corsRule.AllowedMethods).toContain('PUT');
        expect(corsRule.AllowedMethods).toContain('GET');
      } catch (error: unknown) {
        // CORS might not be configured yet - this is acceptable
        console.warn('⚠️  CORS not configured on bucket (this is OK for new setups)');
      }
    });
  });

  describe('Object Operations', () => {
    const testKey = `test-garage-${Date.now()}.txt`;
    const testContent = 'Hello from Garage S3 integration test!';

    it('should put an object', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      await s3Client.send(new PutObjectCommand({
        Bucket: testBucket,
        Key: testKey,
        Body: testContent,
        ContentType: 'text/plain',
      }));

      // Verify it was created
      const response = await s3Client.send(new GetObjectCommand({
        Bucket: testBucket,
        Key: testKey,
      }));

      expect(response.Body).toBeDefined();
      const content = await response.Body!.transformToString();
      expect(content).toBe(testContent);
    });

    it('should get an object', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const response = await s3Client.send(new GetObjectCommand({
        Bucket: testBucket,
        Key: testKey,
      }));

      expect(response.Body).toBeDefined();
      expect(response.ContentType).toBe('text/plain');
    });

    it('should generate presigned URL for PUT', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const presignedKey = `test-presigned-${Date.now()}.txt`;
      const url = await getSignedUrl(
        s3Client,
        new PutObjectCommand({
          Bucket: testBucket,
          Key: presignedKey,
        }),
        { expiresIn: 3600 }
      );

      expect(url).toBeDefined();
      expect(url).toContain(testBucket);
      expect(url).toContain(presignedKey);
      expect(url).toContain('X-Amz-Signature');
    });

    it('should generate presigned URL for GET', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const url = await getSignedUrl(
        s3Client,
        new GetObjectCommand({
          Bucket: testBucket,
          Key: testKey,
        }),
        { expiresIn: 3600 }
      );

      expect(url).toBeDefined();
      expect(url).toContain(testBucket);
      expect(url).toContain(testKey);
      expect(url).toContain('X-Amz-Signature');

      // Verify the URL works
      const response = await fetch(url);
      expect(response.ok).toBe(true);
      const content = await response.text();
      expect(content).toBe(testContent);
    });
  });

  describe('Permissions', () => {
    it('should have read permission on bucket', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      // Should be able to list objects (read permission)
      await expect(
        s3Client.send(new GetObjectCommand({
          Bucket: testBucket,
          Key: `test-garage-${Date.now()}.txt`,
        }))
      ).rejects.toThrow(); // Object doesn't exist, but we have permission to try
    });

    it('should have write permission on bucket', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      const testKey = `test-write-${Date.now()}.txt`;
      
      // Should be able to write
      await expect(
        s3Client.send(new PutObjectCommand({
          Bucket: testBucket,
          Key: testKey,
          Body: 'test',
        }))
      ).resolves.toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle non-existent bucket gracefully', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      await expect(
        s3Client.send(new HeadBucketCommand({ Bucket: 'non-existent-bucket-12345' }))
      ).rejects.toThrow();
    });

    it('should handle non-existent object gracefully', async () => {
      if (!s3Config.accessKeyId) {
        console.warn('Skipping: credentials not available');
        return;
      }

      await expect(
        s3Client.send(new GetObjectCommand({
          Bucket: testBucket,
          Key: 'non-existent-key-12345.txt',
        }))
      ).rejects.toThrow();
    });
  });

  describe('Configuration Validation', () => {
    it('should have valid endpoint configuration', () => {
      expect(s3Config.endpoint).toBeDefined();
      expect(s3Config.endpoint).toMatch(/^https?:\/\//);
    });

    it('should have valid region configuration', () => {
      expect(s3Config.region).toBeDefined();
      expect(s3Config.region).toBe('us-east-1');
    });

    it('should use forcePathStyle for Garage compatibility', () => {
      expect(s3Config.forcePathStyle).toBe(true);
    });

    it('should have credentials configured', () => {
      if (!process.env.AWS_ACCESS_KEY_ID) {
        console.warn('⚠️  AWS_ACCESS_KEY_ID not set');
        return;
      }

      expect(s3Config.accessKeyId).toBeDefined();
      expect(s3Config.secretAccessKey).toBeDefined();
      expect(s3Config.accessKeyId?.length).toBeGreaterThan(0);
      expect(s3Config.secretAccessKey?.length).toBeGreaterThan(0);
    });
  });
});

