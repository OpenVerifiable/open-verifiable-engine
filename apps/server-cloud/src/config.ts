/**
 * Configuration Manager for server-cloud
 * 
 * Provides a unified interface for accessing configuration from Vault
 * with automatic fallback to environment variables.
 * 
 * Usage:
 *   import { getConfig } from './config.js';
 *   const dbUrl = await getConfig('OVE_DB_URL', 'postgres://...');
 */

import { initializeVaultConfig, VaultConfigManager } from '@ove/hashicorp-vault';

let configManager: VaultConfigManager | null = null;
let initialized = false;

/**
 * Initialize configuration manager (call this at app startup)
 */
export async function initializeConfig(): Promise<void> {
  if (initialized) {
    return;
  }

  configManager = await initializeVaultConfig({
    vaultAddr: process.env.VAULT_ADDR || 'http://localhost:8200',
    vaultToken: process.env.VAULT_TOKEN,
    enableEnvFallback: process.env.NODE_ENV !== 'production',
  });

  initialized = true;
}

/**
 * Get configuration value from Vault or environment
 * 
 * @param key - Configuration key
 * @param defaultValue - Default value if not found
 * @param secret - Whether this is a secret (for logging purposes)
 */
export async function getConfig(
  key: string,
  defaultValue?: string,
  secret: boolean = false
): Promise<string | undefined> {
  if (!initialized) {
    await initializeConfig();
  }

  if (!configManager) {
    // Fallback to environment variable if Vault manager failed to initialize
    return process.env[key] || defaultValue;
  }

  return configManager.get(key, defaultValue, secret);
}

/**
 * Get configuration value synchronously (from cache or env)
 * Use this only after async initialization
 */
export function getConfigSync(key: string, defaultValue?: string): string | undefined {
  // First check environment (for immediate access during startup)
  if (process.env[key]) {
    return process.env[key];
  }

  // Then check cache if manager is initialized
  if (configManager) {
    const cached = configManager.getSource(key);
    if (cached) {
      // Get from cache (this is a simplified version - in practice you'd need to expose cache)
      // For now, fall back to process.env
      return process.env[key] || defaultValue;
    }
  }

  return defaultValue;
}

/**
 * Get multiple configuration values at once
 */
export async function getConfigMany(
  keys: string[],
  defaults?: Record<string, string>
): Promise<Record<string, string | undefined>> {
  if (!initialized) {
    await initializeConfig();
  }

  if (!configManager) {
    // Fallback to environment variables
    const results: Record<string, string | undefined> = {};
    for (const key of keys) {
      results[key] = process.env[key] || defaults?.[key];
    }
    return results;
  }

  return configManager.getMany(keys, defaults);
}

/**
 * Set configuration value in Vault
 * 
 * @param key - Configuration key
 * @param value - Configuration value
 * @param secret - Whether this is a secret
 */
export async function putConfig(
  key: string,
  value: string,
  secret: boolean = false
): Promise<void> {
  if (!initialized) {
    await initializeConfig();
  }

  if (!configManager) {
    throw new Error('Vault config manager not initialized');
  }

  await configManager.set(key, value, secret);
}

/**
 * Check if Vault is available
 */
export function isVaultAvailable(): boolean {
  return configManager?.isVaultAvailable() ?? false;
}

/**
 * Configuration keys used by the application
 */
export const ConfigKeys = {
  // Server
  OVE_PUBLIC_ENDPOINT: 'OVE_PUBLIC_ENDPOINT',
  PORT: 'PORT',
  NODE_ENV: 'NODE_ENV',
  
  // Database
  OVE_DB_URL: 'OVE_DB_URL',
  
  // S3 Storage
  OVE_S3_ENDPOINT: 'OVE_S3_ENDPOINT',
  OVE_S3_ACCESS_KEY: 'OVE_S3_ACCESS_KEY',
  OVE_S3_SECRET_KEY: 'OVE_S3_SECRET_KEY',
  OVE_S3_BUCKET: 'OVE_S3_BUCKET',
  
  // Security
  ENCRYPTION_KEY: 'ENCRYPTION_KEY',
  OVE_KMS_SECRET_KEY: 'OVE_KMS_SECRET_KEY',
  
  // Cheqd Studio
  CHEQD_STUDIO_URL: 'CHEQD_STUDIO_URL',
  CHEQD_STUDIO_API_KEY: 'CHEQD_STUDIO_API_KEY',
  CHEQD_STUDIO_CUSTOMER_ID: 'CHEQD_STUDIO_CUSTOMER_ID',
  CHEQD_STUDIO_ACCESS_TOKEN: 'CHEQD_STUDIO_ACCESS_TOKEN',
  CHEQD_STUDIO_TOKEN_ENDPOINT: 'CHEQD_STUDIO_TOKEN_ENDPOINT',
  CHEQD_STUDIO_CLIENT_ID: 'CHEQD_STUDIO_CLIENT_ID',
  CHEQD_STUDIO_CLIENT_SECRET: 'CHEQD_STUDIO_CLIENT_SECRET',
  // Logto M2M for Studio
  LOGTO_ENDPOINT: 'LOGTO_ENDPOINT',
  LOGTO_STUDIO_M2M_APP_ID: 'LOGTO_STUDIO_M2M_APP_ID',
  LOGTO_STUDIO_M2M_APP_SECRET: 'LOGTO_STUDIO_M2M_APP_SECRET',
  LOGTO_STUDIO_RESOURCE_URL: 'LOGTO_STUDIO_RESOURCE_URL',
  
  // Ngrok
  NGROK_AUTHTOKEN: 'NGROK_AUTHTOKEN',
  NGROK_DOMAIN: 'NGROK_DOMAIN',
  NGROK_FRONTEND_DOMAIN: 'NGROK_FRONTEND_DOMAIN',
  NGROK_S3_DOMAIN: 'NGROK_S3_DOMAIN',
  NGROK_LOGTO_DOMAIN: 'NGROK_LOGTO_DOMAIN',
  NGROK_STUDIO_DOMAIN: 'NGROK_STUDIO_DOMAIN',
  
  // Credentials
  API_KEY_CRED_DEF_ID: 'API_KEY_CRED_DEF_ID',
  POU_CRED_DEF_ID: 'POU_CRED_DEF_ID',
  
  // Engine
  OVE_ENGINE_NAME: 'OVE_ENGINE_NAME',
  OVE_SERVICE_DID: 'OVE_SERVICE_DID',
  CHEQD_DID: 'CHEQD_DID',
  TEST_ISSUER_DID: 'TEST_ISSUER_DID',
  
  // C2PA
  OVE_C2PA_CERT_PATH: 'OVE_C2PA_CERT_PATH',
  OVE_C2PA_KEY_PATH: 'OVE_C2PA_KEY_PATH',
  OVE_C2PA_TSA_URL: 'OVE_C2PA_TSA_URL',
  OVE_PYTHON_PATH: 'OVE_PYTHON_PATH',
  
  // DIDComm
  DIDCOMM_CLEANUP_DAYS: 'DIDCOMM_CLEANUP_DAYS',
  DIDCOMM_CLEANUP_ENABLED: 'DIDCOMM_CLEANUP_ENABLED',
  DIDCOMM_CLEANUP_INTERVAL_MS: 'DIDCOMM_CLEANUP_INTERVAL_MS',
} as const;

