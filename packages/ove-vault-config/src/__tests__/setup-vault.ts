/**
 * Vault Test Setup
 * 
 * Automatically starts a Vault dev server in Docker for integration tests
 */

import { execSync } from 'child_process';

const VAULT_CONTAINER_NAME = 'ove-vault-test';
const VAULT_PORT = 8201; // Use different port to avoid conflicts
const VAULT_ADDR = `http://localhost:${VAULT_PORT}`;
const VAULT_TOKEN = 'test-root-token';

/**
 * Check if Vault container is running
 */
function isVaultRunning(): boolean {
  try {
    const output = execSync(
      `docker ps --filter "name=${VAULT_CONTAINER_NAME}" --format "{{.Names}}"`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    return output.trim() === VAULT_CONTAINER_NAME;
  } catch {
    return false;
  }
}

/**
 * Start Vault in dev mode
 */
export async function startVault(): Promise<void> {
  if (isVaultRunning()) {
    console.log(`✅ Vault container ${VAULT_CONTAINER_NAME} already running`);
    return;
  }

  console.log(`🚀 Starting Vault test container...`);
  
  try {
    // Start Vault in dev mode
    execSync(
      `docker run -d --name ${VAULT_CONTAINER_NAME} ` +
      `-p ${VAULT_PORT}:8200 ` +
      `-e VAULT_DEV_ROOT_TOKEN_ID=${VAULT_TOKEN} ` +
      `-e VAULT_DEV_LISTEN_ADDRESS=0.0.0.0:8200 ` +
      `--rm ` +
      `hashicorp/vault:latest vault server -dev -dev-root-token-id=${VAULT_TOKEN} -dev-listen-address=0.0.0.0:8200`,
      { stdio: 'inherit' }
    );

    // Wait for Vault to be ready
    console.log('⏳ Waiting for Vault to be ready...');
    let attempts = 0;
    const maxAttempts = 30;
    let vaultReady = false;
    
    while (attempts < maxAttempts) {
      try {
        // Check if container is running
        const containerStatus = execSync(
          `docker ps --filter "name=${VAULT_CONTAINER_NAME}" --format "{{.Status}}" 2>/dev/null || echo ""`,
          { encoding: 'utf-8', stdio: 'pipe' }
        );
        
        if (containerStatus.trim()) {
          // Container is running, try to check Vault status
          try {
            const vaultStatus = execSync(
              `docker exec ${VAULT_CONTAINER_NAME} vault status 2>&1`,
              { encoding: 'utf-8', stdio: 'pipe', timeout: 2000 }
            );
            
            if (vaultStatus.includes('Initialized') || vaultStatus.includes('Sealed') === false) {
              vaultReady = true;
              console.log('✅ Vault is ready!');
              break;
            }
          } catch {
            // Vault might still be starting, continue waiting
          }
        }
      } catch {
        // Continue waiting
      }
      
      attempts++;
      if (attempts < maxAttempts) {
        // Wait 1 second before next attempt
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    if (!vaultReady) {
      // Don't throw error, just warn - container might be starting
      console.warn('⚠️  Vault container started but health check timed out');
      console.warn('   Tests will attempt to connect anyway');
    }

    // Wait a bit more for Vault to fully initialize
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Initialize KV engine
    console.log('🔧 Initializing Vault KV engine...');
    try {
      // Enable KV v2 at 'kv' path
      execSync(
        `docker exec ${VAULT_CONTAINER_NAME} sh -c "VAULT_ADDR=http://127.0.0.1:8200 VAULT_TOKEN=${VAULT_TOKEN} vault secrets enable -path=kv -version=2 kv 2>&1" || true`,
        { stdio: 'pipe' }
      );
      console.log('✅ KV engine enabled');
    } catch (error: unknown) {
      // KV might already be enabled, that's okay
      const output = error && typeof error === 'object' && 'stdout' in error
        ? String((error as { stdout?: { toString?: () => string } }).stdout?.toString?.() || '')
        : '';
      if (!output.includes('path is already in use')) {
        console.warn('⚠️  KV engine setup warning:', output);
      }
    }

    console.log(`✅ Vault test container started at ${VAULT_ADDR}`);
    console.log(`   Token: ${VAULT_TOKEN}`);
  } catch (error) {
    console.error('❌ Failed to start Vault:', error);
    throw error;
  }
}

/**
 * Stop Vault container
 */
export function stopVault(): void {
  if (!isVaultRunning()) {
    return;
  }

  console.log(`🛑 Stopping Vault test container...`);
  
  try {
    execSync(`docker stop ${VAULT_CONTAINER_NAME}`, { stdio: 'pipe' });
    console.log('✅ Vault test container stopped');
  } catch {
    // Container might already be stopped (--rm flag removes it)
    console.log('ℹ️  Vault container already stopped or removed');
  }
}

/**
 * Get Vault configuration for tests
 */
export function getVaultConfig() {
  return {
    vaultAddr: VAULT_ADDR,
    vaultToken: VAULT_TOKEN,
  };
}

// Export environment variables for tests
export const VAULT_TEST_ADDR = VAULT_ADDR;
export const VAULT_TEST_TOKEN = VAULT_TOKEN;

