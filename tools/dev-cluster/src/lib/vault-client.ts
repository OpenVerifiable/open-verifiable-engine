import type { VaultConfig } from './types.js';

/**
 * Vault client for interacting with HashiCorp Vault
 * Replaces vault operations scattered across shell scripts
 */
export class VaultClient {
  constructor(private config: VaultConfig) {}

  /**
   * Upsert a key-value pair into a Vault secret
   * Reads existing data, merges new key, writes back
   */
  async upsert(path: string, key: string, value: string): Promise<void> {
    const url = `${this.config.addr}/v1/kv/data/${path}`;

    // Read existing data
    let existing: Record<string, any> = {};
    try {
      const response = await fetch(url, {
        headers: { 'X-Vault-Token': this.config.token },
      });

      if (response.ok) {
        const data = (await response.json()) as { data?: { data?: Record<string, any> } };
        existing = data.data?.data || {};
      } else if (response.status !== 404) {
        throw new Error(`Vault read failed: ${response.statusText}`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        // Secret doesn't exist yet, start with empty object
        existing = {};
      } else {
        throw new Error(`Failed to read from Vault: ${error}`);
      }
    }

    // Merge new key
    const merged = { ...existing, [key]: value };

    // Write back
    const writeResponse = await fetch(url, {
      method: 'PUT',
      headers: {
        'X-Vault-Token': this.config.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: merged }),
    });

    if (!writeResponse.ok) {
      const errorText = await writeResponse.text().catch(() => '');
      throw new Error(
        `Vault write failed: ${writeResponse.status} ${writeResponse.statusText} - ${errorText}`
      );
    }
  }

  /**
   * Get a value from a Vault secret
   * Supports two formats:
   * 1. Path with key: get('ove/config/public', 'TEST_ISSUER_DID') - reads from kv/data/ove/config/public with key TEST_ISSUER_DID
   * 2. Full path: get('ove/config/public/TEST_ISSUER_DID') - reads from kv/data/ove/config/public/TEST_ISSUER_DID with key 'value'
   */
  async get(path: string, key?: string): Promise<string | null> {
    let url: string;
    let lookupKey: string;
    
    // If key is provided, use path/key format
    // If key is not provided, assume path is the full path to the secret
    if (key) {
      url = `${this.config.addr}/v1/kv/data/${path}`;
      lookupKey = key;
    } else {
      // Path is the full path, read with 'value' key (vault-init format)
      url = `${this.config.addr}/v1/kv/data/${path}`;
      lookupKey = 'value';
    }

    // Debug logging
    if (this.config.debug) {
      console.log(`  [VAULT DEBUG] GET request:`);
      console.log(`    URL: ${url}`);
      console.log(`    Path: ${path}`);
      console.log(`    Key: ${lookupKey}`);
    }

    try {
      const response = await fetch(url, {
        headers: { 'X-Vault-Token': this.config.token },
      });

      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] Response status: ${response.status} ${response.statusText}`);
      }

      if (!response.ok) {
        if (response.status === 404) {
          if (this.config.debug) {
            console.log(`  [VAULT DEBUG] Secret not found (404)`);
          }
          return null;
        }
        const errorText = await response.text().catch(() => '');
        if (this.config.debug) {
          console.log(`  [VAULT DEBUG] Error response: ${errorText}`);
        }
        throw new Error(`Vault read failed: ${response.statusText}`);
      }

      const data = (await response.json()) as { data?: { data?: Record<string, any> } };
      
      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] Response data structure:`);
        console.log(`    Has data: ${!!data.data}`);
        console.log(`    Has data.data: ${!!data.data?.data}`);
        console.log(`    Keys in data.data: ${data.data?.data ? Object.keys(data.data.data).join(', ') : 'none'}`);
        console.log(`    Looking for key: ${lookupKey}`);
        console.log(`    Key exists: ${!!data.data?.data?.[lookupKey]}`);
        if (data.data?.data?.[lookupKey]) {
          const value = data.data.data[lookupKey];
          const valuePreview = typeof value === 'string' 
            ? (value.length > 50 ? `${value.substring(0, 50)}... (${value.length} chars)` : value)
            : String(value);
          console.log(`    Value preview: ${valuePreview}`);
        }
      }

      const result = data.data?.data?.[lookupKey] || null;
      
      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] Returning: ${result ? 'found' : 'null'}`);
      }
      
      return result;
    } catch (error) {
      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] Exception: ${error}`);
      }
      if (error instanceof Error && error.message.includes('404')) {
        return null;
      }
      throw new Error(`Failed to read from Vault: ${error}`);
    }
  }

  /**
   * Patch multiple key-value pairs into a Vault secret
   */
  async patch(path: string, data: Record<string, string>): Promise<void> {
    // Use upsert for each key to ensure proper merging
    for (const [key, value] of Object.entries(data)) {
      await this.upsert(path, key, value);
    }
  }

  /**
   * Get all data from a Vault secret
   */
  async getAll(path: string): Promise<Record<string, any> | null> {
    const url = `${this.config.addr}/v1/kv/data/${path}`;

    try {
      const response = await fetch(url, {
        headers: { 'X-Vault-Token': this.config.token },
      });

      if (!response.ok) {
        if (response.status === 404) {
          return null;
        }
        throw new Error(`Vault read failed: ${response.statusText}`);
      }

      const data = (await response.json()) as { data?: { data?: Record<string, any> } };
      return data.data?.data || null;
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        return null;
      }
      throw new Error(`Failed to read from Vault: ${error}`);
    }
  }

  /**
   * Check if Vault is healthy
   */
  async isHealthy(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.addr}/v1/sys/health`, {
        headers: { 'X-Vault-Token': this.config.token },
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Verify a key-value pair exists in Vault
   */
  async verify(path: string, key: string, expectedValue: string): Promise<boolean> {
    const actualValue = await this.get(path, key);
    return actualValue === expectedValue;
  }

  /**
   * List all keys in a Vault path (for debugging)
   * Returns an array of key names found at the path
   */
  async listKeys(path: string): Promise<string[]> {
    const url = `${this.config.addr}/v1/kv/metadata/${path}?list=true`;

    if (this.config.debug) {
      console.log(`  [VAULT DEBUG] LIST request:`);
      console.log(`    URL: ${url}`);
      console.log(`    Path: ${path}`);
    }

    try {
      const response = await fetch(url, {
        headers: { 'X-Vault-Token': this.config.token },
      });

      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] LIST response status: ${response.status} ${response.statusText}`);
      }

      if (!response.ok) {
        if (response.status === 404) {
          if (this.config.debug) {
            console.log(`  [VAULT DEBUG] Path not found (404)`);
          }
          return [];
        }
        const errorText = await response.text().catch(() => '');
        if (this.config.debug) {
          console.log(`  [VAULT DEBUG] LIST error response: ${errorText}`);
        }
        throw new Error(`Vault list failed: ${response.statusText}`);
      }

      const data = (await response.json()) as { data?: { keys?: string[] } };
      const keys = data.data?.keys || [];

      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] Found ${keys.length} keys: ${keys.join(', ')}`);
      }

      return keys;
    } catch (error) {
      if (this.config.debug) {
        console.log(`  [VAULT DEBUG] LIST exception: ${error}`);
      }
      if (error instanceof Error && error.message.includes('404')) {
        return [];
      }
      throw new Error(`Failed to list keys from Vault: ${error}`);
    }
  }
}

