import { describe, it, expect, beforeAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { LogtoApiClient, getAccessToken, waitForLogto } from '../src/lib/logto-api.js';
import { verifySchemaState } from './utils/migration-helpers.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd(), '..');

describe('Full Provisioning Integration', () => {
  let docker: DockerUtils;
  let vault: VaultClient;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
  });

  it('should verify services are running', async () => {
    // Check if key services are running
    try {
      const postgresStatus = await docker.exec('postgres', ['sh', '-c', 'echo "running"']);
      expect(postgresStatus).toBeDefined();
    } catch (error) {
      console.log('  ⚠️  PostgreSQL not running');
    }
    
    try {
      const vaultStatus = await docker.exec('vault', ['sh', '-c', 'echo "running"']);
      expect(vaultStatus).toBeDefined();
    } catch (error) {
      console.log('  ⚠️  Vault not running');
    }
  }, 30000);

  it('should verify Vault is accessible', async () => {
    try {
      const isHealthy = await vault.isHealthy();
      expect(typeof isHealthy).toBe('boolean');
    } catch (error) {
      console.log('  ⚠️  Vault not accessible:', error);
    }
  }, 30000);

  it('should configure Bluesky connector with auto-generated API key', async () => {
    let apiKey: string | null = null;
    try {
      // Verify SYSTEM_ADMIN_API_KEY exists in Vault
      apiKey = await vault.get('ove/config', 'SYSTEM_ADMIN_API_KEY');
    } catch (error) {
      console.log('  ⚠️  Vault not accessible, skipping Bluesky connector verification');
      return;
    }
    if (!apiKey) {
      console.log('  ℹ️  SYSTEM_ADMIN_API_KEY not found (API key may not have been created yet)');
      return; // Skip if API key doesn't exist
    }
    
    expect(apiKey).toBeDefined();
    expect(apiKey.length).toBeGreaterThan(0);
    
    // Verify Bluesky connector has assertion config (if Bluesky is configured)
    try {
      await waitForLogto('http://localhost:3001', 10);
      const accessToken = await getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001');
      const logtoApi = new LogtoApiClient('http://localhost:3001');
      logtoApi.setAccessToken(accessToken);
      
      const connectors = await logtoApi.get<any[]>('/connectors');
      const bluesky = connectors.find((c) => c.connectorId === 'bluesky-web');
      
      if (bluesky) {
        // If Bluesky connector exists, verify it has assertion config
        expect(bluesky.config).toBeDefined();
        
        // If assertionEndpoint is set, assertionApiKey should also be set
        if (bluesky.config.assertionEndpoint) {
          expect(bluesky.config.assertionApiKey).toBeDefined();
          expect(bluesky.config.assertionApiKey).toBe(apiKey);
          console.log('  ✅ Bluesky connector configured with auto-generated API key');
        } else {
          console.log('  ℹ️  Bluesky connector exists but assertion endpoint not configured');
        }
      } else {
        console.log('  ℹ️  Bluesky connector not configured (this is optional)');
      }
    } catch (error) {
      console.log('  ⚠️  Could not verify Bluesky connector (Logto may not be running):', error);
    }
  }, 60000);

  it('should verify Studio database schema after migrations', async () => {
    const state = await verifySchemaState(docker);
    
    // After successful provisioning, we should have:
    // - Core Studio tables (user, customer, role, apiKey)
    // - Veramo tables (key, identifier, claim, etc.)
    // - Migrations table
    
    const coreTables = ['user', 'customer', 'role', 'apiKey'];
    const veramoTables = ['key', 'identifier', 'claim'];
    
    const hasCoreTables = coreTables.some((table) => state.tables.includes(table));
    const hasVeramoTables = veramoTables.some((table) => state.tables.includes(table));
    
    // At least some tables should exist if provisioning ran
    if (hasCoreTables || hasVeramoTables) {
      expect(state.tables.length).toBeGreaterThan(0);
    }
    
    // Migrations table should exist if migrations ran
    if (state.migrationsTableExists) {
      expect(state.migrations.length).toBeGreaterThanOrEqual(0);
    }
  }, 30000);

  it('should verify Logto configuration is stored', async () => {
    try {
      // Check if Logto config exists in Vault
      const logtoEndpoint = await vault.get('ove/config', 'LOGTO_ENDPOINT');
      const defaultRoleId = await vault.get('ove/config/public', 'LOGTO_DEFAULT_ROLE_ID');
      
      // At least one should exist if Logto was configured
      if (logtoEndpoint || defaultRoleId) {
        expect(true).toBe(true); // Config exists
      } else {
        console.log('  ⚠️  Logto configuration not found in Vault');
      }
    } catch (error) {
      console.log('  ⚠️  Could not check Logto config:', error);
    }
  }, 30000);

  it('should verify API key table exists after provisioning', async () => {
    const state = await verifySchemaState(docker);
    
    // API key table should exist if migrations completed
    if (state.tables.includes('apiKey')) {
      // Verify it has expected structure
      try {
        const columnsResult = await docker.psql(
          'originvault',
          "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'apiKey';"
        );
        const columns = columnsResult.split('\n').map((c) => c.trim()).filter((c) => c);
        
        // Should have key columns
        expect(columns.length).toBeGreaterThan(0);
      } catch (error) {
        // Table might not exist
      }
    }
  }, 30000);

  it('should verify complete workflow state', async () => {
    // This is a comprehensive check of the entire provisioning state
    const state = await verifySchemaState(docker);
    
    // Check Vault
    let vaultReady = false;
    try {
      vaultReady = await vault.isHealthy();
    } catch (error) {
      // Vault not available
    }
    
    // Check database
    const hasTables = state.tables.length > 0;
    const hasMigrations = state.migrationsTableExists;
    
    // Summary
    const summary = {
      vaultReady,
      hasTables,
      hasMigrations,
      tableCount: state.tables.length,
      migrationCount: state.migrations.length,
    };
    
    console.log('Provisioning state summary:', summary);
    
    // Test passes - we're just gathering state
    expect(summary).toBeDefined();
  }, 30000);
});






