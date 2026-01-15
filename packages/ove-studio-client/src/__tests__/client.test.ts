import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CheqdStudioClient } from '../index.js';

// Mock fetch globally for unit tests
global.fetch = vi.fn();

describe('CheqdStudioClient (Unit Tests)', () => {
  const client = new CheqdStudioClient({ baseUrl: 'http://test-studio' });

  beforeEach(() => {
    vi.mocked(global.fetch).mockReset();
  });

  it('issues a credential', async () => {
    const mockCredential = { id: 'vc-1' };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ credential: mockCredential })
    } as Response);

    const result = await client.issueCredential({
      issuerDid: 'did:issuer',
      subjectDid: 'did:subject',
      attributes: { key: 'value' }
    });

    expect(result).toEqual(mockCredential);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/credential/issue',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json'
        }),
        body: expect.stringContaining('did:issuer')
      })
    );
  });

  it('includes customer-id header when provided in config', async () => {
    const clientWithCustomerId = new CheqdStudioClient({ 
      baseUrl: 'http://test-studio',
      customerId: 'customer-123'
    });
    
    const headers = await clientWithCustomerId.getHeaders();
    
    expect(headers.json['customer-id']).toBe('customer-123');
    expect(headers.form['customer-id']).toBe('customer-123');
  });

  it('includes customer-id header when provided as parameter', async () => {
    const headers = await client.getHeaders('customer-456');
    
    expect(headers.json['customer-id']).toBe('customer-456');
    expect(headers.form['customer-id']).toBe('customer-456');
  });

  it('includes Bearer token when accessToken provided', async () => {
    const clientWithToken = new CheqdStudioClient({ 
      baseUrl: 'http://test-studio',
      accessToken: 'test-token-123'
    });
    
    const headers = await clientWithToken.getHeaders();
    
    expect(headers.json['Authorization']).toBe('Bearer test-token-123');
    expect(headers.form['Authorization']).toBe('Bearer test-token-123');
  });

  it('includes Bearer token when getAccessToken function provided', async () => {
    const getToken = vi.fn().mockResolvedValue('async-token-456');
    const clientWithTokenFn = new CheqdStudioClient({ 
      baseUrl: 'http://test-studio',
      getAccessToken: getToken
    });
    
    const headers = await clientWithTokenFn.getHeaders();
    
    expect(getToken).toHaveBeenCalled();
    expect(headers.json['Authorization']).toBe('Bearer async-token-456');
    expect(headers.form['Authorization']).toBe('Bearer async-token-456');
  });

  it('includes customer-id in credential issue request', async () => {
    const mockCredential = { id: 'vc-1' };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ credential: mockCredential })
    } as Response);

    await client.issueCredential({
      issuerDid: 'did:issuer',
      subjectDid: 'did:subject',
      attributes: { key: 'value' },
      customerId: 'customer-789'
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/credential/issue',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'customer-id': 'customer-789'
        })
      })
    );
  });

  it('throws error on API failure', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      headers: new Headers({ 'content-type': 'text/plain' }),
      text: async () => 'Bad Request'
    } as Response);

    await expect(client.issueCredential({
      issuerDid: 'did:issuer',
      subjectDid: 'did:subject',
      attributes: {}
    })).rejects.toThrow('Studio API error (400)');
  });

  it('resolves DID (placeholder)', async () => {
    const result = await client.resolveDid('did:test:123');
    expect(result).toBeNull();
  });

  it('anchors a proof', async () => {
    const mockResult = {
      resource: {
        resourceURI: 'did:cheqd:test:dlr123',
        created: '0xabc123'
      }
    };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => mockResult
    } as Response);

    const result = await client.anchorProof({
      type: 'pou',
      assetHash: 'sha256:abc123',
      issuerDid: 'did:issuer',
      network: 'cheqd-testnet'
    });

    expect(result.dlrId).toBe('did:cheqd:test:dlr123');
    expect(result.txHash).toBe('0xabc123');
    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/resource/create/did%3Aissuer',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json'
        }),
        body: expect.stringContaining('pou')
      })
    );
  });

  it('includes customer-id in anchor proof request', async () => {
    const mockResult = {
      resource: {
        resourceURI: 'did:cheqd:test:dlr123',
        created: '0xabc123'
      }
    };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => mockResult
    } as Response);

    await client.anchorProof({
      type: 'pou',
      assetHash: 'sha256:abc123',
      issuerDid: 'did:issuer',
      customerId: 'customer-anchor-123'
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/resource/create/did%3Aissuer',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'customer-id': 'customer-anchor-123'
        })
      })
    );
  });

  it('anchors proof with default network', async () => {
    const mockResult = {
      resource: {
        resourceURI: 'did:cheqd:test:dlr456',
        created: '0xdef456'
      }
    };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => mockResult
    } as Response);

    const result = await client.anchorProof({
      type: 'c2pa',
      assetHash: 'sha256:def456',
      issuerDid: 'did:issuer'
    });

    expect(result.dlrId).toBe('did:cheqd:test:dlr456');
    expect(result.txHash).toBe('0xdef456');
    const callBody = JSON.parse(vi.mocked(global.fetch).mock.calls[0]![1]!.body as string);
    expect(callBody.network).toBe('cheqd-testnet');
  });

  it('throws error on anchor failure', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      headers: new Headers({ 'content-type': 'text/plain' }),
      text: async () => 'Internal Server Error'
    } as Response);

    await expect(client.anchorProof({
      type: 'pou',
      assetHash: 'sha256:test',
      issuerDid: 'did:issuer'
    })).rejects.toThrow('Studio API anchor error (500)');
  });

  it('fetches trust list successfully', async () => {
    const mockResult = {
      dids: ['did:trusted:1', 'did:trusted:2', 'Adobe Inc.']
    };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => mockResult
    } as Response);

    const result = await client.getTrustList('trusted-signers');

    expect(result).toEqual(mockResult.dids);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/trust-registry/trusted-signers',
      expect.objectContaining({
        headers: expect.objectContaining({
          'Content-Type': 'application/json'
        })
      })
    );
  });

  it('includes customer-id in trust list request', async () => {
    const mockResult = {
      dids: ['did:trusted:1']
    };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => mockResult
    } as Response);

    await client.getTrustList('trusted-signers', 'customer-trust-123');

    expect(global.fetch).toHaveBeenCalledWith(
      'http://test-studio/trust-registry/trusted-signers',
      expect.objectContaining({
        headers: expect.objectContaining({
          'customer-id': 'customer-trust-123'
        })
      })
    );
  });

  it('returns empty array on trust list fetch failure', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 404
    } as Response);

    const result = await client.getTrustList('trusted-signers');

    expect(result).toEqual([]);
  });

  it('handles network errors gracefully for trust list', async () => {
    vi.mocked(global.fetch).mockRejectedValue(new Error('Network error'));

    const result = await client.getTrustList('trusted-signers');

    expect(result).toEqual([]);
  });
});

// Integration tests with real cheqd-studio
describe('CheqdStudioClient (Integration Tests)', () => {
  const studioUrl = process.env.CHEQD_STUDIO_URL || 'http://localhost:3003';
  const client = new CheqdStudioClient({ baseUrl: studioUrl });

  // Check if Studio is available before running integration tests
  const isStudioAvailable = async (): Promise<boolean> => {
    try {
      const response = await fetch(`${studioUrl}/health`, { 
        method: 'GET',
        signal: AbortSignal.timeout(2000) // 2 second timeout
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  it.skipIf(async () => !(await isStudioAvailable()))('connects to real cheqd-studio', { timeout: 10000 }, async () => {
    // This test just verifies we can reach Studio
    const response = await fetch(`${studioUrl}/health`);
    expect(response.ok).toBe(true);
  });

  it.skipIf(async () => !(await isStudioAvailable()))('fetches trust list from real Studio', { timeout: 10000 }, async () => {
    const result = await client.getTrustList('trusted-signers');
    
    // Should return an array (may be empty if no trust list exists yet)
    expect(Array.isArray(result)).toBe(true);
  });

  it.skipIf(async () => !(await isStudioAvailable()))('anchors proof to cheqd-testnet', { timeout: 30000 }, async () => {
    // This test requires a valid issuer DID and will actually submit to testnet
    // Skip if no test issuer DID is configured
    const testIssuerDid = process.env.TEST_ISSUER_DID;
    if (!testIssuerDid) {
      console.warn('Skipping anchor test: TEST_ISSUER_DID not set');
      return;
    }

    const testAssetHash = `sha256:${Buffer.from(`test-${Date.now()}`).toString('hex')}`;
    
    const result = await client.anchorProof({
      type: 'pou',
      assetHash: testAssetHash,
      issuerDid: testIssuerDid,
      network: 'cheqd-testnet'
    });

    expect(result).toHaveProperty('dlrId');
    expect(result).toHaveProperty('txHash');
    expect(result.dlrId).toBeTruthy();
    expect(result.txHash).toBeTruthy();
  }); // Longer timeout for blockchain operations
});
