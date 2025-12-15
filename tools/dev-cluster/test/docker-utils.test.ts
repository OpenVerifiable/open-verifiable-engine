import { describe, it, expect, beforeAll } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd());

describe('DockerUtils', () => {
  let docker: DockerUtils;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  it('should execute postgres commands', async () => {
    const result = await docker.exec('postgres', ['pg_isready', '-U', 'postgres']);
    expect(result).toBeDefined();
  }, 60000);

  it('should run psql queries', async () => {
    const result = await docker.psql('postgres', 'SELECT 1 as test;');
    expect(result.trim()).toBe('1');
  }, 60000);

  it('should wait for service health', async () => {
    const isHealthy = await docker.waitForHealthy('postgres', 10);
    expect(isHealthy).toBe(true);
  }, 60000);

  it('should handle service not found gracefully', async () => {
    const isHealthy = await docker.waitForHealthy('nonexistent-service', 2);
    expect(isHealthy).toBe(false);
  }, 10000);

  it('should get logs from a service', async () => {
    const logs = await docker.logs('postgres', { tail: 10 });
    expect(logs).toBeDefined();
    expect(typeof logs).toBe('string');
  }, 60000);
});







