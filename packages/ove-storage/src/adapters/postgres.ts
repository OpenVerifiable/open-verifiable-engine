import { Pool } from 'pg';
import type { TrustRecord } from '@ove/schemas';
import { ITrustStore } from '../interfaces.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { TenantService } from '../services/tenant-service.js';
import { APIKeyService } from '../services/api-key-service.js';
import { TrustFrameworkRegistry } from '../services/trust-framework-registry.js';
import { IndexService } from '../services/index-service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class PostgresAdapter implements ITrustStore {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async init(): Promise<void> {
    // Run migrations in order
    const migrations = [
      'init.sql',
      '002-multi-tenant.sql',
      '003-credential-audit-cache.sql',
      '004-user-defined-registries.sql',
      '005-ove-objects-index.sql',
      '006-content-registration-index.sql',
      '007-add-mnemonic-to-content-registration.sql',
      '008-upload-proofs-index.sql',
      '009-add-upload-proof-dlr-to-content-registration.sql',
      '010-hamming-distance-function.sql',
    ];
    
    for (const migrationFile of migrations) {
      const sql = readFileSync(join(__dirname, '../migrations', migrationFile), 'utf-8');
      try {
        await this.pool.query(sql);
      } catch (error: unknown) {
        // Ignore errors for policies/tables that already exist
        const pgError = error as { code?: string; message?: string };
        if (pgError.code === '42710' || pgError.code === '42P07' || pgError.code === '42703') {
          // 42710: duplicate object, 42P07: duplicate table, 42703: undefined column (handled in migration)
          console.log(`Migration ${migrationFile} already applied or schema exists`);
        } else {
          throw error;
        }
      }
    }
  }

  async saveRecord(record: TrustRecord, tenantId?: string, controllerUserId?: string): Promise<void> {
    const query = `
      INSERT INTO trust_records (id, hash, entity_id, data, tenant_id, controller_user_id, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (hash) DO UPDATE SET data = $4, tenant_id = COALESCE($5, trust_records.tenant_id), controller_user_id = COALESCE($6, trust_records.controller_user_id), updated_at = NOW()
    `;
    await this.pool.query(query, [
      record.id, 
      record.assetHash, 
      record.entityId, 
      JSON.stringify(record),
      tenantId || null,
      controllerUserId || null
    ]);
  }

  async getRecord(hash: string): Promise<TrustRecord | null> {
    const query = 'SELECT data FROM trust_records WHERE hash = $1';
    const result = await this.pool.query(query, [hash]);
    return (result.rows[0]?.data as TrustRecord | undefined) ?? null;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  /**
   * Execute a custom query (for config, migrations, etc.)
   */
  async query(text: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number }> {
    const result = await this.pool.query(text, params);
    return {
      rows: result.rows,
      rowCount: result.rowCount || 0,
    };
  }

  async findSimilarByPHash(pHash: string, threshold: number): Promise<TrustRecord[]> {
    // Simple approach: fetch all records with pHash and compute Hamming distance in-memory
    // For production, use Postgres bit operations or dedicated similarity index
    const query = `SELECT data FROM trust_records WHERE data->'metadata'->>'pHash' IS NOT NULL`;
    const result = await this.pool.query(query);
    
    const similar: TrustRecord[] = [];
    for (const row of result.rows) {
      const record = row.data as TrustRecord;
      const recordPHash = record.metadata?.pHash as string | undefined;
      
      if (recordPHash && pHash) {
        const distance = this.hammingDistance(pHash, recordPHash);
        if (distance <= threshold) {
          similar.push(record);
        }
      }
    }
    
    return similar;
  }

  private hammingDistance(hash1: string, hash2: string): number {
    if (hash1.length !== hash2.length) return Infinity;
    
    let distance = 0;
    for (let i = 0; i < hash1.length; i++) {
      if (hash1[i] !== hash2[i]) distance++;
    }
    return distance;
  }

  /**
   * Get the underlying Postgres pool (for services that need direct access)
   */
  getPool(): Pool {
    return this.pool;
  }

  /**
   * Get TenantService instance for this adapter
   */
  getTenantService(): TenantService {
    return new TenantService(this.pool);
  }

  /**
   * Get APIKeyService instance for this adapter
   */
  getAPIKeyService(encryptionKey: string): APIKeyService {
    return new APIKeyService(this.pool, encryptionKey);
  }

  /**
   * Get TrustFrameworkRegistry instance for this adapter
   */
  getTrustFrameworkRegistry(): TrustFrameworkRegistry {
    return new TrustFrameworkRegistry(this.pool);
  }

  /**
   * Get IndexService instance for this adapter
   */
  getIndexService(): IndexService {
    return new IndexService(this.pool);
  }
}
