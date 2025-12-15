import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Engine } from '../index.js';
import type { DIDCommConfig } from '../index.js';
import type { IStorageProvider, ITrustStore } from '@ove/storage';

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

const mockIssueCredential = vi.fn();
vi.mock('@ove/studio-client', () => ({
  CheqdStudioClient: class {
    issueCredential(opts: Record<string, unknown>) { return mockIssueCredential(opts); }
  }
}));

const createStorageMock = () => {
  const put = vi.fn(async () => undefined);
  const get = vi.fn(async () => null);
  return {
    storage: { put, get } as IStorageProvider,
    put,
    get,
  };
};

const createTrustStoreMock = () => {
  const saveRecord = vi.fn(async () => undefined);
  const getRecord = vi.fn(async () => null);
  const findSimilarByPHash = vi.fn(async () => []);
  return {
    trustStore: { saveRecord, getRecord, findSimilarByPHash } as ITrustStore,
    saveRecord,
    getRecord,
    findSimilarByPHash,
  };
};

describe('Engine DIDComm Configuration', () => {
  let storageMock: ReturnType<typeof createStorageMock>;
  let trustStoreMock: ReturnType<typeof createTrustStoreMock>;
  let engine: Engine;
  let mockDIDCommManager: {
    packMessage: ReturnType<typeof vi.fn>;
    unpackMessage: ReturnType<typeof vi.fn>;
  };
  let didcommConfig: DIDCommConfig;

  beforeEach(() => {
    storageMock = createStorageMock();
    trustStoreMock = createTrustStoreMock();

    mockDIDCommManager = {
      packMessage: vi.fn(),
      unpackMessage: vi.fn(),
    };

    didcommConfig = {
      manager: mockDIDCommManager,
      studioNodeDid: 'did:peer:2:studio-node',
      studioNodeUrl: 'http://studio-node:3004',
    };
  });

  it('should accept DIDComm config in constructor', () => {
    engine = new Engine(storageMock.storage, trustStoreMock.trustStore, {
      cheqdStudioUrl: 'http://studio:3000',
      didcommConfig,
    });

    expect(engine).toBeDefined();
  });

  it('should update DIDComm config after initialization', () => {
    engine = new Engine(storageMock.storage, trustStoreMock.trustStore, {
      cheqdStudioUrl: 'http://studio:3000',
    });

    // Initially no DIDComm config
    expect(engine).toBeDefined();

    // Update with DIDComm config
    engine.updateDIDCommConfig(didcommConfig);

    // Should not throw
    expect(engine).toBeDefined();
  });

  it('should handle updateDIDCommConfig when signer is not StudioSigner', () => {
    // Engine with LocalSigner (no Studio URL)
    engine = new Engine(storageMock.storage, trustStoreMock.trustStore);

    // Should not throw, but should log warning
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    engine.updateDIDCommConfig(didcommConfig);
    expect(consoleWarn).toHaveBeenCalled();
    consoleWarn.mockRestore();
  });
});

