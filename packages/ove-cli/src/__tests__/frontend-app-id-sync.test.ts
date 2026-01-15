import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { syncSharedVariables } from '../utils/env-manager.js';

/**
 * These tests capture the real-world failure mode:
 * - `ove init` generates a fresh VITE_LOGTO_APP_ID (saved to shared/.env.logto and synced)
 * - the frontend (apps/put-web) keeps using an old/stale VITE_LOGTO_APP_ID because its env file wasn't updated
 *
 * We verify that syncSharedVariables updates the frontend env file location used by Vite.
 */
describe('Frontend App ID Synchronization', () => {
  let root: string;
  let engineRoot: string;

  beforeEach(() => {
    root = join(tmpdir(), `ove-cli-frontend-sync-${Date.now()}`);
    engineRoot = join(root, 'open-verifiable-engine');
    mkdirSync(engineRoot, { recursive: true });

    // Mirror the engine folder structure needed for put-web env writing
    mkdirSync(join(engineRoot, 'apps', 'put-web'), { recursive: true });

    // Mirror sibling OriginVault paths referenced by SERVICE_CONFIGS (so sync doesn't error)
    mkdirSync(join(root, 'OriginVault', 'cheqd-studio'), { recursive: true });
    writeFileSync(join(root, 'OriginVault', 'cheqd-studio', '.env'), '');
    writeFileSync(join(engineRoot, '.env'), '');
  });

  afterEach(() => {
    if (existsSync(root)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('should write VITE_LOGTO_APP_ID into apps/put-web/.env.local (frontend source of truth)', async () => {
    const sharedValues = new Map<string, string>([['VITE_LOGTO_APP_ID', 'new_app_id_123']]);

    await syncSharedVariables(engineRoot, sharedValues, { verbose: false });

    const frontendEnvPath = join(engineRoot, 'apps', 'put-web', '.env.local');
    expect(existsSync(frontendEnvPath)).toBe(true);
    const content = readFileSync(frontendEnvPath, 'utf-8');
    expect(content).toMatch(/VITE_LOGTO_APP_ID="?new_app_id_123"?/);
  });

  it('should overwrite a stale VITE_LOGTO_APP_ID in apps/put-web/.env.local', async () => {
    const frontendEnvPath = join(engineRoot, 'apps', 'put-web', '.env.local');
    writeFileSync(frontendEnvPath, 'VITE_LOGTO_APP_ID="old_app_id"\n');

    const sharedValues = new Map<string, string>([['VITE_LOGTO_APP_ID', 'fresh_app_id_456']]);

    await syncSharedVariables(engineRoot, sharedValues, { verbose: false });

    const content = readFileSync(frontendEnvPath, 'utf-8');
    expect(content).toContain('VITE_LOGTO_APP_ID="fresh_app_id_456"');
    expect(content).not.toContain('old_app_id');
  });
});




















