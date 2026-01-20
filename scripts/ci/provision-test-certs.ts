#!/usr/bin/env tsx
/**
 * CI Certificate Provisioning Script
 * 
 * Provisions fresh test certificates from SSL.com API and saves them
 * to the test fixtures directory for use in CI tests.
 * 
 * Usage:
 *   tsx scripts/ci/provision-test-certs.ts
 * 
 * Requires:
 *   - SSL_COM_API_KEY environment variable (from GitHub secrets)
 *   - C2PA_KEY_PASSWORD environment variable (optional, defaults to 'test-password-for-ci')
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'url';
import {
  generateKeyPair,
  createCSR,
  requestCertificate,
  type CSRRequest,
  type SSLConfig
} from '../../packages/ove-cli/src/conformance/provision-test-cert.js';
import { encryptKey, saveEncryptedKey } from '../../packages/ove-c2pa/src/security/key-storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate output directory
const TEST_CERTS_DIR = join(__dirname, '../../packages/ove-c2pa/tests/fixtures/certs');

async function provisionCICertificates() {
  console.log('🔐 CI Certificate Provisioning');
  console.log('==============================\n');

  // Get API key from environment
  const apiKey = process.env.SSL_COM_API_KEY;
  if (!apiKey) {
    throw new Error('SSL_COM_API_KEY environment variable is required');
  }

  const password = process.env.C2PA_KEY_PASSWORD || 'test-password-for-ci';

  // Create certs directory if it doesn't exist
  await mkdir(TEST_CERTS_DIR, { recursive: true });

  // Subject for test certificate
  const subject: CSRRequest = {
    cn: 'OpenVerifiable Engine Test',
    o: 'OpenVerifiable',
    c: 'US'
  };

  // SSL.com configuration
  const sslConfig: SSLConfig = {
    apiEndpoint: 'https://api.c2patool.io/v1',
    apiKey,
    certificateProfileId: '764b6cdd-1c1b-4a46-9967-22a112a0b390',
    conformingProductId: '21a5cca2-b9fe-4091-8a98-a1b59c5bae95',
    subject
  };

  // Step 1: Generate key pair
  console.log('1️⃣  Generating ECDSA P-256 key pair...');
  const { privateKey } = generateKeyPair();
  console.log('   ✅ Key pair generated\n');

  // Step 2: Create CSR
  console.log('2️⃣  Creating Certificate Signing Request...');
  const csr = await createCSR(privateKey, subject);
  console.log('   ✅ CSR created\n');

  // Step 3: Request certificate
  console.log('3️⃣  Requesting certificate from SSL.com...');
  let certificate: string;
  let serialNumber: string;
  try {
    const result = await requestCertificate(csr, sslConfig);
    certificate = result.certificate;
    serialNumber = result.serialNumber;
    console.log(`   ✅ Certificate issued (Serial: ${serialNumber || 'N/A'})\n`);
  } catch (error) {
    console.error('   ❌ Certificate request failed:', error instanceof Error ? error.message : String(error));
    throw error;
  }
  
  if (!certificate) {
    throw new Error('Certificate is undefined - API response did not contain certificate data');
  }

  // Step 4: Save certificate to file
  console.log('4️⃣  Saving certificate and key to test fixtures...');
  const certPath = join(TEST_CERTS_DIR, 'certificate.pem');
  const keyPath = join(TEST_CERTS_DIR, 'private_key.pk8.pem');
  const encryptedKeyPath = join(TEST_CERTS_DIR, 'private_key.encrypted.json');

  // Validate certificate before writing
  if (!certificate || typeof certificate !== 'string') {
    throw new Error(`Invalid certificate data: expected string, got ${typeof certificate}`);
  }
  
  if (!certificate.includes('BEGIN CERTIFICATE')) {
    throw new Error(`Certificate does not appear to be in PEM format. First 100 chars: ${certificate.substring(0, 100)}`);
  }

  await writeFile(certPath, certificate);
  console.log(`   ✅ Certificate saved: ${certPath}`);

  await writeFile(keyPath, privateKey);
  console.log(`   ✅ Private key saved: ${keyPath}`);

  // Step 5: Create encrypted key
  const encrypted = await encryptKey(privateKey, password);
  await saveEncryptedKey(encryptedKeyPath, encrypted);
  console.log(`   ✅ Encrypted key saved: ${encryptedKeyPath}\n`);

  console.log('✅ CI Certificate provisioning complete!');
  console.log(`\n📝 Certificates saved to: ${TEST_CERTS_DIR}`);
  console.log(`   - certificate.pem`);
  console.log(`   - private_key.pk8.pem`);
  console.log(`   - private_key.encrypted.json\n`);
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  provisionCICertificates().catch((error) => {
    console.error('❌ Certificate provisioning failed:', error.message);
    process.exit(1);
  });
}

export { provisionCICertificates };

