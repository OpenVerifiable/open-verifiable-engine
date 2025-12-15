import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { TrustRecord } from '@ove/schemas';
import { Readable } from 'stream';

const poolQuerySpy = vi.fn();
const poolEndSpy = vi.fn();

// Mock the SDK adapter directly to avoid cross-workspace module resolution issues
// This is more reliable than trying to mock @aws-sdk/client-s3 which resolves from SDK's node_modules
// @ts-expect-error - S3StorageAdapter is not exported from SDK main entry, but exists in dist
vi.mock('@openverifiable/open-verifiable-id-sdk/dist/core/storage/adapters/adapter-s3.js', () => {
  const s3SendSpy = vi.fn();
  
  class MockS3StorageAdapter {
    async put(key: string, data: Buffer | Readable): Promise<void> {
      // Simulate the command structure that would be sent
      s3SendSpy({
        input: {
          Bucket: 'test-bucket', // Will be overridden by actual test
          Key: key
        }
      });
    }

    async get(key: string): Promise<Buffer | Readable> {
      const result = s3SendSpy({
        input: {
          Bucket: 'test-bucket',
          Key: key
        }
      });
      return result?.Body || Readable.from([Buffer.from('payload')]);
    }
  }

  return {
    S3StorageAdapter: MockS3StorageAdapter,
    // Export spy for test access
    __s3SendSpy: s3SendSpy
  };
});

vi.mock('pg', () => {
  class Pool {
    query(...args: unknown[]) {
      return poolQuerySpy(...args);
    }

    end(...args: unknown[]) {
      return poolEndSpy(...args);
    }
  }

  return { Pool };
});

import { S3Adapter } from '../adapters/s3.js';
import { PostgresAdapter } from '../adapters/postgres.js';

describe('S3Adapter', () => {
  let s3SendSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    // Get the spy from the mocked module
    // @ts-expect-error - S3StorageAdapter is not exported from SDK main entry, but exists in dist
    const mockedModule = await import('@openverifiable/open-verifiable-id-sdk/dist/core/storage/adapters/adapter-s3.js');
    s3SendSpy = (mockedModule as Record<string, unknown> & { __s3SendSpy?: ReturnType<typeof vi.fn> }).__s3SendSpy;
    s3SendSpy.mockClear();
  });

  it('uploads and retrieves bytes via S3 client', async () => {
    const adapter = new S3Adapter({
      endpoint: 'http://localhost:8333',
      region: 'us-east-1',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      bucket: 'test-bucket'
    });

    // Mock put operation
    await adapter.put('assets/foo', Buffer.from('data'));
    expect(s3SendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ 
        input: expect.objectContaining({ 
          Key: 'assets/foo' 
        }) 
      })
    );

    // Mock get operation - return a Readable stream
    const mockBody = Readable.from([Buffer.from('payload')]);
    s3SendSpy.mockReturnValueOnce({ Body: mockBody });
    
    const payload = await adapter.get('assets/foo');
    expect(payload).toBeInstanceOf(Readable);
    expect(s3SendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ 
        input: expect.objectContaining({ 
          Key: 'assets/foo' 
        }) 
      })
    );
  });
});

describe('PostgresAdapter', () => {
  beforeEach(() => {
    poolQuerySpy.mockReset();
    poolEndSpy.mockReset();
  });

  it('persists and reads trust records', async () => {
    const adapter = new PostgresAdapter('postgres://user:pass@localhost:5432/db');
    const record: TrustRecord = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      assetHash: 'abc123',
      entityId: 'did:example:entity',
      metadata: { mimeType: 'image/png' }
    };

    poolQuerySpy.mockResolvedValueOnce({ rows: [] });
    await adapter.saveRecord(record);
    expect(poolQuerySpy).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO trust_records'),
      expect.arrayContaining(['123e4567-e89b-12d3-a456-426614174000', 'abc123'])
    );

    poolQuerySpy.mockResolvedValueOnce({ rows: [{ data: record }] });
    const fetched = await adapter.getRecord('abc123');
    expect(fetched).toEqual(record);

    poolQuerySpy.mockResolvedValueOnce({ rows: [] });
    const missing = await adapter.getRecord('missing');
    expect(missing).toBeNull();
  });

  it('calls init to create schema', async () => {
    const adapter = new PostgresAdapter('postgres://user:pass@localhost:5432/db');
    poolQuerySpy.mockResolvedValueOnce({ rows: [] });
    await adapter.init();
    expect(poolQuerySpy).toHaveBeenCalledWith(expect.stringContaining('CREATE TABLE IF NOT EXISTS trust_records'));
  });

  it('closes the connection pool', async () => {
    const adapter = new PostgresAdapter('postgres://user:pass@localhost:5432/db');
    poolEndSpy.mockResolvedValueOnce(undefined);
    await adapter.close();
    expect(poolEndSpy).toHaveBeenCalled();
  });

  it('finds similar records by pHash', async () => {
    const adapter = new PostgresAdapter('postgres://user:pass@localhost:5432/db');
    const mockRecords = [
      { data: { id: '1', assetHash: 'hash1', metadata: { pHash: 'abc123' } } },
      { data: { id: '2', assetHash: 'hash2', metadata: { pHash: 'abc124' } } }
    ];
    poolQuerySpy.mockResolvedValueOnce({ rows: mockRecords });

    const results = await adapter.findSimilarByPHash('abc123', 2);
    expect(results).toHaveLength(2);
    expect(poolQuerySpy).toHaveBeenCalledWith(expect.stringContaining('SELECT data FROM trust_records'));
  });
});
