/**
 * Vault utility functions for certificate provisioning
 */

import { execSync } from 'child_process';
import { VAULT_CONTAINER, VAULT_ADDR, VAULT_DEV_TOKEN } from './constants.js';

/**
 * Check if Vault container is running
 */
export function isVaultRunning(): boolean {
  try {
    const output = execSync(
      `docker ps --filter "name=${VAULT_CONTAINER}" --format "{{.Names}}"`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    return output.trim() === VAULT_CONTAINER;
  } catch {
    return false;
  }
}

/**
 * Start Vault via Docker Compose
 */
export async function startVault(): Promise<void> {
  execSync(
    'docker compose --profile vault up -d vault',
    { encoding: 'utf-8', stdio: 'inherit' }
  );
}

/**
 * Wait for Vault to be ready
 */
export async function waitForVault(maxAttempts: number = 30): Promise<void> {
  let attempts = 0;
  
  while (attempts < maxAttempts) {
    try {
      execSync(
        `docker exec ${VAULT_CONTAINER} vault status`,
        { encoding: 'utf-8', stdio: 'pipe', timeout: 2000 }
      );
      return; // Vault is ready
    } catch {
      attempts++;
      if (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }
  
  throw new Error('Vault not responding after maximum attempts');
}

/**
 * Check if certificate exists in Vault
 */
export async function checkCertificateExists(keyId: string): Promise<boolean> {
  const { VaultConfigManager } = await import('@ove/hashicorp-vault');
  
  const vault = new VaultConfigManager({
    vaultAddr: process.env.VAULT_ADDR || VAULT_ADDR,
    vaultToken: getVaultToken()
  });
  
  const initialized = await vault.initialize();
  if (!initialized || !vault.isVaultAvailable()) {
    return false;
  }
  
  const certificate = await vault.get(`C2PA_CERTIFICATE_${keyId}`, undefined, false);
  return certificate !== undefined && certificate !== null;
}

/**
 * Get Vault token (from env or dev token)
 */
export function getVaultToken(): string {
  return process.env.VAULT_TOKEN || VAULT_DEV_TOKEN;
}

/**
 * Ensure Vault is running, start if needed
 */
export async function ensureVaultRunning(): Promise<void> {
  if (isVaultRunning()) {
    return; // Already running
  }
  
  // Start Vault
  await startVault();
  
  // Wait for it to be ready
  await waitForVault();
}







