import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { createHash } from 'crypto';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd());

/**
 * Test Docker Environment Helper
 * Provides utilities for setting up and cleaning test environments
 */
export class TestDockerEnvironment {
  private docker: DockerUtils;
  private vault: VaultClient;

  constructor() {
    this.docker = new DockerUtils(COMPOSE_DIR);
    this.vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
  }

  /**
   * Ensure required services are running
   */
  async ensureServices(services: string[]): Promise<void> {
    for (const service of services) {
      const isHealthy = await this.docker.waitForHealthy(service, 30);
      if (!isHealthy) {
        throw new Error(`Service ${service} did not become healthy`);
      }
    }
  }

  /**
   * Clean database (drop and recreate tables)
   */
  async cleanDatabase(dbName: string): Promise<void> {
    // Note: In a real test, you might want to drop specific tables
    // For now, we'll just ensure the database is accessible
    try {
      await this.docker.psql(dbName, 'SELECT 1;');
    } catch (error) {
      throw new Error(`Database ${dbName} is not accessible: ${error}`);
    }
  }

  /**
   * Create a test user in Logto
   */
  async createTestUser(username: string, email: string): Promise<string> {
    // This would require Logto API client
    // For now, return a placeholder
    return `test-user-${Date.now()}`;
  }

  /**
   * Get a value from Vault
   */
  async getVaultValue(path: string, key: string): Promise<string | null> {
    return this.vault.get(path, key);
  }

  /**
   * Set a value in Vault
   */
  async setVaultValue(path: string, key: string, value: string): Promise<void> {
    await this.vault.upsert(path, key, value);
  }

  /**
   * Clean up test resources
   */
  async cleanup(): Promise<void> {
    // Cleanup would be done per-test to avoid conflicts
  }
}

/**
 * API Key Testing Utilities
 * Helper functions for testing API key consistency
 */
export class ApiKeyTestHelpers {
  /**
   * Delete all System Admin API keys from database
   */
  static async cleanupApiKeys(
    docker: DockerUtils,
    dbName: string,
    customerId?: string
  ): Promise<number> {
    let query = `DELETE FROM "apiKey" WHERE name = 'System Admin API Key (Auto-Init)'`;
    if (customerId) {
      const escaped = customerId.replace(/'/g, "''");
      query += ` AND "customerId" = '${escaped}'`;
    }
    query += ';';

    try {
      const result = await docker.psql(dbName, query);
      // Parse DELETE count from result
      const match = result.match(/DELETE (\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    } catch (error) {
      console.warn(`Failed to cleanup API keys: ${error}`);
      return 0;
    }
  }

  /**
   * Get API key from Vault
   */
  static async getApiKeyFromVault(vault: VaultClient): Promise<string | null> {
    return vault.get('ove/config', 'SYSTEM_ADMIN_API_KEY');
  }

  /**
   * Get all API keys from database
   */
  static async getApiKeysFromDatabase(
    docker: DockerUtils,
    dbName: string,
    customerId?: string
  ): Promise<Array<{ fingerprint: string; apiKeyHash: string; customerId: string }>> {
    let query = `SELECT fingerprint, "apiKeyHash", "customerId" FROM "apiKey" WHERE name = 'System Admin API Key (Auto-Init)'`;
    if (customerId) {
      const escaped = customerId.replace(/'/g, "''");
      query += ` AND "customerId" = '${escaped}'`;
    }
    query += ';';

    try {
      const result = await docker.psql(dbName, query);
      // psql uses -t -A flags, so output is tab-separated values, one row per line
      // Format: "fingerprint\tapiKeyHash\tcustomerId\n"
      const lines = result.split('\n').filter(line => line.trim());
      const keys: Array<{ fingerprint: string; apiKeyHash: string; customerId: string }> = [];
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        
        // Tab-separated format (from -A flag) or pipe-separated (fallback)
        let parts: string[];
        if (trimmed.includes('\t')) {
          parts = trimmed.split('\t').map(p => p.trim());
        } else if (trimmed.includes('|')) {
          parts = trimmed.split('|').map(p => p.trim());
        } else {
          // Single column or unexpected format
          continue;
        }
        
        if (parts.length >= 3 && parts[0] && parts[0].length === 64) {
          keys.push({
            fingerprint: parts[0],
            apiKeyHash: parts[1] || '',
            customerId: parts[2] || '',
          });
        }
      }
      return keys;
    } catch (error) {
      console.warn(`Failed to get API keys from database: ${error}`);
      return [];
    }
  }

  /**
   * Compute SHA256 fingerprint of an API key
   */
  static computeFingerprint(apiKey: string): string {
    return createHash('sha256').update(apiKey).digest('hex');
  }

  /**
   * Verify API key consistency between Vault and Database
   * Returns true if they match, false otherwise
   */
  static async verifyKeyConsistency(
    vault: VaultClient,
    docker: DockerUtils,
    dbName: string
  ): Promise<{ consistent: boolean; vaultKey: string | null; dbFingerprint: string | null; vaultFingerprint: string | null }> {
    const vaultKey = await this.getApiKeyFromVault(vault);
    if (!vaultKey) {
      return { consistent: false, vaultKey: null, dbFingerprint: null, vaultFingerprint: null };
    }

    const vaultFingerprint = this.computeFingerprint(vaultKey);
    const dbKeys = await this.getApiKeysFromDatabase(docker, dbName);
    
    // Check if any database key matches the Vault fingerprint
    const matchingKey = dbKeys.find(key => key.fingerprint === vaultFingerprint);
    const dbFingerprint = matchingKey?.fingerprint || null;

    return {
      consistent: matchingKey !== undefined,
      vaultKey,
      dbFingerprint,
      vaultFingerprint,
    };
  }

  /**
   * Count API keys in database
   */
  static async countApiKeys(
    docker: DockerUtils,
    dbName: string,
    customerId?: string
  ): Promise<number> {
    let query = `SELECT COUNT(*) FROM "apiKey" WHERE name = 'System Admin API Key (Auto-Init)'`;
    if (customerId) {
      const escaped = customerId.replace(/'/g, "''");
      query += ` AND "customerId" = '${escaped}'`;
    }
    query += ';';

    try {
      const result = await docker.psql(dbName, query);
      // psql uses -t -A flags, so output is just the number (possibly with whitespace)
      const trimmed = result.trim();
      const num = parseInt(trimmed, 10);
      return isNaN(num) ? 0 : num;
    } catch (error) {
      console.warn(`Failed to count API keys: ${error}`);
      return 0;
    }
  }
}





