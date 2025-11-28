/**
 * Tests to ensure module resolution works correctly
 * Catches issues with workspace packages and path resolution
 */

import { describe, it, expect } from 'vitest';

describe('Module Resolution Tests', () => {
  /**
   * Test that JSON files from mock-registry can be imported
   */
  it('should import JSON files from mock-registry', async () => {
    const putWebSnapshot = await import('@open-verifiable/mock-registry/src/data/put-web-snapshot.json');
    expect(putWebSnapshot.default).toBeDefined();
    expect(putWebSnapshot.default.snapshotId).toBe('put-web-snapshot-001');
  });

  /**
   * Test that TypeScript files from workspace packages resolve correctly
   */
  it('should import TypeScript files from workspace packages', async () => {
    const mockRegistry = await import('@open-verifiable/mock-registry');
    expect(mockRegistry.createDefaultMockResolver).toBeDefined();
    expect(mockRegistry.MockResolver).toBeDefined();
  });

  /**
   * Test that core package exports are available
   */
  it('should import from @open-verifiable/core', async () => {
    const core = await import('@open-verifiable/core');
    expect(core).toBeDefined();
    // Check for key exports
    expect(core.parseSnapshot || core.createSnapshotValidator).toBeDefined();
  });
});

