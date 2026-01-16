/**
 * Test Helper Utilities
 * 
 * Provides consistent utilities for creating signers, managing test certificates,
 * and handling test configuration across all test suites.
 */

import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { tmpdir } from 'os';
import { C2paSigner, type SignerConfig } from '../signer.js';
import { encryptKey, saveEncryptedKey } from '../security/key-storage.js';
import { writeFile, mkdir, readFile } from 'fs/promises';
import type { VaultConfigManager } from '@ove/hashicorp-vault';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const TEST_ROOT = join(__dirname, '../../tests/fixtures/certs');
const DEFAULT_CERT_PATH = join(TEST_ROOT, 'certificate.pem');
const DEFAULT_KEY_PATH = join(TEST_ROOT, 'private_key.pk8.pem');
const DEFAULT_ENCRYPTED_KEY_PATH = join(TEST_ROOT, 'private_key.encrypted.json');

// Environment overrides
const CERT_PATH = process.env.C2PA_TEST_CERT || DEFAULT_CERT_PATH;
const KEY_PATH = process.env.C2PA_TEST_KEY || DEFAULT_KEY_PATH;
const ENCRYPTED_KEY_PATH = process.env.C2PA_TEST_ENCRYPTED_KEY || DEFAULT_ENCRYPTED_KEY_PATH;
const TEST_PASSWORD = process.env.C2PA_KEY_PASSWORD || 'test-password-for-ci';

/**
 * Check if test certificates are available
 */
export function hasTestCertificates(): boolean {
  return existsSync(CERT_PATH) && (existsSync(KEY_PATH) || existsSync(ENCRYPTED_KEY_PATH));
}

/**
 * Get test certificate paths
 */
export function getTestCertificatePaths() {
  return {
    certificatePath: CERT_PATH,
    privateKeyPath: KEY_PATH,
    encryptedKeyPath: ENCRYPTED_KEY_PATH,
    hasCertificates: hasTestCertificates()
  };
}

/**
 * Create a test signer with proper configuration
 * 
 * This helper automatically handles:
 * - Encrypted keys (preferred, Level 1 compliant)
 * - Plaintext keys with allowPlaintextKeys flag (development only)
 * - Vault keys (if vaultManager provided)
 * 
 * @param options - Signer configuration options
 * @returns Configured C2paSigner instance
 */
export async function createTestSigner(
  options: Partial<SignerConfig> & {
    allowPlaintextForTesting?: boolean;
    vaultManager?: VaultConfigManager;
    vaultKeyId?: string;
  } = {}
): Promise<Awaited<ReturnType<typeof C2paSigner.create>>> {
  const {
    allowPlaintextForTesting = false,
    vaultManager,
    vaultKeyId,
    ...signerOptions
  } = options;

  // Priority 1: Vault (if provided)
  if (vaultManager && vaultKeyId) {
    return await C2paSigner.create({
      vaultManager,
      vaultKeyId,
      algorithm: signerOptions.algorithm || 'es256',
      ...signerOptions
    });
  }

  // Priority 2: Encrypted key file (Level 1 compliant)
  if (existsSync(ENCRYPTED_KEY_PATH) && process.env.C2PA_KEY_PASSWORD) {
    return await C2paSigner.create({
      certificatePath: CERT_PATH,
      encryptedKeyPath: ENCRYPTED_KEY_PATH,
      algorithm: signerOptions.algorithm || 'es256',
      ...signerOptions
    });
  }

  // Priority 3: Plaintext keys (development only, requires flag)
  // If allowPlaintextForTesting is true, use plaintext keys directly
  if (allowPlaintextForTesting && existsSync(KEY_PATH) && existsSync(CERT_PATH)) {
    return await C2paSigner.create({
      certificatePath: CERT_PATH,
      privateKeyPath: KEY_PATH,
      algorithm: signerOptions.algorithm || 'es256',
      allowPlaintextKeys: true,
      ...signerOptions
    });
  }

  // Priority 4: Try to create encrypted key from plaintext (if available and password set)
  if (existsSync(KEY_PATH) && existsSync(CERT_PATH) && process.env.C2PA_KEY_PASSWORD) {
    // Try to create encrypted key in temp location
    const tempDir = join(tmpdir(), `c2pa-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
    const tempEncryptedKey = join(tempDir, 'private_key.encrypted.json');

    try {
      const privateKeyContent = await readFile(KEY_PATH, 'utf-8');
      const encrypted = await encryptKey(privateKeyContent, TEST_PASSWORD);
      await saveEncryptedKey(tempEncryptedKey, encrypted);

      return await C2paSigner.create({
        certificatePath: CERT_PATH,
        encryptedKeyPath: tempEncryptedKey,
        algorithm: signerOptions.algorithm || 'es256',
        ...signerOptions
      });
    } catch (error) {
      // If encryption fails and we're in testing mode, fall back to plaintext
      if (allowPlaintextForTesting) {
        return await C2paSigner.create({
          certificatePath: CERT_PATH,
          privateKeyPath: KEY_PATH,
          algorithm: signerOptions.algorithm || 'es256',
          allowPlaintextKeys: true,
          ...signerOptions
        });
      }
      throw new Error(
        `Failed to create encrypted key for testing: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }


  throw new Error(
    'No test certificates available. ' +
    'Set C2PA_TEST_CERT and C2PA_TEST_KEY environment variables, ' +
    'or provide C2PA_TEST_ENCRYPTED_KEY with C2PA_KEY_PASSWORD.'
  );
}

/**
 * Create a test signer with fallback algorithm support
 * 
 * Tries multiple algorithms in order until one works.
 */
export async function createTestSignerWithFallback(
  algorithms: Array<'es256' | 'ps256' | 'rs256'> = ['es256', 'ps256', 'rs256'],
  options: Parameters<typeof createTestSigner>[0] = {}
): Promise<Awaited<ReturnType<typeof C2paSigner.create>>> {
  let lastError: Error | undefined;

  for (const algorithm of algorithms) {
    try {
      return await createTestSigner({
        ...options,
        algorithm
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      // If it's a certificate/key validation error, try next algorithm
      if (
        lastError.message.includes('invalid signing credentials') ||
        (lastError.message.includes('invalid') && lastError.message.includes('key'))
      ) {
        continue;
      }
      // Other errors (like file not found) should be thrown
      throw error;
    }
  }

  throw lastError || new Error('Failed to create signer with any algorithm');
}

/**
 * Create a temporary directory for test files
 */
export async function createTestDir(prefix: string = 'c2pa-test'): Promise<string> {
  const { mkdtemp } = await import('fs/promises');
  return mkdtemp(join(tmpdir(), `${prefix}-`));
}

/**
 * Create a minimal test image buffer (1x1 pixel JPEG)
 */
export function createMinimalTestImage(): Buffer {
  return Buffer.from(
    '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/wA==',
    'base64'
  );
}

/**
 * Create a minimal test image buffer (1x1 pixel PNG)
 */
export function createMinimalTestPNG(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
}

/**
 * Test helper: Skip test if certificates are not available
 * 
 * Note: This is a utility function. Most tests define their own
 * testIfCertsAvailable wrapper that integrates with vitest's it() function.
 */
export function testIfCertsAvailable(
  name: string,
  fn: () => void | Promise<void>
): void {
  // This is a placeholder - actual usage should be in test files
  // that import { it, skip } from 'vitest' directly
  if (!hasTestCertificates()) {
    console.warn(`⚠️  Skipping test "${name}" - certificates not available`);
  }
  // Call the test function - actual test execution handled by vitest
  fn();
}

/**
 * Test helper: Run test only if certificates are available
 * 
 * Note: This is a utility function. Most tests define their own
 * describeIfCertsAvailable wrapper that integrates with vitest's describe() function.
 */
export function describeIfCertsAvailable(
  name: string,
  fn: () => void
): void {
  // This is a placeholder - actual usage should be in test files
  // that import { describe, skip } from 'vitest' directly
  if (!hasTestCertificates()) {
    console.warn(`⚠️  Skipping describe "${name}" - certificates not available`);
    return;
  }
  // Call the describe function - actual test execution handled by vitest
  fn();
}

