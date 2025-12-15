import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Message } from '@veramo/message-handler';
import { createCredentialHandler } from '../handlers/credential-handler.js';
import type { CheqdStudioClient } from '@ove/studio-client';

// Mock the token-topup module to avoid triggering retry logic in basic tests
vi.mock('../utils/token-topup.js', () => ({
  ensureTestnetBalance: vi.fn(),
  ensureBalance: vi.fn(),
  isInsufficientBalanceError: vi.fn().mockReturnValue(false),
}));

describe('createCredentialHandler', () => {
  let mockStudioClient: CheqdStudioClient;
  let handler: ReturnType<typeof createCredentialHandler>;

  beforeEach(() => {
    mockStudioClient = {
      issueCredential: vi.fn().mockResolvedValue({
        id: 'vc-123',
        issuer: 'did:cheqd:testnet:issuer',
        credentialSubject: {
          id: 'did:key:subject',
          trustPoints: 10,
        },
      }),
    } as CheqdStudioClient;

    handler = createCredentialHandler({
      studioClient: mockStudioClient,
      studioUrl: 'http://studio:3000',
    });
  });

  it('should process credential issuance request', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    message.from = 'did:peer:2:from';
    message.to = 'did:peer:2:to';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: {
        id: 'did:key:subject',
        trustPoints: 10,
      },
      context: ['https://www.w3.org/2018/credentials/v1'],
      types: ['VerifiableCredential', 'PoUCredential'],
    };

    const response = await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    expect(mockStudioClient.issueCredential).toHaveBeenCalledWith({
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: {
        id: 'did:key:subject',
        trustPoints: 10,
      },
      context: ['https://www.w3.org/2018/credentials/v1'],
      types: ['VerifiableCredential', 'PoUCredential'],
    });

    expect(response.type).toBe('https://openverifiable.org/credential/issue/1.0/response');
    expect(response.from).toBe('did:peer:2:to');
    expect(response.to).toBe('did:peer:2:from');
    expect(response.threadId).toBe('msg-123');
    expect((response as Message & { body?: { credential?: unknown } }).body?.credential).toBeDefined();
  });

  it('should handle message with data field instead of body', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    message.from = 'did:peer:2:from';
    message.to = 'did:peer:2:to';
    message.data = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
    };

    const response = await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    expect(mockStudioClient.issueCredential).toHaveBeenCalled();
    expect(response.type).toBe('https://openverifiable.org/credential/issue/1.0/response');
  });

  it('should throw error if required fields are missing', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      // Missing subjectDid and attributes
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('Missing required fields');
  });

  it('should propagate Studio API errors', async () => {
    const error = new Error('Studio API error');
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValueOnce(error);

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('Studio API error');
  });
});


