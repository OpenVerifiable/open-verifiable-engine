import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Message } from '@veramo/message-handler';
import { createCredentialHandler } from '../handlers/credential-handler.js';
import type { CheqdStudioClient } from '@ove/studio-client';
import * as tokenTopup from '../utils/token-topup.js';

// Mock the token-topup module
vi.mock('../utils/token-topup.js', () => ({
  ensureTestnetBalance: vi.fn(),
  ensureBalance: vi.fn(),
  isInsufficientBalanceError: vi.fn(),
}));

describe('createCredentialHandler - retry on insufficient balance', () => {
  let mockStudioClient: CheqdStudioClient;
  let handler: ReturnType<typeof createCredentialHandler>;
  const mockEnsureTestnetBalance = vi.mocked(tokenTopup.ensureTestnetBalance);
  const mockEnsureBalance = vi.mocked(tokenTopup.ensureBalance);
  const mockIsInsufficientBalanceError = vi.mocked(tokenTopup.isInsufficientBalanceError);

  beforeEach(() => {
    vi.clearAllMocks();
    mockStudioClient = {
      issueCredential: vi.fn(),
      getHeaders: vi.fn().mockResolvedValue({
        json: { 'Content-Type': 'application/json' },
      }),
    } as CheqdStudioClient;

    handler = createCredentialHandler({
      studioClient: mockStudioClient,
      studioUrl: 'http://studio:3000',
    });
  });

  it('should retry after topping off tokens on insufficient balance error', async () => {
    const insufficientBalanceError = new Error('insufficient funds');
    const successResponse = {
      id: 'vc-123',
      issuer: 'did:cheqd:testnet:issuer',
      credentialSubject: { id: 'did:key:subject' },
    };

    // First call fails with insufficient balance
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValueOnce(insufficientBalanceError);
    // Second call succeeds after top-up
    vi.mocked(mockStudioClient.issueCredential).mockResolvedValueOnce(successResponse);

    mockIsInsufficientBalanceError.mockReturnValue(true);
    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: true,
      currentBalance: '1000000000000',
      address: 'cheqd1testnet123',
    });

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    message.from = 'did:peer:2:from';
    message.to = 'did:peer:2:to';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
      customerId: 'customer-123',
      customerName: 'Test User',
      customerEmail: 'test@example.com',
    };

    const response = await handler(message, {
      from: 'did:peer:2:from',
      to: 'did:peer:2:to',
    });

    // Should have been called twice (initial + retry)
    expect(mockStudioClient.issueCredential).toHaveBeenCalledTimes(2);
    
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
    expect(response.type).toBe('https://openverifiable.org/credential/issue/1.0/response');
    expect((response as Message & { body?: { credential?: unknown } }).body?.credential).toEqual(successResponse);
  });

  it('should not retry if error is not insufficient balance', async () => {
    const networkError = new Error('network error');
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValueOnce(networkError);
    mockIsInsufficientBalanceError.mockReturnValue(false);

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
      customerId: 'customer-123',
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('network error');

    // Should only be called once (no retry)
    expect(mockStudioClient.issueCredential).toHaveBeenCalledTimes(1);
    
    // Should not attempt to top off
    expect(mockEnsureBalance).not.toHaveBeenCalled();
  });

  it('should not retry if customerId is missing', async () => {
    const insufficientBalanceError = new Error('insufficient funds');
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValueOnce(insufficientBalanceError);
    mockIsInsufficientBalanceError.mockReturnValue(true);

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
      // customerId missing
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('insufficient funds');

    // Should only be called once (no retry)
    expect(mockStudioClient.issueCredential).toHaveBeenCalledTimes(1);
    
    // Should not attempt to top off without customerId
    expect(mockEnsureBalance).not.toHaveBeenCalled();
  });

  it('should not retry if already retried once', async () => {
    const insufficientBalanceError = new Error('insufficient funds');
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValue(insufficientBalanceError);
    mockIsInsufficientBalanceError.mockReturnValue(true);
    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: true,
      currentBalance: '1000000000000',
    });

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
      customerId: 'customer-123',
      customerName: 'Test User',
      customerEmail: 'test@example.com',
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('insufficient funds');

    // Should be called twice (initial + one retry, but not more)
    expect(mockStudioClient.issueCredential).toHaveBeenCalledTimes(2);
    expect(mockEnsureBalance).toHaveBeenCalledTimes(1);
  });

  it('should throw original error if top-up fails', async () => {
    const insufficientBalanceError = new Error('insufficient funds');
    vi.mocked(mockStudioClient.issueCredential).mockRejectedValueOnce(insufficientBalanceError);
    mockIsInsufficientBalanceError.mockReturnValue(true);
    mockEnsureBalance.mockRejectedValue(new Error('Faucet error'));

    const message = new Message();
    message.type = 'https://openverifiable.org/credential/issue/1.0/request';
    message.id = 'msg-123';
    (message as Message & { body?: unknown }).body = {
      issuerDid: 'did:cheqd:testnet:issuer',
      subjectDid: 'did:key:subject',
      attributes: { id: 'did:key:subject' },
      customerId: 'customer-123',
      customerName: 'Test User',
      customerEmail: 'test@example.com',
    };

    await expect(
      handler(message, {
        from: 'did:peer:2:from',
        to: 'did:peer:2:to',
      })
    ).rejects.toThrow('insufficient funds');

    // Should have attempted top-up but thrown original error
    expect(mockEnsureBalance).toHaveBeenCalled();
    expect(mockStudioClient.issueCredential).toHaveBeenCalledTimes(1);
  });
});


