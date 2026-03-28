/**
 * Opt-in Vault bootstrap: seed C2PA signing material when KV keys are missing.
 */

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { VaultC2PAKeyStorage, type VaultConfigManager } from './vault-storage.js';
import {
  createCSR,
  generateKeyPair,
  requestCertificate,
  type CSRRequest,
  type SSLConfig,
  DEFAULT_SSLCOM_API_ENDPOINT,
  DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
  DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
  SSLCOM_CONFORMANCE_TEST_API_KEY
} from './sslcom-certificate-request.js';

export interface VaultBootstrapLogger {
  info(message: string): void;
  warn(message: string): void;
}

export type VaultBootstrapAction = 'none' | 'examples' | 'sslcom';

export interface EnsureVaultSigningKeysOptions {
  vaultManager: VaultConfigManager;
  vaultKeyId: string;
  log: VaultBootstrapLogger;
  /** Read bundled PEMs into Vault (dev/smoke only). */
  bootstrapFromExamples: boolean;
  /** Request cert from SSL.com and store (requires outbound HTTPS). */
  autoProvisionSslCom: boolean;
  /** SSL.com API key; if unset during auto-provision, the shared conformance test key is used (not for production). */
  sslComApiKey?: string;
  sslComApiEndpoint?: string;
  certificateProfileId?: string;
  conformingProductId?: string;
  csrSubject: CSRRequest;
  /** Paths relative to process.cwd() unless absolute. */
  examplePrivateKeyPath: string;
  exampleCertificatePath: string;
}

function envTruthy(v: string | undefined): boolean {
  if (!v) return false;
  const s = v.trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes';
}

/**
 * Parse env into options for server startup. Caller supplies vaultManager and log.
 */
export function vaultBootstrapOptionsFromEnv(cwd: string): Omit<EnsureVaultSigningKeysOptions, 'vaultManager' | 'log' | 'vaultKeyId'> {
  const csrSubject: CSRRequest = {
    cn: process.env.OVE_SSLCOM_CN || process.env.SSLCOM_CN || 'Open Verifiable Engine',
    o: process.env.OVE_SSLCOM_ORG || process.env.SSLCOM_ORG || 'Open Verifiable',
    c: process.env.OVE_SSLCOM_COUNTRY || process.env.SSLCOM_COUNTRY || 'US'
  };

  return {
    bootstrapFromExamples: envTruthy(process.env.OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES),
    autoProvisionSslCom: envTruthy(process.env.OVE_VAULT_AUTO_PROVISION),
    sslComApiKey: process.env.SSL_COM_API_KEY,
    sslComApiEndpoint: process.env.SSL_COM_API_ENDPOINT || DEFAULT_SSLCOM_API_ENDPOINT,
    certificateProfileId:
      process.env.SSL_COM_CERTIFICATE_PROFILE_ID || DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
    conformingProductId:
      process.env.SSL_COM_CONFORMING_PRODUCT_ID || DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
    csrSubject,
    examplePrivateKeyPath: path.resolve(
      cwd,
      process.env.OVE_EXAMPLE_PRIVATE_KEY_PATH || 'examples/private_key.pk8.pem'
    ),
    exampleCertificatePath: path.resolve(
      cwd,
      process.env.OVE_EXAMPLE_CERTIFICATE_PATH || 'examples/certificate.pem'
    )
  };
}

/**
 * If Vault already has a private key for vaultKeyId, no-op.
 * Otherwise seed from examples and/or SSL.com per flags, or throw a clear error.
 */
export async function ensureVaultSigningKeys(
  options: EnsureVaultSigningKeysOptions
): Promise<{ action: VaultBootstrapAction }> {
  const { vaultManager, vaultKeyId, log } = options;
  const privKeyName = `C2PA_PRIVATE_KEY_${vaultKeyId}`;

  const existing = await vaultManager.get(privKeyName, undefined, true);
  if (existing) {
    return { action: 'none' };
  }

  const storage = new VaultC2PAKeyStorage(vaultManager);

  if (options.bootstrapFromExamples) {
    if (!existsSync(options.examplePrivateKeyPath)) {
      throw new Error(
        `OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES: private key not found: ${options.examplePrivateKeyPath}`
      );
    }
    if (!existsSync(options.exampleCertificatePath)) {
      throw new Error(
        `OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES: certificate not found: ${options.exampleCertificatePath}`
      );
    }
    const privateKeyPem = await readFile(options.examplePrivateKeyPath, 'utf8');
    const certificatePem = await readFile(options.exampleCertificatePath, 'utf8');
    await storage.storePrivateKey(vaultKeyId, privateKeyPem);
    await storage.storeCertificate(vaultKeyId, certificatePem);
    log.warn(
      'OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES: stored bundled PEMs in Vault. Do not use for production if the certificate is expired or test-only.'
    );
    log.info(`Vault signing keys seeded from examples for VAULT_KEY_ID=${vaultKeyId}`);
    return { action: 'examples' };
  }

  if (options.autoProvisionSslCom) {
    const explicitKey = options.sslComApiKey?.trim();
    const apiKey = explicitKey || SSLCOM_CONFORMANCE_TEST_API_KEY;
    if (!explicitKey) {
      log.warn(
        'OVE_VAULT_AUTO_PROVISION: SSL_COM_API_KEY is unset; using the built-in SSL.com conformance test API key. Set SSL_COM_API_KEY for production.'
      );
    }
    const sslConfig: SSLConfig = {
      apiEndpoint: options.sslComApiEndpoint || DEFAULT_SSLCOM_API_ENDPOINT,
      apiKey,
      certificateProfileId:
        options.certificateProfileId || DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
      conformingProductId: options.conformingProductId || DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
      subject: options.csrSubject
    };
    log.info(`OVE_VAULT_AUTO_PROVISION: requesting certificate from ${sslConfig.apiEndpoint} ...`);
    const { privateKey } = generateKeyPair();
    const csr = await createCSR(privateKey, options.csrSubject);
    const { certificate } = await requestCertificate(csr, sslConfig);
    await storage.storePrivateKey(vaultKeyId, privateKey);
    await storage.storeCertificate(vaultKeyId, certificate);
    log.info(`OVE_VAULT_AUTO_PROVISION: stored new key and certificate for VAULT_KEY_ID=${vaultKeyId}`);
    return { action: 'sslcom' };
  }

  throw new Error(
    `Vault has no signing key for VAULT_KEY_ID="${vaultKeyId}" (expected ${privKeyName}). ` +
      'Options: (1) Write C2PA_PRIVATE_KEY_* and C2PA_CERTIFICATE_* to KV, or ' +
      '(2) set OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES=1 to load bundled examples, or ' +
      '(3) set OVE_VAULT_AUTO_PROVISION=1 to enroll via SSL.com (uses SSL_COM_API_KEY if set, otherwise the shared conformance test key).'
  );
}
