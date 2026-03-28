#!/usr/bin/env tsx
/**
 * Provision Test Certificate from SSL.com
 *
 * @conformance O.1 - Certificate Enrollment Process
 */

import { writeFile } from 'node:fs/promises';

import {
  generateKeyPair,
  createCSR,
  requestCertificate,
  type CSRRequest,
  type SSLConfig,
  DEFAULT_SSLCOM_API_ENDPOINT,
  DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
  DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID
} from '@ove/c2pa';

export {
  generateKeyPair,
  createCSR,
  requestCertificate,
  type CSRRequest,
  type SSLConfig
};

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

  await vault.set(`C2PA_PRIVATE_KEY_${keyId}`, privateKey, true);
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

  const sslConfig: SSLConfig = {
    apiEndpoint: DEFAULT_SSLCOM_API_ENDPOINT,
    apiKey: options.apiKey,
    certificateProfileId: DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
    conformingProductId: DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
    subject: options.subject
  };

  console.log('1️⃣  Generating ECDSA P-256 key pair...');
  const { privateKey } = generateKeyPair();
  console.log('   ✅ Key pair generated\n');

  console.log('2️⃣  Creating Certificate Signing Request...');
  const csr = await createCSR(privateKey, options.subject);
  console.log('   ✅ CSR created\n');

  console.log('3️⃣  Requesting certificate from SSL.com...');
  const { certificate, serialNumber } = await requestCertificate(csr, sslConfig);
  console.log(`   ✅ Certificate issued (Serial: ${serialNumber})\n`);

  console.log('4️⃣  Storing in HashiCorp Vault...');
  await storeInVault(options.vaultKeyId, privateKey, certificate);
  console.log('   ✅ Stored securely\n');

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
  const apiKey =
    args.find(arg => arg.startsWith('--api-key='))?.split('=')[1] ||
    process.env.SSL_COM_API_KEY;

  if (!apiKey) {
    console.error('❌ SSL.com API key required');
    console.error('   Usage: tsx scripts/conformance/provision-test-cert.ts --api-key=<key>');
    console.error('   Or set: SSL_COM_API_KEY environment variable');
    process.exit(1);
  }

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
