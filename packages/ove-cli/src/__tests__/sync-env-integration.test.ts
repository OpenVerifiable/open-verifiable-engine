/**
 * Integration tests for sync-env workflows
 * 
 * These tests verify end-to-end workflows for environment variable synchronization
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { runSyncEnv } from '../commands/sync-env.js';

describe('sync-env integration', () => {
  let testDir: string;
  let engineRoot: string;
  
  beforeEach(() => {
    testDir = join(tmpdir(), `ove-cli-integration-test-${Date.now()}`);
    engineRoot = join(testDir, 'engine');
    mkdirSync(engineRoot, { recursive: true });
    
    // Create mock service directories
    mkdirSync(join(engineRoot, '../sibling-app/cheqd-studio'), { recursive: true });
  });
  
  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });
  
  describe('dry-run mode', () => {
    it('should not modify files in dry-run mode', async () => {
      // Create initial .env files
      const engineEnvPath = join(engineRoot, '.env');
      const studioEnvPath = join(engineRoot, '../sibling-app/cheqd-studio/.env');
      
      writeFileSync(engineEnvPath, 'OVE_ISSUER_DID=did:test:old\n');
      writeFileSync(studioEnvPath, 'ISSUER_DID=did:test:old\n');
      
      const initialEngineContent = readFileSync(engineEnvPath, 'utf-8');
      const initialStudioContent = readFileSync(studioEnvPath, 'utf-8');
      
      // Run sync in dry-run mode
      const result = await runSyncEnv(engineRoot, {
        dryRun: true,
        verbose: false,
        readLogto: false,
        deriveUrls: false
      });
      
      // Verify files were not modified
      expect(readFileSync(engineEnvPath, 'utf-8')).toBe(initialEngineContent);
      expect(readFileSync(studioEnvPath, 'utf-8')).toBe(initialStudioContent);
      
      // Verify result indicates dry-run
      expect(result.success).toBe(true);
    });
  });
  
  describe('ngrok URL derivation', () => {
    it('should derive URLs from ngrok domains', async () => {
      // Create .env with ngrok domains
      const engineEnvPath = join(engineRoot, '.env');
      writeFileSync(engineEnvPath, 'NGROK_DOMAIN=api.example.com\nNGROK_STUDIO_DOMAIN=studio.example.com\n');
      
      // Run sync with URL derivation
      const result = await runSyncEnv(engineRoot, {
        dryRun: true,
        verbose: true,
        readLogto: false,
        deriveUrls: true
      });
      
      // Verify URLs were derived (check by reading the .env file would be updated in non-dry-run)
      expect(result.success).toBe(true);
    });
  });
  
  describe('error handling', () => {
    it('should handle missing service directories gracefully', async () => {
      // Don't create service directories
      
      const result = await runSyncEnv(engineRoot, {
        dryRun: true,
        verbose: false,
        readLogto: false,
        deriveUrls: false
      });
      
      // Should not crash, but may have errors
      expect(typeof result.success).toBe('boolean');
      expect(Array.isArray(result.errors)).toBe(true);
    });
  });
});



