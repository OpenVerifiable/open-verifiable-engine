import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ensureTestnetBalance, ensureBalance, isInsufficientBalanceError } from '../utils/token-topup.js';
import type { CheqdStudioClient } from '@ove/studio-client';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('token-topup', () => {
  let mockStudioClient: CheqdStudioClient;
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    mockStudioClient = {
      getHeaders: vi.fn().mockResolvedValue({
        json: {
          'Content-Type': 'application/json',
          'customer-id': 'customer-123',
        },
      }),
    } as CheqdStudioClient;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('isInsufficientBalanceError', () => {
    it('should detect insufficient balance errors', () => {
      expect(isInsufficientBalanceError(new Error('insufficient funds'))).toBe(true);
      expect(isInsufficientBalanceError(new Error('Insufficient balance'))).toBe(true);
      expect(isInsufficientBalanceError(new Error('not enough tokens'))).toBe(true);
      expect(isInsufficientBalanceError(new Error('balance too low'))).toBe(true);
      expect(isInsufficientBalanceError(new Error('low balance'))).toBe(true);
    });

    it('should not detect non-balance errors', () => {
      expect(isInsufficientBalanceError(new Error('network error'))).toBe(false);
      expect(isInsufficientBalanceError(new Error('authentication failed'))).toBe(false);
      expect(isInsufficientBalanceError(null)).toBe(false);
      expect(isInsufficientBalanceError(undefined)).toBe(false);
    });

    it('should handle string errors', () => {
      expect(isInsufficientBalanceError('insufficient funds')).toBe(true);
      expect(isInsufficientBalanceError('some other error')).toBe(false);
    });
  });

  describe('ensureTestnetBalance', () => {
    it('should return early if top-up is disabled', async () => {
      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: false,
        }
      );

      expect(result.hasMinimumBalance).toBe(true);
      expect(result.currentBalance).toBe('0');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should return early if top-up is not explicitly enabled', async () => {
      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          // enableTopUp not set
        }
      );

      expect(result.hasMinimumBalance).toBe(true);
      expect(result.currentBalance).toBe('0');
    });

    it('should get account info and check balance', async () => {
      // Mock account info response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: 'cheqd1testnet123',
            mainnet: 'cheqd1mainnet123',
          },
        }),
      });

      // Mock balance check response (sufficient balance)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '2000000000000' }, // 2000 CHEQ
          ],
        }),
      });

      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          minimumBalance: 1000,
        }
      );

      expect(result.hasMinimumBalance).toBe(true);
      expect(result.currentBalance).toBe('2000000000000');
      expect(result.address).toBe('cheqd1testnet123');
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should request tokens from faucet if balance is low', async () => {
      // Mock account info response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: 'cheqd1testnet123',
          },
        }),
      });

      // Mock balance check response (low balance)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '100000000' }, // 0.1 CHEQ (below minimum)
          ],
        }),
      });

      // Mock faucet response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success',
      });

      // Use fake timers to avoid waiting
      vi.useFakeTimers();
      const resultPromise = ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          minimumBalance: 1000,
          faucetUri: 'https://faucet.example.com/credit',
        }
      );

      // Fast-forward time
      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      expect(result.hasMinimumBalance).toBe(true);
      expect(result.currentBalance).toBe('100000000');
      expect(result.address).toBe('cheqd1testnet123');
      expect(mockFetch).toHaveBeenCalledTimes(3);
      
      // Verify faucet was called with correct parameters
      const faucetCall = mockFetch.mock.calls[2];
      expect(faucetCall[0]).toBe('https://faucet.example.com/credit');
      expect(faucetCall[1]?.method).toBe('POST');
      const faucetBody = JSON.parse(faucetCall[1]?.body as string);
      expect(faucetBody.address).toBe('cheqd1testnet123');
      expect(faucetBody.name).toBe('Test User');
      expect(faucetBody.email).toBe('test@example.com');
      expect(faucetBody.denom).toBe('ncheq');
    });

    it('should handle faucet failure gracefully', async () => {
      // Mock account info response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: 'cheqd1testnet123',
          },
        }),
      });

      // Mock balance check response (low balance)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '100000000' },
          ],
        }),
      });

      // Mock faucet failure
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Faucet error',
      });

      vi.useFakeTimers();
      const resultPromise = ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          minimumBalance: 1000,
        }
      );

      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      expect(result.hasMinimumBalance).toBe(false);
      expect(result.currentBalance).toBe('100000000');
    });

    it('should handle missing account info', async () => {
      // Mock account info failure
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Not found',
      });

      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
        }
      );

      expect(result.hasMinimumBalance).toBe(false);
      expect(result.currentBalance).toBe('0');
    });

    it('should handle missing testnet address', async () => {
      // Mock account info response without testnet address
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            mainnet: 'cheqd1mainnet123',
            // testnet missing
          },
        }),
      });

      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
        }
      );

      expect(result.hasMinimumBalance).toBe(false);
      expect(result.currentBalance).toBe('0');
    });

    it('should handle balance check failure', async () => {
      // Mock account info response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: 'cheqd1testnet123',
          },
        }),
      });

      // Mock balance check failure
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const result = await ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          minimumBalance: 1000,
        }
      );

      // Should have called account endpoint and balance check
      // Balance check fails, so it won't call faucet (balance is treated as 0, which is below minimum)
      // But the function will still try to call faucet since balance is below minimum
      expect(mockFetch).toHaveBeenCalledTimes(3); // account, balance check, faucet
      expect(result.hasMinimumBalance).toBe(false);
    });

    it('should use environment variables for configuration', async () => {
      process.env.TESTNET_RPC_URL = 'https://custom-rpc.example.com';
      process.env.FAUCET_URI = 'https://custom-faucet.example.com';
      process.env.TESTNET_MINIMUM_BALANCE = '2000';

      // Mock account info response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: 'cheqd1testnet123',
          },
        }),
      });

      // Mock balance check response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '500000000000' }, // 500 CHEQ (below 2000 minimum)
          ],
        }),
      });

      // Mock faucet response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success',
      });

      vi.useFakeTimers();
      const resultPromise = ensureTestnetBalance(
        'customer-123',
        'Test User',
        'test@example.com',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
        }
      );

      await vi.runAllTimersAsync();
      await resultPromise;
      vi.useRealTimers();

      // Verify custom RPC URL was used
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toContain('custom-rpc.example.com');

      // Verify custom faucet URL was used
      const faucetCall = mockFetch.mock.calls[2];
      expect(faucetCall[0]).toBe('https://custom-faucet.example.com');
    });
  });
});

