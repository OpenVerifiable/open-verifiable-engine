import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { execa } from 'execa';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto ENDPOINT validation after container start', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeEach(async () => {
    docker = new DockerUtils(COMPOSE_DIR);
    process.env = { ...originalEnv };

    await docker.composeDown({ volumes: true }).catch(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should detect and fail when container ENDPOINT does not match expected value', async () => {
    const expectedDomain = `expected-${Date.now()}.ngrok.app`;
    const wrongDomain = 'localhost:3001';

    // Create env file with correct domain
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: expectedDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      // Start container with correct domain
      await docker.composeUp(['postgres', 'logto'], {
        detach: true,
        forceRecreate: true,
        envFile,
      });

      await setTimeout(15000);

      // Manually set wrong ENDPOINT in container (simulating stale container scenario)
      // This simulates what happens when container wasn't recreated
      await docker.exec('logto', ['sh', '-c', `export ENDPOINT=https://${wrongDomain}`]);

      // Run provision script - it should detect the mismatch and fail
      const result = await execa('bash', [join(COMPOSE_DIR, 'scripts/provision-logto.sh')], {
        cwd: COMPOSE_DIR,
        env: {
          ...process.env,
          ENV_FILE: envFile,
          SKIP_CONNECTORS: '1',
        },
        reject: false, // Don't throw on error, we want to check exit code
      });

      // Provision script should fail with exit code 1
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr || result.stdout).toContain('Container ENDPOINT mismatch');
      expect(result.stderr || result.stdout).toContain(expectedDomain);
      expect(result.stderr || result.stdout).toContain(wrongDomain);
    } finally {
      cleanup();
    }
  }, 120000);

  it('should pass validation when container ENDPOINT matches expected value', async () => {
    const expectedDomain = `correct-${Date.now()}.ngrok.app`;

    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: expectedDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['postgres', 'logto'], {
        detach: true,
        forceRecreate: true,
        envFile,
      });

      await setTimeout(15000);

      // Run provision script - should pass validation
      const result = await execa('bash', [join(COMPOSE_DIR, 'scripts/provision-logto.sh')], {
        cwd: COMPOSE_DIR,
        env: {
          ...process.env,
          ENV_FILE: envFile,
          SKIP_CONNECTORS: '1',
        },
        reject: false,
      });

      // Should succeed
      expect(result.exitCode).toBe(0);
      expect(result.stdout || result.stderr).toContain('Container ENDPOINT:');
      expect(result.stdout || result.stderr).toContain(expectedDomain);
    } finally {
      cleanup();
    }
  }, 120000);
});

















