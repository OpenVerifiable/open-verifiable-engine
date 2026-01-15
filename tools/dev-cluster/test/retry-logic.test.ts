import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiKeyManager } from '../src/lib/create-api-key.js';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';

describe('API Key Creation Retry Logic', () => {
  let mockDocker: any;
  let mockVault: any;

  beforeEach(() => {
    mockDocker = {
      psql: vi.fn(),
      composeUp: vi.fn(),
      composeDown: vi.fn(),
    };
    
    mockVault = {
      get: vi.fn(),
      patch: vi.fn(),
      upsert: vi.fn(),
    };
  });

  it('should skip retries when skipRetries=true', async () => {
    // Mock database to return empty (customer not found)
    mockDocker.psql.mockResolvedValue(''); // Empty = not found
    
    const apiKeyManager = new ApiKeyManager(mockDocker, mockVault);
    
    // Mock detectDatabaseName to return a database
    vi.spyOn(apiKeyManager as any, 'detectDatabaseName').mockResolvedValue('originvault');
    
    const startTime = Date.now();
    try {
      await apiKeyManager.createSystemAdminApiKey(
        'test@example.com',
        'testdb',
        false,
        true // skipRetries = true
      );
    } catch (error: any) {
      // Expected to fail with "not found" error
      expect(error.message).toContain('not found');
    }
    const elapsed = Date.now() - startTime;
    
    // Should fail immediately (< 3 seconds)
    expect(elapsed).toBeLessThan(3000);
    // Should only call psql once (no retries)
    expect(mockDocker.psql).toHaveBeenCalledTimes(1);
  });

  it('should retry up to 10 times when skipRetries=false', async () => {
    // Mock database to always return empty (simulating customer not found)
    mockDocker.psql.mockResolvedValue('');
    
    const apiKeyManager = new ApiKeyManager(mockDocker, mockVault);
    
    // Mock detectDatabaseName
    vi.spyOn(apiKeyManager as any, 'detectDatabaseName').mockResolvedValue('originvault');
    
    const startTime = Date.now();
    try {
      await apiKeyManager.createSystemAdminApiKey(
        'test@example.com',
        'originvault',
        false,
        false // skipRetries = false
      );
    } catch (error: any) {
      // Expected to fail after retries
      expect(error.message).toContain('not found');
    }
    const elapsed = Date.now() - startTime;
    
    // Should retry 10 times × 2s = ~20 seconds (not 20 retries × 3s = 60s)
    expect(elapsed).toBeGreaterThan(15000); // At least 15 seconds
    expect(elapsed).toBeLessThan(25000); // But less than 25 seconds
    
    // Should have called psql 10 times (not 20)
    expect(mockDocker.psql).toHaveBeenCalledTimes(10);
  });

  it('should succeed immediately when customer found and skipRetries=true', async () => {
    // Mock database to return customer and user
    mockDocker.psql
      .mockResolvedValueOnce('customer-id-123') // Customer query
      .mockResolvedValueOnce('user-id-456'); // User query
    
    // Mock vault with config property
    mockVault.config = { addr: 'http://localhost:8200' };
    mockVault.patch = vi.fn().mockResolvedValue(undefined);
    mockVault.get = vi.fn().mockResolvedValue('test-api-key');
    
    const apiKeyManager = new ApiKeyManager(mockDocker, mockVault);
    
    // Mock detectDatabaseName
    vi.spyOn(apiKeyManager as any, 'detectDatabaseName').mockResolvedValue('originvault');
    
    const startTime = Date.now();
    const result = await apiKeyManager.createSystemAdminApiKey(
      'test@example.com',
      'originvault',
      false,
      true // skipRetries = true
    );
    const elapsed = Date.now() - startTime;
    
    // Should succeed quickly (< 5 seconds)
    expect(elapsed).toBeLessThan(5000);
    expect(result).toBeDefined();
    expect(result.customerId).toBe('customer-id-123');
    expect(result.userId).toBe('user-id-456');
    
    // Should call psql: 2x for customer + user lookup (no retries when skipRetries=true)
    // Note: detectDatabaseName is mocked, so it won't call psql for detection
    // The actual calls are: customer lookup + user lookup = 2 calls
    const psqlCalls = mockDocker.psql.mock.calls.length;
    expect(psqlCalls).toBeGreaterThanOrEqual(2);
    // Allow for small implementation changes (e.g., one extra sanity query)
    expect(psqlCalls).toBeLessThanOrEqual(5);
  });

  it('should use reduced retry count (10 instead of 20)', async () => {
    // This test verifies the maxRetries was reduced from 20 to 10
    mockDocker.psql.mockResolvedValue('');
    
    const apiKeyManager = new ApiKeyManager(mockDocker, mockVault);
    vi.spyOn(apiKeyManager as any, 'detectDatabaseName').mockResolvedValue('originvault');
    
    try {
      await apiKeyManager.createSystemAdminApiKey('test@example.com');
    } catch (error) {
      // Expected
    }
    
    // Verify it retried 10 times, not 20
    const callCount = mockDocker.psql.mock.calls.length;
    expect(callCount).toBe(10);
    expect(callCount).not.toBe(20);
  });
});

