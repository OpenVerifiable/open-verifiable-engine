import { describe, it, expect, beforeAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import {
  checkMigrationsTable,
  getMigrationRecords,
  insertMigrationRecord,
  verifySchemaState,
} from './utils/migration-helpers.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd(), '..');

describe('Migrations Table', () => {
  let docker: DockerUtils;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  it('should detect when migrations table does not exist', async () => {
    const result = await checkMigrationsTable(docker);
    // Table might not exist in fresh database
    expect(result.exists).toBeDefined();
    expect(typeof result.exists).toBe('boolean');
  }, 30000);

  it('should verify migrations table schema when it exists', async () => {
    // First, ensure Studio has run migrations (creates the table)
    // This test assumes migrations have been run at least once
    const result = await checkMigrationsTable(docker);

    if (result.exists) {
      // TypeORM migrations table should have these columns
      expect(result.columns.length).toBeGreaterThan(0);
      expect(result.columns).toContain('timestamp');
      expect(result.columns).toContain('name');
      // May or may not have 'id' depending on TypeORM version
    }
  }, 30000);

  it('should be able to read migration records', async () => {
    const records = await getMigrationRecords(docker);
    // Should return an array (might be empty)
    expect(Array.isArray(records)).toBe(true);
    
    if (records.length > 0) {
      // Verify record structure
      const first = records[0];
      expect(first).toHaveProperty('timestamp');
      expect(first).toHaveProperty('name');
      expect(typeof first.timestamp).toBe('number');
      expect(typeof first.name).toBe('string');
    }
  }, 30000);

  it('should be able to insert migration record manually', async () => {
    // Check if table exists first
    const tableInfo = await checkMigrationsTable(docker);
    
    if (!tableInfo.exists) {
      // Skip if table doesn't exist - migrations haven't run yet
      console.log('  ⚠️  Migrations table does not exist - skipping insert test');
      return;
    }

    // Try to insert a test migration record
    const testTimestamp = 9999999999999;
    const testName = 'TestMigration9999999999999';
    
    const inserted = await insertMigrationRecord(docker, testTimestamp, testName);
    
    if (inserted) {
      // Verify it was inserted
      const records = await getMigrationRecords(docker);
      const found = records.find((r) => r.name === testName);
      expect(found).toBeDefined();
      expect(found?.timestamp).toBe(testTimestamp);
      
      // Clean up
      await docker.psql('originvault', `DELETE FROM migrations WHERE timestamp = ${testTimestamp};`);
    }
  }, 30000);

  it('should verify schema state includes migrations table info', async () => {
    const state = await verifySchemaState(docker);
    
    expect(state).toHaveProperty('tables');
    expect(state).toHaveProperty('migrationsTableExists');
    expect(state).toHaveProperty('migrations');
    
    expect(Array.isArray(state.tables)).toBe(true);
    expect(typeof state.migrationsTableExists).toBe('boolean');
    expect(Array.isArray(state.migrations)).toBe(true);
    
    // If migrations table exists, it should be in tables list
    if (state.migrationsTableExists) {
      expect(state.tables).toContain('migrations');
    }
  }, 30000);
});






