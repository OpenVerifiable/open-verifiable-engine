/**
 * Cleanup Job - Remove expired DIDComm relationships
 * 
 * Runs periodically to remove relationships that have been inactive for a specified period.
 * This helps maintain database hygiene and privacy by removing old pairwise DIDs and keys.
 */

import type { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';

/**
 * Configuration for the cleanup job
 */
export interface CleanupConfig {
  /**
   * Number of days of inactivity before a relationship is considered expired
   * Default: 30 days
   */
  inactiveDays?: number;

  /**
   * Whether the cleanup job is enabled
   * Default: true
   */
  enabled?: boolean;

  /**
   * Interval in milliseconds between cleanup runs
   * Default: 24 hours (86400000 ms)
   */
  intervalMs?: number;
}

/**
 * Default cleanup configuration
 */
const DEFAULT_CONFIG: Required<CleanupConfig> = {
  inactiveDays: 30,
  enabled: true,
  intervalMs: 24 * 60 * 60 * 1000, // 24 hours
};

/**
 * Relationship cleanup job
 * Periodically removes inactive relationships and their associated DIDs
 */
export class RelationshipCleanupJob {
  private intervalId: NodeJS.Timeout | null = null;
  private config: Required<CleanupConfig>;
  private didcommManager: DIDCommManager;

  constructor(didcommManager: DIDCommManager, config?: CleanupConfig) {
    this.didcommManager = didcommManager;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Start the cleanup job
   */
  start(): void {
    if (!this.config.enabled) {
      console.log('🧹 [Cleanup Job] Disabled by configuration');
      return;
    }

    if (this.intervalId) {
      console.warn('⚠️ [Cleanup Job] Already running');
      return;
    }

    console.log(`🧹 [Cleanup Job] Starting with interval: ${this.config.intervalMs}ms (${this.config.intervalMs / 1000 / 60 / 60}h)`);
    console.log(`🧹 [Cleanup Job] Inactive threshold: ${this.config.inactiveDays} days`);

    // Run immediately on start
    this.runCleanup().catch(error => {
      console.error('❌ [Cleanup Job] Initial cleanup failed:', error);
    });

    // Schedule periodic cleanup
    this.intervalId = setInterval(() => {
      this.runCleanup().catch(error => {
        console.error('❌ [Cleanup Job] Scheduled cleanup failed:', error);
      });
    }, this.config.intervalMs);
  }

  /**
   * Stop the cleanup job
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('🧹 [Cleanup Job] Stopped');
    }
  }

  /**
   * Run a single cleanup cycle
   */
  async runCleanup(): Promise<number> {
    console.log(`🧹 [Cleanup Job] Running cleanup cycle at ${new Date().toISOString()}`);
    
    try {
      const cleanedCount = await this.didcommManager.cleanupExpiredRelationships(
        this.config.inactiveDays
      );

      if (cleanedCount > 0) {
        console.log(`✅ [Cleanup Job] Cleaned up ${cleanedCount} expired relationship(s)`);
      } else {
        console.log(`✅ [Cleanup Job] No expired relationships found`);
      }

      return cleanedCount;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`❌ [Cleanup Job] Cleanup failed:`, errorMessage);
      throw error;
    }
  }

  /**
   * Run cleanup manually (for testing or admin tools)
   */
  async runManual(): Promise<number> {
    console.log('🧹 [Cleanup Job] Manual cleanup triggered');
    return await this.runCleanup();
  }

  /**
   * Get current configuration
   */
  getConfig(): Required<CleanupConfig> {
    return { ...this.config };
  }

  /**
   * Update configuration (requires restart to take effect for interval)
   */
  updateConfig(config: Partial<CleanupConfig>): void {
    this.config = { ...this.config, ...config };
    console.log('🧹 [Cleanup Job] Configuration updated:', this.config);
  }
}


