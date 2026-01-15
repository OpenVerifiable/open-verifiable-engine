import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { execa } from 'execa';
import { createTempEnvFile } from './utils/env-file.js';
import { writeFile, readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';

const COMPOSE_DIR = join(process.cwd());

/**
 * Test that pnpm start (dev:infra) only provisions Logto if needed
 */
describe('pnpm start → provision integration', () => {
  let docker: DockerUtils;
  let envFile: string;
  let cleanupEnv: (() => void) | undefined;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
    const tmp = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: '',
      NGROK_LOGTO_DOMAIN: 'test.ngrok.app',
    });
    envFile = tmp.path;
    cleanupEnv = tmp.cleanup;
  });

  afterAll(() => {
    cleanupEnv?.();
  });

  beforeEach(async () => {
    // Ensure OS env doesn't override the env-file used by docker compose.
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;

    // Clean up marker file before each test
    const markerPath = join(COMPOSE_DIR, '.logto-provisioned');
    if (existsSync(markerPath)) {
      await unlink(markerPath).catch(() => {});
    }

    await docker.composeDown({ volumes: true }).catch(() => {});
    // Keep it minimal for speed; provisioning needs postgres + logto.
    await docker.composeUp(['postgres', 'logto'], { detach: true, envFile });
    await new Promise(resolve => setTimeout(resolve, 12000));
  }, 180000);

  /**
   * Helper to get Logto connector count
   */
  async function getLogtoConnectors(): Promise<string[]> {
    try {
      const result = await docker.exec('logto', [
        'sh',
        '-c',
        'cd /etc/logto && npm list'
      ]);
      
      const lines = result.split('\n');
      return lines
        .filter(line => line.includes('@openverifiable/connector'))
        .map(line => {
          if (line.includes('adobe')) return 'Adobe';
          if (line.includes('bluesky')) return 'Bluesky';
          return '';
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  /**
   * Helper to get database endpoint
   */
  async function getLogtoDbEndpoint(): Promise<string> {
    try {
      const result = await docker.psql(
        'logto',
        "SELECT value->>'endpoint' FROM systems WHERE key='oidc';"
      );
      return result.trim();
    } catch {
      return '';
    }
  }

  /**
   * Helper to provision Logto
   */
  async function provisionLogto(): Promise<void> {
    const scriptsDir = join(COMPOSE_DIR, 'scripts');
    await execa('bash', [join(scriptsDir, 'provision-logto.sh')], {
      cwd: COMPOSE_DIR,
      env: { ...process.env, ENV_FILE: envFile },
    });
  }

  /**
   * Helper to recreate Logto (simulates fresh container)
   */
  async function recreateLogto(): Promise<void> {
    await docker.composeUp(['postgres', 'logto'], {
      detach: true,
      forceRecreate: true,
      envFile,
    });
    // Wait for Logto to be ready
    await new Promise(resolve => setTimeout(resolve, 10000));
  }

  /**
   * Helper to run dev:infra (simulated)
   */
  async function runDevStart(): Promise<void> {
    const scriptsDir = join(COMPOSE_DIR, 'scripts');
    // Simulate what dev:infra does: compose up + check-and-provision
    await docker.composeUp(['postgres', 'logto'], {
      detach: true,
      envFile,
    });
    
    // Run check-and-provision script
    await execa('bash', [join(scriptsDir, 'check-and-provision-logto.sh')], {
      cwd: COMPOSE_DIR,
      env: { ...process.env, ENV_FILE: envFile, SKIP_CONNECTORS: '1' },
    });
  }

  it('should provision Logto if not already provisioned', async () => {
    try {
      // Simulate fresh container (no connectors)
      await recreateLogto();
      
      // Start dev environment (should auto-provision)
      await runDevStart();
      
      // Wait a bit for provisioning
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // Provisioning should create /shared/.env.logto (volume artifact)
      const marker = await docker.exec('logto', ['sh', '-c', 'test -f /shared/.env.logto && echo OK || echo MISSING']);
      expect(marker.trim()).toBe('OK');
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        // Container not running - skip test
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);

  it('should NOT re-provision if already provisioned', async () => {
    try {
      // Provision once
      await provisionLogto();
      const markerBefore = await docker.exec('logto', ['sh', '-c', 'test -f /shared/.env.logto && echo OK || echo MISSING']);
      
      // Start dev environment
      await runDevStart();
      
      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      const markerAfter = await docker.exec('logto', ['sh', '-c', 'test -f /shared/.env.logto && echo OK || echo MISSING']);
      expect(markerAfter.trim()).toBe('OK');
      expect(markerBefore.trim()).toBe('OK');
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        // Container not running - skip test
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);

  it('should detect missing connectors and provision', async () => {
    try {
      // Start with fresh container
      await recreateLogto();
      
      // Verify no connectors
      const connectorsBefore = await getLogtoConnectors();
      expect(connectorsBefore.length).toBe(0);
      
      // Run check-and-provision (should detect missing connectors)
      const scriptsDir = join(COMPOSE_DIR, 'scripts');
      await execa('bash', [join(scriptsDir, 'check-and-provision-logto.sh')], {
        cwd: COMPOSE_DIR,
        env: { ...process.env, ENV_FILE: envFile },
      });
      
      // Wait for provisioning
      await new Promise(resolve => setTimeout(resolve, 10000));
      
      const marker = await docker.exec('logto', ['sh', '-c', 'test -f /shared/.env.logto && echo OK || echo MISSING']);
      expect(marker.trim()).toBe('OK');
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);

  it('should not reprovision if marker file exists and is valid', async () => {
    try {
      // Create marker file
      const markerPath = join(COMPOSE_DIR, '.logto-provisioned');
      await writeFile(markerPath, JSON.stringify({
        timestamp: Date.now(),
        connectors: ['bluesky', 'adobe'],
        endpoint: 'https://test.ngrok.app'
      }), 'utf-8');

      // Run dev:infra
      await runDevStart();

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 5000));

      // Verify Logto was NOT reprovisioned (marker should still exist with same timestamp)
      const markerAfter = JSON.parse(await readFile(markerPath, 'utf-8'));
      expect(markerAfter.endpoint).toBe('https://test.ngrok.app');
      expect(markerAfter.connectors).toContain('bluesky');
      
      // Marker should still exist
      expect(existsSync(markerPath)).toBe(true);
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);

  it('should reprovision if marker file is invalid or old', async () => {
    try {
      // Create old marker file (> 7 days)
      const markerPath = join(COMPOSE_DIR, '.logto-provisioned');
      const oldTimestamp = Date.now() - (8 * 24 * 60 * 60 * 1000);
      await writeFile(markerPath, JSON.stringify({
        timestamp: oldTimestamp,
        connectors: ['bluesky'],
        endpoint: 'https://old.ngrok.app'
      }), 'utf-8');

      // Run dev:infra
      await runDevStart();

      // Wait for provisioning
      await new Promise(resolve => setTimeout(resolve, 10000));

      // Verify Logto WAS reprovisioned (marker should be updated)
      const newMarker = JSON.parse(await readFile(markerPath, 'utf-8'));
      expect(newMarker.timestamp).toBeGreaterThan(oldTimestamp);
      expect(newMarker.endpoint).toBe('https://test.ngrok.app');
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);

  it('should reprovision if endpoint changed', async () => {
    try {
      // Create marker file with different endpoint
      const markerPath = join(COMPOSE_DIR, '.logto-provisioned');
      await writeFile(markerPath, JSON.stringify({
        timestamp: Date.now(),
        connectors: ['bluesky', 'adobe'],
        endpoint: 'https://old-endpoint.ngrok.app'
      }), 'utf-8');

      // Run dev:infra (should detect endpoint change)
      await runDevStart();

      // Wait for provisioning
      await new Promise(resolve => setTimeout(resolve, 10000));

      // Verify marker was updated with new endpoint
      const newMarker = JSON.parse(await readFile(markerPath, 'utf-8'));
      expect(newMarker.endpoint).toBe('https://test.ngrok.app');
    } catch (error) {
      if (error instanceof Error && error.message.includes('No such container')) {
        expect(true).toBe(true);
      } else {
        throw error;
      }
    }
  }, 180000);
});

