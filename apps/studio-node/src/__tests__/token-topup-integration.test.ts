/**
 * Integration tests for Token Top-Up System
 * Tests the full flow of creating a testnet wallet and funding it via faucet
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DirectSecp256k1HdWallet } from '@cosmjs/proto-signing';
import { ensureBalance } from '../utils/token-topup.js';
import type { CheqdStudioClient } from '@ove/studio-client';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe.skipIf(process.env.SKIP_INTEGRATION_TESTS === 'true')('Token Top-Up Integration', () => {
  let mockStudioClient: CheqdStudioClient;
  let testWallet: DirectSecp256k1HdWallet;
  let testAddress: string;
  const originalEnv = process.env;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };

    // Create a testnet wallet for testing
    testWallet = await DirectSecp256k1HdWallet.generate(12);
    const [account] = await testWallet.getAccounts();
    testAddress = account.address;

    mockStudioClient = {
      getHeaders: vi.fn().mockResolvedValue({
        json: {
          'Content-Type': 'application/json',
          'customer-id': 'test-customer-integration',
        },
      }),
    } as CheqdStudioClient;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Testnet Wallet Creation and Funding', () => {
    it('should create a testnet wallet and fund it via faucet', async () => {
      // Mock Studio API account endpoint to return our test wallet address
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testAddress,
            mainnet: '', // Not needed for testnet test
          },
        }),
      });

      // Mock balance check - wallet has low balance (below minimum)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '100000000' }, // 0.1 CHEQ (below 5000 minimum)
          ],
        }),
      });

      // Mock faucet API response - successful funding
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success',
      });

      // Use fake timers to avoid waiting
      vi.useFakeTimers();

      const resultPromise = ensureBalance(
        'test-customer-integration',
        'Integration Test User',
        'test@integration.example.com',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          testnetRpcUrl: process.env.TESTNET_RPC_URL || 'https://rpc.testnet.cheqd.net',
          testnetMinimumBalance: 5000, // 5000 CHEQ minimum
          faucetUri: process.env.FAUCET_URI || 'https://faucet-api.cheqd.network/credit',
        }
      );

      // Fast-forward time
      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      // Verify results
      expect(result.hasMinimumBalance).toBe(true);
      expect(result.address).toBe(testAddress);
      expect(result.currentBalance).toBe('100000000');

      // Verify API calls were made correctly
      expect(mockFetch).toHaveBeenCalledTimes(3);

      // Verify account info was fetched
      const accountCall = mockFetch.mock.calls[0];
      expect(accountCall[0]).toBe('http://studio:3000/account');
      expect(accountCall[1]?.method).toBe('GET');
      expect(accountCall[1]?.headers['customer-id']).toBe('test-customer-integration');

      // Verify balance was checked
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toContain(`/cosmos/bank/v1beta1/balances/${testAddress}`);

      // Verify faucet was called with correct parameters
      const faucetCall = mockFetch.mock.calls[2];
      expect(faucetCall[0]).toBe(process.env.FAUCET_URI || 'https://faucet-api.cheqd.network/credit');
      expect(faucetCall[1]?.method).toBe('POST');
      expect(faucetCall[1]?.headers['Content-Type']).toBe('application/json');

      const faucetBody = JSON.parse(faucetCall[1]?.body as string);
      expect(faucetBody.address).toBe(testAddress);
      expect(faucetBody.name).toBe('Integration Test User');
      expect(faucetBody.email).toBe('test@integration.example.com');
      expect(faucetBody.denom).toBe('ncheq');
      expect(faucetBody.company).toBe('Requested via Studio Node');
    });

    it('should skip top-up if balance is already sufficient', async () => {
      // Mock Studio API account endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testAddress,
          },
        }),
      });

      // Mock balance check - wallet has sufficient balance
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '10000000000000' }, // 10000 CHEQ (above 5000 minimum)
          ],
        }),
      });

      const result = await ensureBalance(
        'test-customer-integration',
        'Integration Test User',
        'test@integration.example.com',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          testnetRpcUrl: 'https://rpc.testnet.cheqd.net',
          testnetMinimumBalance: 5000,
        }
      );

      // Verify results
      expect(result.hasMinimumBalance).toBe(true);
      expect(result.address).toBe(testAddress);
      expect(result.currentBalance).toBe('10000000000000');

      // Verify only account and balance checks were made (no faucet call)
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should handle faucet failure gracefully', async () => {
      // Mock Studio API account endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testAddress,
          },
        }),
      });

      // Mock balance check - low balance
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '100000000' }, // 0.1 CHEQ
          ],
        }),
      });

      // Mock faucet failure
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: async () => 'Faucet temporarily unavailable',
      });

      vi.useFakeTimers();
      const resultPromise = ensureBalance(
        'test-customer-integration',
        'Integration Test User',
        'test@integration.example.com',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
          testnetRpcUrl: 'https://rpc.testnet.cheqd.net',
          testnetMinimumBalance: 5000,
          faucetUri: 'https://faucet-api.cheqd.network/credit',
        }
      );

      await vi.runAllTimersAsync();
      const result = await resultPromise;
      vi.useRealTimers();

      // Verify failure is handled gracefully
      expect(result.hasMinimumBalance).toBe(false);
      expect(result.address).toBe(testAddress);
      expect(result.currentBalance).toBe('100000000');
    });

    it('should use environment variables for configuration', async () => {
      process.env.TESTNET_RPC_URL = 'https://custom-testnet-rpc.example.com';
      process.env.FAUCET_URI = 'https://custom-faucet.example.com/credit';
      process.env.TESTNET_MINIMUM_BALANCE = '10000';

      // Mock Studio API account endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          paymentAccount: {
            testnet: testAddress,
          },
        }),
      });

      // Mock balance check - sufficient balance
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          balances: [
            { denom: 'ncheq', amount: '15000000000000' }, // 15000 CHEQ
          ],
        }),
      });

      const result = await ensureBalance(
        'test-customer-integration',
        'Integration Test User',
        'test@integration.example.com',
        'testnet',
        {
          studioClient: mockStudioClient,
          studioUrl: 'http://studio:3000',
          enableTopUp: true,
        }
      );

      expect(result.hasMinimumBalance).toBe(true);

      // Verify custom RPC URL was used
      const balanceCall = mockFetch.mock.calls[1];
      expect(balanceCall[0]).toContain('custom-testnet-rpc.example.com');
    });

    it('should create unique wallets for each test', async () => {
      // Create two separate wallets
      const wallet1 = await DirectSecp256k1HdWallet.generate(12);
      const wallet2 = await DirectSecp256k1HdWallet.generate(12);
      const [account1] = await wallet1.getAccounts();
      const [account2] = await wallet2.getAccounts();

      // Verify they are different addresses
      expect(account1.address).not.toBe(account2.address);
      // DirectSecp256k1HdWallet generates standard Cosmos addresses (cosmos1 prefix)
      expect(account1.address).toMatch(/^cosmos1/);
      expect(account2.address).toMatch(/^cosmos1/);
    });
  });

  describe('Wallet Address Validation', () => {
    it('should generate valid Cosmos addresses', async () => {
      const wallet = await DirectSecp256k1HdWallet.generate(12);
      const [account] = await wallet.getAccounts();

      // DirectSecp256k1HdWallet generates standard Cosmos addresses (cosmos1 prefix)
      // These can be used on Cheqd network as they use the same address format
      expect(account.address).toMatch(/^cosmos1[a-z0-9]{38}$/);
      expect(account.address.length).toBe(45); // Standard Cosmos address length
    });

    it('should generate consistent addresses from same mnemonic', async () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      
      const wallet1 = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic);
      const wallet2 = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic);
      
      const [account1] = await wallet1.getAccounts();
      const [account2] = await wallet2.getAccounts();

      expect(account1.address).toBe(account2.address);
    });
  });
});

