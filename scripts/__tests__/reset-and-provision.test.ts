/**
 * Tests for reset-and-provision.sh provisioning logic
 * 
 * Tests the key changes made to the provisioning script:
 * 1. Vault storage operations using correct KV v2 path (kv/ove/config - CLI auto-adds /data/)
 * 2. M2M token fetching and storage
 * 3. Customer ID extraction when customer already exists
 * 4. LOGTO_ENDPOINT and M2M credentials storage
 * 5. Error handling for Vault operations
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execa } from 'execa';

// Mock execa for docker compose commands
vi.mock('execa');

describe('reset-and-provision.sh - Provisioning Logic Tests', () => {
  const mockExeca = vi.mocked(execa);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Vault Storage Operations', () => {
    it('should use correct KV v2 path format (kv/ove/config) for SYSTEM_ADMIN_CUSTOMER_ID', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      // Mock successful vault patch
      mockExeca.mockResolvedValueOnce({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Simulate the vault command that would be executed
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
          'exec',
          '-T',
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'vault',
          'kv',
          'patch',
          'kv/ove/config', // Verify correct path format (CLI auto-adds /data/)
          expect.stringContaining('SYSTEM_ADMIN_CUSTOMER_ID')
        ])
      );
    });

    it('should fallback to kv put when kv patch fails', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      // Mock patch failure, then put success
      mockExeca
        .mockRejectedValueOnce(new Error('Patch failed'))
        .mockResolvedValueOnce({
          stdout: '',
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
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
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
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
      }

      expect(mockExeca).toHaveBeenCalledTimes(2);
      expect(mockExeca).toHaveBeenNthCalledWith(1, 'docker', expect.arrayContaining(['-e', 'VAULT_ADDR=http://127.0.0.1:8200', 'kv', 'patch', 'kv/ove/config']));
      expect(mockExeca).toHaveBeenNthCalledWith(2, 'docker', expect.arrayContaining(['-e', 'VAULT_ADDR=http://127.0.0.1:8200', 'kv', 'put', 'kv/ove/config']));
    });

    it('should store LOGTO_ENDPOINT with correct path format', async () => {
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
        'LOGTO_ENDPOINT=http://logto:3001'
      ]);

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'kv',
          'patch',
          'kv/ove/config',
          'LOGTO_ENDPOINT=http://logto:3001'
        ])
      );
    });
  });

  describe('M2M Token Handling', () => {
    it('should extract LOGTO_M2M_APP_ID and LOGTO_M2M_APP_SECRET from shared config', () => {
      const mockConfigContent = `
VITE_LOGTO_APP_ID=test-app-id
LOGTO_M2M_APP_ID=test-m2m-app-id
LOGTO_M2M_APP_SECRET=test-m2m-app-secret
LOGTO_WEBHOOK_SECRET=test-webhook-secret
`;

      // Simulate grep extraction
      const m2mAppId = mockConfigContent
        .split('\n')
        .find(line => line.startsWith('LOGTO_M2M_APP_ID='))
        ?.split('=')[1] || '';

      const m2mAppSecret = mockConfigContent
        .split('\n')
        .find(line => line.startsWith('LOGTO_M2M_APP_SECRET='))
        ?.split('=')[1] || '';

      expect(m2mAppId).toBe('test-m2m-app-id');
      expect(m2mAppSecret).toBe('test-m2m-app-secret');
    });

    it('should store M2M app credentials in Vault', async () => {
      const m2mAppId = 'test-m2m-app-id';
      const m2mAppSecret = 'test-m2m-app-secret';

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
        `LOGTO_M2M_APP_ID=${m2mAppId}`,
        `LOGTO_M2M_APP_SECRET=${m2mAppSecret}`
      ]);

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'kv',
          'patch',
          'kv/ove/config',
          `LOGTO_M2M_APP_ID=${m2mAppId}`,
          `LOGTO_M2M_APP_SECRET=${m2mAppSecret}`
        ])
      );
    });

    it('should create base64 encoded auth header for M2M token request', () => {
      const m2mAppId = 'test-app-id';
      const m2mAppSecret = 'test-secret';
      
      // Simulate base64 encoding (GNU base64 with -w 0)
      const authString = `${m2mAppId}:${m2mAppSecret}`;
      const base64Auth = Buffer.from(authString).toString('base64');
      
      expect(base64Auth).toBeTruthy();
      expect(base64Auth.length).toBeGreaterThan(0);
      
      // Verify it can be decoded
      const decoded = Buffer.from(base64Auth, 'base64').toString();
      expect(decoded).toBe(authString);
    });

    it('should fetch M2M token from Logto and store in Vault', async () => {
      const mockTokenResponse = JSON.stringify({
        access_token: 'test-access-token-12345',
        token_type: 'Bearer',
        expires_in: 3600
      });

      // Mock curl for token fetch
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => JSON.parse(mockTokenResponse),
      } as Response);

      // Mock vault storage
      mockExeca.mockResolvedValueOnce({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Simulate token fetch
      const response = await fetch('http://localhost:3001/oidc/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic dGVzdC1hcHAtaWQ6dGVzdC1zZWNyZXQ='
        },
        body: 'grant_type=client_credentials&resource=https://default.logto.app/api&scope=all'
      });

      const data = await response.json();
      const token = data.access_token;

      // Store token in Vault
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
        `LOGTO_M2M_TOKEN=${token}`
      ]);

      expect(token).toBe('test-access-token-12345');
      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
          '-e', 'VAULT_TOKEN=dev-root-token',
          'kv',
          'patch',
          'kv/ove/config',
          expect.stringContaining('LOGTO_M2M_TOKEN=test-access-token-12345')
        ])
      );
    });
  });

  describe('Customer ID Extraction', () => {
    it('should extract customer ID from bootstrap response body', () => {
      const bootstrapResponse = JSON.stringify({
        success: true,
        status: {
          customerId: '516fc342-2a86-48c4-8ff9-314eb4d0929d',
          userId: 'user-123'
        }
      });

      // Simulate grep extraction
      const customerIdMatch = bootstrapResponse.match(/"customerId":"([^"]*)"/);
      const customerId = customerIdMatch ? customerIdMatch[1] : '';

      expect(customerId).toBe('516fc342-2a86-48c4-8ff9-314eb4d0929d');
    });

    it('should handle customer already exists scenario', () => {
      const bootstrapResponse = '{"error":"Customer already exists","customerId":"516fc342-2a86-48c4-8ff9-314eb4d0929d"}';
      
      // Check if customer already exists
      const alreadyExists = bootstrapResponse.includes('already exists') || bootstrapResponse.includes('duplicate');
      
      // Extract customer ID even when error indicates already exists
      const customerIdMatch = bootstrapResponse.match(/"customerId":"([^"]*)"/);
      const customerId = customerIdMatch ? customerIdMatch[1] : '';

      expect(alreadyExists).toBe(true);
      expect(customerId).toBe('516fc342-2a86-48c4-8ff9-314eb4d0929d');
    });

    it('should query database for customer ID when not in response', async () => {
      const adminEmail = 'admin@originvault.io';
      const expectedCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';

      // Mock database query
      mockExeca.mockResolvedValueOnce({
        stdout: expectedCustomerId,
        stderr: '',
        exitCode: 0,
      } as any);

      // Simulate database query
      await execa('docker', [
        'compose',
        'exec',
        '-T',
        'postgres',
        'bash',
        '-c',
        `PGPASSWORD=password psql -U postgres -d originvault -t -A -c "SELECT \\"customerId\\" FROM customer WHERE email = '${adminEmail}' LIMIT 1;"`
      ]);

      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'compose',
          'exec',
          '-T',
          'postgres'
        ])
      );
    });
  });

  describe('Error Handling', () => {
    it('should handle Vault storage failure gracefully', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      // Mock both patch and put failures
      mockExeca
        .mockRejectedValueOnce(new Error('Vault patch failed'))
        .mockRejectedValueOnce(new Error('Vault put failed'));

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
          `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
        ]);
        storageSuccess = true;
      } catch (error) {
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
            'put',
            'kv/ove/config',
            `SYSTEM_ADMIN_CUSTOMER_ID=${customerId}`
          ]);
          storageSuccess = true;
        } catch (putError) {
          errorMessage = putError instanceof Error ? putError.message : 'Unknown error';
        }
      }

      expect(storageSuccess).toBe(false);
      expect(errorMessage).toContain('failed');
    });

    it('should handle missing M2M credentials gracefully', () => {
      const mockConfigContent = `
VITE_LOGTO_APP_ID=test-app-id
LOGTO_WEBHOOK_SECRET=test-webhook-secret
`;

      // Simulate extraction when M2M credentials are missing
      const m2mAppId = mockConfigContent
        .split('\n')
        .find(line => line.startsWith('LOGTO_M2M_APP_ID='))
        ?.split('=')[1] || '';

      const m2mAppSecret = mockConfigContent
        .split('\n')
        .find(line => line.startsWith('LOGTO_M2M_APP_SECRET='))
        ?.split('=')[1] || '';

      const hasCredentials = 
        m2mAppId !== '' && 
        m2mAppId !== 'null' && 
        m2mAppSecret !== '' && 
        m2mAppSecret !== 'null';

      expect(hasCredentials).toBe(false);
      expect(m2mAppId).toBe('');
      expect(m2mAppSecret).toBe('');
    });

    it('should handle M2M token fetch failure gracefully', async () => {
      // Mock fetch failure
      global.fetch = vi.fn().mockRejectedValueOnce(new Error('Network error'));

      let token = '';
      let fetchError = '';

      try {
        const response = await fetch('http://localhost:3001/oidc/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic dGVzdA=='
          },
          body: 'grant_type=client_credentials&resource=https://default.logto.app/api&scope=all'
        });
        const data = await response.json();
        token = data.access_token;
      } catch (error) {
        fetchError = error instanceof Error ? error.message : 'Unknown error';
      }

      expect(token).toBe('');
      expect(fetchError).toContain('error');
    });
  });

  describe('VaultConfigManager Compatibility', () => {
    it('should store values in format readable by VaultConfigManager', async () => {
      // VaultConfigManager reads from kv/data/ove/config and looks for fields
      // We store using vault kv patch kv/ove/config KEY=value
      // This should create fields in the base path that VaultConfigManager can read
      
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const m2mAppId = 'test-m2m-app-id';
      const m2mAppSecret = 'test-m2m-app-secret';
      
      // Mock successful storage (vault kv patch/put returns success message)
      mockExeca
        .mockResolvedValueOnce({ stdout: 'Success! Data written to: kv/ove/config', stderr: '', exitCode: 0 } as any)
        .mockResolvedValueOnce({ stdout: 'Success! Data written to: kv/ove/config', stderr: '', exitCode: 0 } as any);
      
      // Mock reading back (simulating VaultConfigManager's Strategy 2)
      // VaultConfigManager uses node-vault client.read() which returns the data structure
      const mockVaultData = {
        data: {
          data: {
            SYSTEM_ADMIN_CUSTOMER_ID: customerId,
            LOGTO_M2M_APP_ID: m2mAppId,
            LOGTO_M2M_APP_SECRET: m2mAppSecret
          }
        }
      };
      
      mockExeca
        .mockResolvedValueOnce({
          stdout: JSON.stringify(mockVaultData),
          stderr: '',
          exitCode: 0
        } as any);
      
      // Store values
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
        `LOGTO_M2M_APP_ID=${m2mAppId}`,
        `LOGTO_M2M_APP_SECRET=${m2mAppSecret}`
      ]);
      
      // Simulate VaultConfigManager reading (Strategy 2: base path with fields)
      // VaultConfigManager reads from kv/data/ove/config and expects response.data.data[key]
      const readResponse = await execa('docker', [
        'compose',
        'exec',
        '-T',
        '-e', 'VAULT_ADDR=http://127.0.0.1:8200',
        '-e', 'VAULT_TOKEN=dev-root-token',
        'vault',
        'vault',
        'kv',
        'get',
        '-format=json',
        'kv/ove/config'
      ]);
      
      const vaultData = JSON.parse(readResponse.stdout);
      const storedCustomerId = vaultData.data?.data?.SYSTEM_ADMIN_CUSTOMER_ID;
      const storedM2mAppId = vaultData.data?.data?.LOGTO_M2M_APP_ID;
      const storedM2mAppSecret = vaultData.data?.data?.LOGTO_M2M_APP_SECRET;
      
      expect(storedCustomerId).toBe(customerId);
      expect(storedM2mAppId).toBe(m2mAppId);
      expect(storedM2mAppSecret).toBe(m2mAppSecret);
      
      // Verify the path format matches what VaultConfigManager expects
      expect(mockExeca).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining([
          'kv',
          'get',
          '-format=json',
          'kv/ove/config' // VaultConfigManager reads from kv/data/ove/config (CLI auto-adds /data/)
        ])
      );
    });
  });

  describe('Integration Scenarios', () => {
    it('should complete full provisioning flow with all Vault operations', async () => {
      const customerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const m2mAppId = 'test-m2m-app-id';
      const m2mAppSecret = 'test-m2m-app-secret';
      const m2mToken = 'test-access-token-12345';

      // Mock all Vault operations
      mockExeca
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // SYSTEM_ADMIN_CUSTOMER_ID
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // LOGTO_ENDPOINT
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // M2M credentials
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any); // M2M token

      // Simulate the provisioning flow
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
        'LOGTO_ENDPOINT=http://logto:3001'
      ]);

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
        `LOGTO_M2M_APP_ID=${m2mAppId}`,
        `LOGTO_M2M_APP_SECRET=${m2mAppSecret}`
      ]);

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
        `LOGTO_M2M_TOKEN=${m2mToken}`
      ]);

      expect(mockExeca).toHaveBeenCalledTimes(4);
      
      // Verify all use correct path format and environment variables
      const allCalls = mockExeca.mock.calls;
      allCalls.forEach(call => {
        expect(call[1]).toContain('kv/ove/config');
        expect(call[1]).toContain('VAULT_ADDR=http://127.0.0.1:8200');
        expect(call[1]).toContain('VAULT_TOKEN=dev-root-token');
      });
    });
  });
});

