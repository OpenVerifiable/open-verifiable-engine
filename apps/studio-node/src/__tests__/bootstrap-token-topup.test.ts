import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Request, Response } from 'express';
import { handleBootstrap } from '../handlers/bootstrap.js';
import type { BootstrapHandlerConfig } from '../handlers/bootstrap.js';
import * as tokenTopup from '../utils/token-topup.js';

// Mock the token-topup module
vi.mock('../utils/token-topup.js', () => ({
  ensureTestnetBalance: vi.fn(),
  ensureBalance: vi.fn(),
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('handleBootstrap - token top-up', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockConfig: BootstrapHandlerConfig;
  const mockEnsureTestnetBalance = vi.mocked(tokenTopup.ensureTestnetBalance);
  const mockEnsureBalance = vi.mocked(tokenTopup.ensureBalance);
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };

    mockRequest = {
      body: {
        id: 'user-123',
        primaryEmail: 'test@example.com',
        name: 'Test User',
      },
      headers: {
        'logto-signature-sha-256': 'test-signature',
      },
    };

    mockResponse = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    mockConfig = {
      studioUrl: 'http://studio:3000',
      studioClient: {
        getHeaders: vi.fn().mockResolvedValue({
          json: { 'Content-Type': 'application/json' },
        }),
      } as Response,
      logtoWebhookSecret: 'test-secret',
    };

    // Mock successful bootstrap response from Studio
    mockFetch.mockResolvedValueOnce({
      ok: true,
      headers: {
        forEach: vi.fn(),
      },
      json: async () => ({
        success: true,
        status: {
          customerInitialized: true,
          testnetAccountProvisioned: true,
          mainnetAccountProvisioned: true,
          customDataUpdated: true,
          testnetMinimumBalance: false,
          didKey: 'did:key:test123',
          ethWalletAddress: '0x123',
          errors: [],
        },
      }),
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should top off tokens after successful bootstrap', async () => {
    // Mock account endpoint for getting customerId
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        customer: {
          customerId: 'customer-123',
          name: 'Test User',
        },
        paymentAccount: {
          testnet: 'cheqd1testnet123',
          mainnet: 'cheqd1mainnet123',
        },
      }),
    });

    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: true,
      currentBalance: '1000000000000',
      address: 'cheqd1testnet123',
    });

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should have called ensureBalance (now used instead of ensureTestnetBalance)
    expect(mockEnsureBalance).toHaveBeenCalledWith(
      'customer-123',
      'Test User',
      'test@example.com',
      'testnet', // network parameter
      expect.objectContaining({
        studioClient: mockConfig.studioClient,
        studioUrl: 'http://studio:3000',
      })
    );

    // Should have updated the response status
    const responseJson = vi.mocked(mockResponse.json).mock.calls[0][0] as Record<string, unknown>;
    expect(responseJson.status.testnetMinimumBalance).toBe(true);
  });

  it('should handle top-up failure gracefully', async () => {
    // Mock account endpoint
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        customer: {
          customerId: 'customer-123',
        },
      }),
    });

    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: false,
      currentBalance: '0',
    });

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should still complete bootstrap even if top-up fails
    expect(mockResponse.json).toHaveBeenCalled();
    const responseJson = vi.mocked(mockResponse.json).mock.calls[0][0] as Record<string, unknown>;
    expect(responseJson.status.errors).toContain('Failed to top off testnet tokens');
  });

  it('should skip top-up if testnet account not provisioned', async () => {
    // Mock bootstrap response without testnet account
    mockFetch.mockReset();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      headers: {
        forEach: vi.fn(),
      },
      json: async () => ({
        success: true,
        status: {
          customerInitialized: true,
          testnetAccountProvisioned: false, // Not provisioned
          mainnetAccountProvisioned: true,
          errors: [],
        },
      }),
    });

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should not attempt top-up
    expect(mockEnsureBalance).not.toHaveBeenCalled();
  });

  it('should skip top-up if customerId cannot be determined', async () => {
    // Mock account endpoint failure
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      text: async () => 'Not found',
    });

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should not attempt top-up without customerId
    expect(mockEnsureBalance).not.toHaveBeenCalled();
    
    // Should still complete bootstrap
    expect(mockResponse.json).toHaveBeenCalled();
  });

  it('should use environment variables for top-up configuration', async () => {
    process.env.ENABLE_ACCOUNT_TOPUP = 'true';
    process.env.FAUCET_URI = 'https://custom-faucet.example.com';
    process.env.TESTNET_RPC_URL = 'https://custom-rpc.example.com';
    process.env.TESTNET_MINIMUM_BALANCE = '2000';

    // Mock account endpoint
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        customer: {
          customerId: 'customer-123',
        },
      }),
    });

    mockEnsureBalance.mockResolvedValue({
      hasMinimumBalance: true,
      currentBalance: '1000000000000',
    });

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should pass environment variables to ensureBalance with network parameter
    expect(mockEnsureBalance).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.any(String),
      'testnet', // network parameter
      expect.objectContaining({
        enableTopUp: true,
        faucetUri: 'https://custom-faucet.example.com',
        testnetRpcUrl: 'https://custom-rpc.example.com',
        testnetMinimumBalance: 2000,
      })
    );
  });

  it('should not fail bootstrap if top-up throws error', async () => {
    // Mock account endpoint
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        customer: {
          customerId: 'customer-123',
        },
      }),
    });

    mockEnsureTestnetBalance.mockRejectedValue(new Error('Top-up error'));

    await handleBootstrap(mockRequest as Request, mockResponse as Response, mockConfig);

    // Should still complete bootstrap successfully
    expect(mockResponse.json).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalledWith(500);
  });
});

