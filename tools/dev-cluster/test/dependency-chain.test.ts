import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { existsSync } from 'fs';

describe('Dependency Chain Validation', () => {
  // From tools/dev-cluster/test, go up 3 levels to get to engine root
  const engineRoot = join(__dirname, '../../..');
  const cliRoot = join(engineRoot, '../../../open-verifiable-id-cli');
  // ove-cli is in packages/ove-cli relative to engine root
  const oveCliRoot = join(engineRoot, 'packages', 'ove-cli');

  it('external CLI should not import dev-cluster', () => {
    const cliInitPath = join(cliRoot, 'src/commands/init.ts');
    
    if (!existsSync(cliInitPath)) {
      // Skip if external CLI not found (may be in separate repo)
      return;
    }
    
    const content = readFileSync(cliInitPath, 'utf-8');
    
    // Should not contain direct imports of dev-cluster
    expect(content).not.toContain('tools/dev-cluster/dist/reset-and-provision');
    expect(content).not.toContain('ProvisioningOrchestrator');
    
    // Should only use shell scripts or path references (for docker compose)
    // Path references like 'tools/dev-cluster' for docker compose are OK
    // But dynamic imports of ProvisioningOrchestrator are NOT OK
    const hasDynamicImport = /import\s*\([^)]*dev-cluster[^)]*reset-and-provision/gi.test(content);
    expect(hasDynamicImport).toBe(false);
  });

  it('ove-cli can import dev-cluster (engine wrapper)', () => {
    const oveCliInitPath = join(oveCliRoot, 'src/commands/init.ts');
    
    if (!existsSync(oveCliInitPath)) {
      throw new Error('ove-cli init.ts not found');
    }
    
    const content = readFileSync(oveCliInitPath, 'utf-8');
    
    // This is allowed - engine wrapper can import dev-cluster
    const hasDevClusterImport = content.includes('tools/dev-cluster/dist/reset-and-provision') ||
                                content.includes('ProvisioningOrchestrator');
    
    // Should depend on external CLI
    expect(content).toContain('open-verifiable-id-cli');
    
    // Can import dev-cluster (this is the correct layer)
    expect(hasDevClusterImport).toBe(true);
  });

  it('dev-cluster should export ProvisioningOrchestrator', () => {
    const resetAndProvisionPath = join(__dirname, '../dist/reset-and-provision.js');
    
    if (!existsSync(resetAndProvisionPath)) {
      throw new Error('reset-and-provision.js not compiled. Run: npm run build');
    }
    
    // Use require for CommonJS check
    const { ProvisioningOrchestrator } = require(resetAndProvisionPath);
    
    expect(ProvisioningOrchestrator).toBeDefined();
    expect(typeof ProvisioningOrchestrator).toBe('function');
    
    // Should be a class constructor
    expect(ProvisioningOrchestrator.prototype).toBeDefined();
    expect(ProvisioningOrchestrator.prototype.constructor).toBe(ProvisioningOrchestrator);
  });

  it('external CLI should not have any direct TypeScript imports from dev-cluster', () => {
    const cliInitPath = join(cliRoot, 'src/commands/init.ts');
    
    if (!existsSync(cliInitPath)) {
      return; // Skip if not found
    }
    
    const content = readFileSync(cliInitPath, 'utf-8');
    
    // Check for any TypeScript/JavaScript imports from dev-cluster
    const hasTypeScriptImport = /from\s+['"].*dev-cluster.*['"]/gi.test(content) ||
                                 /require\s*\([^)]*dev-cluster/gi.test(content);
    
    expect(hasTypeScriptImport).toBe(false);
  });

  it('external CLI should only use shell scripts or docker compose paths', () => {
    const cliInitPath = join(cliRoot, 'src/commands/init.ts');
    
    if (!existsSync(cliInitPath)) {
      return; // Skip if not found
    }
    
    const content = readFileSync(cliInitPath, 'utf-8');
    
    // Docker compose path references are OK (for docker commands)
    // Shell script references are OK
    const hasDockerComposePath = content.includes('tools/dev-cluster') && 
                                  (content.includes('docker compose') || 
                                   content.includes('docker-compose') ||
                                   content.includes('execa') ||
                                   content.includes('bash'));
    
    // If it references dev-cluster, it should be for docker compose or shell scripts
    if (content.includes('tools/dev-cluster')) {
      expect(hasDockerComposePath || content.includes('reset-and-provision.sh')).toBe(true);
    }
  });

  it('engine wrapper dist/src/commands/init.js should exist after build', () => {
    const engineRoot = join(__dirname, '../../..');
    const distInitPath = join(engineRoot, 'packages', 'ove-cli', 'dist', 'src', 'commands', 'init.js');
    
    if (!existsSync(distInitPath)) {
      throw new Error(
        'Engine wrapper not compiled. Run: cd packages/ove-cli && npm run build'
      );
    }
    
    expect(existsSync(distInitPath)).toBe(true);
  });
});

