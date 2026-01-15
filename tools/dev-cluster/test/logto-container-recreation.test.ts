import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { execa } from 'execa';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

describe('Logto container recreation on domain change', () => {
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

  it('should recreate container when PUBLIC_LOGTO_DOMAIN changes', async () => {
    const oldDomain = `old-domain-${Date.now()}.ngrok.app`;
    const newDomain = `new-domain-${Date.now()}.ngrok.app`;

    // Step 1: Start Logto with old domain
    const { path: oldEnvFile, cleanup: cleanupOld } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: oldDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['postgres', 'logto'], {
        detach: true,
        forceRecreate: true,
        envFile: oldEnvFile,
      });

      await setTimeout(15000);

      // Verify container has old domain
      const oldEndpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const oldEndpoint = oldEndpointRaw.trim().split('\n')[0];
      expect(oldEndpoint).toBe(`https://${oldDomain}`);

      // Step 2: Change to new domain and run provision script
      const { path: newEnvFile, cleanup: cleanupNew } = createTempEnvFile({
        PUBLIC_LOGTO_DOMAIN: newDomain,
        NGROK_LOGTO_DOMAIN: '',
      });

      try {
        // Run provision script with new domain
        await execa('bash', [join(COMPOSE_DIR, 'scripts/provision-logto.sh')], {
          cwd: COMPOSE_DIR,
          env: {
            ...process.env,
            ENV_FILE: newEnvFile,
            SKIP_CONNECTORS: '1', // Skip connectors to speed up test
          },
        });

        await setTimeout(5000);

        // Step 3: Verify container now has new domain
        const newEndpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
        const newEndpoint = newEndpointRaw.trim().split('\n')[0];

        // Container should have been recreated with new domain
        expect(newEndpoint).toBe(`https://${newDomain}`);
        expect(newEndpoint).not.toContain(oldDomain);
      } finally {
        cleanupNew();
      }
    } finally {
      cleanupOld();
    }
  }, 180000);
});

















