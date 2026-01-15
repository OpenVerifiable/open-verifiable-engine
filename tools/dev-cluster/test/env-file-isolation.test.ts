import { describe, it, expect, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Docker Compose env file isolation (stale process.env scenario)', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeEach(async () => {
    docker = new DockerUtils(COMPOSE_DIR);
    process.env = { ...originalEnv };

    await docker.composeDown({ volumes: true }).catch(() => {});
  });

  it('should load PUBLIC_LOGTO_DOMAIN from .env file even when process.env has stale value', async () => {
    const correctDomain = `test-correct-${Date.now()}.ngrok.app`;
    const staleDomain = 'localhost:3001';

    // Simulate: User has stale `export PUBLIC_LOGTO_DOMAIN=localhost:3001` in shell
    process.env.PUBLIC_LOGTO_DOMAIN = staleDomain;

    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: correctDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['logto'], {
        detach: true,
        forceRecreate: true,
        envFile,
      });

      await setTimeout(10000);

      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = endpointRaw.trim().split('\\n')[0];

      // Docker Compose should read envFile (correct value), not process.env (stale)
      expect(endpoint).toBe(`https://${correctDomain}`);
      expect(endpoint).not.toContain('localhost');
    } finally {
      cleanup();
      process.env = originalEnv;
    }
  }, 60000);

  it('should not inherit stale vars from parent process.env when extendEnv=false', async () => {
    const correctDomain = `test-${Date.now()}.ngrok.app`;
    const staleDomain = 'localhost:3001';
    
    // Simulate stale shell export
    process.env.PUBLIC_LOGTO_DOMAIN = staleDomain;
    process.env.NGROK_LOGTO_DOMAIN = staleDomain;
    
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: correctDomain,
      NGROK_LOGTO_DOMAIN: '',
    });
    
    try {
      await docker.composeUp(['logto'], { detach: true, forceRecreate: true, envFile });
      await setTimeout(10000);
      
      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = endpointRaw.trim().split('\n')[0];
      
      // Should use envFile value, not stale process.env
      expect(endpoint).toBe(`https://${correctDomain}`);
      expect(endpoint).not.toContain('localhost');
    } finally {
      cleanup();
      process.env = originalEnv;
    }
  }, 60000);
});


