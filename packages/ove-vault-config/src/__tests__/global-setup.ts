/**
 * Global test setup
 * 
 * Starts Vault before running integration tests
 */

import { startVault } from './setup-vault.js';

import { startVault } from './setup-vault.js';

export async function setup() {
  // Always try to start Vault - it will check if already running
  // The integration tests will handle gracefully if Vault isn't available
  console.log('🔧 Global setup: Starting Vault for integration tests...');
  try {
    await startVault();
    // Set environment variables for tests
    process.env.VAULT_ADDR = 'http://localhost:8201';
    process.env.VAULT_TOKEN = 'test-root-token';
    console.log('✅ Vault ready for integration tests');
  } catch (error) {
    // Don't fail the test run if Vault can't start
    // Integration tests will handle this gracefully
    console.warn('⚠️  Failed to start Vault in global setup:', error);
    console.warn('   Unit tests will still run');
    console.warn('   Integration tests will be skipped if Vault is unavailable');
  }
}

