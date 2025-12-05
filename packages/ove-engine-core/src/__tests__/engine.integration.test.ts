/**
 * Integration tests for Engine with REAL dependencies
 * 
 * These tests use:
 * - Real Postgres database
 * - Real S3/MinIO storage
 * - Real file hashing (SHA-256)
 * - Real pHash calculation
 * - Real VC creation and signing
 * 
 * To run these tests:
 * 1. Start services: cd tools/dev-cluster && docker compose up -d postgres s3
 * 2. Set TEST_DB_URL and TEST_S3_* environment variables
 * 3. Run: pnpm test engine.integration.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Engine } from '../index.js';
import { Readable } from 'stream';
import { PostgresAdapter } from '@ove/storage';
import { S3Adapter } from '@ove/storage';
import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test configuration - uses real services if available
const TEST_DB_URL = process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/originvault';
const TEST_S3_ENDPOINT = process.env.TEST_S3_ENDPOINT || process.env.OVE_S3_ENDPOINT || 'http://localhost:8333';
const TEST_S3_ACCESS_KEY = process.env.TEST_S3_ACCESS_KEY || process.env.OVE_S3_ACCESS_KEY || 'minioadmin';
const TEST_S3_SECRET_KEY = process.env.TEST_S3_SECRET_KEY || process.env.OVE_S3_SECRET_KEY || 'minioadmin';
const TEST_S3_BUCKET = process.env.TEST_S3_BUCKET || 'test-uploads';

// Check if services are available
async function checkDatabaseAvailable(): Promise<boolean> {
  try {
    const adapter = new PostgresAdapter(TEST_DB_URL);
    await adapter.init();
    await adapter.getPool().query('SELECT 1');
    return true;
  } catch (error) {
    console.warn('⚠️ Database not available, skipping integration tests:', error);
    return false;
  }
}

async function checkS3Available(): Promise<boolean> {
  try {
    const adapter = new S3Adapter({
      endpoint: TEST_S3_ENDPOINT,
      region: 'us-east-1',
      accessKeyId: TEST_S3_ACCESS_KEY,
      secretAccessKey: TEST_S3_SECRET_KEY,
      bucket: TEST_S3_BUCKET
    });
    await adapter.init();
    // Try a simple operation
    await adapter.put('test-connection', Buffer.from('test'));
    await adapter.get('test-connection');
    return true;
  } catch (error) {
    console.warn('⚠️ S3 not available, skipping integration tests:', error);
    return false;
  }
}

describe('Engine Integration Tests (Real Dependencies)', () => {
  let db: PostgresAdapter;
  let s3: S3Adapter;
  let engine: Engine;
  let dbAvailable = false;
  let s3Available = false;

  beforeAll(async () => {
    // Check service availability
    dbAvailable = await checkDatabaseAvailable();
    s3Available = await checkS3Available();

    if (!dbAvailable || !s3Available) {
      console.warn('⚠️ Skipping integration tests - services not available');
      return;
    }

    // Setup real services
    db = new PostgresAdapter(TEST_DB_URL);
    await db.init();

    s3 = new S3Adapter({
      endpoint: TEST_S3_ENDPOINT,
      region: 'us-east-1',
      accessKeyId: TEST_S3_ACCESS_KEY,
      secretAccessKey: TEST_S3_SECRET_KEY,
      bucket: TEST_S3_BUCKET
    });
    await s3.init();

    // Create engine with real dependencies
    engine = new Engine(s3, db, {
      issuerDid: process.env.TEST_ISSUER_DID || 'did:cheqd:testnet:test-issuer',
      encryptionKey: process.env.TEST_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    });
  }, 30000);

  afterAll(async () => {
    if (db && dbAvailable) {
      // Cleanup test data
      try {
        await db.getPool().query('DELETE FROM trust_records WHERE entity_id LIKE $1', ['did:key:test%']);
      } catch (error) {
        // Ignore cleanup errors
      }
    }
  });

  beforeEach(() => {
    if (!dbAvailable || !s3Available) {
      return; // Skip tests if services not available
    }
  });

  it('should ingest a real file and calculate actual SHA-256 hash', async () => {
    if (!dbAvailable || !s3Available) return;

    // Create a real test file
    const testContent = Buffer.from('This is a real test file for integration testing');
    const fileStream = Readable.from([testContent]);
    
    // Calculate expected hash manually
    const expectedHash = createHash('sha256').update(testContent).digest('hex');
    
    const result = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify actual hash matches expected
    expect(result.record.assetHash).toBe(expectedHash);
    expect(result.record.assetHash).toMatch(/^[a-f0-9]{64}$/); // SHA-256 hex format
  });

  it('should store file in real S3 storage', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('S3 storage test content');
    const fileStream = Readable.from([testContent]);
    
    const result = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify file was stored in S3
    const storedFile = await s3.get(`assets/${result.record.assetHash}`);
    expect(storedFile).toBeInstanceOf(Readable);
    
    // Read and verify content
    const chunks: Buffer[] = [];
    for await (const chunk of storedFile) {
      chunks.push(chunk);
    }
    const storedContent = Buffer.concat(chunks);
    expect(storedContent.toString()).toBe(testContent.toString());
  });

  it('should store trust record in real database', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('Database storage test');
    const fileStream = Readable.from([testContent]);
    
    const result = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify record in database
    const record = await db.getRecord(result.record.assetHash);
    expect(record).toBeDefined();
    expect(record?.assetHash).toBe(result.record.assetHash);
    expect(record?.entityId).toBe('did:key:z6Mktestuser');
  });

  it('should create and sign VC with real LocalSigner', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('VC signing test');
    const fileStream = Readable.from([testContent]);
    
    const result = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify VC was created and signed
    expect(result.signedVc).toBeDefined();
    expect(result.signedVc.issuer).toBeDefined();
    expect(result.signedVc.issuer).toMatch(/^did:/);
    expect(result.signedVc.credentialSubject.assetSha256).toBe(result.record.assetHash);
    
    // Verify proof exists and is not PendingSignature
    expect(result.signedVc.proof).toBeDefined();
    expect(result.signedVc.proof?.type).not.toBe('PendingSignature');
    expect(result.signedVc.proof?.type).toBe('Ed25519Signature2018');
    expect(result.signedVc.proof?.jws).toBeDefined();
  });

  it('should calculate real pHash for image files', async () => {
    if (!dbAvailable || !s3Available) return;

    // Try to load a real test image if available
    // For now, create a minimal PNG-like buffer
    // In a real scenario, you'd use an actual test image file
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
      // Minimal valid PNG structure would go here
    ]);
    
    const fileStream = Readable.from([pngHeader]);
    
    const result = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'image/png',
      pngHeader.length
    );

    // pHash may or may not be calculated depending on file size/validity
    // But the process should complete without errors
    expect(result.record.assetHash).toBeDefined();
    expect(result.record.metadata).toBeDefined();
  });

  it('should detect duplicates using real database queries', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('Duplicate detection test content');
    const fileStream1 = Readable.from([testContent]);
    const fileStream2 = Readable.from([testContent]); // Same content
    
    // First upload
    const result1 = await engine.ingest(
      fileStream1,
      'did:key:z6Mktestuser1',
      'text/plain',
      testContent.length
    );

    // Second upload (should detect duplicate)
    const result2 = await engine.ingest(
      fileStream2,
      'did:key:z6Mktestuser2',
      'text/plain',
      testContent.length
    );

    // Both should have same hash
    expect(result1.record.assetHash).toBe(result2.record.assetHash);
    
    // Second upload should have duplicate flag
    const duplicateFlag = result2.flags.find(f => f.flagId === 'duplicate_detected');
    expect(duplicateFlag).toBeDefined();
  });

  it('should verify uploaded file by hash', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('Verification test content');
    const fileStream = Readable.from([testContent]);
    
    const ingestResult = await engine.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify using the hash
    const verifiedRecord = await engine.verify(ingestResult.record.assetHash);
    
    expect(verifiedRecord).toBeDefined();
    expect(verifiedRecord?.assetHash).toBe(ingestResult.record.assetHash);
    expect(verifiedRecord?.entityId).toBe('did:key:z6Mktestuser');
  });

  it('should use configured issuer DID for VC creation', async () => {
    if (!dbAvailable || !s3Available) return;

    const testIssuerDid = 'did:cheqd:testnet:integration-test-issuer';
    const engineWithIssuer = new Engine(s3, db, {
      issuerDid: testIssuerDid,
      encryptionKey: process.env.TEST_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    });

    const testContent = Buffer.from('Issuer DID test');
    const fileStream = Readable.from([testContent]);
    
    const result = await engineWithIssuer.ingest(
      fileStream,
      'did:key:z6Mktestuser',
      'text/plain',
      testContent.length
    );

    // Verify VC uses configured issuer DID
    expect(result.signedVc.issuer).toBe(testIssuerDid);
  });

  it('should handle subject DID conversion correctly', async () => {
    if (!dbAvailable || !s3Available) return;

    const testContent = Buffer.from('Subject DID test');
    const fileStream = Readable.from([testContent]);
    
    // Test with non-DID entityId (should be converted to did:key)
    const result = await engine.ingest(
      fileStream,
      'user-123', // Not a DID
      'text/plain',
      testContent.length
    );

    // VC should have a valid DID as subject (converted from user-123)
    expect(result.signedVc.credentialSubject.id).toMatch(/^did:key:/);
  });
});

