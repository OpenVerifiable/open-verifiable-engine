import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto Container ENDPOINT Configuration', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should set ENDPOINT from NGROK_LOGTO_DOMAIN when PUBLIC_LOGTO_DOMAIN is not set', async () => {
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: '',
      NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app',
    });

    try {
      await docker.composeDown({ volumes: true }).catch(() => {});
      await docker.composeUp(['postgres', 'logto'], { detach: true, forceRecreate: true, envFile });
      await setTimeout(12000);

      const result = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = result.trim().split('\n')[0];
      expect(endpoint).toBe('https://test-logto.ngrok.app');

      const admin = await docker.exec('logto', ['printenv', 'ADMIN_ENDPOINT']);
      expect(admin.trim().split('\n')[0]).toBe('http://localhost:3002');
    } finally {
      cleanup();
    }
  }, 60000);

  it('should prefer PUBLIC_LOGTO_DOMAIN over NGROK_LOGTO_DOMAIN', async () => {
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: 'auth.originvault.dev',
      NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app',
    });

    try {
      await docker.composeDown({ volumes: true }).catch(() => {});
      await docker.composeUp(['postgres', 'logto'], { detach: true, forceRecreate: true, envFile });
      await setTimeout(12000);

      const result = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = result.trim().split('\n')[0];
      expect(endpoint).toBe('https://auth.originvault.dev');
    } finally {
      cleanup();
    }
  }, 60000);
});

