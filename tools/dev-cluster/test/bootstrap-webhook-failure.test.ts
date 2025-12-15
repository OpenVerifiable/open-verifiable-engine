import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProvisioningOrchestrator } from '../src/reset-and-provision.js';

// Mock dependencies
vi.mock('../src/lib/docker-utils.js');
vi.mock('../src/lib/vault-client.js');
vi.mock('../src/lib/logto-api.js');

describe('Bootstrap Webhook Failure Handling', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('should return webhookSucceeded=false when webhook returns 400', async () => {
    // Mock fetch to return 400
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => '{"error":"Invalid signature in LogTo webhook"}',
      json: async () => ({ error: 'Invalid signature in LogTo webhook' }),
    });
    global.fetch = mockFetch;

    // Mock the orchestrator dependencies
    const mockDocker = {
      restart: vi.fn().mockResolvedValue(undefined),
      psql: vi.fn().mockResolvedValue(''),
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue('test-secret'),
    };
    const mockLogtoApi = {
      setAccessToken: vi.fn(),
      get: vi.fn().mockResolvedValue([{
        id: 'test-user-id',
        username: 'admin',
        primaryEmail: 'admin@originvault.io',
      }]),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;
    (orchestrator as any).logtoApi = mockLogtoApi;
    (orchestrator as any).waitForService = vi.fn().mockResolvedValue(true);

    const result = await orchestrator.bootstrapAdminUser();
    
    expect(result.webhookSucceeded).toBe(false);
    expect(result.recordsVerified).toBe(false);
  });

  it('should return webhookSucceeded=false when webhook returns 500', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error',
    });
    global.fetch = mockFetch;

    const mockDocker = {
      restart: vi.fn().mockResolvedValue(undefined),
      psql: vi.fn().mockResolvedValue(''),
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue('test-secret'),
    };
    const mockLogtoApi = {
      setAccessToken: vi.fn(),
      get: vi.fn().mockResolvedValue([{
        id: 'test-user-id',
        username: 'admin',
        primaryEmail: 'admin@originvault.io',
      }]),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;
    (orchestrator as any).logtoApi = mockLogtoApi;
    (orchestrator as any).waitForService = vi.fn().mockResolvedValue(true);

    const result = await orchestrator.bootstrapAdminUser();
    
    expect(result.webhookSucceeded).toBe(false);
    expect(result.recordsVerified).toBe(false);
  });

  it('should skip API key creation when bootstrap fails', async () => {
    const orchestrator = new ProvisioningOrchestrator();
    const mockApiKeyManager = {
      createSystemAdminApiKey: vi.fn(),
    };
    (orchestrator as any).apiKeyManager = mockApiKeyManager;
    
    // Call createApiKey with failed bootstrap status
    const startTime = Date.now();
    await orchestrator.createApiKey({ 
      webhookSucceeded: false, 
      recordsVerified: false 
    });
    const elapsed = Date.now() - startTime;
    
    // Should return immediately, not retry for 60 seconds
    expect(elapsed).toBeLessThan(5000);
    // Should not call createSystemAdminApiKey
    expect(mockApiKeyManager.createSystemAdminApiKey).not.toHaveBeenCalled();
  });

  it('should proceed with API key creation when bootstrap succeeds', async () => {
    const orchestrator = new ProvisioningOrchestrator();
    const mockApiKeyManager = {
      createSystemAdminApiKey: vi.fn().mockResolvedValue({
        apiKey: 'test-key',
        customerId: 'test-customer',
        userId: 'test-user',
      }),
    };
    (orchestrator as any).apiKeyManager = mockApiKeyManager;
    
    await orchestrator.createApiKey({ 
      webhookSucceeded: true, 
      recordsVerified: false 
    });
    
    // Should call createSystemAdminApiKey
    expect(mockApiKeyManager.createSystemAdminApiKey).toHaveBeenCalledWith(
      'admin@originvault.io',
      undefined,
      undefined,
      false // skipRetries = false when records not verified
    );
  });

  it('should skip retries when records already verified', async () => {
    const orchestrator = new ProvisioningOrchestrator();
    const mockApiKeyManager = {
      createSystemAdminApiKey: vi.fn().mockResolvedValue({
        apiKey: 'test-key',
        customerId: 'test-customer',
        userId: 'test-user',
      }),
    };
    (orchestrator as any).apiKeyManager = mockApiKeyManager;
    
    await orchestrator.createApiKey({ 
      webhookSucceeded: true, 
      recordsVerified: true 
    });
    
    // Should call with skipRetries = true
    expect(mockApiKeyManager.createSystemAdminApiKey).toHaveBeenCalledWith(
      'admin@originvault.io',
      undefined,
      undefined,
      true // skipRetries = true when records verified
    );
  });
});





