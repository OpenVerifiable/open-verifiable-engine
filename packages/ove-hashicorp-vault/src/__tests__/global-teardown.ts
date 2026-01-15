/**
 * Global test teardown
 * 
 * Stops Vault after running integration tests
 */

import { stopVault } from './setup-vault.js';

export async function teardown() {
  // Only stop Vault if it was started
  const testFiles = process.argv.join(' ') || '';
  const hasIntegrationTests = testFiles.includes('integration.test.ts') || 
                              process.env.RUN_VAULT_TESTS === 'true' ||
                              !testFiles.includes('--exclude');
  
  if (hasIntegrationTests) {
    console.log('🔧 Global teardown: Stopping Vault...');
    try {
      stopVault();
    } catch (error) {
      console.warn('⚠️  Error stopping Vault:', error);
    }
  }
}

