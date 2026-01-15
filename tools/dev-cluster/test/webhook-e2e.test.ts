import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProvisioningOrchestrator } from '../src/reset-and-provision.js';
import { createHmac } from 'crypto';
import * as logtoApi from '../src/lib/logto-api.js';

// Mock dependencies
vi.mock('../src/lib/docker-utils.js');
vi.mock('../src/lib/vault-client.js');
vi.mock('../src/lib/logto-api.js', async () => {
  const actual = await vi.importActual('../src/lib/logto-api.js');
  return {
    ...actual,
    getAccessToken: vi.fn().mockResolvedValue('mock-access-token'),
  };
});

describe('Webhook End-to-End Flow', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('should complete bootstrap via direct webhook', async () => {
    const webhookSecret = 'test-webhook-secret-12345';
    // The actual payload format used by bootstrapAdminUser
    const payload = {
      user: {
        id: 'user_123',
        primaryEmail: 'admin@originvault.io',
        name: 'System Admin',
      },
      event: 'PostRegister',
      userId: 'user_123',
    };

    // Compute signature on the exact payload format used
    const payloadString = JSON.stringify(payload);
    const hmac = createHmac('sha256', webhookSecret);
    hmac.update(payloadString);
    const signature = hmac.digest('hex');

    // Mock fetch to return success
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        customerId: 'customer_123',
      }),
    });
    global.fetch = mockFetch;

    // Mock the orchestrator dependencies
    const mockDocker = {
      restart: vi.fn().mockResolvedValue(undefined),
      psql: vi.fn()
        .mockResolvedValueOnce('customer_123') // Customer check
        .mockResolvedValueOnce('user_123'), // User check
      exec: vi.fn().mockResolvedValue(webhookSecret),
      composeBuild: vi.fn().mockResolvedValue(undefined),
      waitForService: vi.fn().mockResolvedValue(true),
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(webhookSecret),
      upsert: vi.fn().mockResolvedValue(undefined),
      isHealthy: vi.fn().mockResolvedValue(true),
    };
    const mockLogtoApi = {
      setAccessToken: vi.fn(),
      get: vi.fn().mockResolvedValue([{
        id: 'user_123',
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

    expect(result.webhookSucceeded).toBe(true);
    expect(result.recordsVerified).toBe(true);
    expect(mockFetch).toHaveBeenCalled();
    const fetchCall = mockFetch.mock.calls[0];
    // bootstrapAdminUser sends webhook to Studio's bootstrap endpoint
    expect(fetchCall[0]).toContain('/account/bootstrap');
    expect(fetchCall[1].method).toBe('POST');
    expect(fetchCall[1].headers['logto-signature-sha-256']).toBe(signature);
  });

  it('should handle signature mismatch gracefully', async () => {
    const webhookSecret = 'test-webhook-secret-12345';
    const wrongSecret = 'wrong-secret';
    const payload = {
      event: 'PostRegister',
      user: {
        id: 'user_123',
        primaryEmail: 'test@example.com',
        name: 'Test User',
      },
    };

    // Compute signature with wrong secret
    const payloadString = JSON.stringify(payload);
    const hmac = createHmac('sha256', wrongSecret);
    hmac.update(payloadString);
    const wrongSignature = hmac.digest('hex');

    // Mock fetch to return 400 (signature verification failed)
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => '{"error":"Invalid signature in LogTo webhook"}',
      json: async () => ({ error: 'Invalid signature in LogTo webhook' }),
    });
    global.fetch = mockFetch;

    const mockDocker = {
      restart: vi.fn().mockResolvedValue(undefined),
      psql: vi.fn().mockResolvedValue(''),
      exec: vi.fn().mockResolvedValue(webhookSecret),
      composeBuild: vi.fn().mockResolvedValue(undefined),
      waitForService: vi.fn().mockResolvedValue(true),
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(webhookSecret),
      upsert: vi.fn().mockResolvedValue(undefined),
      isHealthy: vi.fn().mockResolvedValue(true),
    };
    const mockLogtoApi = {
      setAccessToken: vi.fn(),
      get: vi.fn().mockResolvedValue([{
        id: 'user_123',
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
    expect(mockFetch).toHaveBeenCalled();
  });

  it('should verify Studio and studio-node use same secret', async () => {
    const webhookSecret = 'test-webhook-secret-12345';

    const mockDocker = {
      exec: vi.fn()
        .mockResolvedValueOnce(webhookSecret) // Studio secret
        .mockResolvedValueOnce(webhookSecret), // studio-node secret
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(webhookSecret),
      isHealthy: vi.fn().mockResolvedValue(true),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;

    // Call validateWebhookSecrets
    await orchestrator.validateWebhookSecrets();

    expect(mockDocker.exec).toHaveBeenCalledWith('studio', ['sh', '-c', 'echo "${LOGTO_WEBHOOK_SECRET:-NOT_SET}"']);
    expect(mockDocker.exec).toHaveBeenCalledWith('studio-node', ['sh', '-c', 'echo "${LOGTO_WEBHOOK_SECRET:-NOT_SET}"']);
    expect(mockVault.get).toHaveBeenCalledWith('ove/config', 'LOGTO_WEBHOOK_SECRET');
  });
});

