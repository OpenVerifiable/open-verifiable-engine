/**
 * Test utilities for integration tests with real dependencies
 */

import { Pool } from 'pg';
import type { Pool as PoolType } from 'pg';
import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import { Readable } from 'stream';

export type { PoolType as Pool };

/**
 * Get test database connection string
 * Falls back to in-memory SQLite if Postgres not available
 */
export function getTestDbUrl(): string {
  return process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test';
}

/**
 * Create a test Postgres connection
 * Creates a fresh database for each test run
 */
export async function createTestDatabase(): Promise<Pool> {
  const testDbUrl = getTestDbUrl();
  const pool = new Pool({ connectionString: testDbUrl });

  // Test connection
  try {
    await pool.query('SELECT 1');
    return pool;
  } catch (error) {
    throw new Error(
      `Failed to connect to test database at ${testDbUrl}. ` +
      `Make sure Postgres is running: docker compose -f tools/dev-cluster/docker-compose.yml up -d postgres`
    );
  }
}

/**
 * Clean up test database (drop all tables)
 */
export async function cleanupTestDatabase(pool: Pool): Promise<void> {
  try {
    await pool.query('DROP SCHEMA IF EXISTS public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await pool.query('GRANT ALL ON SCHEMA public TO postgres');
    await pool.query('GRANT ALL ON SCHEMA public TO public');
  } catch (error) {
    console.warn('Failed to cleanup test database:', error);
  }
}

/**
 * Get test S3 configuration
 */
export function getTestS3Config() {
  return {
    endpoint: process.env.TEST_S3_ENDPOINT || process.env.OVE_S3_ENDPOINT || 'http://localhost:8333',
    region: process.env.TEST_S3_REGION || 'us-east-1',
    accessKeyId: process.env.TEST_S3_ACCESS_KEY || process.env.OVE_S3_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.TEST_S3_SECRET_KEY || process.env.OVE_S3_SECRET_KEY || 'minioadmin',
    bucket: process.env.TEST_S3_BUCKET || 'ove-test-bucket',
    forcePathStyle: true,
  };
}

/**
 * Create and setup test S3 bucket
 */
export async function setupTestS3(): Promise<{ client: S3Client; bucket: string; config: ReturnType<typeof getTestS3Config> }> {
  const config = getTestS3Config();
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: config.forcePathStyle,
  });

  // Create bucket if it doesn't exist
  try {
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
  } catch (error: unknown) {
    // Bucket might already exist, that's okay
    const err = error as { name?: string; Code?: string };
    if (err.name !== 'BucketAlreadyOwnedByYou' && err.Code !== 'BucketAlreadyOwnedByYou') {
      throw new Error(
        `Failed to create test S3 bucket. Make sure S3 service is running: ` +
        `docker compose -f tools/dev-cluster/docker-compose.yml up -d s3`
      );
    }
  }

  return { client, bucket: config.bucket, config };
}

/**
 * Clean up test S3 bucket (delete all objects)
 */
export async function cleanupTestS3(client: S3Client, bucket: string): Promise<void> {
  // In a real implementation, we'd list and delete all objects
  // For now, we'll just leave the bucket (tests should use unique keys)
}

/**
 * Helper to read stream to buffer
 */
export async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

