import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto container ENDPOINT (public) vs ADMIN_ENDPOINT (internal)', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    await docker.composeDown({ volumes: true }).catch(() => {});
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should set ENDPOINT from PUBLIC_LOGTO_DOMAIN and keep ADMIN_ENDPOINT as localhost', async () => {
    const domain = `open-verifiable-auth-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: domain, // domain-only input (no scheme)
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['logto'], {
        detach: true,
        forceRecreate: true,
        envFile,
      });

      // Allow Logto to start and apply env
      await setTimeout(10000);

      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const adminRaw = await docker.exec('logto', ['printenv', 'ADMIN_ENDPOINT']);

      const endpoint = endpointRaw.trim().split('\n')[0];
      const admin = adminRaw.trim().split('\n')[0];

      expect(endpoint).toBe(`https://${domain}`);
      expect(admin).toBe('http://localhost:3002');
    } finally {
      cleanup();
    }
  }, 60000);


  it('should prefer .env file over process.env when both are set (stale export scenario)', async () => {
    const envDomain = `test-envfile-${Date.now()}.ngrok.app`;
    const processDomain = 'localhost:3001';

    // Set conflicting value in process.env (simulates stale export)
    process.env.PUBLIC_LOGTO_DOMAIN = processDomain;

    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: envDomain,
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
      const endpoint = endpointRaw.trim().split('\n')[0];

      // .env file should win
      expect(endpoint).toBe(`https://${envDomain}`);
      expect(endpoint).not.toContain('localhost');
    } finally {
      cleanup();
    }
  }, 60000);
});


