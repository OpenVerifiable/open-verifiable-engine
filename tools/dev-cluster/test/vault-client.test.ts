import { describe, it, expect, beforeAll } from 'vitest';
import { VaultClient } from '../src/lib/vault-client.js';

describe('VaultClient', () => {
  let vault: VaultClient;

  beforeAll(async () => {
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });

    // Wait for Vault to be ready
    let attempts = 0;
    while (!(await vault.isHealthy()) && attempts < 10) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      attempts++;
    }
  });

  it('should upsert values', async () => {
    const testPath = 'ove/config/test';
    const testKey = 'TEST_KEY';
    const testValue = `test-value-${Date.now()}`;

    await vault.upsert(testPath, testKey, testValue);
    
    // Test with key parameter (old format for grouped secrets)
    const retrieved = await vault.get(testPath, testKey);
    expect(retrieved).toBe(testValue);
  }, 60000);

  it('should retrieve values with key parameter', async () => {
    const testPath = 'ove/config/test';
    const testKey = 'TEST_KEY_GET';
    const testValue = `test-value-get-${Date.now()}`;

    await vault.upsert(testPath, testKey, testValue);
    const retrieved = await vault.get(testPath, testKey);
    
    expect(retrieved).toBe(testValue);
  }, 60000);

  it('should retrieve values from vault-init format (full path, no key)', async () => {
    // vault-init stores each env var as a separate secret at kv/{path}/{KEY} with key 'value'
    const testPath = 'ove/config/test/VAULT_INIT_FORMAT';
    const testValue = `test-value-vault-init-${Date.now()}`;

    // Manually create in vault-init format
    const response = await fetch(`${process.env.VAULT_ADDR || 'http://localhost:8200'}/v1/kv/data/${testPath}`, {
      method: 'PUT',
      headers: {
        'X-Vault-Token': process.env.VAULT_TOKEN || 'dev-root-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: { value: testValue } }),
    });
    expect(response.ok).toBe(true);

    // Test without key parameter (vault-init format)
    const retrieved = await vault.get(testPath);
    expect(retrieved).toBe(testValue);
  }, 60000);

  it('should handle missing secrets with key parameter', async () => {
    const retrieved = await vault.get('ove/config/nonexistent', 'NONEXISTENT_KEY');
    expect(retrieved).toBeNull();
  }, 60000);

  it('should handle missing secrets in vault-init format', async () => {
    const retrieved = await vault.get('ove/config/nonexistent/MISSING_KEY');
    expect(retrieved).toBeNull();
  }, 60000);

  it('should merge existing data (grouped secrets format)', async () => {
    const testPath = 'ove/config/test-merge';
    const key1 = 'KEY1';
    const key2 = 'KEY2';
    const value1 = 'value1';
    const value2 = 'value2';

    await vault.upsert(testPath, key1, value1);
    await vault.upsert(testPath, key2, value2);

    // Test with key parameter (grouped secrets format)
    const retrieved1 = await vault.get(testPath, key1);
    const retrieved2 = await vault.get(testPath, key2);

    expect(retrieved1).toBe(value1);
    expect(retrieved2).toBe(value2);
  }, 60000);

  it('should patch multiple values', async () => {
    const testPath = 'ove/config/test-patch';
    const data = {
      KEY1: 'value1',
      KEY2: 'value2',
      KEY3: 'value3',
    };

    await vault.patch(testPath, data);

    for (const [key, value] of Object.entries(data)) {
      const retrieved = await vault.get(testPath, key);
      expect(retrieved).toBe(value);
    }
  }, 60000);
});

