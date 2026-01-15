import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto ENDPOINT fallback (no public domain configured)', () => {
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

  it('should fall back to localhost and emit a warning about external OAuth', async () => {
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: '',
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
      expect(endpoint).toBe('https://localhost:3001');

      // We want a clear runtime warning when Logto is configured in a way that breaks external OAuth.
      const logs = await docker.logs('logto', { tail: 200 });
      expect(logs).toMatch(/external oauth|oauth.*providers|loopback|localhost/i);
    } finally {
      cleanup();
    }
  }, 60000);
});


