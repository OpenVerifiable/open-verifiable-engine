/**
 * Certificate provisioning service
 * 
 * Provides high-level certificate provisioning functionality
 * with automatic Vault management and test API key support
 */

import { ensureVaultRunning, checkCertificateExists } from './vault-utils.js';
import { TEST_API_KEY } from './constants.js';
import {
  generateKeyPair,
  createCSR,
  requestCertificate,
  storeInVault,
  type CSRRequest,
  type SSLConfig
} from './provision-test-cert.js';

export type { CSRRequest };

export interface ProvisionCertificateOptions {
  vaultKeyId: string;
  subject: CSRRequest;
  apiKey?: string;
}

/**
 * Get test API key for SSL.com
 */
export function getTestApiKey(): string {
  return TEST_API_KEY;
}

/**
 * Determine if certificate should be provisioned
 */
export async function shouldProvisionCertificate(vaultKeyId: string): Promise<boolean> {
  const exists = await checkCertificateExists(vaultKeyId);
  return !exists;
}

/**
 * Provision certificate from SSL.com and store in Vault
 */
export async function provisionCertificate(
  options: ProvisionCertificateOptions
): Promise<{ certificate: string; serialNumber: string }> {
  // Ensure Vault is running
  await ensureVaultRunning();
  
  // Check if certificate already exists
  const exists = await checkCertificateExists(options.vaultKeyId);
  if (exists) {
    throw new Error(`Certificate ${options.vaultKeyId} already exists in Vault`);
  }
  
  // Get API key (custom or test)
  const apiKey = options.apiKey || process.env.SSL_COM_API_KEY || getTestApiKey();
  
  // SSL.com configuration
  const sslConfig: SSLConfig = {
    apiEndpoint: 'https://api.c2patool.io/v1',
    apiKey,
    certificateProfileId: '764b6cdd-1c1b-4a46-9967-22a112a0b390',
    conformingProductId: '21a5cca2-b9fe-4091-8a98-a1b59c5bae95',
    subject: options.subject
  };
  
  // Step 1: Generate key pair
  const { privateKey } = generateKeyPair();
  
  // Step 2: Create CSR
  const csr = await createCSR(privateKey, options.subject);
  
  // Step 3: Request certificate
  const { certificate, serialNumber } = await requestCertificate(csr, sslConfig);
  
  // Step 4: Store in Vault
  await storeInVault(options.vaultKeyId, privateKey, certificate);
  
  return { certificate, serialNumber };
}

