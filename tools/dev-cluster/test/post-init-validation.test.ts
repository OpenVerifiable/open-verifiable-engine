import { describe, it, expect } from 'vitest';
import { join } from 'path';
import { existsSync, readFileSync } from 'fs';

/**
 * Integration-ish guardrail:
 * - our engine wrapper (`packages/ove-cli`) sync step must write the SPA app id into the frontend env file
 * - otherwise the frontend will keep using a stale client_id and Logto returns oidc.invalid_client
 *
 * This test does not run `ove init` (too heavy for CI); it asserts the repository wiring:
 * - SERVICE_CONFIGS includes a frontend env target
 * - SHARED_VARIABLES maps VITE_LOGTO_APP_ID into that target
 */
describe('Post-init validation (frontend Logto App ID wiring)', () => {
  it('should include a frontend env target for Vite (apps/put-web/.env.local)', async () => {
    const engineRoot = process.cwd().includes('tools/dev-cluster')
      ? join(process.cwd(), '..', '..')
      : process.cwd();

    const mappingsPath = join(engineRoot, 'packages', 'ove-cli', 'src', 'config', 'service-env-mappings.ts');
    expect(existsSync(mappingsPath)).toBe(true);

    const content = readFileSync(mappingsPath, 'utf-8');

    // Service is present
    expect(content).toContain(`name: 'put-web'`);
    expect(content).toContain(`envPath: 'apps/put-web/.env.local'`);

    // Variable is mapped
    expect(content).toContain(`canonical: 'VITE_LOGTO_APP_ID'`);
    expect(content).toContain(`'put-web': 'VITE_LOGTO_APP_ID'`);
  });
});




















