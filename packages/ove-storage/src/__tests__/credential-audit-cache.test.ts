import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createTestDatabase, cleanupTestDatabase, type Pool } from './test-utils.js';
import { PostgresAdapter } from '../adapters/postgres.js';

/**
 * Tests for credential_audit_cache table
 * 
 * Verifies:
 * 1. Migration creates table correctly
 * 2. Table only stores pointers (not duplicate data)
 * 3. Cache expiration works
 * 4. Cleanup function works
 */
describe('Credential Audit Cache', () => {
  let pool: Pool | undefined;
  let adapter: PostgresAdapter | undefined;

  beforeAll(async () => {
    try {
      pool = await createTestDatabase();
      adapter = new PostgresAdapter(
        process.env.TEST_DB_URL || 
        process.env.OVE_DB_URL || 
        'postgres://postgres:password@localhost:5432/ove_test'
      );
      await adapter.init();
    } catch (error) {
      console.warn('Postgres not available, skipping audit cache tests:', error);
    }
  });

  afterAll(async () => {
    if (pool) {
      await cleanupTestDatabase(pool);
      await adapter?.close();
      await pool.end();
    }
  });

  beforeEach(async () => {
    if (pool) {
      await pool.query('TRUNCATE TABLE credential_audit_cache CASCADE');
    }
  });

  describe('Table Structure', () => {
    it('should have correct schema (pointers only, no duplicate data)', async () => {
      if (!pool) return;

      const result = await pool.query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'credential_audit_cache'
        ORDER BY ordinal_position
      `);

      const columns = result.rows.map((r: Record<string, unknown>) => r.column_name as string);
      
      // Should only have pointer fields, not credential data
      expect(columns).toContain('audit_hash');
      expect(columns).toContain('cheqd_resource_id');
      expect(columns).toContain('issuer_did');
      expect(columns).toContain('status');
      expect(columns).toContain('cached_at');

      // Should NOT have credential data fields
      expect(columns).not.toContain('credential_data');
      expect(columns).not.toContain('user_id');
      expect(columns).not.toContain('tenant_id');
      expect(columns).not.toContain('credential_subject');
    });

    it('should have primary key on (audit_hash, issuer_did)', async () => {
      if (!pool) return;

      const result = await pool.query(`
        SELECT constraint_name, constraint_type
        FROM information_schema.table_constraints
        WHERE table_name = 'credential_audit_cache'
        AND constraint_type = 'PRIMARY KEY'
      `);

      expect(result.rows.length).toBe(1);

      // Check primary key columns
      const pkResult = await pool.query(`
        SELECT column_name
        FROM information_schema.key_column_usage
        WHERE table_name = 'credential_audit_cache'
        AND constraint_name = (SELECT constraint_name FROM information_schema.table_constraints 
                               WHERE table_name = 'credential_audit_cache' 
                               AND constraint_type = 'PRIMARY KEY')
        ORDER BY ordinal_position
      `);

      const pkColumns = pkResult.rows.map((r: Record<string, unknown>) => r.column_name as string);
      expect(pkColumns).toEqual(['audit_hash', 'issuer_did']);
    });

    it('should have indexes for fast lookup', async () => {
      if (!pool) return;

      const result = await pool.query(`
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'credential_audit_cache'
      `);

      const indexes = result.rows.map((r: Record<string, unknown>) => r.indexname as string);
      
      expect(indexes.some((idx: string) => idx.includes('audit_hash'))).toBe(true);
      expect(indexes.some((idx: string) => idx.includes('issuer_did'))).toBe(true);
      expect(indexes.some((idx: string) => idx.includes('status'))).toBe(true);
      expect(indexes.some((idx: string) => idx.includes('cached_at'))).toBe(true);
    });
  });

  describe('Cache Operations', () => {
    it('should store pointer (not duplicate data)', async () => {
      if (!pool) return;

      const auditHash = 'test-hash-123';
      const cheqdResourceId = 'cheqd-resource-456';
      const issuerDid = 'did:cheqd:patreon';

      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', NOW())
      `, [auditHash, cheqdResourceId, issuerDid]);

      const result = await pool.query(`
        SELECT audit_hash, cheqd_resource_id, issuer_did, status
        FROM credential_audit_cache
        WHERE audit_hash = $1 AND issuer_did = $2
      `, [auditHash, issuerDid]);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].audit_hash).toBe(auditHash);
      expect(result.rows[0].cheqd_resource_id).toBe(cheqdResourceId);
      expect(result.rows[0].issuer_did).toBe(issuerDid);
      expect(result.rows[0].status).toBe('active');

      // Verify no credential data is stored
      const allColumns = await pool.query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'credential_audit_cache'
      `);
      
      const columnNames = allColumns.rows.map((r: Record<string, unknown>) => r.column_name as string);
      expect(columnNames).not.toContain('credential_data');
      expect(columnNames).not.toContain('user_id');
    });

    it('should support upsert (ON CONFLICT)', async () => {
      if (!pool) return;

      const auditHash = 'test-hash-123';
      const issuerDid = 'did:cheqd:patreon';
      const resourceId1 = 'cheqd-resource-1';
      const resourceId2 = 'cheqd-resource-2';

      // Insert initial record
      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', NOW())
      `, [auditHash, resourceId1, issuerDid]);

      // Upsert with new resource ID
      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', NOW())
        ON CONFLICT (audit_hash, issuer_did)
        DO UPDATE SET 
          cheqd_resource_id = $2,
          status = 'active',
          cached_at = NOW()
      `, [auditHash, resourceId2, issuerDid]);

      const result = await pool.query(`
        SELECT cheqd_resource_id
        FROM credential_audit_cache
        WHERE audit_hash = $1 AND issuer_did = $2
      `, [auditHash, issuerDid]);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].cheqd_resource_id).toBe(resourceId2); // Updated
    });

    it('should track cache age for expiration', async () => {
      if (!pool) return;

      const auditHash = 'test-hash-123';
      const issuerDid = 'did:cheqd:patreon';
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago

      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', $4)
      `, [auditHash, 'resource-123', issuerDid, oldDate.toISOString()]);

      // Check cache age
      const result = await pool.query(`
        SELECT 
          cached_at,
          EXTRACT(EPOCH FROM (NOW() - cached_at)) / 3600 as age_hours
        FROM credential_audit_cache
        WHERE audit_hash = $1 AND issuer_did = $2
      `, [auditHash, issuerDid]);

      expect(result.rows.length).toBe(1);
      expect(parseFloat(result.rows[0].age_hours)).toBeGreaterThan(24);
    });
  });

  describe('Cleanup Function', () => {
    it('should have cleanup function defined', async () => {
      if (!pool) return;

      const result = await pool.query(`
        SELECT routine_name
        FROM information_schema.routines
        WHERE routine_schema = 'public'
        AND routine_name = 'cleanup_audit_cache'
      `);

      expect(result.rows.length).toBe(1);
    });

    it('should delete entries older than 30 days', async () => {
      if (!pool) return;

      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 31); // 31 days ago

      // Insert old cache entry
      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', $4)
      `, ['old-hash', 'resource-123', 'did:cheqd:patreon', oldDate.toISOString()]);

      // Insert recent cache entry
      await pool.query(`
        INSERT INTO credential_audit_cache (
          audit_hash, cheqd_resource_id, issuer_did, status, cached_at
        ) VALUES ($1, $2, $3, 'active', NOW())
      `, ['recent-hash', 'resource-456', 'did:cheqd:patreon']);

      // Run cleanup
      await pool.query('SELECT cleanup_audit_cache()');

      // Verify old entry is deleted
      const oldResult = await pool.query(`
        SELECT * FROM credential_audit_cache WHERE audit_hash = 'old-hash'
      `);
      expect(oldResult.rows.length).toBe(0);

      // Verify recent entry is kept
      const recentResult = await pool.query(`
        SELECT * FROM credential_audit_cache WHERE audit_hash = 'recent-hash'
      `);
      expect(recentResult.rows.length).toBe(1);
    });
  });
});














