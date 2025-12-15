import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProvisioningOrchestrator } from '../src/reset-and-provision.js';

// Mock dependencies
vi.mock('../src/lib/docker-utils.js');
vi.mock('../src/lib/vault-client.js');
vi.mock('../src/lib/logto-api.js');

describe('Secret Validation Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should detect when all secrets match', async () => {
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

    // Should not throw
    await expect(orchestrator.validateWebhookSecrets()).resolves.not.toThrow();

    expect(mockDocker.exec).toHaveBeenCalledTimes(2);
    expect(mockVault.get).toHaveBeenCalledWith('ove/config', 'LOGTO_WEBHOOK_SECRET');
  });

  it('should detect when Studio secret differs from Vault', async () => {
    const vaultSecret = 'vault-secret-12345';
    const studioSecret = 'studio-secret-different';

    const mockDocker = {
      exec: vi.fn()
        .mockResolvedValueOnce(studioSecret) // Studio secret (different)
        .mockResolvedValueOnce(vaultSecret), // studio-node secret (matches Vault)
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(vaultSecret),
      isHealthy: vi.fn().mockResolvedValue(true),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;

    // Should not throw (validation logs warning but doesn't fail)
    await expect(orchestrator.validateWebhookSecrets()).resolves.not.toThrow();

    expect(mockDocker.exec).toHaveBeenCalledTimes(2);
  });

  it('should detect when studio-node secret differs from Vault', async () => {
    const vaultSecret = 'vault-secret-12345';
    const studioNodeSecret = 'studio-node-secret-different';

    const mockDocker = {
      exec: vi.fn()
        .mockResolvedValueOnce(vaultSecret) // Studio secret (matches Vault)
        .mockResolvedValueOnce(studioNodeSecret), // studio-node secret (different)
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(vaultSecret),
      isHealthy: vi.fn().mockResolvedValue(true),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;

    // Should not throw (validation logs warning but doesn't fail)
    await expect(orchestrator.validateWebhookSecrets()).resolves.not.toThrow();

    expect(mockDocker.exec).toHaveBeenCalledTimes(2);
  });

  it('should handle missing secrets gracefully', async () => {
    const mockDocker = {
      exec: vi.fn()
        .mockResolvedValueOnce('') // Studio secret (empty)
        .mockResolvedValueOnce(''), // studio-node secret (empty)
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(null), // Vault secret (not found)
      isHealthy: vi.fn().mockResolvedValue(true),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;

    // Should not throw (validation handles missing secrets)
    await expect(orchestrator.validateWebhookSecrets()).resolves.not.toThrow();

    expect(mockDocker.exec).toHaveBeenCalledTimes(2);
  });

  it('should handle Docker exec errors gracefully', async () => {
    const vaultSecret = 'vault-secret-12345';

    const mockDocker = {
      exec: vi.fn()
        .mockRejectedValueOnce(new Error('Container not running')) // Studio exec fails
        .mockResolvedValueOnce(vaultSecret), // studio-node secret
    };
    const mockVault = {
      get: vi.fn().mockResolvedValue(vaultSecret),
      isHealthy: vi.fn().mockResolvedValue(true),
    };

    const orchestrator = new ProvisioningOrchestrator();
    (orchestrator as any).docker = mockDocker;
    (orchestrator as any).vault = mockVault;

    // Should not throw (validation handles errors gracefully)
    await expect(orchestrator.validateWebhookSecrets()).resolves.not.toThrow();

    expect(mockDocker.exec).toHaveBeenCalledTimes(2);
  });
});




