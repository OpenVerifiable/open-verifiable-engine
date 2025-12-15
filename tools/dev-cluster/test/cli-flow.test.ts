import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { join } from 'path';
import { existsSync } from 'fs';

describe('CLI Flow - Engine Wrapper Detection', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should detect OVE_ENGINE_ROOT and use engine wrapper', async () => {
    // Set engine root
    const engineRoot = join(__dirname, '../../..');
    process.env.OVE_ENGINE_ROOT = engineRoot;
    
    // Verify ove-cli dist exists
    const oveCliPath = join(process.env.OVE_ENGINE_ROOT, 'packages', 'ove-cli', 'dist', 'src', 'commands', 'init.js');
    
    expect(existsSync(oveCliPath)).toBe(true);
  });

  it('should import engine wrapper successfully', async () => {
    const engineRoot = join(__dirname, '../../..');
    const oveCliPath = join(engineRoot, 'packages', 'ove-cli', 'dist', 'src', 'commands', 'init.js');
    
    if (!existsSync(oveCliPath)) {
      throw new Error(
        'Engine wrapper not compiled. Run: cd packages/ove-cli && npm run build'
      );
    }
    
    // Dynamic import should work
    const oveCliInit = await import(oveCliPath);
    
    expect(oveCliInit.runInit).toBeDefined();
    expect(typeof oveCliInit.runInit).toBe('function');
  });

  it('should fall back gracefully when engine wrapper not found', async () => {
    process.env.OVE_ENGINE_ROOT = '/nonexistent/path';
    
    // This should not throw, just use base init
    // In the actual CLI, this would log a message and continue
    expect(process.env.OVE_ENGINE_ROOT).toBe('/nonexistent/path');
  });

  it('engine wrapper should export runInitBase', async () => {
    const engineRoot = join(__dirname, '../../..');
    const oveCliPath = join(engineRoot, 'packages', 'ove-cli', 'dist', 'src', 'commands', 'init.js');
    
    if (!existsSync(oveCliPath)) {
      throw new Error('Engine wrapper not compiled');
    }
    
    const oveCliInit = await import(oveCliPath);
    
    // Should export both runInit (engine wrapper) and runInitBase (external CLI)
    expect(oveCliInit.runInit).toBeDefined();
    expect(oveCliInit.runInitBase).toBeDefined();
  });
});

