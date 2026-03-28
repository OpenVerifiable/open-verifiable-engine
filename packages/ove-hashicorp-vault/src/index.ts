/**
 * Vault Configuration Manager
 * 
 * Provides a unified interface for loading configuration from HashiCorp Vault
 * with fallback to environment variables for development.
 * 
 * Architecture:
 * - Production: All secrets/config loaded from Vault KV store
 * - Development: Falls back to .env files if Vault is unavailable
 * - Secrets stored at: kv/data/ove/config/{key}
 * - Non-secret config at: kv/data/ove/config/public/{key}
 */

import Vault from 'node-vault';
import { existsSync } from 'fs';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

export interface VaultConfigOptions {
  /** Vault server address (default: http://localhost:8200) */
  vaultAddr?: string;
  /** Vault token (default: from VAULT_TOKEN env var) */
  vaultToken?: string;
  /** KV mount path (default: kv) */
  kvMount?: string;
  /** Config path prefix (default: ove/config) */
  configPath?: string;
  /** Enable .env fallback (default: true in dev, false in prod) */
  enableEnvFallback?: boolean;
  /** Custom .env file path */
  envPath?: string;
}

export interface ConfigValue {
  value: string;
  source: 'vault' | 'env' | 'default';
}

/**
 * Vault Configuration Manager
 * 
 * Loads configuration from HashiCorp Vault with intelligent fallback:
 * 1. Try Vault KV store
 * 2. Fall back to environment variables
 * 3. Use default value if provided
 */
export class VaultConfigManager {
  private client: Vault.client | null = null;
  private options: Required<Omit<VaultConfigOptions, 'vaultToken' | 'envPath'>> & { vaultToken?: string; envPath?: string };
  private vaultAvailable: boolean = false;
  private cache: Map<string, ConfigValue> = new Map();
  private envFallback: Map<string, string> = new Map(); // Store .env values separately

  constructor(options: VaultConfigOptions = {}) {
    // In dev mode, auto-use the dev-root-token if VAULT_TOKEN is not set
    const isDev = process.env.NODE_ENV !== 'production';
    const autoDevToken = isDev && !options.vaultToken && !process.env.VAULT_TOKEN
      ? 'dev-root-token'
      : undefined;
    
    if (autoDevToken) {
      console.log('🔑 Auto-injecting dev-root-token for Vault in dev mode');
    }
    
    this.options = {
      vaultAddr: options.vaultAddr || process.env.VAULT_ADDR || 'http://localhost:8200',
      vaultToken: options.vaultToken || process.env.VAULT_TOKEN || autoDevToken,
      kvMount: options.kvMount || 'kv',
      configPath: options.configPath || 'ove/config',
      enableEnvFallback: options.enableEnvFallback ?? isDev,
      envPath: options.envPath,
    };

    // Load .env file into separate map (DON'T pollute process.env)
    if (this.options.enableEnvFallback) {
      this.loadEnvFile();
    }
  }

  /**
   * Initialize Vault client and verify connectivity
   */
  async initialize(): Promise<boolean> {
    if (!this.options.vaultToken) {
      if (this.options.enableEnvFallback) {
        console.log('ℹ️  VAULT_TOKEN not set, using .env fallback for configuration');
      } else {
        console.warn('⚠️  VAULT_TOKEN not set, Vault config will be unavailable');
      }
      this.vaultAvailable = false;
      return false;
    }

    try {
      this.client = Vault({
        apiVersion: 'v1',
        endpoint: this.options.vaultAddr,
        token: this.options.vaultToken,
      });

      // Test connection (status() returns a promise)
      const status = await this.client.status();
      if (!status) {
        throw new Error('Vault status check failed');
      }
      await this.ensureKvMount();
      this.vaultAvailable = true;
      console.log(`✅ Vault config manager initialized (${this.options.vaultAddr})`);
      console.log(`🔐 Vault available: ${this.vaultAvailable}`);
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  Vault unavailable: ${errorMessage}`);
      if (this.options.enableEnvFallback) {
        console.log('   Falling back to environment variables');
      }
      this.vaultAvailable = false;
      return false;
    }
  }

  /**
   * Get configuration value from Vault or environment
   * 
   * @param key - Configuration key (e.g., 'OVE_DB_URL')
   * @param defaultValue - Default value if not found
   * @param secret - Whether this is a secret (stored in vault, not logged)
   * @returns Configuration value
   */
  async get(key: string, defaultValue?: string, secret: boolean = false): Promise<string | undefined> {
    // Check cache first
    if (this.cache.has(key)) {
      return this.cache.get(key)!.value;
    }

    let value: string | undefined;
    let source: 'vault' | 'env' | 'default' = 'default';

    // Try Vault first
    if (this.vaultAvailable && this.client) {
      try {
        // Strategy 1: Try to read from individual path (new format)
        const vaultPath = secret 
          ? `${this.options.configPath}/${key}`
          : `${this.options.configPath}/public/${key}`;
        
        // KV v2 API: /kv/data/{path}
        const response = await this.client.read(`${this.options.kvMount}/data/${vaultPath}`);
        if (response?.data?.data?.value) {
          value = String(response.data.data.value);
          source = 'vault';
        }
      } catch {
        // Strategy 2: Try to read from base path as a field (legacy format)
        // Many values are stored as fields in kv/ove/config instead of individual paths
        try {
          const basePath = secret 
            ? `${this.options.configPath}`
            : `${this.options.configPath}/public`;
          
          const response = await this.client.read(`${this.options.kvMount}/data/${basePath}`);
          if (response?.data?.data?.[key]) {
            value = String(response.data.data[key]);
            source = 'vault';
          }
        } catch {
          // Both strategies failed, continue to fallback
        }
      }
    }

  // Fall back to .env file (stored in our map, not process.env)
  if (!value && this.options.enableEnvFallback) {
    if (this.envFallback.has(key)) {
      value = this.envFallback.get(key);
      source = 'env';
    } else if (process.env[key]) {
      // Also check process.env for values set by docker-compose or shell
      value = process.env[key];
      source = 'env';
    }
  }

    // Use default if provided
    if (!value && defaultValue !== undefined) {
      value = defaultValue;
      source = 'default';
    }

    // Cache the result
    if (value !== undefined) {
      this.cache.set(key, { value, source });
    }

    return value;
  }

  /**
   * Get multiple configuration values at once
   */
  async getMany(keys: string[], defaults?: Record<string, string>): Promise<Record<string, string | undefined>> {
    const results: Record<string, string | undefined> = {};
    
    await Promise.all(
      keys.map(async (key) => {
        results[key] = await this.get(key, defaults?.[key]);
      })
    );

    return results;
  }

  /**
   * Set configuration value in Vault
   * 
   * @param key - Configuration key
   * @param value - Configuration value
   * @param secret - Whether this is a secret
   */
  async set(key: string, value: string, secret: boolean = false): Promise<void> {
    if (!this.vaultAvailable || !this.client) {
      throw new Error('Vault is not available');
    }

    const vaultPath = secret 
      ? `${this.options.configPath}/${key}`
      : `${this.options.configPath}/public/${key}`;

    // KV v2 API: /kv/data/{path} with data wrapper
    await this.client.write(`${this.options.kvMount}/data/${vaultPath}`, {
      data: { value },
    });

    // Update cache
    this.cache.set(key, { value, source: 'vault' });
  }

  /**
   * Check if Vault is available
   */
  isVaultAvailable(): boolean {
    return this.vaultAvailable;
  }

  /**
   * Get the source of a configuration value
   */
  getSource(key: string): 'vault' | 'env' | 'default' | undefined {
    return this.cache.get(key)?.source;
  }

  /**
   * Load .env file for fallback (into separate map, not process.env)
   */
  private loadEnvFile(): void {
    const envPath = this.options.envPath || this.findEnvFile();
    if (envPath && existsSync(envPath)) {
      try {
        const envContent = readFileSync(envPath, 'utf-8');
        const lines = envContent.split('\n');
        
        for (const line of lines) {
          // Skip empty lines and comments
          if (!line.trim() || line.trim().startsWith('#')) {
            continue;
          }
          
          // Parse KEY=VALUE
          const match = line.match(/^([^=]+)=(.*)$/);
          if (match) {
            const key = match[1].trim();
            let value = match[2].trim();
            
            // Remove quotes if present
            if ((value.startsWith('"') && value.endsWith('"')) || 
                (value.startsWith("'") && value.endsWith("'"))) {
              value = value.slice(1, -1);
            }
            
            this.envFallback.set(key, value);
          }
        }
        
        console.log(`✅ Loaded .env from ${envPath} (${this.envFallback.size} keys for fallback)`);
        console.log(`   🔐 Vault will be checked first for all credentials`);
      } catch (error) {
        console.warn(`⚠️  Could not read .env file: ${error}`);
      }
    }
  }

  /**
   * Find .env file in project root
   */
  private findEnvFile(): string | undefined {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    
    // Try multiple paths
    const paths = [
      resolve(__dirname, '../../../.env'),
      resolve(__dirname, '../../../../.env'),
      resolve(process.cwd(), '.env'),
    ];

    for (const path of paths) {
      if (existsSync(path)) {
        return path;
      }
    }

    return undefined;
  }

  /**
   * Ensure KV v2 mount exists at configured mount path.
   *
   * This fixes first-start scenarios where Vault is reachable but the `kv` mount
   * has not been created yet (common with fresh dev containers).
   */
  private async ensureKvMount(): Promise<void> {
    if (!this.client) {
      return;
    }

    const mountPath = `${this.options.kvMount}/`;

    try {
      const mountsResponse = await this.client.read('sys/mounts');
      const mounts = mountsResponse?.data as Record<string, { type?: string; options?: Record<string, string> }> | undefined;
      const existing = mounts?.[mountPath];

      if (existing?.type === 'kv' && (existing?.options?.version || '1') === '2') {
        return;
      }
    } catch {
      // If listing mounts fails, attempt enable anyway and rely on Vault response.
    }

    try {
      await this.client.write(`sys/mounts/${this.options.kvMount}`, {
        type: 'kv',
        options: { version: '2' },
      });
      console.log(`✅ Enabled Vault KV v2 mount at "${this.options.kvMount}/"`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Treat "already in use" as success (race-safe / idempotent).
      if (
        errorMessage.includes('path is already in use') ||
        errorMessage.includes('existing mount at') ||
        errorMessage.includes('already mounted')
      ) {
        return;
      }
      throw new Error(
        `Vault is reachable but KV mount "${this.options.kvMount}/" is unavailable and could not be auto-enabled. ` +
        `Configure Vault with KV v2 at that path or use a token with sys/mounts write permissions. ` +
        `Original error: ${errorMessage}`
      );
    }
  }
}

/**
 * Singleton instance for convenience
 */
let defaultManager: VaultConfigManager | null = null;

/**
 * Get or create the default Vault config manager
 */
export function getVaultConfigManager(options?: VaultConfigOptions): VaultConfigManager {
  if (!defaultManager) {
    defaultManager = new VaultConfigManager(options);
  }
  return defaultManager;
}

/**
 * Initialize default manager (call this at app startup)
 */
export async function initializeVaultConfig(options?: VaultConfigOptions): Promise<VaultConfigManager> {
  const manager = getVaultConfigManager(options);
  await manager.initialize();
  return manager;
}

