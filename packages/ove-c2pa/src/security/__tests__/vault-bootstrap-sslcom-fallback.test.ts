import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { VaultConfigManager } from '../vault-storage.js';
import { SSLCOM_CONFORMANCE_TEST_API_KEY } from '../sslcom-certificate-request.js';

vi.mock('../sslcom-certificate-request.js', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../sslcom-certificate-request.js')>();
  return {
    ...mod,
    generateKeyPair: vi.fn(() => ({
      privateKey: '-----BEGIN PRIVATE KEY-----\nK\n-----END PRIVATE KEY-----\n',
      publicKey: '-----BEGIN PUBLIC KEY-----\nP\n-----END PUBLIC KEY-----\n'
    })),
    createCSR: vi.fn().mockResolvedValue('CSRPEM'),
    requestCertificate: vi.fn().mockResolvedValue({
      certificate: '-----BEGIN CERTIFICATE-----\nC\n-----END CERTIFICATE-----\n'
    })
  };
});

import { ensureVaultSigningKeys } from '../vault-bootstrap.js';
import { requestCertificate } from '../sslcom-certificate-request.js';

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

describe('vault-bootstrap SSL.com fallback API key', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses conformance test API key when sslComApiKey is omitted', async () => {
    const vault = createMockVault(new Map());

    const r = await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId: 'auto-test',
      log,
      bootstrapFromExamples: false,
      autoProvisionSslCom: true,
      csrSubject: { cn: 'x', o: 'y', c: 'US' },
      examplePrivateKeyPath: '/nope',
      exampleCertificatePath: '/nope'
    });

    expect(r.action).toBe('sslcom');
    expect(requestCertificate).toHaveBeenCalledWith(
      'CSRPEM',
      expect.objectContaining({ apiKey: SSLCOM_CONFORMANCE_TEST_API_KEY })
    );
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('SSL_COM_API_KEY is unset')
    );
    expect(vault.set).toHaveBeenCalled();
  });

  it('uses explicit sslComApiKey when provided', async () => {
    const vault = createMockVault(new Map());

    await ensureVaultSigningKeys({
      vaultManager: vault,
      vaultKeyId: 'auto-explicit',
      log,
      bootstrapFromExamples: false,
      autoProvisionSslCom: true,
      sslComApiKey: 'custom-api-key',
      csrSubject: { cn: 'x', o: 'y', c: 'US' },
      examplePrivateKeyPath: '/nope',
      exampleCertificatePath: '/nope'
    });

    expect(requestCertificate).toHaveBeenCalledWith(
      'CSRPEM',
      expect.objectContaining({ apiKey: 'custom-api-key' })
    );
    expect(log.warn).not.toHaveBeenCalledWith(
      expect.stringContaining('SSL_COM_API_KEY is unset')
    );
  });
});
