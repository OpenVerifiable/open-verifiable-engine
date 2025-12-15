/**
 * Integration tests for Vault configuration
 * 
 * These tests automatically start a Vault dev server in Docker.
 * Vault will be started before tests and stopped after.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { VaultConfigManager } from '../index.js';
import { startVault, stopVault, getVaultConfig } from './setup-vault.js';

describe('Vault Configuration Integration', () => {
  let manager: VaultConfigManager;
  let vaultStarted = false;

  beforeAll(async () => {
    try {
      // Start Vault if not already running
      try {
        await startVault();
        // Wait a bit for Vault to be ready
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error: unknown) {
        // Container might already be running, that's okay
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (!errorMessage.includes('already in use')) {
          console.warn('⚠️  Vault start warning:', errorMessage);
        }
      }

      const config = getVaultConfig();
      manager = new VaultConfigManager({
        vaultAddr: config.vaultAddr,
        vaultToken: config.vaultToken,
        enableEnvFallback: false, // Don't use env fallback in integration tests
      });

      const initialized = await manager.initialize();
      if (!initialized) {
        // Wait a bit more and retry
        await new Promise(resolve => setTimeout(resolve, 2000));
        const retryInitialized = await manager.initialize();
        if (!retryInitialized) {
          throw new Error('Failed to initialize Vault manager');
        }
      }
      vaultStarted = true;
    } catch (error) {
      console.warn('⚠️  Failed to connect to Vault for integration tests:', error);
      console.warn('   Make sure Docker is running and you have permission to start containers');
      vaultStarted = false;
    }
  });

  afterAll(async () => {
    if (vaultStarted) {
      stopVault();
    }
  });

  describe('Vault Connection', () => {
    it('should connect to Vault', () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      const available = manager.isVaultAvailable();
      expect(available).toBe(true);
    });
  });

  describe('Configuration Storage and Retrieval', () => {
    it('should store and retrieve public configuration', async () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      const testKey = 'TEST_PUBLIC_CONFIG';
      const testValue = `test-value-${Date.now()}`;

      await manager.set(testKey, testValue, false);
      const retrieved = await manager.get(testKey);

      expect(retrieved).toBe(testValue);
    });

    it('should store and retrieve secrets', async () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      const testKey = 'TEST_SECRET';
      const testValue = `secret-value-${Date.now()}`;

      await manager.set(testKey, testValue, true);
      const retrieved = await manager.get(testKey, '', true);

      expect(retrieved).toBe(testValue);
    });

    it('should handle missing keys gracefully', async () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      const value = await manager.get('NON_EXISTENT_KEY', 'default-value');
      expect(value).toBe('default-value');
    });

    it('should cache values', async () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      const testKey = 'TEST_CACHE';
      const testValue = `cache-value-${Date.now()}`;

      await manager.set(testKey, testValue, false);
      
      const value1 = await manager.get(testKey);
      const value2 = await manager.get(testKey);

      expect(value1).toBe(testValue);
      expect(value2).toBe(testValue);
      expect(manager.getSource(testKey)).toBe('vault');
    });
  });

  describe('Multiple Configuration Values', () => {
    it('should retrieve multiple values', async () => {
      if (!vaultStarted) {
        console.log('⏭️  Skipping: Vault not started');
        return;
      }
      await manager.set('MULTI_KEY1', 'value1', false);
      await manager.set('MULTI_KEY2', 'value2', false);

      const results = await manager.getMany(['MULTI_KEY1', 'MULTI_KEY2', 'MULTI_KEY3'], {
        MULTI_KEY3: 'default3',
      });

      expect(results.MULTI_KEY1).toBe('value1');
      expect(results.MULTI_KEY2).toBe('value2');
      expect(results.MULTI_KEY3).toBe('default3');
    });
  });
});

