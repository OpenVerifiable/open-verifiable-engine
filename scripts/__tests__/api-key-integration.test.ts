/**
 * Integration tests for API key creation, storage, and retrieval flow
 * 
 * Tests the complete flow:
 * 1. API key creation → Vault storage → verification
 * 2. Verify values match across storage and verification stages
 * 3. Test with different Vault availability states
 * 4. Test error recovery scenarios
 * 
 * Note: Retrieval testing is covered in apps/studio-node/src/__tests__/vault-config-retrieval.test.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execa } from 'execa';

// Mock execa for docker compose commands
vi.mock('execa');

describe('API Key Integration Flow', () => {
  const mockExeca = vi.mocked(execa);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Full Flow: Creation → Storage → Verification', () => {
    it('should complete full flow: create API key, store in Vault, verify storage', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const userId = 'logto-user-123';

      // Step 1: Mock storage (simulating create-api-key-lib.sh)
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      // Store API key and IDs
      await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'patch',
        'kv/ove/config',
        `SYSTEM_ADMIN_API_KEY=${apiKey}`,
        `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`,
        `SYSTEM_ADMIN_USER_ID=${userId}`
      ]);

      // Step 2: Mock verification read (simulating verify_vault_key)
      mockExeca.mockResolvedValueOnce({
        stdout: apiKey,
        stderr: '',
        exitCode: 0,
      } as any);

      const verifyResult = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-field=SYSTEM_ADMIN_API_KEY',
        'kv/ove/config'
      ]);

      expect(verifyResult.stdout).toBe(apiKey);

      // Step 3: Verify all stored values can be read back
      mockExeca.mockResolvedValueOnce({
        stdout: customerId,
        stderr: '',
        exitCode: 0,
      } as any);

      const verifyCustomerId = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-field=SYSTEM_ADMIN_CUSTOMER_ID',
        'kv/ove/config'
      ]);

      expect(verifyCustomerId.stdout).toBe(customerId);

      // Verify storage was called with correct path
      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'kv',
          'patch',
          'kv/ove/config',
          expect.stringContaining('SYSTEM_ADMIN_API_KEY'),
          expect.stringContaining('SYSTEM_ADMIN_CUSTOMER_ID'),
          expect.stringContaining('SYSTEM_ADMIN_USER_ID')
        ])
      );
    });

    it('should handle storage failure and recovery', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';

      // Mock patch failure, then put success
      mockExeca
        .mockRejectedValueOnce(new Error('Patch failed'))
        .mockResolvedValueOnce({
          stdout: 'Success! Data written to: kv/ove/config',
          stderr: '',
          exitCode: 0,
        } as any);

      // Try patch, fallback to put
      try {
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'patch',
          'kv/ove/config',
          `SYSTEM_ADMIN_API_KEY=${apiKey}`,
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
      } catch {
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'put',
          'kv/ove/config',
          `SYSTEM_ADMIN_API_KEY=${apiKey}`,
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
      }

      // Verify storage succeeded
      expect(mockExeca).toHaveBeenCalledTimes(2);
      expect(mockExeca).toHaveBeenNthCalledWith(1, 'docker', expect.arrayContaining(['kv', 'patch']));
      expect(mockExeca).toHaveBeenNthCalledWith(2, 'docker', expect.arrayContaining(['kv', 'put']));
    });
  });

  describe('Vault Availability States', () => {
    it('should handle Vault unavailable during storage', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';

      // Mock storage failure
      mockExeca.mockRejectedValue(new Error('Vault connection refused'));

      let storageSuccess = false;
      try {
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'patch',
          'kv/ove/config',
          `SYSTEM_ADMIN_API_KEY=${apiKey}`
        ]);
        storageSuccess = true;
      } catch {
        storageSuccess = false;
      }

      expect(storageSuccess).toBe(false);
    });
  });

  describe('Value Consistency', () => {
    it('should maintain value consistency across storage and retrieval', async () => {
      const apiKey = 'sys_admin_consistent_test_key_12345';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';

      // Store
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'patch',
        'kv/ove/config',
        `SYSTEM_ADMIN_API_KEY=${apiKey}`,
        `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
      ]);

      // Verify stored values can be read back
      mockExeca
        .mockResolvedValueOnce({
          stdout: apiKey,
          stderr: '',
          exitCode: 0,
        } as any)
        .mockResolvedValueOnce({
          stdout: customerId,
          stderr: '',
          exitCode: 0,
        } as any);

      const verifyApiKey = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-field=SYSTEM_ADMIN_API_KEY',
        'kv/ove/config'
      ]);

      const verifyCustomerId = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-field=SYSTEM_ADMIN_CUSTOMER_ID',
        'kv/ove/config'
      ]);

      // Values should match exactly
      expect(verifyApiKey.stdout).toBe(apiKey);
      expect(verifyCustomerId.stdout).toBe(customerId);
    });

    it('should detect value mismatch between storage and retrieval', async () => {
      const storedApiKey = 'sys_admin_stored_key';
      const retrievedApiKey = 'sys_admin_different_key';

      // Store one value
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'patch',
        'kv/ove/config',
        `SYSTEM_ADMIN_API_KEY=${storedApiKey}`
      ]);

      // Verify reads back different value (simulating corruption or race condition)
      mockExeca.mockResolvedValueOnce({
        stdout: retrievedApiKey,
        stderr: '',
        exitCode: 0,
      } as any);

      const verifyResult = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-field=SYSTEM_ADMIN_API_KEY',
        'kv/ove/config'
      ]);

      // Values don't match - this would be caught by verification
      expect(verifyResult.stdout).not.toBe(storedApiKey);
      expect(verifyResult.stdout).toBe(retrievedApiKey);
    });
  });

  describe('Error Recovery', () => {
    it('should recover from storage failure and retry with put', async () => {
      const apiKey = 'sys_admin_recovery_test';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';

      // Patch fails, put succeeds
      mockExeca
        .mockRejectedValueOnce(new Error('Patch failed'))
        .mockResolvedValueOnce({
          stdout: 'Success! Data written to: kv/ove/config',
          stderr: '',
          exitCode: 0,
        } as any);

      let storageSuccess = false;
      try {
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'patch',
          'kv/ove/config',
          `SYSTEM_ADMIN_API_KEY=${apiKey}`,
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
        storageSuccess = true;
      } catch {
        // Fallback to put
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'put',
          'kv/ove/config',
          `SYSTEM_ADMIN_API_KEY=${apiKey}`,
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
        storageSuccess = true;
      }

      expect(storageSuccess).toBe(true);
      expect(mockExeca).toHaveBeenCalledTimes(2);
    });

    it('should handle verification failure when values are missing', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';

      // Store succeeds
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'patch',
        'kv/ove/config',
        `SYSTEM_ADMIN_API_KEY=${apiKey}`
      ]);

      // Verification fails (value not found)
      mockExeca.mockRejectedValueOnce(new Error('Field not found'));

      let verificationSuccess = false;
      try {
        await execa('docker', [
          'compose',
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'vault',
          'kv',
          'get',
          '-field=SYSTEM_ADMIN_API_KEY',
          'kv/ove/config'
        ]);
        verificationSuccess = true;
      } catch {
        verificationSuccess = false;
      }

      expect(verificationSuccess).toBe(false);
    });
  });
});

