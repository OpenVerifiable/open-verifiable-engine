import { describe, it, expect } from 'vitest';

describe('Package Exports', () => {
  it('should export schemas module', async () => {
    const schemas = await import('../schemas.js');
    expect(schemas).toBeDefined();
  });

  it('should export schema-registry module', async () => {
    const registry = await import('../schema-registry.js');
    expect(registry).toBeDefined();
  });

  it('should export generated types', async () => {
    const types = await import('../generated/types.js');
    expect(types).toBeDefined();
    // types.ts re-exports from individual type files
    // TypeScript interfaces are compile-time only, so we just verify the module loads
    const c2paTypes = await import('../generated/C2PAManifestStore.js');
    expect(c2paTypes).toBeDefined();
    // Verify the file contains the expected interface (type-only export)
    expect(typeof c2paTypes).toBe('object');
  });

  it('should export generated validation helpers', async () => {
    const validation = await import('../generated/validation.js');
    expect(validation).toBeDefined();
    expect(validation.SCHEMAS).toBeDefined();
    expect(validation.validateC2PAManifestStore).toBeDefined();
    expect(validation.assertC2PAManifestStore).toBeDefined();
  });

  it('should export all modules from main index', async () => {
    const main = await import('../index.js');
    expect(main).toBeDefined();
    // Verify key exports are available
    expect(main.SCHEMAS).toBeDefined();
    expect(main.validateC2PAManifestStore).toBeDefined();
  });
});

