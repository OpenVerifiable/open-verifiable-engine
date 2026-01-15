import { describe, it, expect, beforeAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Docker Compose Variable Substitution (Integration)', () => {
  let docker: DockerUtils;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  it('should substitute ENDPOINT from canonical domain variables in the running container', async () => {
    const domain = `test-ngrok-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: domain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['logto'], {
        detach: true,
        forceRecreate: true,
        noDeps: true,
        envFile,
      });

      await setTimeout(10000);

      const result = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const actual = result.trim().split('\n')[0];

      expect(actual).toBe(`https://${domain}`);
    } finally {
      cleanup();
    }
  }, 60000);
});

