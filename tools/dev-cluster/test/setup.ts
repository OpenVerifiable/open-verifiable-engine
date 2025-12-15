import { beforeAll, afterAll } from 'vitest';
import { execa } from 'execa';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd());

/**
 * Global setup for integration tests
 * Ensures Docker is available and services can be started
 */
export async function setupTestEnvironment() {
  console.log('Setting up test environment...');
  
  // Check if Docker is available
  try {
    await execa('docker', ['--version']);
    await execa('docker', ['compose', 'version']);
  } catch (error) {
    throw new Error('Docker and docker compose must be available for integration tests');
  }
  
  console.log('Test environment ready');
}

/**
 * Global teardown for integration tests
 * Cleans up any test resources
 */
export async function teardownTestEnvironment() {
  console.log('Tearing down test environment...');
  // Cleanup is handled per-test to avoid conflicts
}

beforeAll(async () => {
  await setupTestEnvironment();
});

afterAll(async () => {
  await teardownTestEnvironment();
});







