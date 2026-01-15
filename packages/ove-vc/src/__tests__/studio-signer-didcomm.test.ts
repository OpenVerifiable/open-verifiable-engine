import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StudioSigner, type DIDCommConfig } from '../vc-builder.js';
import type { CheqdStudioClient } from '@ove/studio-client';
import type { PoUCredential } from '@ove/schemas';

describe('StudioSigner DIDComm', () => {
  let mockStudioClient: CheqdStudioClient;
  let mockDIDCommManager: Record<string, unknown>;
  let signer: StudioSigner;
  let didcommConfig: DIDCommConfig;

  beforeEach(() => {
    mockStudioClient = {} as CheqdStudioClient;

    mockDIDCommManager = {
      packMessage: vi.fn().mockResolvedValue('packed-message-jwe'),
      unpackMessage: vi.fn().mockResolvedValue({
        message: {
          type: 'https://openverifiable.org/credential/issue/1.0/response',
          body: {
            credential: {
              id: 'vc-123',
              issuer: 'did:cheqd:testnet:issuer',
              credentialSubject: {
                id: 'did:key:subject',
                trustPoints: 10,
              },
            },
          },
        },
      }),
    };

    didcommConfig = {
      manager: mockDIDCommManager,
      studioNodeDid: 'did:peer:2:studio-node',
      studioNodeUrl: 'http://studio-node:3004',
    };

    // Mock fetch
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'packed-response-jwe' }),
    } as Response);
  });

  it('should use DIDComm when config is provided', async () => {
    signer = new StudioSigner(mockStudioClient, didcommConfig);

    const vc: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: 'did:cheqd:testnet:issuer',
      credentialSubject: {
        id: 'did:key:subject',
        trustPoints: 10,
      },
    } as PoUCredential;

    const result = await signer.sign(vc);

    expect(mockDIDCommManager.packMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'https://openverifiable.org/credential/issue/1.0/request',
        body: expect.objectContaining({
          issuerDid: 'did:cheqd:testnet:issuer',
          subjectDid: 'did:key:subject',
        }),
      }),
      'did:peer:2:studio-node'
    );

    expect(global.fetch).toHaveBeenCalledWith(
      'http://studio-node:3004/didcomm',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/didcomm-encrypted+json',
        },
      })
    );

    expect(mockDIDCommManager.unpackMessage).toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it('should fall back to HTTP when DIDComm config is not provided', async () => {
    const httpClient = {
      issueCredential: vi.fn().mockResolvedValue({
        id: 'vc-123',
        issuer: 'did:cheqd:testnet:issuer',
      }),
    };

    signer = new StudioSigner(httpClient as unknown as CheqdStudioClient);

    const vc: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: 'did:cheqd:testnet:issuer',
      credentialSubject: {
        id: 'did:key:subject',
      },
    } as PoUCredential;

    const result = await signer.sign(vc);

    expect(httpClient.issueCredential).toHaveBeenCalled();
    expect(mockDIDCommManager.packMessage).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it('should handle DIDComm errors', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error',
    } as Response);

    signer = new StudioSigner(mockStudioClient, didcommConfig);

    const vc: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: 'did:cheqd:testnet:issuer',
      credentialSubject: {
        id: 'did:key:subject',
      },
    } as PoUCredential;

    await expect(signer.sign(vc)).rejects.toThrow('Studio-node DIDComm error');
  });

  it('should validate issuer DID before sending', async () => {
    signer = new StudioSigner(mockStudioClient, didcommConfig);

    const vc: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: 'did:key:invalid', // Not a cheqd DID
      credentialSubject: {
        id: 'did:key:subject',
      },
    } as PoUCredential;

    await expect(signer.sign(vc)).rejects.toThrow('did:cheqd');
  });
});


