import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { execa } from 'execa';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('provision-logto.sh with stale environment variables', () => {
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

  it('should provision correctly when shell has stale PUBLIC_LOGTO_DOMAIN export', async () => {
    const correctDomain = `test-provision-${Date.now()}.ngrok.app`;
    const staleDomain = 'localhost:3001';
    
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: correctDomain,
      NGROK_LOGTO_DOMAIN: '',
    });
    
    try {
      await docker.composeUp(['postgres', 'logto'], { detach: true, envFile });
      await setTimeout(12000);
      
      // Run provision-logto.sh with stale env (simulating user's shell export)
      const result = await execa('bash', [join(COMPOSE_DIR, 'scripts/provision-logto.sh')], {
        cwd: COMPOSE_DIR,
        env: {
          ...process.env,
          PUBLIC_LOGTO_DOMAIN: staleDomain, // STALE - should be ignored
          ENV_FILE: envFile,
          SKIP_CONNECTORS: '1', // Speed up test
        },
        encoding: 'utf8',
      });
      
      await setTimeout(5000);
      
      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = endpointRaw.trim().split('\n')[0];
      
      // Should use envFile value (correctDomain), not stale env var
      expect(endpoint).toContain(correctDomain);
      expect(endpoint).not.toContain('localhost');
      
      // Verify logging output contains environment information
      const output = result.stdout + result.stderr;
      expect(output).toContain('PUBLIC_LOGTO_DOMAIN');
      expect(output).toContain('Expected ENDPOINT');
      expect(output).toContain(correctDomain);
      
      // Verify validation output
      expect(output).toContain('Container ENDPOINT:');
      expect(output).toContain(`https://${correctDomain}`);
    } finally {
      cleanup();
    }
  }, 120000);
});

