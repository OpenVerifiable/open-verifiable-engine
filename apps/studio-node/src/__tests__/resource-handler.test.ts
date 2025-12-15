import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Message } from '@veramo/message-handler';
import { createResourceHandler } from '../handlers/resource-handler.js';
import type { CheqdStudioClient } from '@ove/studio-client';

// Mock the token-topup module to avoid triggering retry logic in basic tests
vi.mock('../utils/token-topup.js', () => ({
  ensureTestnetBalance: vi.fn(),
  ensureBalance: vi.fn(),
  isInsufficientBalanceError: vi.fn().mockReturnValue(false),
}));

describe('createResourceHandler', () => {
  let mockStudioClient: CheqdStudioClient;
  let handler: ReturnType<typeof createResourceHandler>;

  beforeEach(() => {
    mockStudioClient = {
      createResource: vi.fn().mockResolvedValue({
        resourceId: 'resource-123',
        did: 'did:cheqd:testnet:did',
        name: 'test-resource',
      }),
    } as CheqdStudioClient;

    handler = createResourceHandler({
      studioClient: mockStudioClient,
      studioUrl: 'http://studio:3000',
    });
  });

  it('should process resource creation request', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    message.from = 'did:peer:2:from';
    message.to = 'did:peer:2:to';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
      encoding: 'base64',
      network: 'testnet',
    };

    const response = await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    expect(mockStudioClient.createResource).toHaveBeenCalledWith(
      'did:cheqd:testnet:did',
      {
        name: 'test-resource',
        type: 'application/json',
        data: 'base64encodeddata',
        encoding: 'base64',
        network: 'testnet',
      },
      undefined // customerId not provided in this test
    );

    expect(response.type).toBe('https://openverifiable.org/resource/create/1.0/response');
    expect(response.from).toBe('did:peer:2:to');
    expect(response.to).toBe('did:peer:2:from');
    expect(response.threadId).toBe('msg-123');
    expect((response as Message & { body?: { resource?: unknown } }).body?.resource).toBeDefined();
  });

  it('should use default encoding if not provided', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
      // encoding not provided
    };

    await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    expect(mockStudioClient.createResource).toHaveBeenCalledWith(
      'did:cheqd:testnet:did',
      expect.objectContaining({
        encoding: 'base64',
      }),
      undefined // customerId not provided
    );
  });

  it('should throw error if required fields are missing', async () => {
    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      // Missing name, type, data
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
    vi.mocked(mockStudioClient.createResource).mockRejectedValueOnce(error);

    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('Studio API error');
  });
});


