import { randomBytes, createHash } from 'crypto';
import * as bcrypt from 'bcrypt';
import type { ApiKeyResult } from './types.js';
import { DockerUtils } from './docker-utils.js';
import { VaultClient } from './vault-client.js';

/**
 * API Key Manager for creating and managing System Admin API Keys
 * Replaces create-api-key-lib.sh
 */
export class ApiKeyManager {
  constructor(
    private docker: DockerUtils,
    private vault: VaultClient
  ) {}

  /**
   * Auto-detect Studio database name
   */
  private async detectDatabaseName(): Promise<string | null> {
    const possibleNames = ['originvault', 'app', 'postgres'];

    for (const dbName of possibleNames) {
      try {
        const result = await this.docker.psql(
          dbName,
          "SELECT 1 FROM information_schema.tables WHERE table_name = 'customer' LIMIT 1;"
        );
        if (result.trim()) {
          console.error(`  → Found Studio database: ${dbName} (via docker compose)`);
          return dbName;
        }
      } catch (error) {
        // Continue checking other databases
      }
    }

    return null;
  }

  /**
   * Get user and customer IDs from Studio database
   */
  private async getUserAndCustomerIds(
    dbName: string,
    adminEmail: string
  ): Promise<{ userId: string; customerId: string } | null> {
    // Step 1: Check if customer exists by email
    const customerQuery = `
      SELECT "customerId", email 
      FROM customer 
      WHERE email = '${adminEmail.replace(/'/g, "''")}' 
      LIMIT 1;
    `;

    let customerId: string | null = null;
    
    try {
      console.error(`  [DEBUG] Looking up customer by email: ${adminEmail}`);
      const customerResult = await this.docker.psql(dbName, customerQuery);
      const customerParts = customerResult.trim().split('|');
      
      if (customerParts.length >= 1 && customerParts[0]?.trim()) {
        customerId = customerParts[0].trim();
        console.error(`  [DEBUG] ✓ Found customer: ${customerId}`);
      } else {
        console.error(`  [DEBUG] ✗ No customer found for email: ${adminEmail}`);
        console.error(`  [DEBUG]   This suggests the bootstrap webhook hasn't created the customer yet`);
        return null;
      }
    } catch (error) {
      console.error(`  ❌ Failed to query customer table: ${error}`);
      return null;
    }

    // Step 2: Check if user exists and is linked to the customer
    if (!customerId) {
      return null;
    }

    const userQuery = `
      SELECT "logToId", "customerId" 
      FROM "user" 
      WHERE "customerId" = '${customerId.replace(/'/g, "''")}' 
      LIMIT 1;
    `;

    try {
      console.error(`  [DEBUG] Looking up user record for customerId: ${customerId}`);
      const userResult = await this.docker.psql(dbName, userQuery);
      const userParts = userResult.trim().split('|');
      
      if (userParts.length >= 1 && userParts[0]?.trim()) {
        const userId = userParts[0].trim();
        console.error(`  [DEBUG] ✓ Found user: ${userId} linked to customer: ${customerId}`);
        return {
          userId,
          customerId,
        };
      } else {
        console.error(`  [DEBUG] ✗ Customer exists but no user record found for customerId: ${customerId}`);
        console.error(`  [DEBUG]   This suggests the bootstrap webhook didn't complete successfully`);
        console.error(`  [DEBUG]   The customer was created but the user record was not created or linked`);
        return null;
      }
    } catch (error) {
      console.error(`  ❌ Failed to query user table: ${error}`);
      console.error(`  [DEBUG] Customer exists (${customerId}) but user lookup failed`);
      return null;
    }
  }

  /**
   * Verify API key was stored in Vault
   */
  private async verifyVaultStorage(
    key: string,
    expectedValue: string
  ): Promise<boolean> {
    const actualValue = await this.vault.get('ove/config', key);
    if (actualValue === expectedValue) {
      console.error(`  ✅ [Vault Verification] ${key} verified in Vault`);
      return true;
    } else {
      console.error(`  ⚠️  [Vault Verification] ${key} found but value mismatch`);
      console.error(`     Expected: ${expectedValue.substring(0, 20)}...`);
      console.error(`     Actual: ${actualValue?.substring(0, 20) || 'null'}...`);
      return false;
    }
  }

  /**
   * Create System Admin API Key
   */
  async createSystemAdminApiKey(
    adminEmail: string = 'admin@originvault.io',
    dbName?: string,
    updateSharedConfig: boolean = true,
    skipRetries: boolean = false
  ): Promise<ApiKeyResult> {
    console.error('  🔑 [API Key Creation] Starting API key generation...');
    console.error(`  → Admin Email: ${adminEmail}`);
    console.error(`  → Database: ${dbName || 'auto-detect'}`);
    console.error(`  → Update Shared Config: ${updateSharedConfig}`);

    // Generate API Key
    const randomPart = randomBytes(16).toString('hex');
    const apiKey = `sys_admin_${randomPart}`;
    console.error(
      `  ✅ [API Key Creation] Generated API key: ${apiKey.substring(0, 8)}... (length: ${apiKey.length}, method: crypto.randomBytes)`
    );

    // Calculate Hash (bcrypt with cost 12)
    console.error('  🔐 [API Key Creation] Calculating bcrypt hash (cost 12)...');
    const apiKeyHash = await bcrypt.hash(apiKey, 12);
    console.error(
      `  ✅ [API Key Creation] Calculated bcrypt hash (method: bcrypt, length: ${apiKeyHash.length})`
    );

    // Calculate Fingerprint (SHA256)
    console.error('  🔐 [API Key Creation] Calculating SHA256 fingerprint...');
    const fingerprint = createHash('sha256').update(apiKey).digest('hex');
    console.error(
      `  ✅ [API Key Creation] Calculated fingerprint: ${fingerprint.substring(0, 16)}... (method: crypto.createHash, length: ${fingerprint.length})`
    );

    // Auto-detect database name if not provided
    let finalDbName: string | undefined = dbName;
    if (!finalDbName) {
      const detected = await this.detectDatabaseName();
      finalDbName = detected || undefined;
    }

    if (!finalDbName) {
      throw new Error(
        'Could not find Studio database (tables not created yet?)'
      );
    }

    // Wait for customer to be created (bootstrap webhook may be async)
    let ids = null;
    
    if (skipRetries) {
      // If records were already verified, try once without retries
      console.error('  ⏳ [API Key Creation] Records already verified, checking once...');
      ids = await this.getUserAndCustomerIds(finalDbName, adminEmail);
      if (!ids) {
        throw new Error(
          `Admin user '${adminEmail}' not found in Studio DB despite bootstrap verification. This indicates a database sync issue.`
        );
      }
    } else {
      // Normal retry logic (but reduced retries since bootstrap should have worked)
      console.error('  ⏳ [API Key Creation] Waiting for customer to be created...');
      const maxRetries = 10; // Reduced from 20 since bootstrap should have succeeded
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        ids = await this.getUserAndCustomerIds(finalDbName, adminEmail);
        if (ids) {
          break;
        }
        if (attempt < maxRetries) {
          const waitTime = 2000; // 2 seconds between attempts
          console.error(`  → Attempt ${attempt}/${maxRetries}: Customer not found yet, waiting ${waitTime/1000} seconds...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }

      if (!ids) {
        throw new Error(
          `Admin user '${adminEmail}' not found in Studio DB after ${maxRetries} attempts. Bootstrap may not have completed successfully. Check webhook logs.`
        );
      }
    }

    const { userId, customerId } = ids;
    console.error('  ✅ [API Key Creation] Found user and customer IDs');
    console.error(`  → User ID (logToId): ${userId}`);
    console.error(`  → Customer ID: ${customerId.substring(0, 8)}... (full: ${customerId})`);

    // Delete old System Admin API keys for this customer to prevent accumulation
    // This ensures Vault and database stay in sync (only one key exists at a time)
    // NOTE: Set SKIP_CLEANUP=true environment variable to test bug reproduction
    if (process.env.SKIP_CLEANUP !== 'true') {
      console.error('  🗑️  [API Key Creation] Cleaning up old System Admin API keys...');
      const customerIdEscaped = customerId.replace(/'/g, "''");
      const deleteOldKeysQuery = `
        DELETE FROM "apiKey" 
        WHERE name = 'System Admin API Key (Auto-Init)' 
          AND "customerId" = '${customerIdEscaped}';
      `;

      try {
        const deleteResult = await this.docker.psql(finalDbName, deleteOldKeysQuery);
        // Check if any rows were deleted (PostgreSQL returns DELETE count)
        if (deleteResult && deleteResult.includes('DELETE')) {
          const match = deleteResult.match(/DELETE (\d+)/);
          const deletedCount = match ? parseInt(match[1], 10) : 0;
          if (deletedCount > 0) {
            console.error(`  ✅ [API Key Creation] Deleted ${deletedCount} old System Admin API key(s)`);
          } else {
            console.error('  ℹ️  [API Key Creation] No old System Admin API keys found (clean slate)');
          }
        } else {
          console.error('  ℹ️  [API Key Creation] No old System Admin API keys found');
        }
      } catch (error) {
        console.error('  ⚠️  [API Key Creation] Failed to delete old keys (non-fatal):', error);
        console.error('  → Continuing with new key creation anyway...');
        // Don't throw - this is cleanup, not critical
      }
    } else {
      console.error('  ⚠️  [API Key Creation] SKIP_CLEANUP=true - skipping cleanup (for testing bug reproduction)');
    }

    // Insert API Key (fresh insert after cleanup)
    console.error('  💾 [API Key Creation] Inserting API key into database...');
    const apiKeyHashEscaped = apiKeyHash.replace(/'/g, "''");
    const fingerprintEscaped = fingerprint.replace(/'/g, "''");

    const insertQuery = `
      INSERT INTO "apiKey" (
        "apiKeyHash", "apiKey", "name", "revoked", "expiresAt", 
        "createdAt", "updatedAt", "customerId", "userId", "fingerprint"
      ) VALUES (
        '${apiKeyHashEscaped}', 
        'placeholder_encrypted', 
        'System Admin API Key (Auto-Init)', 
        false, 
        NOW() + INTERVAL '10 years', 
        NOW(), 
        NOW(), 
        '${customerId}', 
        '${userId}', 
        '${fingerprintEscaped}'
      );
    `;

    try {
      await this.docker.psql(finalDbName, insertQuery);
      console.error('  ✅ [API Key Creation] API Key inserted into Studio database');
      console.error(`  → Database: ${finalDbName}`);
      console.error(`  → Table: apiKey`);
      console.error(`  → Name: System Admin API Key (Auto-Init)`);
    } catch (error) {
      throw new Error(
        `Failed to insert API Key into database: ${error}`
      );
    }

    // Store in Vault
    console.error('  💾 [Vault Storage] Storing API key and IDs in Vault...');
    console.error(`  → Vault Address: ${this.vault['config'].addr}`);
    console.error(`  → Vault Path: kv/ove/config`);
    console.error(
      `  → Keys to store: SYSTEM_ADMIN_API_KEY, SYSTEM_ADMIN_CUSTOMER_ID, SYSTEM_ADMIN_USER_ID`
    );

    try {
      await this.vault.patch('ove/config', {
        SYSTEM_ADMIN_API_KEY: apiKey,
        SYSTEM_ADMIN_CUSTOMER_ID: customerId,
        SYSTEM_ADMIN_USER_ID: userId,
      });

      console.error('  ✅ [Vault Storage] API Key and IDs stored in Vault');

      // Verify storage
      console.error('  🔍 [Vault Storage] Verifying stored values...');
      await this.verifyVaultStorage('SYSTEM_ADMIN_API_KEY', apiKey);
      await this.verifyVaultStorage('SYSTEM_ADMIN_CUSTOMER_ID', customerId);
      await this.verifyVaultStorage('SYSTEM_ADMIN_USER_ID', userId);
    } catch (error) {
      console.error('  ❌ [Vault Storage] Failed to store API key and IDs in Vault');
      console.error(`  → Error: ${error}`);
      console.error('  → This is non-fatal, but studio-node may not be able to authenticate');
      // Don't throw - Vault storage failure is non-fatal
    }

    // Store in shared config for file-based fallback (if requested and path exists)
    if (updateSharedConfig) {
      // Note: Shared config file operations would require file system access
      // This is typically done in the container environment
      // For now, we'll skip this as it's a fallback mechanism
      console.error('  ℹ️  Shared config update skipped (file system access required)');
    }

    return {
      apiKey,
      hash: apiKeyHash,
      fingerprint,
      customerId,
      userId,
    };
  }
}

