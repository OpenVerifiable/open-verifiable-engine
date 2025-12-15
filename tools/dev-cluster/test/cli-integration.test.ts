import { describe, it, expect, beforeAll } from 'vitest';
import { join } from 'path';
import { existsSync } from 'fs';

describe('CLI Integration Tests', () => {
  const engineRoot = join(__dirname, '../..');
  const resetAndProvisionPath = join(__dirname, '../dist/reset-and-provision.js');

  beforeAll(() => {
    // Ensure the file is compiled
    if (!existsSync(resetAndProvisionPath)) {
      throw new Error(
        'reset-and-provision.js not found. Run: cd tools/dev-cluster && npm run build'
      );
    }
  });

  it('should be able to import ProvisioningOrchestrator from compiled output', async () => {
    // Test ES module import
    const module = await import(resetAndProvisionPath);
    
    expect(module.ProvisioningOrchestrator).toBeDefined();
    expect(typeof module.ProvisioningOrchestrator).toBe('function');
    
    // Should be instantiable
    const orchestrator = new module.ProvisioningOrchestrator();
    expect(orchestrator).toBeDefined();
    expect(orchestrator.run).toBeDefined();
    expect(typeof orchestrator.run).toBe('function');
  });

  it('should be able to import ProvisioningOrchestrator using require (CommonJS)', () => {
    // Test CommonJS require (for compatibility)
    const { ProvisioningOrchestrator } = require(resetAndProvisionPath);
    
    expect(ProvisioningOrchestrator).toBeDefined();
    expect(typeof ProvisioningOrchestrator).toBe('function');
    
    // Should be instantiable
    const orchestrator = new ProvisioningOrchestrator();
    expect(orchestrator).toBeDefined();
    expect(orchestrator.run).toBeDefined();
    expect(typeof orchestrator.run).toBe('function');
  });

  it('should not have circular dependencies when importing', async () => {
    // This test ensures that importing doesn't cause circular dependency issues
    const module = await import(resetAndProvisionPath);
    
    // Should import without errors
    expect(module.ProvisioningOrchestrator).toBeDefined();
    
    // Should be able to create instance without errors
    const orchestrator = new module.ProvisioningOrchestrator();
    expect(orchestrator).toBeDefined();
  });

  it('should export ProvisioningOrchestrator as a named export', async () => {
    const module = await import(resetAndProvisionPath);
    
    // Should be a named export, not default
    expect(module.ProvisioningOrchestrator).toBeDefined();
    expect(module.default).toBeUndefined();
  });
});



