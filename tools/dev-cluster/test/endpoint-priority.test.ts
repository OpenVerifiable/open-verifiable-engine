import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto ENDPOINT precedence (PUBLIC_LOGTO_DOMAIN > NGROK_LOGTO_DOMAIN)', () => {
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

  it('should prefer PUBLIC_LOGTO_DOMAIN when both PUBLIC_LOGTO_DOMAIN and NGROK_LOGTO_DOMAIN are set', async () => {
    const publicDomain = `public-${Date.now()}.example.com`;
    const ngrokDomain = `ngrok-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: publicDomain,
      NGROK_LOGTO_DOMAIN: ngrokDomain,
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
      expect(endpoint).toBe(`https://${publicDomain}`);
      expect(endpoint).not.toContain(ngrokDomain);
    } finally {
      cleanup();
    }
  }, 60000);

  it('should fall back to NGROK_LOGTO_DOMAIN when PUBLIC_LOGTO_DOMAIN is not set', async () => {
    const ngrokDomain = `ngrok-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: '',
      NGROK_LOGTO_DOMAIN: ngrokDomain,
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
      expect(endpoint).toBe(`https://${ngrokDomain}`);
    } finally {
      cleanup();
    }
  }, 60000);
});


