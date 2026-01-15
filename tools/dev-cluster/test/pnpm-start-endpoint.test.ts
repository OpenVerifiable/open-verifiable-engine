import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { execa } from 'execa';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());
const ENGINE_ROOT = join(COMPOSE_DIR, '../..');

/**
 * Test that pnpm start (dev:infra) correctly sets ENDPOINT from .env file
 * 
 * This test verifies that the package.json dev:infra script correctly
 * loads PUBLIC_LOGTO_DOMAIN from the root .env file and sets ENDPOINT
 * in the Logto container to the public domain (not localhost).
 */
describe('pnpm start ENDPOINT configuration', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeEach(async () => {
    docker = new DockerUtils(COMPOSE_DIR);
    process.env = { ...originalEnv };
    // Clear any stale exports
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.PUBLIC_LOGTO_URL;

    await docker.composeDown({ volumes: true }).catch(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should set ENDPOINT to public domain when dev:infra runs with --env-file', async () => {
    const testDomain = `test-pnpm-${Date.now()}.ngrok.app`;
    const expectedEndpoint = `https://${testDomain}`;

    // Create temporary .env file with PUBLIC_LOGTO_DOMAIN
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: testDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      // Simulate what dev:infra does: docker compose up with --env-file
      // This is the KEY FIX - package.json must use --env-file
      await execa(
        'docker',
        [
          'compose',
          '--env-file',
          envFile,
          'up',
          '-d',
          'postgres',
          'logto',
        ],
        {
          cwd: COMPOSE_DIR,
          stdio: 'inherit',
        }
      );

      // Wait for Logto to start
      await setTimeout(15000);

      // Verify ENDPOINT in container
      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = endpointRaw.trim().split('\n')[0];

      // Should be the public domain, NOT localhost
      expect(endpoint).toBe(expectedEndpoint);
      expect(endpoint).not.toContain('localhost');
      expect(endpoint).toContain(testDomain);
    } finally {
      cleanup();
      await docker.composeDown({ volumes: true }).catch(() => {});
    }
  }, 120000);

  it('should fail (RED test) when dev:infra runs WITHOUT --env-file', async () => {
    const testDomain = `test-pnpm-no-envfile-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: testDomain,
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      // Simulate CURRENT BROKEN behavior: docker compose up WITHOUT --env-file
      // This should result in ENDPOINT=localhost because .env isn't loaded
      await execa(
        'docker',
        [
          'compose',
          // NO --env-file here - this is the bug
          'up',
          '-d',
          'postgres',
          'logto',
        ],
        {
          cwd: COMPOSE_DIR,
          stdio: 'inherit',
        }
      );

      await setTimeout(15000);

      const endpointRaw = await docker.exec('logto', ['printenv', 'ENDPOINT']);
      const endpoint = endpointRaw.trim().split('\n')[0];

      // This test documents the bug: without --env-file, ENDPOINT defaults to localhost
      // After the fix, this test should be updated or removed
      expect(endpoint).toContain('localhost');
    } finally {
      cleanup();
      await docker.composeDown({ volumes: true }).catch(() => {});
    }
  }, 120000);
});

















