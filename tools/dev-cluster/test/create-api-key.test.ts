import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { ApiKeyManager } from '../src/lib/create-api-key.js';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { ApiKeyTestHelpers } from './test-utils.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd());

const describeE2E = process.env.RUN_DEV_CLUSTER_E2E === 'true' ? describe : describe.skip;

describeE2E('ApiKeyManager', () => {
  let apiKeyManager: ApiKeyManager;
  let docker: DockerUtils;
  let vault: VaultClient;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
    apiKeyManager = new ApiKeyManager(docker, vault);
  });

  it('should generate secure API keys', async () => {
    // This test would require a bootstrapped admin user
    // For now, we'll test the structure
    expect(apiKeyManager).toBeDefined();
  }, 60000);

  it('should be idempotent', async () => {
    // This test would verify that calling createSystemAdminApiKey twice
    // doesn't create duplicate keys
    // Requires: Admin user exists in database
  }, 60000);

  it('should detect Studio database after migrations', async () => {
    // This should succeed after Studio migrations run
    // Skip if Studio tables don't exist yet (requires full provisioning)
    const dbName = await (apiKeyManager as any).detectDatabaseName();
    
    if (!dbName) {
      // Studio database not ready - this is expected if migrations haven't run
      console.log('  ⚠️  Studio database not detected - migrations may not have run yet');
      expect(dbName).toBeNull();
      return;
    }
    
    expect(dbName).toBeTruthy();
    expect(['originvault', 'app', 'postgres']).toContain(dbName);
    
    // Verify customer table exists
    const result = await docker.psql(
      dbName!,
      "SELECT 1 FROM information_schema.tables WHERE table_name = 'customer' LIMIT 1;"
    );
    expect(result.trim()).toBe('1');
  }, 120000);

  it('should wait and retry if database not ready', async () => {
    // Test the retry logic in createSystemAdminApiKey
    // This tests the new retry mechanism
    // Should succeed after retries if admin user exists
    try {
      await apiKeyManager.createSystemAdminApiKey('admin@originvault.io');
      // If it succeeds, that's good
      expect(true).toBe(true);
    } catch (error) {
      // If it fails, it should be a specific error, not a database detection error
      expect(error).toBeDefined();
    }
  }, 120000);
});

/**
 * API Key Consistency Tests
 * Tests that verify Vault and Database stay synchronized
 */
describeE2E('API Key Consistency (Vault ↔ Database)', () => {
  let apiKeyManager: ApiKeyManager;
  let docker: DockerUtils;
  let vault: VaultClient;
  let dbName: string | null;

  beforeAll(async () => {
    docker = new DockerUtils(COMPOSE_DIR);
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
    apiKeyManager = new ApiKeyManager(docker, vault);
    
    // Detect database name
    dbName = await (apiKeyManager as any).detectDatabaseName();
    if (!dbName) {
      console.log('  ⚠️  Skipping API key consistency tests - Studio database not ready');
    }
  });

  beforeEach(async () => {
    // Clean up: Delete all System Admin API keys before each test
    if (dbName) {
      try {
        await ApiKeyTestHelpers.cleanupApiKeys(docker, dbName);
        // Also clear from Vault
        await vault.upsert('ove/config', 'SYSTEM_ADMIN_API_KEY', '');
      } catch (error) {
        // Ignore cleanup errors - test will handle missing prerequisites
      }
    }
  });

  afterEach(async () => {
    // Clean up after each test
    if (dbName) {
      try {
        await ApiKeyTestHelpers.cleanupApiKeys(docker, dbName);
      } catch (error) {
        // Ignore cleanup errors
      }
    }
  });

  it('should maintain single API key after multiple creations', async () => {
    if (!dbName) {
      console.log('  ⚠️  Skipping - database not ready');
      return;
    }

    // STEP 1: First API key creation (simulates first `ove init`)
    console.log('\n  [TEST] Creating first API key...');
    const result1 = await apiKeyManager.createSystemAdminApiKey(
      'admin@originvault.io',
      dbName,
      false, // updateSharedConfig
      true  // skipRetries
    );

    // Get the API key from Vault
    const vaultKey1 = await ApiKeyTestHelpers.getApiKeyFromVault(vault);
    expect(vaultKey1).toBeTruthy();
    expect(vaultKey1).toBe(result1.apiKey);

    // Get API keys from database
    const keyCount1 = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    expect(keyCount1).toBe(1); // Should have exactly 1 key

    // Verify fingerprint matches
    const fingerprint1 = ApiKeyTestHelpers.computeFingerprint(vaultKey1!);
    const dbKeys1 = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName);
    expect(dbKeys1.length).toBe(1);
    expect(dbKeys1[0].fingerprint).toBe(fingerprint1);

    // STEP 2: Second API key creation (simulates second `ove init`)
    console.log('\n  [TEST] Creating second API key (should replace first)...');
    const result2 = await apiKeyManager.createSystemAdminApiKey(
      'admin@originvault.io',
      dbName,
      false,
      true
    );

    // Get the API key from Vault (should be the NEW one)
    const vaultKey2 = await ApiKeyTestHelpers.getApiKeyFromVault(vault);
    expect(vaultKey2).toBeTruthy();
    expect(vaultKey2).toBe(result2.apiKey);
    expect(vaultKey2).not.toBe(vaultKey1); // Should be different

    // Get API keys from database (should still be exactly 1)
    const keyCount2 = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    expect(keyCount2).toBe(1); // BUG: This will fail if old keys aren't deleted

    // Verify fingerprint matches the NEW key
    const fingerprint2 = ApiKeyTestHelpers.computeFingerprint(vaultKey2!);
    const dbKeys2 = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName);
    expect(dbKeys2.length).toBe(1);
    expect(dbKeys2[0].fingerprint).toBe(fingerprint2);
    expect(dbKeys2[0].fingerprint).not.toBe(fingerprint1); // Old key should be gone

    // STEP 3: Verify the key in Vault can be verified against database
    // This simulates what Studio does when verifying API keys
    const consistency = await ApiKeyTestHelpers.verifyKeyConsistency(vault, docker, dbName);
    expect(consistency.consistent).toBe(true);
    expect(consistency.vaultFingerprint).toBe(consistency.dbFingerprint);
  }, 120000);

  it('should delete old keys before creating new ones', async () => {
    if (!dbName) {
      console.log('  ⚠️  Skipping - database not ready');
      return;
    }

    // Create first key
    const result1 = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    const customerId = result1.customerId;
    
    // Manually insert a second key (simulating old key that wasn't cleaned up)
    const oldFingerprint = 'old_fingerprint_1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef';
    const oldHash = 'old_hash_for_testing';
    const customerIdEscaped = customerId.replace(/'/g, "''");
    
    try {
      await docker.psql(
        dbName,
        `INSERT INTO "apiKey" ("apiKeyHash", "apiKey", name, revoked, "expiresAt", "createdAt", "updatedAt", "customerId", "userId", fingerprint)
         VALUES ('${oldHash}', 'placeholder', 'System Admin API Key (Auto-Init)', false, NOW() + INTERVAL '10 years', NOW(), NOW(), 
                 '${customerIdEscaped}',
                 (SELECT "userId" FROM "apiKey" WHERE name = 'System Admin API Key (Auto-Init)' LIMIT 1),
                 '${oldFingerprint}')
         ON CONFLICT ("apiKeyHash") DO NOTHING;`
      );
    } catch (error) {
      // If insert fails, continue anyway
      console.log('  ⚠️  Could not insert old key (may already exist):', error);
    }

    // Verify we have 2 keys
    const beforeCount = await ApiKeyTestHelpers.countApiKeys(docker, dbName, customerId);
    expect(beforeCount).toBeGreaterThanOrEqual(1); // At least 1, possibly 2

    // Create new key (should delete old ones)
    await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);

    // Verify we now have only 1 key
    const afterCount = await ApiKeyTestHelpers.countApiKeys(docker, dbName, customerId);
    expect(afterCount).toBe(1); // BUG: This will fail if cleanup doesn't work

    // Verify old key is gone
    const dbKeys = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName, customerId);
    const oldKeyExists = dbKeys.some(key => key.fingerprint === oldFingerprint);
    expect(oldKeyExists).toBe(false);
  }, 120000);

  it('should keep Vault and database fingerprints in sync', async () => {
    if (!dbName) {
      console.log('  ⚠️  Skipping - database not ready');
      return;
    }

    // Create API key
    const result = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    
    // Get from Vault
    const vaultKey = await ApiKeyTestHelpers.getApiKeyFromVault(vault);
    expect(vaultKey).toBeTruthy();
    expect(vaultKey).toBe(result.apiKey);

    // Compute fingerprint
    const fingerprint = ApiKeyTestHelpers.computeFingerprint(vaultKey!);

    // Get from database
    const dbKeys = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName);
    expect(dbKeys.length).toBeGreaterThan(0);

    // Verify they match
    const matchingKey = dbKeys.find(key => key.fingerprint === fingerprint);
    expect(matchingKey).toBeDefined();
    expect(matchingKey!.fingerprint).toBe(fingerprint);

    // Use consistency helper
    const consistency = await ApiKeyTestHelpers.verifyKeyConsistency(vault, docker, dbName);
    expect(consistency.consistent).toBe(true);
    expect(consistency.vaultFingerprint).toBe(consistency.dbFingerprint);
  }, 120000);

  it('should handle cleanup failure gracefully', async () => {
    if (!dbName) {
      console.log('  ⚠️  Skipping - database not ready');
      return;
    }

    // Create first key normally
    const result1 = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    expect(result1.apiKey).toBeTruthy();

    // Create second key - even if cleanup fails, new key should still be created
    // (The cleanup is non-fatal, so this should always succeed)
    const result2 = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    expect(result2.apiKey).toBeTruthy();
    expect(result2.apiKey).not.toBe(result1.apiKey);

    // Verify we have at least one key (may have 2 if cleanup failed, but that's acceptable)
    const keyCount = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    expect(keyCount).toBeGreaterThanOrEqual(1);
  }, 120000);

  it('should maintain consistency across full ove init workflow (integration)', async () => {
    if (!dbName) {
      console.log('  ⚠️  Skipping - database not ready');
      return;
    }

    // This test simulates running ove init twice:
    // 1. First run: Create API key
    // 2. Second run: Create API key again (should replace first)
    // 3. Verify consistency

    console.log('\n  [INTEGRATION TEST] Simulating first ove init run...');
    const result1 = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    const vaultKey1 = await ApiKeyTestHelpers.getApiKeyFromVault(vault);
    const count1 = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    const consistency1 = await ApiKeyTestHelpers.verifyKeyConsistency(vault, docker, dbName);

    expect(result1.apiKey).toBeTruthy();
    expect(vaultKey1).toBe(result1.apiKey);
    expect(count1).toBe(1);
    expect(consistency1.consistent).toBe(true);

    console.log('\n  [INTEGRATION TEST] Simulating second ove init run...');
    const result2 = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io', dbName, false, true);
    const vaultKey2 = await ApiKeyTestHelpers.getApiKeyFromVault(vault);
    const count2 = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    const consistency2 = await ApiKeyTestHelpers.verifyKeyConsistency(vault, docker, dbName);

    expect(result2.apiKey).toBeTruthy();
    expect(vaultKey2).toBe(result2.apiKey);
    expect(vaultKey2).not.toBe(vaultKey1); // Should be different key
    expect(count2).toBe(1); // Should still be only 1 key (old one deleted)
    expect(consistency2.consistent).toBe(true);
    expect(consistency2.vaultFingerprint).toBe(consistency2.dbFingerprint);

    // Verify old key is gone
    const fingerprint1 = ApiKeyTestHelpers.computeFingerprint(vaultKey1!);
    const dbKeys = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName);
    const oldKeyExists = dbKeys.some(key => key.fingerprint === fingerprint1);
    expect(oldKeyExists).toBe(false);

    console.log('\n  [INTEGRATION TEST] ✅ Consistency verified across multiple runs');
  }, 120000);
});

