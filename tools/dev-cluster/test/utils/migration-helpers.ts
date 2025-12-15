import { DockerUtils } from '../../src/lib/docker-utils.js';
import { VaultClient } from '../../src/lib/vault-client.js';

/**
 * Test utilities for migration testing
 */

export interface MigrationRecord {
  id?: number;
  timestamp: number;
  name: string;
}

export interface SchemaState {
  tables: string[];
  migrationsTableExists: boolean;
  migrations: MigrationRecord[];
}

/**
 * Check if migrations table exists and return its schema
 */
export async function checkMigrationsTable(
  docker: DockerUtils,
  database: string = 'originvault'
): Promise<{
  exists: boolean;
  columns: string[];
  primaryKey: string | null;
}> {
  try {
    const existsResult = await docker.psql(
      database,
      "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'migrations';"
    );
    const exists = existsResult.trim() === '1';

    if (!exists) {
      return { exists: false, columns: [], primaryKey: null };
    }

    // Get columns
    const columnsResult = await docker.psql(
      database,
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'migrations' ORDER BY ordinal_position;"
    );
    const columns = columnsResult
      .split('\n')
      .map((c) => c.trim())
      .filter((c) => c && !c.startsWith('column_name'));

    // Get primary key
    const pkResult = await docker.psql(
      database,
      "SELECT constraint_name FROM information_schema.table_constraints WHERE table_schema = 'public' AND table_name = 'migrations' AND constraint_type = 'PRIMARY KEY';"
    );
    const primaryKey = pkResult.trim() || null;

    return { exists, columns, primaryKey };
  } catch (error) {
    return { exists: false, columns: [], primaryKey: null };
  }
}

/**
 * Get all migration records from the migrations table
 */
export async function getMigrationRecords(
  docker: DockerUtils,
  database: string = 'originvault'
): Promise<MigrationRecord[]> {
  try {
    const result = await docker.psql(database, 'SELECT * FROM migrations ORDER BY timestamp;');
    const lines = result.split('\n').filter((l) => l.trim() && !l.match(/^\s*[|-\s]+\s*$/));

    if (lines.length === 0) {
      return [];
    }

    // Parse the results (format depends on psql output)
    const records: MigrationRecord[] = [];
    for (const line of lines) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length >= 2) {
        const id = parts[0] ? parseInt(parts[0]) : undefined;
        const timestamp = parseInt(parts[1]);
        const name = parts[2] || '';

        if (!isNaN(timestamp) && name) {
          records.push({ id, timestamp, name });
        }
      }
    }

    return records;
  } catch (error) {
    return [];
  }
}

/**
 * Verify the current schema state (what tables exist)
 */
export async function verifySchemaState(
  docker: DockerUtils,
  database: string = 'originvault'
): Promise<SchemaState> {
  try {
    // Get all tables
    const tablesResult = await docker.psql(
      database,
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
    );
    const tables = tablesResult
      .split('\n')
      .map((t) => t.trim())
      .filter((t) => t && !t.startsWith('table_name'));

    // Check migrations table
    const migrationsTableExists = tables.includes('migrations');

    // Get migration records if table exists
    const migrations = migrationsTableExists ? await getMigrationRecords(docker, database) : [];

    return {
      tables,
      migrationsTableExists,
      migrations,
    };
  } catch (error) {
    return {
      tables: [],
      migrationsTableExists: false,
      migrations: [],
    };
  }
}

/**
 * Reset database to clean state (drop all tables)
 */
export async function resetDatabase(
  docker: DockerUtils,
  database: string = 'originvault'
): Promise<void> {
  try {
    // Get all table names
    const tablesResult = await docker.psql(
      database,
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"
    );
    const tables = tablesResult
      .split('\n')
      .map((t) => t.trim())
      .filter((t) => t && !t.startsWith('table_name'));

    if (tables.length === 0) {
      return;
    }

    // Drop all tables
    const dropQuery = `DROP TABLE IF EXISTS ${tables.map((t) => `"${t}"`).join(', ')} CASCADE;`;
    await docker.psql(database, dropQuery);
  } catch (error) {
    // Ignore errors - table might not exist
  }
}

/**
 * Capture migration logs from Studio container
 */
export async function captureMigrationLogs(
  docker: DockerUtils,
  tail: number = 100
): Promise<string> {
  try {
    return await docker.logs('studio', { tail });
  } catch (error) {
    return `Could not capture logs: ${error}`;
  }
}

/**
 * Check if a specific migration has been run
 */
export async function isMigrationRun(
  docker: DockerUtils,
  migrationName: string,
  database: string = 'originvault'
): Promise<boolean> {
  const records = await getMigrationRecords(docker, database);
  return records.some((r) => r.name === migrationName);
}

/**
 * Insert a migration record manually (for testing)
 */
export async function insertMigrationRecord(
  docker: DockerUtils,
  timestamp: number,
  name: string,
  database: string = 'originvault'
): Promise<boolean> {
  try {
    // Check if table exists
    const tableInfo = await checkMigrationsTable(docker, database);
    if (!tableInfo.exists) {
      return false;
    }

    // Insert based on schema
    if (tableInfo.columns.includes('id')) {
      // Table has id column
      await docker.psql(
        database,
        `INSERT INTO migrations (timestamp, name) VALUES (${timestamp}, '${name}') ON CONFLICT DO NOTHING;`
      );
    } else {
      // Table uses timestamp as primary key
      await docker.psql(
        database,
        `INSERT INTO migrations (timestamp, name) VALUES (${timestamp}, '${name}') ON CONFLICT (timestamp) DO NOTHING;`
      );
    }

    return true;
  } catch (error) {
    return false;
  }
}






