/**
 * Test Helper Utilities
 * 
 * Provides consistent utilities for creating signers, managing test certificates,
 * and handling test configuration across all test suites.
 */

import { existsSync } from 'fs';
import { join, dirname, resolve } from 'path';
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

// Examples directory (for example certificates)
const EXAMPLES_DIR = resolve(__dirname, '../../../../examples');
const EXAMPLE_CERT_PATH = resolve(EXAMPLES_DIR, 'certificate.pem');
const EXAMPLE_ENCRYPTED_KEY_PATH = resolve(EXAMPLES_DIR, 'private_key.encrypted.json');

// Environment overrides
const CERT_PATH = process.env.C2PA_TEST_CERT || DEFAULT_CERT_PATH;
const KEY_PATH = process.env.C2PA_TEST_KEY || DEFAULT_KEY_PATH;
const ENCRYPTED_KEY_PATH = process.env.C2PA_TEST_ENCRYPTED_KEY || DEFAULT_ENCRYPTED_KEY_PATH;
const TEST_PASSWORD = process.env.C2PA_KEY_PASSWORD || 'c2pa-test-password';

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
 * - Encrypted keys (Level 1 compliant)
 * - Vault keys (if vaultManager provided)
 * 
 * @param options - Signer configuration options
 * @returns Configured C2paSigner instance
 */
/**
 * Create a test signer with automatic key/certificate resolution
 * 
 * This function is TOTAL: it always returns a signer or throws.
 * It does NOT return null/undefined - if it cannot create a signer, it throws.
 * 
 * @param options - Signer configuration options
 * @returns A C2paSigner instance
 * @throws Error if signer cannot be created
 */
export async function createTestSigner(
  options: Partial<SignerConfig> & {
    vaultManager?: VaultConfigManager;
    vaultKeyId?: string;
  } = {}
): Promise<Awaited<ReturnType<typeof C2paSigner.create>>> {
  const {
    vaultManager,
    vaultKeyId,
    ...signerOptions
  } = options;

  // Priority 1: Vault (if provided)
  if (vaultManager && vaultKeyId) {
    // For Vault, we can't auto-detect from a file, so use provided algorithm or default
    // Note: Vault keys should have algorithm metadata, but for now we default to es256
    const algorithm = signerOptions.algorithm || 'es256';
    return await C2paSigner.create({
      vaultManager,
      vaultKeyId,
      algorithm,
      ...signerOptions
    });
  }

  // Priority 2: Encrypted key file (Level 1 compliant)
  // ATOMIC PAIRING: Always use cert+key from the same set to avoid mismatches
  let finalCertPath: string;
  let finalEncryptedKeyPath: string;
  
  // If explicit paths provided, use them (assume they're a matched pair)
  if (signerOptions.certificatePath && signerOptions.encryptedKeyPath) {
    finalCertPath = signerOptions.certificatePath;
    finalEncryptedKeyPath = signerOptions.encryptedKeyPath;
  }
  // If only cert provided, try to find matching key in same directory
  else if (signerOptions.certificatePath) {
    finalCertPath = signerOptions.certificatePath;
    const certDir = dirname(finalCertPath);
    const keyInSameDir = join(certDir, 'private_key.encrypted.json');
    finalEncryptedKeyPath = existsSync(keyInSameDir) ? keyInSameDir : 
                           (process.env.C2PA_TEST_ENCRYPTED_KEY || ENCRYPTED_KEY_PATH);
  }
  // If only key provided, try to find matching cert in same directory
  else if (signerOptions.encryptedKeyPath) {
    finalEncryptedKeyPath = signerOptions.encryptedKeyPath;
    const keyDir = dirname(finalEncryptedKeyPath);
    const certInSameDir = join(keyDir, 'certificate.pem');
    finalCertPath = existsSync(certInSameDir) ? certInSameDir : 
                   (process.env.C2PA_TEST_CERT || CERT_PATH);
  }
  // No explicit paths: prefer example set (atomic pair), fallback to test fixtures (atomic pair)
  else if (existsSync(EXAMPLE_CERT_PATH) && existsSync(EXAMPLE_ENCRYPTED_KEY_PATH)) {
    // Use example set (atomic pair)
    finalCertPath = EXAMPLE_CERT_PATH;
    finalEncryptedKeyPath = EXAMPLE_ENCRYPTED_KEY_PATH;
  } else {
    // Use test fixture set (atomic pair)
    finalCertPath = process.env.C2PA_TEST_CERT || CERT_PATH;
    finalEncryptedKeyPath = process.env.C2PA_TEST_ENCRYPTED_KEY || ENCRYPTED_KEY_PATH;
  }
  
  if (existsSync(finalEncryptedKeyPath) && process.env.C2PA_KEY_PASSWORD) {
    // Always auto-detect algorithm from certificate (fail fast - no fallback)
    const algorithm = signerOptions.algorithm || await detectAlgorithm(finalCertPath);
    
    return await C2paSigner.create({
      certificatePath: finalCertPath,
      encryptedKeyPath: finalEncryptedKeyPath,
      algorithm,
      ...signerOptions
    });
  }

  // No valid credentials found
  throw new Error(
    'Failed to create signer: No valid credentials found. ' +
    'Required: encryptedKeyPath with C2PA_KEY_PASSWORD, or vaultManager + vaultKeyId.'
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

/**
 * Detect signing algorithm from certificate (RSA or ECDSA)
 * 
 * This function is TOTAL: it always returns a valid algorithm or throws.
 * Uses Node's crypto API for deterministic detection (no string parsing).
 * 
 * @param certPath - Path to certificate file
 * @returns 'ps256' for RSA, 'es256' for ECDSA
 * @throws Error if certificate cannot be read or parsed
 */
export async function detectAlgorithm(certPath: string): Promise<'es256' | 'ps256'> {
  if (!existsSync(certPath)) {
    throw new Error(`Certificate file not found: ${certPath}`);
  }

    const { readFileSync } = await import('node:fs');
    const { X509Certificate } = await import('node:crypto');

  try {
    const certPem = readFileSync(certPath, 'utf8');
    const x509 = new X509Certificate(certPem);
    
    // x509.publicKey is already a KeyObject - get its type directly
    // The publicKey property returns a KeyObject with asymmetricKeyType
    const keyType = x509.publicKey.asymmetricKeyType;
    
    if (keyType === 'ec') {
      return 'es256';
    }
    if (keyType === 'rsa' || keyType === 'rsa-pss') {
      return 'ps256';
    }
    
    throw new Error(`Unsupported public key type: ${keyType}. Expected 'ec', 'rsa', or 'rsa-pss'.`);
  } catch (error: any) {
    if (error instanceof Error) {
      throw new Error(`Failed to detect algorithm from certificate: ${error.message}`);
    }
    throw new Error(`Failed to detect algorithm from certificate: ${String(error)}`);
  }
}

/**
 * Get certificate paths (prefers examples directory, falls back to test fixtures)
 * 
 * @returns Object with certPath, encryptedKeyPath, and keyPath
 */
export function getCertPaths() {
  const certPath = existsSync(EXAMPLE_CERT_PATH) ? EXAMPLE_CERT_PATH : 
                  (process.env.C2PA_TEST_CERT || DEFAULT_CERT_PATH);
  const encryptedKeyPath = existsSync(EXAMPLE_ENCRYPTED_KEY_PATH) ? EXAMPLE_ENCRYPTED_KEY_PATH :
                           (process.env.C2PA_TEST_ENCRYPTED_KEY || DEFAULT_ENCRYPTED_KEY_PATH);
  const keyPath = process.env.C2PA_TEST_KEY || DEFAULT_KEY_PATH;
  return { certPath, encryptedKeyPath, keyPath };
}

/**
 * Get active manifest from reader with comprehensive error logging
 * 
 * This helper function provides detailed diagnostics when getActive() returns null,
 * which helps identify CBOR encoding issues and other manifest parsing problems.
 * 
 * @param reader - The C2PA Reader instance
 * @param context - Optional context string for error messages
 * @returns The active manifest, or throws with detailed error information
 * @throws Error if manifest cannot be retrieved, with detailed diagnostics
 */
export function getActiveManifestWithDiagnostics(
  reader: any,
  context: string = 'reader'
): any {
  // Try to get active manifest - it might throw if there's a decoding error
  let manifest;
  try {
    manifest = reader.getActive();
  } catch (error: any) {
    // If there's a decoding error (e.g., sequence vs map), log it
    console.error(`❌ Error getting active manifest from ${context}:`, error.message);
    if (error.stack) {
      console.error('❌ Error stack:', error.stack);
    }
    throw new Error(`Failed to get active manifest from ${context}: ${error.message}`);
  }
  
  if (!manifest) {
    // Log the actual reader state to diagnose why manifest is null
    try {
      const json = reader.json();
      const manifests = (json as any)?.manifests || {};
      const activeLabel = (json as any)?.active_manifest || (json as any)?.activeManifest;
      const validationStatus = (json as any)?.validation_status || [];
      
      console.error(`❌ Reader state (${context}):`);
      console.error('  Active manifest label:', activeLabel);
      console.error('  Manifests keys:', Object.keys(manifests));
      
      if (validationStatus.length > 0) {
        console.error('  Validation errors:', validationStatus.map((v: any) => `${v.code}: ${v.explanation || v.message || ''}`).join(', '));
        console.error('  Full validation status:', JSON.stringify(validationStatus, null, 2));
      }
      
      if (Object.keys(manifests).length === 0) {
        console.error('  ⚠️  Manifest store is empty - signing may have failed silently');
        console.error('  This suggests one of the assertions caused a decode failure');
      } else {
        // Log decoded assertion labels for comparison
        const manifestKeys = Object.keys(manifests);
        if (manifestKeys.length > 0) {
          const firstManifest = manifests[manifestKeys[0]];
          if (firstManifest?.assertions) {
            const decodedLabels = (firstManifest.assertions as Array<any>)?.map((a: any) => a.label).filter(Boolean);
            console.error('  Decoded assertion labels:', decodedLabels.join(', '));
          }
        }
      }
      
      console.error('  Full JSON (first 2000 chars):', JSON.stringify(json, null, 2).substring(0, 2000));
    } catch (e: any) {
      console.error(`❌ Error getting reader.json() from ${context}:`, e?.message || e);
      console.error('❌ Error stack:', e?.stack);
    }
    
    throw new Error(`Failed to get active manifest from ${context} (returned null)`);
  }
  
  return manifest;
}

