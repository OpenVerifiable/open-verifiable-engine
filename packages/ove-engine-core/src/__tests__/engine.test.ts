import { describe, it, expect, vi, beforeEach, type MockedFunction } from 'vitest';
import { Engine } from '../index.js';
import { Readable } from 'stream';
import type { IStorageProvider, ITrustStore } from '@ove/storage';
import type { TrustRecord } from '@ove/schemas';

// Mock Services
vi.mock('@ove/c2pa', () => ({
  C2paReader: class {
    async read() {
      return { hasManifest: false };
    }
  }
}));

vi.mock('../services/image-processor.js', () => ({
  ImageProcessor: class {
    analyze() {
      return Promise.resolve({ 
        pHash: 'mock-phash', 
        exif: { Make: 'Camera' },
        width: 100,
        height: 100,
        format: 'jpeg'
      });
    }
  }
}));

vi.mock('../services/encryption.js', () => ({
  EncryptionService: class {
    encrypt() {
      return { iv: 'iv', authTag: 'tag', content: 'encrypted' };
    }
    decrypt() {
      return 'decrypted';
    }
  }
}));

// Mock Studio Client
const mockIssueCredential = vi.fn();
vi.mock('@ove/studio-client', () => ({
  CheqdStudioClient: class {
    issueCredential(opts: Record<string, unknown>) { return mockIssueCredential(opts); }
  }
}));

const createStorageMock = () => {
  const put: MockedFunction<IStorageProvider['put']> = vi.fn(async () => undefined);
  const get: MockedFunction<IStorageProvider['get']> = vi.fn(async () => Buffer.from('mock-content'));
  const storage: IStorageProvider = { put, get };
  return { storage, put, get };
};

const createTrustStoreMock = () => {
  const saveRecord: MockedFunction<ITrustStore['saveRecord']> = vi.fn(async () => undefined);
  const getRecord: MockedFunction<ITrustStore['getRecord']> = vi.fn(async () => null);
  const findSimilarByPHash: MockedFunction<ITrustStore['findSimilarByPHash']> = vi.fn(async () => []);
  const trustStore: ITrustStore = { saveRecord, getRecord, findSimilarByPHash };
  return { trustStore, saveRecord, getRecord, findSimilarByPHash };
};

describe('Engine Core', () => {
  let storageMock: ReturnType<typeof createStorageMock>;
  let trustStoreMock: ReturnType<typeof createTrustStoreMock>;
  let engine: Engine;

  beforeEach(() => {
    storageMock = createStorageMock();
    trustStoreMock = createTrustStoreMock();
    mockIssueCredential.mockReset();
    // Default engine with local signer
    engine = new Engine(storageMock.storage, trustStoreMock.trustStore);
  });

  it('should ingest a file with pHash and encryption (Local Signer)', async () => {
    const file = Readable.from([Buffer.from('test content')]);
    const result = await engine.ingest(file, 'did:example:user', 'image/jpeg', 1234);

    expect(result.record.assetHash).toBeDefined();
    expect(result.record.metadata?.width).toBe(100);
    expect(result.record.metadata?.format).toBe('jpeg');
    expect(result.record.encryptedData).toContain('encrypted');
    
    // Check Trust Points
    expect(result.trustPoints).toBeGreaterThan(0);
    expect(result.signedVc.credentialSubject.trustPoints).toBe(result.trustPoints);

    expect(trustStoreMock.saveRecord).toHaveBeenCalled();
    expect(storageMock.put).toHaveBeenCalled();
  });

  it('should use Studio Signer when configured', async () => {
    // Studio Signer requires a cheqd DID - use testnet DID if available, otherwise skip
    const cheqdDid = process.env.TEST_ISSUER_DID || process.env.OVE_SERVICE_DID || process.env.CHEQD_DID || 'did:cheqd:testnet:test-issuer';
    
    if (!cheqdDid.startsWith('did:cheqd:')) {
      console.warn('⚠️  Skipping Studio Signer test - no cheqd DID configured');
      return;
    }

    const studioEngine = new Engine(
      storageMock.storage, 
      trustStoreMock.trustStore, 
      { cheqdStudioUrl: 'http://studio' }
    );
    studioEngine.issuerDid = cheqdDid;

    const mockSignedVc = { 
      issuer: cheqdDid,
      credentialSubject: { id: 'urn:uuid:123', trustPoints: 10 },
      proof: { type: 'Ed25519Signature2018' } 
    };
    mockIssueCredential.mockResolvedValue(mockSignedVc);

    const file = Readable.from([Buffer.from('test content')]);
    const result = await studioEngine.ingest(file, cheqdDid, 'image/jpeg', 1234);

    expect(mockIssueCredential).toHaveBeenCalled();
    expect(result.signedVc).toEqual(mockSignedVc);
  });

  it('should verify a record by hash', async () => {
    const mockRecord: TrustRecord = { id: '123', assetHash: 'abc', entityId: null, metadata: {} } as TrustRecord;
    trustStoreMock.getRecord.mockResolvedValueOnce(mockRecord);

    const record = await engine.verify('abc');
    expect(record).toEqual(mockRecord);
  });

  it('should detect exact duplicates for all file types', async () => {
    const testContent = Buffer.from('audio content');
    // Compute the actual hash of the test content
    const { createHash } = await import('crypto');
    const testHash = createHash('sha256').update(testContent).digest('hex');
    
    const existingRecord: TrustRecord = {
      id: 'existing-123',
      assetHash: testHash, // Use the actual hash of the test content
      entityId: 'did:example:other',
      metadata: { mimeType: 'audio/mpeg' }
    };
    
    // Mock getRecord to return existing record when called with the test hash
    trustStoreMock.getRecord.mockImplementation(async (hash: string) => {
      if (hash === testHash) {
        return existingRecord;
      }
      return null;
    });

    const file = Readable.from([testContent]);
    const result = await engine.ingest(file, 'did:example:user', 'audio/mpeg', testContent.length);

    // Should check for exact duplicate
    expect(trustStoreMock.getRecord).toHaveBeenCalled();
    // Should detect duplicate flag (check for flag existence, details may vary)
    expect(result.flags.some(f => f.flagId === 'duplicate_detected')).toBe(true);
    // Should not call pHash check for non-images
    expect(trustStoreMock.findSimilarByPHash).not.toHaveBeenCalled();
  });

  it('should detect duplicates via pHash for images', async () => {
    const existingRecord: TrustRecord = {
      id: 'existing-123',
      assetHash: 'existing-hash',
      entityId: 'did:example:other',
      metadata: { pHash: 'similar-hash' }
    };
    
    // No exact duplicate
    trustStoreMock.getRecord.mockResolvedValueOnce(null);
    trustStoreMock.findSimilarByPHash.mockResolvedValueOnce([existingRecord]);

    const file = Readable.from([Buffer.from('test content')]);
    const result = await engine.ingest(file, 'did:example:user', 'image/jpeg', 1234);

    expect(trustStoreMock.findSimilarByPHash).toHaveBeenCalledWith('mock-phash', 8);
    expect(result.flags.some(f => f.flagId === 'duplicate_detected')).toBe(true);
  });

  it('should handle small non-image files', async () => {
    // Small text file will still be buffered
    const file = Readable.from([Buffer.from('text content')]);
    const result = await engine.ingest(file, 'did:example:user', 'text/plain', 12);

    // Should check for exact duplicate
    expect(trustStoreMock.getRecord).toHaveBeenCalled();
    // Should not call findSimilarByPHash for non-images
    expect(trustStoreMock.findSimilarByPHash).not.toHaveBeenCalled();
    expect(result.record.assetHash).toBeDefined();
  });

  it('should handle large files by buffering up to 50MB', async () => {
    // Create stream that exceeds buffer limit
    const largeChunks = Array(60).fill(Buffer.alloc(1024 * 1024)); // 60MB
    const largeFile = Readable.from(largeChunks);
    
    const result = await engine.ingest(largeFile, 'did:example:user', 'video/mp4', 60 * 1024 * 1024);
    
    // Should succeed (buffered first 50MB, then threw away rest but hashed all)
    expect(result.record.assetHash).toBeDefined();
    expect(result.record.metadata?.pHash).toBeUndefined(); // Video, no pHash
  });
});
