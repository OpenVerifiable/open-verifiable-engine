/**
 * Test Helper Utilities for Security Testing
 * 
 * Provides mocks and utilities for testing key rotation and security features.
 */

import { vi } from 'vitest';
import type { VaultConfigManager } from '@ove/hashicorp-vault';

/**
 * Creates a mock Vault instance for testing
 */
export function createMockVault(initialData: Map<string, string> = new Map()): VaultConfigManager {
  const storage = new Map(initialData);
  
  return {
    get: vi.fn(async (key: string, _defaultValue?: string, _isSecret?: boolean) => storage.get(key)),
    set: vi.fn(async (key: string, value: string, _isSecret?: boolean) => {
      storage.set(key, value);
    }),
    initialize: vi.fn(async () => {}),
    isVaultAvailable: vi.fn(() => true),
    getConfig: vi.fn(async (key: string) => storage.get(key)),
    setConfig: vi.fn(async (key: string, value: string) => {
      storage.set(key, value);
    }),
    listKeys: vi.fn(async () => Array.from(storage.keys())),
    delete: vi.fn(async (key: string) => {
      storage.delete(key);
    })
  } as unknown as VaultConfigManager;
}

/**
 * Mock SSL.com API response
 */
export function mockSSLComAPI(shouldSucceed: boolean = true) {
  const mockFetch = vi.fn(async (url: string, _options?: RequestInit): Promise<Response> => {
    const isRotationEndpoint =
      url.includes('api.ssl.com') ||
      url.includes('certificate-requests') ||
      url.includes('c2patool.io');
    if (!isRotationEndpoint) {
      return {
        ok: false,
        status: 404,
        json: async (): Promise<{ error?: string }> => ({ error: 'Not mocked' }),
        text: async (): Promise<string> => 'Not Found'
      } as Response;
    }
    if (shouldSucceed) {
      const pem = mockCertificate();
      const body =
        url.includes('certificate-requests') || url.includes('c2patool.io')
          ? { certificates: [{ pem, serial: 'deadbeef' }] }
          : { certificate: pem, signed_certificate: pem };
      return {
        ok: true,
        status: 200,
        json: async (): Promise<Record<string, unknown>> => body,
        text: async (): Promise<string> => 'Success'
      } as Response;
    }
    return {
      ok: false,
      status: 400,
      json: async (): Promise<{ error?: string }> => ({ error: 'Invalid request' }),
      text: async (): Promise<string> => 'API Error'
    } as Response;
  });

  global.fetch = mockFetch as unknown as typeof fetch;
  return mockFetch;
}

/**
 * Generates a mock certificate PEM
 */
export function mockCertificate(cn: string = 'Test Certificate'): string {
  return `-----BEGIN CERTIFICATE-----
MIICXTCCAcSgAwIBAgIJAKL5Z8kKQv7jMA0GCSqGSIb3DQEBCwUAMEUxCzAJBgNV
BAYTAlVTMRMwEQYDVQQIDApTb21lLVN0YXRlMSEwHwYDVQQKDBhJbnRlcm5ldCBX
aWRnaXRzIFB0eSBMdGQwHhcNMjYwMTE3MDAwMDAwWhcNMjcwMTE3MDAwMDAwWjBF
MQswCQYDVQQGEwJVUzETMBEGA1UECAwKU29tZS1TdGF0ZTEhMB8GA1UECgwYSW50
ZXJuZXQgV2lkZ2l0cyBQdHkgTHRkMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKB
gQDU7LjR+HLjcFcHST3tZ3ItSvVXLbGZQHXCEZJqBJB4VDN7m8hN8mP0w1234567
890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789
wIDAQABo1MwUTAdBgNVHQ4EFgQU1234567890abcdefghijklmnopqrMB8GA1UdIwQY
MBaAFNM1234567890abcdefghijklmnopqrMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZI
hvcNAQELBQADgYEATest1234567890abcdefghijklmnopqrstuvwxyz
-----END CERTIFICATE-----`;
}

/**
 * Generates a mock private key PEM
 */
export function mockPrivateKey(): string {
  return `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgTest1234567890abcd
efghijklmnopqrstuvwxyzhA+oAQggqhkjOPQMBBwNCAASsdRMLyZUkUM7QOi98FT
5y6ioS6gjcKSTdnDY2GCahypCjS6ewOZahpaOF8z8ahbEHWZmCzPnO2dAsRzflr1tc
-----END PRIVATE KEY-----`;
}

/**
 * Generates a mock CSR PEM
 */
export function mockCSR(): string {
  return `-----BEGIN CERTIFICATE REQUEST-----
MIIBkjCB/QIBADBIMQswCQYDVQQGEwJVUzEWMBQGA1UECgwNT3BlblZlcmlmaWFi
bGUxITAfBgNVBAMMGE9wZW4gVmVyaWZpYWJsZSBFbmdpbmUwWTATBgcqhkjOPQIB
BggqhkjOPQMBBwNCAARTest1234567890abcdefghijklmnopqrstuvwxyzABCDEFGH
IJKLMNOPQRSTUVWXYZoAAwDQYJKoZIhvcNAQELBQADggEBATest1234567890abcde
-----END CERTIFICATE REQUEST-----`;
}

/**
 * Mock spawn for openssl commands
 */
export function mockOpensslSpawn(shouldSucceed: boolean = true) {
  let originalSpawn: typeof import('child_process').spawn;
  
  const mockSpawn = vi.fn(async (command: string, args: string[], options?: import('child_process').SpawnOptions) => {
    if (command === 'openssl') {
      const mockProc = {
        stdout: {
          on: vi.fn((event: string, callback: (data?: string) => void) => {
            if (event === 'data') {
              // Return mock data based on openssl command
              if (args.includes('x509') && args.includes('-enddate')) {
                callback('notAfter=Jan 17 00:00:00 2027 GMT\n');
              } else if (args.includes('req')) {
                callback(mockCSR());
              } else if (args.includes('genpkey')) {
                callback(mockPrivateKey());
              }
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event: string, callback: (code?: number) => void) => {
          if (event === 'close') {
            callback(shouldSucceed ? 0 : 1);
          }
        })
      };
      
      return mockProc as unknown as ReturnType<typeof import('child_process').spawn>;
    }
    
    if (!originalSpawn) {
      const childProcess = await import('child_process');
      originalSpawn = childProcess.spawn;
    }
    
    return originalSpawn(command, args, options || {});
  });
  
  return mockSpawn;
}

/**
 * Creates a temporary directory for testing
 */
export async function createTestDir(prefix: string = 'ove-test'): Promise<string> {
  const { mkdtemp } = await import('fs/promises');
  const { join } = await import('path');
  const { tmpdir } = await import('os');
  
  return mkdtemp(join(tmpdir(), `${prefix}-`));
}

/**
 * Cleans up test directory
 */
export async function cleanupTestDir(dirPath: string): Promise<void> {
  const { rm } = await import('fs/promises');
  const { existsSync } = await import('fs');
  
  if (existsSync(dirPath)) {
    await rm(dirPath, { recursive: true, force: true });
  }
}

/**
 * Mock environment variables
 */
export function mockEnvironment(vars: Record<string, string>) {
  const original = { ...process.env };
  
  Object.assign(process.env, vars);
  
  return () => {
    process.env = original;
  };
}

/**
 * Creates a mock key rotation result
 */
export function createMockRotationResult(success: boolean = true) {
  return {
    success,
    oldKeyId: success ? 'c2pa-cert-v1' : undefined,
    newKeyId: success ? 'c2pa-cert-v2' : undefined,
    backupPath: success ? 'archive/test' : undefined,
    certificate: success ? mockCertificate() : undefined,
    error: success ? undefined : 'Mock error'
  };
}

/**
 * Verifies log file format
 */
export async function verifyLogFormat(logContent: string): Promise<boolean> {
  const requiredFields = [
    'Date:',
    'Method:',
    'Old Key:',
    'New Key:',
    'Status:',
    'User:',
    'Server:'
  ];
  
  return requiredFields.every(field => logContent.includes(field));
}

/**
 * Creates mock certificate with specific expiry
 */
export function mockCertificateWithExpiry(daysFromNow: number): string {
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + daysFromNow);
  
  // Return certificate with embedded expiry (for testing)
  return mockCertificate(`Test Cert (expires in ${daysFromNow} days)`);
}

/**
 * Mock successful CSR generation
 */
export async function mockGenerateCSR(
  privateKey: string,
  dn: { cn: string; o: string; c: string }
): Promise<string> {
  return mockCSR();
}

/**
 * Mock successful key pair generation
 */
export async function mockGenerateKeyPair(): Promise<{ privateKey: string; publicKey: string }> {
  return {
    privateKey: mockPrivateKey(),
    publicKey: '-----BEGIN PUBLIC KEY-----\nMockPublicKey\n-----END PUBLIC KEY-----'
  };
}

