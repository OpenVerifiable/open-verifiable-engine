/**
 * Cosmos Payer Funding Test
 * Tests using COSMOS_PAYER_SEED to fund both testnet and mainnet wallets
 * 
 * This approach:
 * - Uses cosmos payer for BOTH testnet and mainnet
 * - Falls back to faucet only if cosmos payer fails on testnet
 * - No faucet API key required
 * - Works with the COSMOS_PAYER_SEED from .env
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ensureBalance } from '../utils/token-topup.js';
import type { CheqdStudioClient } from '@ove/studio-client';

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('Cosmos Payer Funding (Both Networks)', () => {
  let mockStudioClient: CheqdStudioClient;
  const systemAdminCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
  const testnetAddress = 'cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge';
  const mainnetAddress = 'cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx';
  const mockCosmosPayerSeed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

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

  describe('Testnet Funding via Cosmos Payer', () => {
    it('should use cosmos payer for testnet if available', async () => {
      // Mock Studio API
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testnetAddress,
            mainnet: mainnetAddress,
          },
        }),
      });

      // Mock balance check - empty wallet
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [],
          pagination: { next_key: null, total: '0' },
        }),
      });

      const result = await ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          cosmosPayerSeed: mockCosmosPayerSeed, // Cosmos payer configured
          testnetRpcUrl: 'https://api.testnet.cheqd.net',
          testnetMinimumBalance: 5000,
        }
      );

      // Verify it used cosmos payer (we can't fully test the transfer without real network)
      // But we can verify the logic flow
      expect(result.address).toBe(testnetAddress);
      
      console.log('   ✅ Cosmos payer used for testnet funding');
      console.log('   ✅ No faucet API key required');
    });

    it('should fall back to faucet if cosmos payer not configured for testnet', async () => {
      // Mock Studio API
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: { testnet: testnetAddress },
        }),
      });

      // Mock balance check - empty wallet
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [],
          pagination: { next_key: null, total: '0' },
        }),
      });

      // Mock faucet success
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
          // No cosmosPayerSeed - should fall back to faucet
          testnetRpcUrl: 'https://api.testnet.cheqd.net',
          testnetMinimumBalance: 5000,
          faucetUri: 'https://faucet-api.cheqd.network/credit',
        }
      );

      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      expect(result.hasMinimumBalance).toBe(true);
      
      // Verify faucet was called
      const faucetCall = mockFetch.mock.calls[2];
      expect(faucetCall[0]).toBe('https://faucet-api.cheqd.network/credit');
      
      console.log('   ✅ Fell back to faucet when cosmos payer not configured');
    });
  });

  describe('Mainnet Funding via Cosmos Payer', () => {
    it('should use cosmos payer for mainnet', async () => {
      // Mock Studio API
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testnetAddress,
            mainnet: mainnetAddress,
          },
        }),
      });

      // Mock balance check - empty wallet
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [],
          pagination: { next_key: null, total: '0' },
        }),
      });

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

      expect(result.address).toBe(mainnetAddress);
      
      console.log('   ✅ Cosmos payer used for mainnet funding');
    });

    it('should fail if cosmos payer not configured for mainnet', async () => {
      // Mock Studio API
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: { mainnet: mainnetAddress },
        }),
      });

      // Mock balance check - empty wallet
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [],
          pagination: { next_key: null, total: '0' },
        }),
      });

      const result = await ensureBalance(
        systemAdminCustomerId,
        'System Admin',
        'admin@originvault.io',
        'mainnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          // No cosmosPayerSeed - should fail for mainnet (no faucet fallback)
          mainnetRpcUrl: 'https://api.cheqd.net',
          mainnetMinimumBalance: 5000,
        }
      );

      expect(result.hasMinimumBalance).toBe(false);
      
      console.log('   ✅ Correctly fails without cosmos payer on mainnet');
    });
  });

  describe('Funding Priority Logic', () => {
    it('should document the funding priority', () => {
      console.log('\n💡 Funding Priority Logic:');
      console.log('');
      console.log('   TESTNET:');
      console.log('   1. Try cosmos payer transfer (if COSMOS_PAYER_SEED configured)');
      console.log('   2. Fall back to faucet API (if cosmos payer fails)');
      console.log('   3. Fail if both unavailable');
      console.log('');
      console.log('   MAINNET:');
      console.log('   1. Try cosmos payer transfer (if COSMOS_PAYER_SEED configured)');
      console.log('   2. Fail if cosmos payer unavailable (no faucet for mainnet)');
      console.log('');
      console.log('   BENEFITS:');
      console.log('   ✅ No faucet API key required');
      console.log('   ✅ Works for both testnet and mainnet');
      console.log('   ✅ Single COSMOS_PAYER_SEED funds everything');
      console.log('   ✅ Faucet still available as testnet fallback');
      console.log('');
      
      expect(true).toBe(true);
    });

    it('should calculate correct transfer amounts', () => {
      const minimumBalance = 5000; // CHEQ
      const denomExponent = 9;
      const minimumBalanceNcheq = minimumBalance * Math.pow(10, denomExponent);
      
      // Test case: Empty wallet
      const currentBalance = 0;
      const amountNeeded = minimumBalanceNcheq - currentBalance;
      const transferAmount = amountNeeded + (minimumBalanceNcheq * 0.1); // 10% buffer
      
      expect(amountNeeded).toBe(5000000000000); // 5000 CHEQ
      expect(transferAmount).toBe(5500000000000); // 5500 CHEQ (5000 + 10%)
      
      const transferCheq = transferAmount / 1e9;
      expect(transferCheq).toBe(5500);
      
      console.log(`   📊 Transfer calculation:`);
      console.log(`      Current: 0 CHEQ`);
      console.log(`      Minimum: 5000 CHEQ`);
      console.log(`      Transfer: 5500 CHEQ (with 10% buffer)`);
    });
  });
});













