/**
 * Configuration for Studio Node
 */

export interface StudioNodeConfig {
  /**
   * Studio API base URL
   */
  studioUrl: string;

  /**
   * Port for the node HTTP server
   */
  port?: number;

  /**
   * KMS secret key for agent (32 bytes hex)
   */
  kmsSecretKey: string;

  /**
   * Database path for agent (SQLite)
   */
  dbPath?: string;
}

export function getConfig(): StudioNodeConfig {
  return {
    studioUrl: process.env.STUDIO_URL || 'http://studio:3000',
    port: parseInt(process.env.PORT || '3004', 10),
    kmsSecretKey: process.env.KMS_SECRET_KEY || '0000000000000000000000000000000000000000000000000000000000000000',
    dbPath: process.env.DB_PATH || ':memory:',
  };
}

