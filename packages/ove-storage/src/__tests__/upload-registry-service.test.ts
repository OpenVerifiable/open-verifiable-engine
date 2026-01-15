import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Pool } from 'pg';
import { UploadRegistryService } from '../services/upload-registry-service.js';
import { CheqdStudioClient } from '@ove/studio-client';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch as typeof fetch;

// Mock pg Pool
vi.mock('pg', () => {
  const mockQuery = vi.fn();

  class MockPool {
    async query() {
      return mockQuery();
    }
  }

  return {
    Pool: MockPool,
    __mocks: {
      mockQuery,
    },
  };
});

describe('UploadRegistryService', () => {
  let service: UploadRegistryService;
  let studioClient: CheqdStudioClient;
  let pool: Pool;
  const uploadRegistryDid = 'did:cheqd:testnet:upload-registry';
  const baseUrl = 'http://localhost:3000';
  let pgMocks: Record<string, unknown> | undefined;

  beforeEach(async () => {
    studioClient = new CheqdStudioClient({
      baseUrl,
    });
    pool = new Pool();
    service = new UploadRegistryService({
      uploadRegistryDid,
      studioClient,
      pool,
    });
    const pgModule = await vi.importMock<typeof import('pg')>('pg');
    pgMocks = (pgModule as { __mocks?: Record<string, unknown> }).__mocks;
    vi.clearAllMocks();
  });

  it('should throw error if upload registry DID is not configured', () => {
    expect(() => {
      new UploadRegistryService({
        uploadRegistryDid: '',
        studioClient,
        pool,
      });
    }).toThrow('Upload Registry DID is required');
  });

  it('should create upload proof', async () => {
    const contentHash = 'sha256-abc123';
    const entityId = 'did:cheqd:testnet:creator123';

    const mockCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ProofOfUploadCredential'],
    };

    const mockResource = {
      resourceId: 'resource-123',
      name: 'upload-abc123',
      type: 'proof-of-upload',
      createdAt: new Date().toISOString(),
    };

    // Mock fetch for issueCredential call
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ credential: mockCredential }),
      })
      // Mock fetch for createResource call
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockResource,
      });

    vi.mocked((pgMocks?.mockQuery as any)).mockResolvedValue({
      rows: [],
    });

    const result = await service.createUploadProof(contentHash, entityId, {
      perceptual_hash_soft: 'soft_hash',
    });

    expect(result.dlrId).toBeDefined();
    expect(result.resourceId).toBe('resource-123');
    expect(result.credential).toBeDefined();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/credential/issue'),
      expect.objectContaining({ method: 'POST' })
    );
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/resource/create/'),
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('should get upload proof by content hash', async () => {
    const contentHash = 'sha256-abc123';

    vi.mocked((pgMocks?.mockQuery as any)).mockResolvedValue({
      rows: [
        {
          id: 'uuid-123',
          entity_id: 'did:cheqd:testnet:creator123',
          content_hash: contentHash,
          dlr_id: 'did:cheqd:testnet:upload-registry/resources/123',
          resource_id: '123',
          uploaded_at: new Date(),
          created_at: new Date(),
        },
      ],
    });

    const proof = await service.getUploadProof(contentHash);

    expect(proof).toBeDefined();
    expect(proof?.content_hash).toBe(contentHash);
    expect(vi.mocked(pgMocks?.mockQuery as any)).toHaveBeenCalled();
  });

  it('should return null if upload proof not found', async () => {
    vi.mocked((pgMocks?.mockQuery as any)).mockResolvedValue({
      rows: [],
    });

    const proof = await service.getUploadProof('sha256-nonexistent');

    expect(proof).toBeNull();
  });

  it('should query upload proofs', async () => {
    vi.mocked((pgMocks?.mockQuery as any)).mockResolvedValue({
      rows: [
        {
          id: 'uuid-123',
          entity_id: 'did:cheqd:testnet:creator123',
          content_hash: 'sha256-abc123',
          dlr_id: 'did:cheqd:testnet:upload-registry/resources/123',
          resource_id: '123',
          uploaded_at: new Date(),
          created_at: new Date(),
        },
      ],
    });

    const proofs = await service.queryUploadProofs({
      entity_id: 'did:cheqd:testnet:creator123',
    });

    expect(proofs).toBeDefined();
    expect(proofs.length).toBeGreaterThan(0);
    expect(vi.mocked(pgMocks?.mockQuery as any)).toHaveBeenCalled();
  });
});

