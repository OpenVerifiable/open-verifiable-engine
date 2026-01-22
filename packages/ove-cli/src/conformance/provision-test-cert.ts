#!/usr/bin/env tsx
/**
 * Provision Test Certificate from SSL.com
 * 
 * Automates certificate enrollment for C2PA testing:
 * 1. Generate key pair (or use existing)
 * 2. Create CSR
 * 3. Request certificate from SSL.com API
 * 4. Store key and certificate in HashiCorp Vault
 * 
 * @conformance O.1 - Certificate Enrollment Process
 * 
 * Usage:
 *   tsx scripts/conformance/provision-test-cert.ts --api-key <SSL.com API key>
 */

import { generateKeyPairSync, createSign } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

export interface CSRRequest {
  cn: string;  // Common Name
  o: string;   // Organization
  c: string;   // Country
}

export interface SSLConfig {
  certificateProfileId: string;
  conformingProductId: string;
  apiKey: string;
  apiEndpoint: string;
  subject: CSRRequest;
}

/**
 * Generate ECDSA P-256 key pair for C2PA signing
 * 
 * @conformance O.2 - Key Generation
 */
export function generateKeyPair(): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',  // secp256r1 - required for ES256
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });

  return { privateKey, publicKey };
}

/**
 * Create Certificate Signing Request (CSR) using OpenSSL
 * 
 * @conformance O.1 - CSR Generation for CA Enrollment
 * 
 * Note: Using OpenSSL for CSR generation as it properly handles ECDSA keys.
 * node-forge has limitations with EC keys in CSR creation.
 */
export async function createCSR(
  privateKey: string,
  subject: CSRRequest
): Promise<string> {
  const { execSync } = await import('child_process');
  const { writeFile, readFile, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  
  const tempDir = join(tmpdir(), `csr-${Date.now()}`);
  const keyPath = join(tempDir, 'private.pem');
  const csrPath = join(tempDir, 'request.csr');
  
  try {
    // Create temp directory
    await import('node:fs/promises').then(fs => fs.mkdir(tempDir, { recursive: true }));
    
    // Write private key
    await writeFile(keyPath, privateKey);
    
    // Generate CSR with OpenSSL
    const subjectString = `/C=${subject.c}/O=${subject.o}/CN=${subject.cn}`;
    execSync(
      `openssl req -new -key "${keyPath}" -out "${csrPath}" -subj "${subjectString}"`,
      { stdio: 'pipe' }
    );
    
    // Read CSR
    const csr = await readFile(csrPath, 'utf8');
    
    // Cleanup
    await rm(tempDir, { recursive: true, force: true });
    
    return csr;
  } catch (error) {
    // Cleanup on error
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

/**
 * Request certificate from SSL.com API
 * 
 * @conformance O.1 - Certificate Enrollment with CA
 */
export async function requestCertificate(
  csr: string,
  config: SSLConfig
): Promise<{ certificate: string; serialNumber: string }> {
  const response = await fetch(`${config.apiEndpoint}/certificate-requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      certificate_profile_id: config.certificateProfileId,
      certificate_signing_request: csr,
      conforming_product_id: config.conformingProductId,
      experimental: {
        CN: config.subject.cn,
        O: config.subject.o,
        C: config.subject.c
      }
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`SSL.com API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  
  // Log response for debugging (in CI)
  if (process.env.CI || process.env.DEBUG) {
    console.log('API Response keys:', Object.keys(data).join(', '));
    if (process.env.DEBUG) {
      console.log('Full API Response:', JSON.stringify(data, null, 2));
    }
  }
  
  // Handle different possible response structures
  // New API structure: { id, certificates: [{ pem, serial, ... }] }
  let certificate: string | undefined;
  let serialNumber: string | undefined;
  
  if (data.certificates && Array.isArray(data.certificates) && data.certificates.length > 0) {
    // New structure: certificates array
    const certObj = data.certificates[0];
    certificate = certObj.pem || certObj.certificate || certObj.cert;
    serialNumber = certObj.serial || certObj.serial_number || certObj.serialNumber;
  } else {
    // Legacy structure: direct fields
    certificate = data.certificate || data.cert || data.certificate_pem || data.pem || data.certificate_chain?.[0];
    serialNumber = data.serial_number || data.serialNumber || data.serial || data.id || data.certificate_id;
  }
  
  if (!certificate) {
    const errorMsg = `Certificate not found in API response. Available keys: ${Object.keys(data).join(', ')}`;
    console.error('API Response:', JSON.stringify(data, null, 2));
    throw new Error(errorMsg);
  }
  
  // Ensure certificate is a string
  const certString = typeof certificate === 'string' ? certificate : String(certificate);
  
  return {
    certificate: certString,
    serialNumber: serialNumber ? String(serialNumber) : 'N/A'
  };
}

/**
 * Store key and certificate in HashiCorp Vault
 * 
 * @conformance O.2 - Secure Key Storage
 */
export async function storeInVault(
  keyId: string,
  privateKey: string,
  certificate: string
): Promise<void> {
  const { VaultConfigManager } = await import('@ove/hashicorp-vault');
  
  const vault = new VaultConfigManager({
    vaultAddr: process.env.VAULT_ADDR || 'http://localhost:8200',
    vaultToken: process.env.VAULT_TOKEN
  });
  
  await vault.initialize();
  
  // Store private key (marked as secret)
  await vault.set(`C2PA_PRIVATE_KEY_${keyId}`, privateKey, true);
  
  // Store certificate (public)
  await vault.set(`C2PA_CERTIFICATE_${keyId}`, certificate, false);
  
  console.log(`✅ Stored in Vault: kv/ove/config/C2PA_*_${keyId}`);
}

/**
 * Main provisioning function
 */
export async function provisionTestCertificate(options: {
  apiKey: string;
  vaultKeyId: string;
  subject: CSRRequest;
  saveToFiles?: boolean;
}): Promise<void> {
  console.log('🔐 C2PA Test Certificate Provisioning');
  console.log('=====================================\n');
  
  // SSL.com configuration
  const sslConfig: SSLConfig = {
    apiEndpoint: 'https://api.c2patool.io/v1',
    apiKey: options.apiKey,
    // Test profile IDs from SSL.com
    certificateProfileId: '764b6cdd-1c1b-4a46-9967-22a112a0b390',
    conformingProductId: '21a5cca2-b9fe-4091-8a98-a1b59c5bae95',
    subject: options.subject
  };
  
  // Step 1: Generate key pair
  console.log('1️⃣  Generating ECDSA P-256 key pair...');
  const { privateKey, publicKey } = generateKeyPair();
  console.log('   ✅ Key pair generated\n');
  
  // Step 2: Create CSR
  console.log('2️⃣  Creating Certificate Signing Request...');
  const csr = await createCSR(privateKey, options.subject);
  console.log('   ✅ CSR created\n');
  
  // Step 3: Request certificate
  console.log('3️⃣  Requesting certificate from SSL.com...');
  const { certificate, serialNumber } = await requestCertificate(csr, sslConfig);
  console.log(`   ✅ Certificate issued (Serial: ${serialNumber})\n`);
  
  // Step 4: Store in Vault
  console.log('4️⃣  Storing in HashiCorp Vault...');
  await storeInVault(options.vaultKeyId, privateKey, certificate);
  console.log('   ✅ Stored securely\n');
  
  // Optional: Save to files for backup
  if (options.saveToFiles) {
    console.log('5️⃣  Saving backup to files...');
    const { encryptKey, saveEncryptedKey } = await import('@ove/c2pa');
    
    const password = process.env.C2PA_KEY_PASSWORD || 'change-this-password';
    const encrypted = await encryptKey(privateKey, password);
    
    await saveEncryptedKey(`./certs/${options.vaultKeyId}.encrypted.json`, encrypted);
    await writeFile(`./certs/${options.vaultKeyId}.pem`, certificate);
    console.log('   ✅ Backup files saved to ./certs/\n');
  }
  
  console.log('✅ Certificate provisioning complete!');
  console.log('\n📝 Next steps:');
  console.log('   1. Verify certificate in Vault');
  console.log('   2. Test signing with: npm run test:signing');
  console.log('   3. Validate with c2patool or Adobe Verify');
}

// CLI execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const apiKey = args.find(arg => arg.startsWith('--api-key='))?.split('=')[1] 
    || process.env.SSL_COM_API_KEY;
  
  if (!apiKey) {
    console.error('❌ SSL.com API key required');
    console.error('   Usage: tsx scripts/conformance/provision-test-cert.ts --api-key=<key>');
    console.error('   Or set: SSL_COM_API_KEY environment variable');
    process.exit(1);
  }
  
  // Load from conformance config if available
  const configPath = '.ove-conformance.json';
  let subject: CSRRequest = { cn: 'Test Product', o: 'Test Org', c: 'US' };
  
  try {
    const { readFile } = await import('node:fs/promises');
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    subject = {
      cn: config.product.distinguishedName.cn,
      o: config.product.distinguishedName.o,
      c: config.product.distinguishedName.c
    };
    console.log(`📋 Using DN from ${configPath}`);
  } catch {
    console.log('📋 Using default DN (no config file found)');
  }
  
  await provisionTestCertificate({
    apiKey,
    vaultKeyId: 'test-cert',
    subject,
    saveToFiles: true
  });
}

