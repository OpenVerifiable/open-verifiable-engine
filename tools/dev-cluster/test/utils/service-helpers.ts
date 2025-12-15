import { DockerUtils } from '../../src/lib/docker-utils.js';
import { VaultClient } from '../../src/lib/vault-client.js';
import { setTimeout } from 'timers/promises';

/**
 * Service health check and utility functions for E2E tests
 */

export interface ServiceHealth {
  studio: boolean;
  studioNode: boolean;
  postgres: boolean;
  vault: boolean;
  allHealthy: boolean;
}

/**
 * Verify all required services are running and healthy
 */
export async function verifyServicesRunning(
  docker: DockerUtils,
  vault: VaultClient,
  timeout: number = 30000
): Promise<ServiceHealth> {
  const startTime = Date.now();
  const health: ServiceHealth = {
    studio: false,
    studioNode: false,
    postgres: false,
    vault: false,
    allHealthy: false,
  };

  // Check PostgreSQL
  try {
    const result = await docker.psql('originvault', 'SELECT 1;');
    health.postgres = result.trim() === '1';
  } catch (error) {
    health.postgres = false;
  }

  // Check Vault
  try {
    health.vault = await vault.isHealthy();
  } catch (error) {
    health.vault = false;
  }

  // Check Studio (via HTTP)
  // Studio may return error for /health, but if it responds, it's running
  try {
    const response = await fetch('http://localhost:3003/health', {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    // Studio is healthy if it responds (even with error, means service is up)
    health.studio = response.status < 500; // Any response < 500 means service is up
  } catch (error) {
    health.studio = false;
  }

  // Check studio-node (via HTTP)
  try {
    const response = await fetch('http://localhost:3004/health', {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    health.studioNode = response.ok;
  } catch (error) {
    health.studioNode = false;
  }

  health.allHealthy = health.studio && health.studioNode && health.postgres && health.vault;
  return health;
}

/**
 * Wait for studio-node to be ready
 */
export async function waitForStudioNodeReady(
  maxAttempts: number = 30,
  delayMs: number = 1000
): Promise<boolean> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch('http://localhost:3004/health', {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        return true;
      }
    } catch (error) {
      // Service not ready yet
    }
    await setTimeout(delayMs);
  }
  return false;
}

/**
 * Wait for Studio to be ready
 */
export async function waitForStudioReady(
  maxAttempts: number = 30,
  delayMs: number = 1000
): Promise<boolean> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch('http://localhost:3003/health', {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        return true;
      }
    } catch (error) {
      // Service not ready yet
    }
    await setTimeout(delayMs);
  }
  return false;
}

/**
 * Restart studio-node service
 */
export async function restartStudioNode(docker: DockerUtils, composeDir: string): Promise<void> {
  // Restart via docker compose
  const { execa } = await import('execa');
  await execa('docker', ['compose', 'restart', 'studio-node'], {
    cwd: composeDir,
  });
  // Wait for service to be ready
  const ready = await waitForStudioNodeReady(30, 1000);
  if (!ready) {
    throw new Error('studio-node did not become ready after restart');
  }
}

/**
 * Get test issuer DID from Vault
 */
export async function getTestIssuerDid(vault: VaultClient): Promise<string | null> {
  try {
    const did = await vault.get('ove/config/public', 'TEST_ISSUER_DID');
    return did || null;
  } catch (error) {
    return null;
  }
}

/**
 * Verify Studio database has required tables
 */
export async function verifyStudioDatabaseTables(
  docker: DockerUtils,
  dbName: string = 'originvault'
): Promise<boolean> {
  try {
    const result = await docker.psql(
      dbName,
      "SELECT COUNT(*) FROM information_schema.tables WHERE table_name IN ('customer', 'user', 'apiKey');"
    );
    const count = parseInt(result.trim()) || 0;
    return count >= 3;
  } catch (error) {
    return false;
  }
}

/**
 * Get API key from Vault
 */
export async function getApiKeyFromVault(vault: VaultClient): Promise<string | null> {
  try {
    const key = await vault.get('ove/config', 'SYSTEM_ADMIN_API_KEY');
    return key || null;
  } catch (error) {
    return null;
  }
}

/**
 * Get customer ID from Vault
 */
export async function getCustomerIdFromVault(vault: VaultClient): Promise<string | null> {
  try {
    const id = await vault.get('ove/config', 'SYSTEM_ADMIN_CUSTOMER_ID');
    return id || null;
  } catch (error) {
    return null;
  }
}

