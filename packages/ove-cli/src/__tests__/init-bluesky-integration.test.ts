import { describe, it, expect, vi } from 'vitest';
import type { OVEConfig } from '../config.js';

vi.mock('../utils/vault-sync.js', () => ({
  syncBlueskyConfigToVault: vi.fn(),
  syncVaultVariables: vi
    .fn()
    .mockResolvedValue({ success: true, updated: [], errors: [] }),
}));

// Mock everything heavy so the test stays fast/offline
vi.mock('../utils/env-manager.js', () => ({
  loadSharedVariables: () => new Map<string, string>(),
  syncSharedVariables: async () => ({ updated: [], errors: [] }),
  promptForMissingVariables: async (
    map: Map<string, string>,
    _env: Record<string, string>
  ) => map,
  readLogtoGeneratedVars: async () => new Map<string, string>(),
  queryLogtoRoleIds: async () => new Map<string, string>(),
  deriveNgrokUrls: () => new Map<string, string>(),
  parseEnvFileStructured: () => ({ variables: new Map<string, string>(), lines: [] }),
}));

vi.mock('../utils/crypto-transformers.js', () => ({
  generateCookieSecret: () => 'fake',
}));

vi.mock('../utils/process-checker.js', () => ({
  isPortInUse: async () => false,
  checkProcessRunning: async () => false,
}));

vi.mock('../utils/bluesky-keys.js', () => ({
  generateAssertionApiKey: () => 'fake-key',
}));

vi.mock('../commands/python-setup.js', () => ({
  setupPythonDependencies: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('execa', () => ({
  execa: vi.fn(),
}));

vi.mock(
  '@openverifiable/open-verifiable-id-cli/dist/src/commands/init.js',
  () => ({
    runInit: vi.fn(async (config: OVEConfig) => ({
      success: true,
      config: {
        ...config,
        initialized: true,
        lastReset: new Date().toISOString(),
      },
    })),
    validateInitConfig: vi.fn(),
  })
);

describe('runInit Bluesky wiring', () => {
  const baseConfig: OVEConfig = {
    adminUsername: 'u',
    adminPassword: 'p',
    initialized: false,
  };

  it('syncs Bluesky config to Vault when defaults are applied', async () => {
    const { syncBlueskyConfigToVault } = await import('../utils/vault-sync.js');
    const { runInit } = await import('../commands/init.js');

    await runInit(baseConfig, '/tmp/root', { skipPrompts: true });

    expect(syncBlueskyConfigToVault).toHaveBeenCalled();
  });
});


