import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ensureVaultSigningKeys,
  vaultBootstrapOptionsFromEnv
} from '../vault-bootstrap.js';
import type { VaultConfigManager } from '../vault-storage.js';

function createMockVault(storage: Map<string, string>): VaultConfigManager {
  return {
    get: vi.fn(async (key: string) => storage.get(key)),
    set: vi.fn(async (key: string, value: string) => {
      storage.set(key, value);
    })
  };
}

const log = {
  info: vi.fn(),
  warn: vi.fn()
};

describe('vault-bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns none when private key already exists', async () => {
    const storage = new Map<string, string>();
    storage.set('C2PA_PRIVATE_KEY_myid', '-----BEGIN PRIVATE KEY-----\nabc\n');
    const vault = createMockVault(storage);

    const r = await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId: 'myid',
      log,
      bootstrapFromExamples: false,
      autoProvisionSslCom: false,
      csrSubject: { cn: 'x', o: 'y', c: 'US' },
      examplePrivateKeyPath: '/nope/key.pem',
      exampleCertificatePath: '/nope/cert.pem'
    });

    expect(r.action).toBe('none');
    expect(vault.set).not.toHaveBeenCalled();
  });

  it('throws with actionable message when missing and no bootstrap flags', async () => {
    const vault = createMockVault(new Map());

    await expect(
      ensureVaultSigningKeys({
        vaultManager: vault,
        vaultKeyId: 'prod-c2pa-cert-v1',
        log,
        bootstrapFromExamples: false,
        autoProvisionSslCom: false,
        csrSubject: { cn: 'x', o: 'y', c: 'US' },
        examplePrivateKeyPath: '/tmp/x',
        exampleCertificatePath: '/tmp/y'
      })
    ).rejects.toThrow(/OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES/);

    expect(vault.set).not.toHaveBeenCalled();
  });

  it('seeds from examples when flag set and files exist', async () => {
    const { join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const { dirname } = await import('node:path');
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../../');
    const keyPath = join(root, 'examples/private_key.pk8.pem');
    const certPath = join(root, 'examples/certificate.pem');

    const vault = createMockVault(new Map());

    const r = await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId: 'seed-test',
      log,
      bootstrapFromExamples: true,
      autoProvisionSslCom: false,
      csrSubject: { cn: 'x', o: 'y', c: 'US' },
      examplePrivateKeyPath: keyPath,
      exampleCertificatePath: certPath
    });

    expect(r.action).toBe('examples');
    expect(vault.set).toHaveBeenCalled();
    const priv = await vault.get('C2PA_PRIVATE_KEY_seed-test', undefined, true);
    const cert = await vault.get('C2PA_CERTIFICATE_seed-test', undefined, false);
    expect(priv).toContain('BEGIN');
    expect(cert).toContain('BEGIN CERTIFICATE');
    expect(log.warn).toHaveBeenCalled();

    const r2 = await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId: 'seed-test',
      log,
      bootstrapFromExamples: true,
      autoProvisionSslCom: false,
      csrSubject: { cn: 'x', o: 'y', c: 'US' },
      examplePrivateKeyPath: keyPath,
      exampleCertificatePath: certPath
    });
    expect(r2.action).toBe('none');
  });

  it('vaultBootstrapOptionsFromEnv parses truthy flags', () => {
    process.env.OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES = '1';
    process.env.OVE_VAULT_AUTO_PROVISION = 'true';
    process.env.SSL_COM_API_KEY = 'k';
    const o = vaultBootstrapOptionsFromEnv('/tmp');
    expect(o.bootstrapFromExamples).toBe(true);
    expect(o.autoProvisionSslCom).toBe(true);
    expect(o.sslComApiKey).toBe('k');
    delete process.env.OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES;
    delete process.env.OVE_VAULT_AUTO_PROVISION;
    delete process.env.SSL_COM_API_KEY;
  });
});
