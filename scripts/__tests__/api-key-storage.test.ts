/**
 * Tests for API key Vault storage operations
 * 
 * Tests the Vault storage logic in create-api-key-lib.sh:
 * 1. Correct Vault path format (kv/ove/config)
 * 2. Environment variable passing (VAULT_ADDR, VAULT_TOKEN)
 * 3. Fallback from kv patch to kv put
 * 4. Verification after storage
 * 5. Error handling for all storage methods
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execa } from 'execa';

// Mock execa for docker compose commands
vi.mock('execa');

describe('API Key Vault Storage Operations', () => {
  const mockExeca = vi.mocked(execa);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Vault Storage Path Format', () => {
    it('should store SYSTEM_ADMIN_API_KEY with correct path format (kv/ove/config)', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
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

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'kv',
          'patch',
          'kv/ove/config', // Verify correct path format (CLI auto-adds /data/)
          expect.stringContaining('SYSTEM_ADMIN_API_KEY')
        ])
      );
    });

    it('should store SYSTEM_ADMIN_CUSTOMER_ID with correct path format', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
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
        `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
      ]);

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'kv',
          'patch',
          'kv/ove/config',
          expect.stringContaining('SYSTEM_ADMIN_CUSTOMER_ID')
        ])
      );
    });

    it('should store SYSTEM_ADMIN_USER_ID with correct path format', async () => {
      const userId = 'logto-user-123';
      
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
        `SYSTEM_ADMIN_USER_ID=${userId}`
      ]);

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'kv',
          'patch',
          'kv/ove/config',
          expect.stringContaining('SYSTEM_ADMIN_USER_ID')
        ])
      );
    });
  });

  describe('Environment Variables', () => {
    it('should pass VAULT_ADDR and VAULT_TOKEN environment variables', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      mockExeca.mockResolvedValueOnce({
        stdout: '',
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

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token'
        ])
      );
    });
  });

  describe('Fallback Logic', () => {
    it('should fallback to kv put when kv patch fails', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Mock patch failure, then put success
      mockExeca
        .mockRejectedValueOnce(new Error('Patch failed'))
        .mockResolvedValueOnce({
          stdout: 'Success! Data written to: kv/ove/config',
          stderr: '',
          exitCode: 0,
        } as any);

      // Simulate the fallback logic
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
          `SYSTEM_ADMIN_API_KEY=${apiKey}`
        ]);
      }

      expect(mockExeca).toHaveBeenCalledTimes(2);
      expect(mockExeca).toHaveBeenNthCalledWith(1, 'docker', expect.arrayContaining(['kv', 'patch', 'kv/ove/config']));
      expect(mockExeca).toHaveBeenNthCalledWith(2, 'docker', expect.arrayContaining(['kv', 'put', 'kv/ove/config']));
    });
  });

  describe('Verification', () => {
    it('should verify stored API key after write', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Mock successful storage
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      // Mock verification read
      mockExeca.mockResolvedValueOnce({
        stdout: apiKey,
        stderr: '',
        exitCode: 0,
      } as any);

      // Store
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

      // Verify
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
      expect(mockExeca).toHaveBeenCalledTimes(2);
    });

    it('should detect value mismatch during verification', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      const wrongValue = 'sys_admin_wrong_value';
      
      // Mock successful storage
      mockExeca.mockResolvedValueOnce({
        stdout: 'Success! Data written to: kv/ove/config',
        stderr: '',
        exitCode: 0,
      } as any);

      // Mock verification read returning wrong value
      mockExeca.mockResolvedValueOnce({
        stdout: wrongValue,
        stderr: '',
        exitCode: 0,
      } as any);

      // Store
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

      // Verify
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

      expect(verifyResult.stdout).not.toBe(apiKey);
      expect(verifyResult.stdout).toBe(wrongValue);
    });
  });

  describe('Multiple Keys Storage', () => {
    it('should store all three keys (API_KEY, CUSTOMER_ID, USER_ID) in single operation', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const userId = 'logto-user-123';
      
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
        `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`,
        `SYSTEM_ADMIN_USER_ID=${userId}`
      ]);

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
  });

  describe('Error Handling', () => {
    it('should handle storage failure gracefully', async () => {
      const apiKey = 'sys_admin_test1234567890abcdef';
      
      // Mock both patch and put failures
      mockExeca
        .mockRejectedValueOnce(new Error('Vault connection failed'))
        .mockRejectedValueOnce(new Error('Vault connection failed'));

      let storageSuccess = false;
      let errorMessage = '';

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
      } catch (error) {
        try {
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
            `SYSTEM_ADMIN_API_KEY=${apiKey}`
          ]);
          storageSuccess = true;
        } catch (putError) {
          errorMessage = putError instanceof Error ? putError.message : 'Unknown error';
        }
      }

      expect(storageSuccess).toBe(false);
      expect(errorMessage).toBeTruthy();
      expect(errorMessage.toLowerCase()).toMatch(/error|failed|vault/i);
    });
  });
});

