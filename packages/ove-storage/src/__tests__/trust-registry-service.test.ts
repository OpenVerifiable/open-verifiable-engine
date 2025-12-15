import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TrustRegistryService } from '../services/trust-registry-service.js';
import { CheqdStudioClient } from '@ove/studio-client';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch as typeof fetch;

describe('TrustRegistryService', () => {
  let service: TrustRegistryService;
  let studioClient: CheqdStudioClient;
  const engineDid = 'did:cheqd:testnet:engine-root';
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    studioClient = new CheqdStudioClient({
      baseUrl,
    });
    service = new TrustRegistryService({
      engineDid,
      studioClient,
    });
    vi.clearAllMocks();
  });

  it('should get engine DID', () => {
    expect(service.getEngineDid()).toBe(engineDid);
  });

  it('should throw error if engine DID is not configured', () => {
    expect(() => {
      new TrustRegistryService({
        engineDid: '',
        studioClient,
      });
    }).toThrow('Engine DID is required');
  });

  it('should register registry DID', async () => {
    await service.registerRegistryDid(
      'did:cheqd:testnet:upload-registry',
      'Content Upload Registry',
      'Proof of Upload Registry'
    );

    // Should not throw
    expect(true).toBe(true);
  });

  it('should throw error for invalid DID format', async () => {
    await expect(
      service.registerRegistryDid('invalid-did', 'Test', 'Test Purpose')
    ).rejects.toThrow('Invalid DID format');
  });

  it('should accredit registry', async () => {
    const mockAccreditation = {
      didUrls: ['did:cheqd:testnet:engine-root/resources/123'],
      accreditation: { type: 'VerifiableAccreditation' },
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockAccreditation,
    });

    const result = await service.accreditRegistry(
      'did:cheqd:testnet:upload-registry',
      [{ schemaId: 'ProofOfUpload', types: ['ProofOfUploadCredential'] }],
      'upload-proof-issuance'
    );

    expect(result.accreditationDidUrl).toBeDefined();
    expect(result.credential).toBeDefined();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/trust-registry/accreditation/issue'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
        }),
      })
    );
  });

  it('should create status list', async () => {
    const mockStatusList = {
      resourceId: 'status-list-123',
      resourceMetadata: {},
      statusList: {},
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockStatusList,
    });

    const result = await service.createRegistryStatusList(
      'did:cheqd:testnet:upload-registry',
      'upload-proofs-revocation',
      'revocation',
      131072
    );

    expect(result.statusListDidUrl).toBeDefined();
    expect(result.resourceId).toBe('status-list-123');
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/credential-status/create/unencrypted'),
      expect.objectContaining({
        method: 'POST',
      })
    );
  });

  it('should check registry accreditation', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          resources: [
            {
              resourceId: 'acc-123',
              name: 'accreditation',
              type: 'VerifiableAccreditation',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          resources: [
            {
              resourceId: 'acc-123',
              data: JSON.stringify({ registryDid: 'did:cheqd:testnet:upload-registry' }),
            },
          ],
        }),
      });

    const isAccredited = await service.checkRegistryAccreditation('did:cheqd:testnet:upload-registry');

    expect(typeof isAccredited).toBe('boolean');
    expect(mockFetch).toHaveBeenCalled();
  });
});

