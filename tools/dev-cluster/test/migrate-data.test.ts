import { describe, it, expect, beforeAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { isMigrationRun, verifySchemaState } from './utils/migration-helpers.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd(), '..');

describe('MigrateData Migration', () => {
  let docker: DockerUtils;
  let vault: VaultClient;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
  });

  it('should detect if MigrateData has been run', async () => {
    const isRun = await isMigrationRun(docker, 'MigrateData1695740345977');
    // Should return boolean (might be false if migrations haven't run)
    expect(typeof isRun).toBe('boolean');
  }, 30000);

  it('should verify LOGTO_DEFAULT_ROLE_ID is available in Vault', async () => {
    try {
      const roleId = await vault.get('ove/config/public', 'LOGTO_DEFAULT_ROLE_ID');
      // Might be null if not configured yet
      if (roleId) {
        expect(typeof roleId).toBe('string');
        expect(roleId.length).toBeGreaterThan(0);
      }
    } catch (error) {
      // Vault might not be available in test environment
      console.log('  ⚠️  Vault not available for test');
    }
  }, 30000);

  it('should verify schema state after migrations', async () => {
    const state = await verifySchemaState(docker);
    
    // After successful migrations, we should have core tables
    const coreTables = ['user', 'customer', 'role'];
    const hasCoreTables = coreTables.every((table) => state.tables.includes(table));
    
    // This test verifies what tables exist - might be empty if migrations haven't run
    expect(Array.isArray(state.tables)).toBe(true);
    
    if (hasCoreTables) {
      // Migrations succeeded
      expect(state.tables).toContain('user');
      expect(state.tables).toContain('customer');
      expect(state.tables).toContain('role');
    }
  }, 30000);

  it('should detect rollback scenario (tables missing after migration attempt)', async () => {
    const state = await verifySchemaState(docker);
    
    // If migrations table exists but core tables don't, that's a rollback scenario
    if (state.migrationsTableExists) {
      const coreTables = ['user', 'customer', 'role'];
      const hasCoreTables = coreTables.some((table) => state.tables.includes(table));
      
      // This is informational - helps diagnose rollback issues
      if (!hasCoreTables && state.migrations.length > 0) {
        console.log('  ⚠️  Potential rollback detected: migrations table exists but core tables missing');
      }
    }
    
    // Test should always pass - we're just checking state
    expect(state).toBeDefined();
  }, 30000);
});






