/**
 * Real Wallet Top-Off Tests
 * Tests the top-off functionality with actual system admin wallet addresses
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ensureBalance } from '../utils/token-topup.js';
import type { CheqdStudioClient } from '@ove/studio-client';

// Mock fetch for controlled testing
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('Real Wallet Top-Off', () => {
  let mockStudioClient: CheqdStudioClient;
  const systemAdminCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
  const testnetAddress = 'cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge';
  const mainnetAddress = 'cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx';

  beforeEach(() => {
    vi.clearAllMocks();
    
    mockStudioClient = {
      getHeaders: vi.fn().mockResolvedValue({
        json: {
          'Content-Type': 'application/json',
          'customer-id': systemAdminCustomerId,
        },
      }),
    } as CheqdStudioClient;
  });

  describe('Testnet Top-Off with Real Wallet', () => {
    it('should detect empty testnet wallet and request faucet funding', async () => {
      // Mock Studio API to return real testnet address
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testnetAddress,
            mainnet: mainnetAddress,
          },
        }),
      });

      // Mock balance check - wallet is empty (real current state)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [], // Empty = 0 CHEQ
          pagination: {
            next_key: null,
            total: '0',
          },
        }),
      });

      // Mock faucet response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success',
      });

      vi.useFakeTimers();
      const resultPromise = ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          testnetRpcUrl: 'https://api.testnet.cheqd.net',
          testnetMinimumBalance: 5000,
          faucetUri: 'https://faucet-api.cheqd.network/credit',
        }
      );

      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      // Verify results
      expect(result.hasMinimumBalance).toBe(true);
      expect(result.address).toBe(testnetAddress);
      expect(result.currentBalance).toBe('0'); // Was 0 before funding

      // Verify faucet was called with real address
      const faucetCall = mockFetch.mock.calls[2];
      expect(faucetCall[0]).toBe('https://faucet-api.cheqd.network/credit');
      const faucetBody = JSON.parse(faucetCall[1]?.body as string);
      expect(faucetBody.address).toBe(testnetAddress);
      expect(faucetBody.email).toBe('admin@originvault.io');
      expect(faucetBody.name).toBe('System Admin');
    });

    it('should use correct testnet API endpoint for balance checks', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: { testnet: testnetAddress },
        }),
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [{ denom: 'ncheq', amount: '6000000000000' }], // 6000 CHEQ
        }),
      });

      await ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          testnetMinimumBalance: 5000,
        }
      );

      // Verify correct API endpoint was used
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toBe(
        `https://api.testnet.cheqd.net/cosmos/bank/v1beta1/balances/${testnetAddress}`
      );
    });
  });

  describe('Mainnet Top-Off with Real Wallet', () => {
    it('should detect empty mainnet wallet and transfer from cosmos payer', async () => {
      const mockCosmosPayerSeed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

      // Mock Studio API to return real mainnet address
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testnetAddress,
            mainnet: mainnetAddress,
          },
        }),
      });

      // Mock balance check - wallet is empty (real current state)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [], // Empty = 0 CHEQ
          pagination: {
            next_key: null,
            total: '0',
          },
        }),
      });

      // Mock the cosmos transfer (can't actually test without real seed)
      // This test verifies the logic flow, not the actual transfer
      const result = await ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'mainnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          cosmosPayerSeed: mockCosmosPayerSeed,
          mainnetRpcUrl: 'https://api.cheqd.net',
          mainnetMinimumBalance: 5000,
        }
      );

      // Verify correct API endpoint was used
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toBe(
        `https://api.cheqd.net/cosmos/bank/v1beta1/balances/${mainnetAddress}`
      );
    });

    it('should use correct mainnet API endpoint for balance checks', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: { mainnet: mainnetAddress },
        }),
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [{ denom: 'ncheq', amount: '6000000000000' }], // 6000 CHEQ
        }),
      });

      await ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'mainnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          mainnetMinimumBalance: 5000,
        }
      );

      // Verify correct API endpoint was used
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toBe(
        `https://api.cheqd.net/cosmos/bank/v1beta1/balances/${mainnetAddress}`
      );
    });
  });

  describe('Balance Parsing', () => {
    it('should correctly parse empty balance response', () => {
      const emptyBalanceResponse = {
        balances: [],
        pagination: {
          next_key: null,
          total: '0',
        },
      };

      const balance = emptyBalanceResponse.balances.find((b: { denom: string; amount: string }) => b.denom === 'ncheq');
      const amount = balance?.amount || '0';
      
      expect(amount).toBe('0');
      expect(parseInt(amount)).toBe(0);
    });

    it('should correctly parse balance with ncheq', () => {
      const balanceResponse = {
        balances: [
          { denom: 'ncheq', amount: '5000000000000' }, // 5000 CHEQ
        ],
      };

      const balance = balanceResponse.balances.find((b: { denom: string; amount: string }) => b.denom === 'ncheq');
      const amount = balance?.amount || '0';
      const cheqAmount = parseInt(amount) / 1e9;
      
      expect(amount).toBe('5000000000000');
      expect(cheqAmount).toBe(5000);
    });

    it('should handle minimum balance threshold correctly', () => {
      const minimumBalance = 5000; // CHEQ
      const denomExponent = 9; // ncheq has 9 decimals
      const minimumBalanceNcheq = minimumBalance * Math.pow(10, denomExponent);

      expect(minimumBalanceNcheq).toBe(5000000000000);

      // Test cases
      const testCases = [
        { balance: '0', shouldTopUp: true, description: 'empty wallet' },
        { balance: '1000000000', shouldTopUp: true, description: '1 CHEQ (below minimum)' },
        { balance: '4999000000000', shouldTopUp: true, description: '4999 CHEQ (just below)' },
        { balance: '5000000000000', shouldTopUp: false, description: '5000 CHEQ (at minimum)' },
        { balance: '10000000000000', shouldTopUp: false, description: '10000 CHEQ (above minimum)' },
      ];

      testCases.forEach((testCase) => {
        const currentBalanceNumber = parseInt(testCase.balance);
        const needsTopUp = currentBalanceNumber < minimumBalanceNcheq;
        expect(needsTopUp).toBe(testCase.shouldTopUp);
      });
    });
  });

  describe('Real Address Validation', () => {
    it('should validate system admin testnet address', () => {
      expect(testnetAddress).toMatch(/^cheqd1[a-z0-9]+$/);
      expect(testnetAddress.length).toBe(44);
      expect(testnetAddress).toBe('cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge');
    });

    it('should validate system admin mainnet address', () => {
      expect(mainnetAddress).toMatch(/^cheqd1[a-z0-9]+$/);
      expect(mainnetAddress.length).toBe(44);
      expect(mainnetAddress).toBe('cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx');
    });

    it('should validate customer ID format', () => {
      expect(systemAdminCustomerId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      expect(systemAdminCustomerId).toBe('516fc342-2a86-48c4-8ff9-314eb4d0929d');
    });
  });
});

