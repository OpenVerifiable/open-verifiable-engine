#!/usr/bin/env tsx
/**
 * Vault Production Setup Script
 * 
 * Automates HashiCorp Vault initialization and configuration for production C2PA key storage.
 * 
 * Usage:
 *   tsx packages/ove-hashicorp-vault/src/setup-vault-production.ts
 *   Or: npm run setup:vault (from package root)
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

// Configuration
const VAULT_CONTAINER = process.env.VAULT_CONTAINER || 'ove-vault';
const VAULT_ADDR = process.env.VAULT_ADDR || 'http://localhost:8200';

// Types
export interface VaultInitResult {
  unsealKeys: string[];
  rootToken: string;
}

export interface AppRoleResult {
  roleId: string;
  secretId: string;
  serviceToken: string;
}

export interface Credentials {
  unsealKey: string;
  rootToken: string;
  roleId: string;
  secretId: string;
  serviceToken: string;
}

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
 * Check if Vault is initialized
 */
export function isVaultInitialized(): boolean {
  try {
    const status = execSync(
      `docker exec ${VAULT_CONTAINER} vault status`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    // Check for "Initialized     true" pattern (with whitespace)
    const initializedMatch = status.match(/Initialized\s+true/);
    return initializedMatch !== null;
  } catch {
    return false;
  }
}

/**
 * Check if Vault is sealed
 */
export function isVaultSealed(): boolean {
  try {
    const status = execSync(
      `docker exec ${VAULT_CONTAINER} vault status`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    // Check for "Sealed          true" pattern (with whitespace)
    const sealedMatch = status.match(/Sealed\s+true/);
    return sealedMatch !== null;
  } catch {
    return true; // Assume sealed if we can't check
  }
}

/**
 * Initialize Vault
 */
export async function initializeVault(): Promise<VaultInitResult> {
  const output = execSync(
    `docker exec -i ${VAULT_CONTAINER} vault operator init -key-shares=1 -key-threshold=1 -format=json`,
    { encoding: 'utf-8', stdio: 'pipe' }
  );
  
  const result = JSON.parse(output);
  return {
    unsealKeys: result.unseal_keys_b64 || [],
    rootToken: result.root_token
  };
}

/**
 * Unseal Vault
 */
export function unsealVault(unsealKey: string): void {
  execSync(
    `docker exec -i ${VAULT_CONTAINER} vault operator unseal ${unsealKey}`,
    { encoding: 'utf-8', stdio: 'pipe' }
  );
}

/**
 * Setup KV v2 secrets engine
 */
export function setupKVEngine(rootToken: string): void {
  try {
    execSync(
      `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault secrets enable -version=2 -path=kv kv`,
      { 
        encoding: 'utf-8', 
        stdio: 'pipe',
        env: { ...process.env, VAULT_TOKEN: rootToken }
      }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // Ignore if already enabled
    if (!errorMessage.includes('path is already in use')) {
      throw error;
    }
  }
}

/**
 * Create C2PA policy
 */
export function createC2PAPolicy(rootToken: string): void {
  const policy = `# Allow read/write to C2PA keys
path "kv/data/ove/config/C2PA_*" {
  capabilities = ["create", "read", "update", "delete"]
}
path "kv/data/ove/config/CA_API_KEY" {
  capabilities = ["read"]
}
path "kv/metadata/ove/config/*" {
  capabilities = ["list", "read", "delete"]
}
`;

  execSync(
    `docker exec -e VAULT_TOKEN="${rootToken}" -i ${VAULT_CONTAINER} vault policy write c2pa-policy -`,
    { 
      encoding: 'utf-8',
      stdio: 'pipe',
      input: policy,
      env: { ...process.env, VAULT_TOKEN: rootToken }
    }
  );
}

/**
 * Setup AppRole authentication
 */
export async function setupAppRole(rootToken: string): Promise<AppRoleResult> {
  // Enable AppRole auth method
  try {
    execSync(
      `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault auth enable approle`,
      { 
        encoding: 'utf-8', 
        stdio: 'pipe',
        env: { ...process.env, VAULT_TOKEN: rootToken }
      }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // Ignore if already enabled
    if (!errorMessage.includes('path is already in use')) {
      throw error;
    }
  }

  // Create role
  execSync(
    `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault write auth/approle/role/c2pa-server token_policies=c2pa-policy token_ttl=1h token_max_ttl=4h`,
    { 
      encoding: 'utf-8', 
      stdio: 'pipe',
      env: { ...process.env, VAULT_TOKEN: rootToken }
    }
  );

  // Get role ID
  const roleId = execSync(
    `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault read -field=role_id auth/approle/role/c2pa-server/role-id`,
    { 
      encoding: 'utf-8', 
      stdio: 'pipe',
      env: { ...process.env, VAULT_TOKEN: rootToken }
    }
  ).trim();

  // Get secret ID
  const secretId = execSync(
    `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault write -field=secret_id -f auth/approle/role/c2pa-server/secret-id`,
    { 
      encoding: 'utf-8', 
      stdio: 'pipe',
      env: { ...process.env, VAULT_TOKEN: rootToken }
    }
  ).trim();

  // Generate service token
  const serviceToken = execSync(
    `docker exec -e VAULT_TOKEN="${rootToken}" ${VAULT_CONTAINER} vault write -field=token auth/approle/login role_id="${roleId}" secret_id="${secretId}"`,
    { 
      encoding: 'utf-8', 
      stdio: 'pipe',
      env: { ...process.env, VAULT_TOKEN: rootToken }
    }
  ).trim();

  return { roleId, secretId, serviceToken };
}

/**
 * Save credentials to file
 */
export function saveCredentials(credentials: Credentials): void {
  const keysDir = join(process.cwd(), 'vault-keys');
  
  if (!existsSync(keysDir)) {
    mkdirSync(keysDir, { mode: 0o700, recursive: true });
  }
  
  const credentialsFile = join(keysDir, 'credentials.json');
  writeFileSync(
    credentialsFile,
    JSON.stringify(credentials, null, 2),
    { mode: 0o600 }
  );
}

/**
 * Load credentials from file
 */
export function loadCredentials(): Credentials | null {
  const credentialsFile = join(process.cwd(), 'vault-keys', 'credentials.json');
  
  if (!existsSync(credentialsFile)) {
    return null;
  }
  
  const content = readFileSync(credentialsFile, 'utf-8');
  return JSON.parse(content) as Credentials;
}

/**
 * Main setup function
 */
export async function main(): Promise<void> {
  console.log('🔐 Vault Production Setup');
  console.log('========================\n');

  // Check if Vault is running
  if (!isVaultRunning()) {
    console.error('❌ Vault container is not running');
    console.error(`   Start it with: docker compose -f docker-compose.production.yml --profile vault up -d vault`);
    process.exit(1);
  }

  // Wait for Vault to be ready
  console.log('⏳ Waiting for Vault to be ready...');
  try {
    await waitForVault(30);
  } catch (error) {
    console.error('❌ Vault is not responding');
    process.exit(1);
  }

  let unsealKey: string;
  let rootToken: string;

  // Initialize if needed
  if (!isVaultInitialized()) {
    console.log('🚀 First-time initialization required');
    const initResult = await initializeVault();
    unsealKey = initResult.unsealKeys[0];
    rootToken = initResult.rootToken;
    
    console.log('🔓 Unsealing Vault...');
    unsealVault(unsealKey);
  } else {
    console.log('✅ Vault is already initialized');
    
    // Check if sealed
    if (isVaultSealed()) {
      console.log('🔒 Vault is sealed');
      const savedCreds = loadCredentials();
      if (savedCreds?.unsealKey) {
        unsealKey = savedCreds.unsealKey;
        unsealVault(unsealKey);
      } else {
        console.error('❌ Vault is sealed and no unseal key found');
        console.error('   Expected file: vault-keys/credentials.json');
        process.exit(1);
      }
    }
    
    // Try to get root token from saved credentials
    const savedCreds = loadCredentials();
    if (savedCreds?.rootToken) {
      rootToken = savedCreds.rootToken;
    } else {
      console.error('❌ Root token not found. Vault was initialized but credentials are missing.');
      process.exit(1);
    }
  }

  // Setup KV engine
  console.log('📦 Enabling KV v2 secrets engine...');
  setupKVEngine(rootToken);

  // Create policy
  console.log('📝 Creating C2PA policy...');
  createC2PAPolicy(rootToken);

  // Setup AppRole
  console.log('🔐 Setting up AppRole authentication...');
  const { roleId, secretId, serviceToken } = await setupAppRole(rootToken);

  // Save credentials
  console.log('💾 Saving credentials...');
  saveCredentials({
    unsealKey: unsealKey!,
    rootToken,
    roleId,
    secretId,
    serviceToken
  });

  console.log('\n✅ Vault setup complete!');
  console.log('\n📝 Next steps:');
  console.log(`   1. Set VAULT_TOKEN="${serviceToken}" in your environment`);
  console.log('   2. Update .env file with the service token');
  console.log('   3. Restart services: docker compose restart');
  console.log('\n⚠️  IMPORTANT: Backup vault-keys/credentials.json securely!');
}

// Run if executed directly (not imported as module)
// Check if this file is being run directly via tsx/node
const isMainModule = process.argv[1] && (
  process.argv[1].includes('setup-vault-production') ||
  process.argv[1].endsWith('setup-vault-production.ts') ||
  process.argv[1].endsWith('setup-vault-production.js')
);

if (isMainModule || import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    console.error('❌ Setup failed:', error);
    process.exit(1);
  });
}

