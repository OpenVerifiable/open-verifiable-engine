/**
 * Tests for provision-cert command
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { provisionCertCommand } from '../provision-cert.js';
import { readFile } from 'node:fs/promises';
import { provisionTestCertificate } from '../../conformance/provision-test-cert.js';

// Mock dependencies
vi.mock('../../conformance/provision-test-cert.js', () => ({
  provisionTestCertificate: vi.fn(),
}));

vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
}));

vi.mock('chalk', () => {
  const mockChalk = (str: string) => str;
  return {
    default: {
      bold: {
        cyan: mockChalk,
      },
      red: mockChalk,
      yellow: mockChalk,
      gray: mockChalk,
      green: mockChalk,
    },
  };
});

vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    text: '',
  })),
}));

const mockExit = vi.fn();
vi.spyOn(process, 'exit').mockImplementation(mockExit as any);

describe('provisionCertCommand', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    mockExit.mockClear();
    process.env = { ...originalEnv };
    delete process.env.SSL_COM_API_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('should provision certificate with API key from options', async () => {
    const config = {
      product: {
        distinguishedName: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
      subject: {
        cn: 'Test Product',
        o: 'Test Org',
        c: 'US',
      },
      saveToFiles: undefined,
    });
  });

  it('should use API key from environment variable when not provided', async () => {
    process.env.SSL_COM_API_KEY = 'env-api-key';

    const config = {
      product: {
        distinguishedName: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      vaultKeyId: 'test-key-id',
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'env-api-key',
      })
    );
  });

  it('should exit with code 1 when API key is missing', async () => {
    delete process.env.SSL_COM_API_KEY;

    await provisionCertCommand({
      vaultKeyId: 'test-key-id',
    });

    expect(mockExit).toHaveBeenCalledWith(1);
    expect(provisionTestCertificate).not.toHaveBeenCalled();
  });

  it('should load DN from conformance config file', async () => {
    const config = {
      product: {
        distinguishedName: {
          cn: 'Custom Product',
          o: 'Custom Org',
          c: 'CA',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(readFile).toHaveBeenCalledWith('.ove-conformance.json', 'utf8');
    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: {
          cn: 'Custom Product',
          o: 'Custom Org',
          c: 'CA',
        },
      })
    );
  });

  it('should use default DN when config file is missing', async () => {
    (readFile as any).mockRejectedValue(new Error('File not found'));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      })
    );
  });

  it('should use default DN when config file is invalid', async () => {
    (readFile as any).mockResolvedValue('invalid json');
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      })
    );
  });

  it('should pass saveFiles option when provided', async () => {
    const config = {
      product: {
        distinguishedName: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
      saveFiles: true,
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        saveToFiles: true,
      })
    );
  });

  it('should handle provisioning errors', async () => {
    const config = {
      product: {
        distinguishedName: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockRejectedValue(new Error('Provisioning failed'));

    await provisionCertCommand({
      apiKey: 'test-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('should prioritize API key from options over environment', async () => {
    process.env.SSL_COM_API_KEY = 'env-api-key';

    const config = {
      product: {
        distinguishedName: {
          cn: 'Test Product',
          o: 'Test Org',
          c: 'US',
        },
      },
    };

    (readFile as any).mockResolvedValue(JSON.stringify(config));
    (provisionTestCertificate as any).mockResolvedValue(undefined);

    await provisionCertCommand({
      apiKey: 'option-api-key',
      vaultKeyId: 'test-key-id',
    });

    expect(provisionTestCertificate).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'option-api-key',
      })
    );
  });
});

