import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BrowserDIDCommClient } from '../browser-veramo';

// Mock Veramo modules
vi.mock('@veramo/core', () => ({
  createAgent: vi.fn(),
}));

vi.mock('@veramo/did-manager', () => ({
  DIDManager: vi.fn(),
}));

vi.mock('@veramo/key-manager', () => ({
  KeyManager: vi.fn(),
}));

vi.mock('@veramo/kms-local', () => ({
  KeyManagementSystem: vi.fn(),
}));

vi.mock('@veramo/did-provider-key', () => ({
  KeyDIDProvider: vi.fn(),
}));

vi.mock('@veramo/did-provider-peer', () => ({
  PeerDIDProvider: vi.fn(),
}));

vi.mock('@veramo/did-resolver', () => ({
  DIDResolverPlugin: vi.fn(),
}));

vi.mock('@veramo/did-comm', () => ({
  DIDComm: vi.fn(),
}));

vi.mock('did-resolver', () => ({
  Resolver: vi.fn(),
}));

describe('BrowserDIDCommClient', () => {
  let client: BrowserDIDCommClient;
  const baseUrl = 'http://localhost:3000';
  const mockAgent = {
    packDIDCommMessage: vi.fn(),
    unpackDIDCommMessage: vi.fn(),
    didManagerCreate: vi.fn(),
    didManagerFind: vi.fn(),
    keyManagerCreate: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
    client = new BrowserDIDCommClient(baseUrl);
    
    // Mock agent methods
    (client as Record<string, unknown> & { agent?: unknown; clientDid?: string; serverDid?: string; relationshipEstablished?: boolean }).agent = mockAgent;
    (client as Record<string, unknown> & { agent?: unknown; clientDid?: string; serverDid?: string; relationshipEstablished?: boolean }).clientDid = 'did:key:test-client';
    (client as Record<string, unknown> & { agent?: unknown; clientDid?: string; serverDid?: string; relationshipEstablished?: boolean }).serverDid = 'did:key:test-server';
    (client as Record<string, unknown> & { agent?: unknown; clientDid?: string; serverDid?: string; relationshipEstablished?: boolean }).relationshipEstablished = true;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('listMyContent', () => {
    it('should throw error if client not initialized', async () => {
      (client as Record<string, unknown> & { agent?: unknown }).agent = null;
      
      await expect(client.listMyContent()).rejects.toThrow('DIDComm client not initialized');
    });

    it('should throw error if clientDid not set', async () => {
      (client as Record<string, unknown> & { clientDid?: string | null }).clientDid = null;
      
      await expect(client.listMyContent()).rejects.toThrow('DIDComm client not initialized');
    });

    it('should throw error if serverDid not set', async () => {
      (client as Record<string, unknown> & { serverDid?: string | null }).serverDid = null;
      
      await expect(client.listMyContent()).rejects.toThrow('DIDComm client not initialized');
    });

    it('should call ensureRelationship before listing', async () => {
      const ensureRelationshipSpy = vi.spyOn(client as Record<string, unknown> & { ensureRelationship?: () => Promise<void> }, 'ensureRelationship').mockResolvedValue(undefined);
      
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            items: [],
            total: 0,
            limit: 50,
            offset: 0,
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await client.listMyContent();

      expect(ensureRelationshipSpy).toHaveBeenCalled();
    });

    it('should create correct DIDComm message for list request', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            items: [],
            total: 0,
            limit: 50,
            offset: 0,
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await client.listMyContent(25, 10);

      expect(mockAgent.packDIDCommMessage).toHaveBeenCalledWith({
        packing: 'authcrypt',
        message: expect.objectContaining({
          type: 'https://openverifiable.org/content/1.0/list-request',
          from: 'did:key:test-client',
          to: ['did:key:test-server'],
          body: {
            limit: 25,
            offset: 10,
          },
        }),
      });
    });

    it('should send request to /didcomm endpoint', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            items: [],
            total: 0,
            limit: 50,
            offset: 0,
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await client.listMyContent();

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/didcomm`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/didcomm-encrypted+json',
            'ngrok-skip-browser-warning': 'true',
          },
          body: JSON.stringify({ message: 'packed-message' }),
        })
      );
    });

    it('should return parsed content list response', async () => {
      const mockItems = [
        {
          contentHash: 'hash1',
          contentHashMnemonic: 'word1 word2 word3',
          registeredAt: '2024-01-01T00:00:00Z',
          storageUri: 's3://bucket/key1',
          c2paPresent: true,
          dlrId: 'did:cheqd:testnet:dlr1',
        },
        {
          contentHash: 'hash2',
          registeredAt: '2024-01-02T00:00:00Z',
          storageUri: 's3://bucket/key2',
          c2paPresent: false,
        },
      ];

      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            items: mockItems,
            total: 2,
            limit: 50,
            offset: 0,
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      const result = await client.listMyContent();

      expect(result).toEqual({
        items: mockItems,
        total: 2,
        limit: 50,
        offset: 0,
      });
    });

    it('should throw error when response status is error', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'error',
            error: 'Failed to list content',
            code: 'CONTENT_LIST_ERROR',
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await expect(client.listMyContent()).rejects.toThrow('Failed to list content');
    });

    it('should handle fetch errors gracefully', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });

      vi.mocked(global.fetch).mockRejectedValueOnce(new Error('Network error'));

      await expect(client.listMyContent()).rejects.toThrow();
    });

    it('should handle unpack errors gracefully', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockRejectedValueOnce(new Error('Unpack failed'));

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await expect(client.listMyContent()).rejects.toThrow();
    });

    it('should use default limit and offset when not provided', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            items: [],
            total: 0,
            limit: 50,
            offset: 0,
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await client.listMyContent();

      expect(mockAgent.packDIDCommMessage).toHaveBeenCalledWith({
        packing: 'authcrypt',
        message: expect.objectContaining({
          body: {
            limit: 50,
            offset: 0,
          },
        }),
      });
    });
  });

  describe('single /didcomm endpoint usage', () => {
    it('should use /didcomm for all DIDComm operations', async () => {
      // Test that ingestFile uses /didcomm
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            status: 'success',
            uploadUrl: 'https://s3.amazonaws.com/upload',
            objectKey: 'key123',
            expiresIn: 3600,
          },
        },
      });

      const mockFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
      
      // Mock presign response
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'packed-presign-response' }),
        } as Response)
        // Mock S3 upload (direct to S3, not via /didcomm)
        .mockResolvedValueOnce({
          ok: true,
        } as Response)
        // Mock ingest response
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'packed-ingest-response' }),
        } as Response);

      // Mock XMLHttpRequest for S3 upload
      global.XMLHttpRequest = vi.fn().mockImplementation(() => {
        const xhr = {
          open: vi.fn(),
          setRequestHeader: vi.fn(),
          send: vi.fn(),
          addEventListener: vi.fn((event, handler) => {
            if (event === 'load') {
              setTimeout(() => handler({ target: { status: 200 } }), 0);
            }
          }),
          upload: {
            addEventListener: vi.fn(),
          },
          timeout: 0,
        };
        return xhr as XMLHttpRequest;
      });

      mockAgent.unpackDIDCommMessage
        .mockResolvedValueOnce({
          message: {
            body: {
              status: 'success',
              uploadUrl: 'https://s3.amazonaws.com/upload',
              objectKey: 'key123',
            },
          },
        })
        .mockResolvedValueOnce({
          message: {
            body: {
              status: 'success',
              hash: 'test-hash',
            },
          },
        });

      await client.ingestFile(mockFile, 'did:key:test-entity');

      // Verify both presign and ingest use /didcomm
      const fetchCalls = vi.mocked(global.fetch).mock.calls;
      expect(fetchCalls[0][0]).toBe(`${baseUrl}/didcomm`); // Presign
      expect(fetchCalls[2][0]).toBe(`${baseUrl}/didcomm`); // Ingest
    });

    it('should use /didcomm for verifyHash', async () => {
      mockAgent.packDIDCommMessage.mockResolvedValue({
        message: 'packed-message',
      });
      
      mockAgent.unpackDIDCommMessage.mockResolvedValue({
        message: {
          body: {
            found: true,
            analyzed: false,
            assetHash: 'test-hash',
            record: {
              assetHash: 'test-hash',
              entityId: 'did:key:test',
              pouVcId: 'vc-id',
              c2paPresent: true,
              c2paSummary: {},
              metadata: {},
              flags: [],
              encrypted: false,
            },
          },
        },
      });

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'packed-response' }),
      } as Response);

      await client.verifyHash('test-hash');

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/didcomm`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/didcomm-encrypted+json',
          },
        })
      );
    });

    it('should use /didcomm for verifyFile presign and verify', async () => {
      const mockFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' });

      mockAgent.packDIDCommMessage
        .mockResolvedValueOnce({
          message: 'packed-presign-message',
        })
        .mockResolvedValueOnce({
          message: 'packed-verify-message',
        });
      
      mockAgent.unpackDIDCommMessage
        .mockResolvedValueOnce({
          message: {
            body: {
              status: 'success',
              uploadUrl: 'https://s3.amazonaws.com/upload',
              objectKey: 'key123',
            },
          },
        })
        .mockResolvedValueOnce({
          message: {
            body: {
              found: false,
              analyzed: true,
              assetHash: 'test-hash',
              c2paPresent: false,
              c2paSummary: {},
              metadata: {},
              flags: [],
              trustPoints: 100,
            },
          },
        });

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'packed-presign-response' }),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'packed-verify-response' }),
        } as Response);

      await client.verifyFile(mockFile);

      const fetchCalls = vi.mocked(global.fetch).mock.calls;
      expect(fetchCalls[0][0]).toBe(`${baseUrl}/didcomm`); // Presign via DIDComm
      expect(fetchCalls[1][0]).toBe('https://s3.amazonaws.com/upload'); // Direct S3 upload
      expect(fetchCalls[2][0]).toBe(`${baseUrl}/didcomm`); // Verify via DIDComm
    });
  });
});

