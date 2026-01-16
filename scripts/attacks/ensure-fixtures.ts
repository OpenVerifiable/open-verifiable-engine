#!/usr/bin/env tsx
/**
 * Ensure Core Fixtures Exist
 * 
 * Helper script to generate core fixtures if they're missing.
 * Can be called from test setup or standalone.
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const execAsync = promisify(exec);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');

interface AttackConfig {
  c2paAttacks: {
    sourceRepo?: string;
    sourceRev?: string;
    binaryRepo: string;
    binaryRev: string;
    repo?: string; // Legacy support
    rev?: string; // Legacy support
    binary: string;
  };
  testCases: Array<{
    id: string;
    name: string;
    core: boolean;
    format: string;
  }>;
  c2paAttacksPath: string;
}

async function checkC2paAttacksBinary(binaryName: string): Promise<boolean> {
  try {
    await execAsync(`which ${binaryName}`);
    return true;
  } catch {
    const commonPaths = [
      join(process.env.HOME || '', '.cargo', 'bin', binaryName),
      '/usr/local/bin/' + binaryName,
      '/usr/bin/' + binaryName,
    ];
    
    for (const path of commonPaths) {
      if (existsSync(path)) {
        return true;
      }
    }
    
    return false;
  }
}

async function ensureC2paAttacksRepo(config: AttackConfig): Promise<{ success: boolean; path: string; message: string }> {
  const c2paAttacksDir = resolve(ROOT_DIR, config.c2paAttacksPath);
  
  // Use sourceRepo if available, fall back to repo for legacy support
  const sourceRepo = config.c2paAttacks.sourceRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-attacks';
  const sourceRev = config.c2paAttacks.sourceRev || config.c2paAttacks.rev || 'main';
  
  // Check if directory exists and has the required files
  if (existsSync(c2paAttacksDir)) {
    const attacksDir = join(c2paAttacksDir, 'attacks');
    const sampleDir = join(c2paAttacksDir, 'sample');
    
    if (existsSync(attacksDir) && existsSync(sampleDir)) {
      return { success: true, path: c2paAttacksDir, message: 'c2pa-attacks directory exists' };
    }
  }
  
  // Try to clone the repository
  try {
    const parentDir = dirname(c2paAttacksDir);
    await mkdir(parentDir, { recursive: true });
    
    // Clone the repository
    const { stdout, stderr } = await execAsync(`git clone --depth 1 --branch ${sourceRev} ${sourceRepo} "${c2paAttacksDir}"`, {
      cwd: parentDir,
      maxBuffer: 10 * 1024 * 1024,
      timeout: 60000 // 60 second timeout
    });
    
    // Verify the clone was successful
    if (existsSync(c2paAttacksDir)) {
      const attacksDir = join(c2paAttacksDir, 'attacks');
      const sampleDir = join(c2paAttacksDir, 'sample');
      if (existsSync(attacksDir) && existsSync(sampleDir)) {
        return { success: true, path: c2paAttacksDir, message: 'Successfully cloned c2pa-attacks repository' };
      }
      return { success: false, path: c2paAttacksDir, message: 'Clone completed but required subdirectories (attacks/, sample/) not found' };
    }
    
    return { success: false, path: c2paAttacksDir, message: 'Clone command completed but directory not found' };
  } catch (error: any) {
    const errorMsg = error.stderr || error.stdout || error.message || String(error);
    return {
      success: false,
      path: c2paAttacksDir,
      message: `Failed to clone repository: ${errorMsg.substring(0, 200)}. Ensure git is installed and you have network access.`
    };
  }
}

export async function ensureCoreFixtures(): Promise<{ generated: boolean; message: string }> {
  const configPath = join(__dirname, 'attacks.config.json');
  const configContent = await readFile(configPath, 'utf-8');
  const config = JSON.parse(configContent) as AttackConfig;
  
  const coreDir = join(ROOT_DIR, 'tests', 'fixtures', 'attacks', 'core');
  await mkdir(coreDir, { recursive: true });
  
  const coreCases = config.testCases.filter(tc => tc.core);
  
  // Check which fixtures are missing
  const missingFixtures = coreCases.filter(tc => {
    const outputFile = join(coreDir, `${tc.id}-0.${tc.format}`);
    return !existsSync(outputFile);
  });
  
  if (missingFixtures.length === 0) {
    return { generated: false, message: 'All core fixtures exist' };
  }
  
  // Ensure c2pa-attacks repository exists (clone if needed, even without binary)
  const repoCheck = await ensureC2paAttacksRepo(config);
  if (!repoCheck.success) {
    return {
      generated: false,
      message: `Missing ${missingFixtures.length} fixture(s). ${repoCheck.message}`
    };
  }
  
  // Check if c2pa-attacks binary is available
  const hasBinary = await checkC2paAttacksBinary(config.c2paAttacks.binary);
  const binaryRepo = config.c2paAttacks.binaryRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-rs';
  const binaryRev = config.c2paAttacks.binaryRev || config.c2paAttacks.rev || 'main';
  
  if (!hasBinary) {
    return {
      generated: false,
      message: `Missing ${missingFixtures.length} fixture(s). Repository cloned successfully, but c2pa-attacks binary not found. Install with: cargo install --git ${binaryRepo} --rev ${binaryRev} ${config.c2paAttacks.binary}`
    };
  }
  
  // Try to generate fixtures
  try {
    // Run the generate script
    const generateScript = join(__dirname, 'generate-core-fixtures.ts');
    await execAsync(`tsx "${generateScript}"`, {
      cwd: ROOT_DIR,
      maxBuffer: 10 * 1024 * 1024
    });
    
    return { generated: true, message: `Generated ${missingFixtures.length} missing fixture(s)` };
  } catch (error: any) {
    return {
      generated: false,
      message: `Failed to generate fixtures: ${error.message}`
    };
  }
}

// If run directly, ensure fixtures
if (import.meta.url === `file://${process.argv[1]}`) {
  ensureCoreFixtures().then(result => {
    console.log(result.message);
    process.exit(result.generated ? 0 : 1);
  }).catch(error => {
    console.error('Error:', error);
    process.exit(1);
  });
}

