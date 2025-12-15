import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Message } from '@veramo/message-handler';
import { createResourceHandler } from '../handlers/resource-handler.js';
import type { CheqdStudioClient } from '@ove/studio-client';
import * as tokenTopup from '../utils/token-topup.js';

// Mock the token-topup module
vi.mock('../utils/token-topup.js', () => ({
  ensureTestnetBalance: vi.fn(),
  ensureBalance: vi.fn(),
  isInsufficientBalanceError: vi.fn(),
}));

describe('createResourceHandler - retry on insufficient balance', () => {
  let mockStudioClient: CheqdStudioClient;
  let handler: ReturnType<typeof createResourceHandler>;
  const mockEnsureTestnetBalance = vi.mocked(tokenTopup.ensureTestnetBalance);
  const mockEnsureBalance = vi.mocked(tokenTopup.ensureBalance);
  const mockIsInsufficientBalanceError = vi.mocked(tokenTopup.isInsufficientBalanceError);

  beforeEach(() => {
    vi.clearAllMocks();
    mockStudioClient = {
      createResource: vi.fn(),
      getHeaders: vi.fn().mockResolvedValue({
        json: { 'Content-Type': 'application/json' },
      }),
    } as CheqdStudioClient;

    handler = createResourceHandler({
      studioClient: mockStudioClient,
      studioUrl: 'http://studio:3000',
    });
  });

  it('should retry after topping off tokens on insufficient balance error', async () => {
    const insufficientBalanceError = new Error('insufficient balance');
    const successResponse = {
      resourceId: 'resource-123',
      name: 'test-resource',
      type: 'application/json',
    };

    // First call fails with insufficient balance
    vi.mocked(mockStudioClient.createResource).mockRejectedValueOnce(insufficientBalanceError);
    // Second call succeeds after top-up
    vi.mocked(mockStudioClient.createResource).mockResolvedValueOnce(successResponse);

    mockIsInsufficientBalanceError.mockReturnValue(true);
    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: true,
      currentBalance: '1000000000000',
      address: 'cheqd1testnet123',
    });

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
      customerId: 'customer-123',
      customerName: 'Test User',
      customerEmail: 'test@example.com',
    };

    const response = await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    // Should have been called twice (initial + retry)
    expect(mockStudioClient.createResource).toHaveBeenCalledTimes(2);
    
    // Should have checked for insufficient balance error
    expect(mockIsInsufficientBalanceError).toHaveBeenCalledWith(insufficientBalanceError);
    
    // Should have attempted to top off tokens
    expect(mockEnsureBalance).toHaveBeenCalledWith(
      'customer-123',
      'Test User',
      'test@example.com',
      'testnet', // network parameter
      expect.objectContaining({
        studioClient: mockStudioClient,
        studioUrl: 'http://studio:3000',
      })
    );

    // Should return successful response
    expect(response.type).toBe('https://openverifiable.org/resource/create/1.0/response');
    expect((response as Message & { body?: { resource?: unknown } }).body?.resource).toEqual(successResponse);
  });

  it('should not retry if error is not insufficient balance', async () => {
    const validationError = new Error('invalid resource data');
    vi.mocked(mockStudioClient.createResource).mockRejectedValueOnce(validationError);
    mockIsInsufficientBalanceError.mockReturnValue(false);

    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
      customerId: 'customer-123',
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('invalid resource data');

    // Should only be called once (no retry)
    expect(mockStudioClient.createResource).toHaveBeenCalledTimes(1);
    
    // Should not attempt to top off
    expect(mockEnsureBalance).not.toHaveBeenCalled();
  });

  it('should not retry if customerId is missing', async () => {
    const insufficientBalanceError = new Error('insufficient balance');
    vi.mocked(mockStudioClient.createResource).mockRejectedValueOnce(insufficientBalanceError);
    mockIsInsufficientBalanceError.mockReturnValue(true);

    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
      // customerId missing
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('insufficient balance');

    // Should only be called once (no retry)
    expect(mockStudioClient.createResource).toHaveBeenCalledTimes(1);
    
    // Should not attempt to top off without customerId
    expect(mockEnsureBalance).not.toHaveBeenCalled();
  });

  it('should pass customerId to createResource', async () => {
    const successResponse = {
      resourceId: 'resource-123',
      name: 'test-resource',
      type: 'application/json',
    };
    vi.mocked(mockStudioClient.createResource).mockResolvedValueOnce(successResponse);

    const message = new Message();
    message.type = 'https://openverifiable.org/resource/create/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      did: 'did:cheqd:testnet:did',
      name: 'test-resource',
      type: 'application/json',
      data: 'base64encodeddata',
      customerId: 'customer-123',
    };

    await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    // Should pass customerId to createResource
    expect(mockStudioClient.createResource).toHaveBeenCalledWith(
      'did:cheqd:testnet:did',
      expect.objectContaining({
        name: 'test-resource',
        type: 'application/json',
        data: 'base64encodeddata',
      }),
      'customer-123'
    );
  });
});


