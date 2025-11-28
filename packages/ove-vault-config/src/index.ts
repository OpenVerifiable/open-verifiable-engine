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
import { config } from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { existsSync } from 'fs';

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
  private options: Required<Omit<VaultConfigOptions, 'vaultToken'>> & { vaultToken?: string };
  private vaultAvailable: boolean = false;
  private cache: Map<string, ConfigValue> = new Map();

  constructor(options: VaultConfigOptions = {}) {
    this.options = {
      vaultAddr: options.vaultAddr || process.env.VAULT_ADDR || 'http://localhost:8200',
      vaultToken: options.vaultToken || process.env.VAULT_TOKEN,
      kvMount: options.kvMount || 'kv',
      configPath: options.configPath || 'ove/config',
      enableEnvFallback: options.enableEnvFallback ?? (process.env.NODE_ENV !== 'production'),
      envPath: options.envPath,
    };

    // Load .env file if fallback is enabled
    if (this.options.enableEnvFallback) {
      this.loadEnvFile();
    }
  }

  /**
   * Initialize Vault client and verify connectivity
   */
  async initialize(): Promise<boolean> {
    if (!this.options.vaultToken) {
      console.warn('⚠️  VAULT_TOKEN not set, Vault config will be unavailable');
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
      this.vaultAvailable = true;
      console.log(`✅ Vault config manager initialized (${this.options.vaultAddr})`);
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
        const vaultPath = secret 
          ? `${this.options.configPath}/${key}`
          : `${this.options.configPath}/public/${key}`;
        
        // KV v2 API: /kv/data/{path} (not /kv/data/data/{path})
        const response = await this.client.read(`${this.options.kvMount}/data/${vaultPath}`);
        if (response?.data?.data?.value) {
          value = String(response.data.data.value);
          source = 'vault';
        }
      } catch (error) {
        // Vault read failed, continue to fallback
      }
    }

    // Fall back to environment variable
    if (!value && this.options.enableEnvFallback) {
      if (process.env[key]) {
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
   * Load .env file for fallback
   */
  private loadEnvFile(): void {
    const envPath = this.options.envPath || this.findEnvFile();
    if (envPath && existsSync(envPath)) {
      const result = config({ path: envPath });
      if (result.parsed) {
        console.log(`✅ Loaded .env from ${envPath}`);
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

