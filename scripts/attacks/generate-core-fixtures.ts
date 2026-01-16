#!/usr/bin/env tsx
/**
 * Generate Core Attack Fixtures
 * 
 * One-time script to generate canonical attack fixtures for committing to the repo.
 * These fixtures are used by the Vitest test suite and don't require c2pa-attacks
 * to be installed for regular testing.
 * 
 * Usage:
 *   pnpm tsx scripts/attacks/generate-core-fixtures.ts
 * 
 * Prerequisites:
 *   - c2pa-attacks binary must be installed
 *   - c2pa-attacks source directory must be available
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import type { AttackConfig } from './run-attacks.js';

const execAsync = promisify(exec);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');

async function loadConfig(): Promise<AttackConfig> {
  const configPath = join(__dirname, 'attacks.config.json');
  const configContent = await readFile(configPath, 'utf-8');
  return JSON.parse(configContent) as AttackConfig;
}

async function checkC2paAttacksBinary(binaryName: string): Promise<boolean> {
  try {
    await execAsync(`which ${binaryName}`);
    return true;
  } catch {
    return false;
  }
}

async function generateFixture(
  config: AttackConfig,
  testCase: AttackConfig['testCases'][0],
  outputDir: string,
  c2paAttacksDir: string
): Promise<string> {
  const binary = config.c2paAttacks.binary;
  const attackFile = join(c2paAttacksDir, testCase.attackFile);
  const manifest = join(c2paAttacksDir, testCase.manifest);
  const sampleImage = join(c2paAttacksDir, config.sampleImage);
  
  // c2pa-attacks creates files with pattern: {field}_{attackType}_{index}_{basename}
  const outputBasename = `${testCase.id}.${testCase.format}`;
  const outputFile = join(outputDir, outputBasename);
  
  const cmd = [
    binary,
    sampleImage,
    '-m', manifest,
    '-t', testCase.field,
    '-a', attackFile,
    '-o', outputFile,
    '-f'
  ].join(' ');
  
  const { stderr } = await execAsync(cmd, {
    cwd: c2paAttacksDir,
    maxBuffer: 10 * 1024 * 1024
  });
  
  if (stderr && !stderr.includes('warning') && !stderr.includes('File to be created')) {
    console.warn(`Warning: ${stderr}`);
  }
  
  // c2pa-attacks creates files with pattern: {field}_{attackType}_{index}_{basename}
  // Extract attack type from attack file name (e.g., "xss.attack" -> "xss")
  const attackType = testCase.attackFile.split('/').pop()?.replace('.attack', '') || 'attack';
  const expectedPattern = `${testCase.field}_${attackType}_0_${outputBasename}`;
  const expectedFile = join(outputDir, expectedPattern);
  
  // Check for the expected file first
  if (existsSync(expectedFile)) {
    // Rename to our desired name for consistency
    await execAsync(`mv "${expectedFile}" "${outputFile}"`, { cwd: outputDir });
    return outputFile;
  }
  
  // Fallback: check if output file exists (might have been created directly)
  if (existsSync(outputFile)) {
    return outputFile;
  }
  
  // Try to find any file matching the pattern
  const { readdir } = await import('node:fs/promises');
  const files = await readdir(outputDir);
  const matchingFile = files.find(f => 
    f.includes(testCase.field) && 
    f.includes(attackType) && 
    (f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png'))
  );
  
  if (matchingFile) {
    const foundFile = join(outputDir, matchingFile);
    // Rename to our desired name
    await execAsync(`mv "${foundFile}" "${outputFile}"`, { cwd: outputDir });
    return outputFile;
  }
  
  throw new Error(`Generated file not found. Expected pattern: ${expectedPattern}, checked: ${outputFile}`);
}

async function main() {
  console.log('🔧 Core Fixture Generator\n');
  
  // Load configuration
  const config = await loadConfig();
  console.log(`📋 Loaded configuration\n`);
  
  // Check for c2pa-attacks binary
  const hasBinary = await checkC2paAttacksBinary(config.c2paAttacks.binary);
  const binaryRepo = config.c2paAttacks.binaryRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-rs';
  const binaryRev = config.c2paAttacks.binaryRev || config.c2paAttacks.rev || 'main';
  
  if (!hasBinary) {
    console.error(`❌ ${config.c2paAttacks.binary} binary not found`);
    console.error('\nTo install:');
    console.error(`  cargo install --git ${binaryRepo} --rev ${binaryRev} ${config.c2paAttacks.binary}`);
    process.exit(1);
  }
  console.log(`✅ Found ${config.c2paAttacks.binary} binary\n`);
  
  // Use sourceRepo if available, fall back to repo for legacy support
  const sourceRepo = config.c2paAttacks.sourceRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-attacks';
  const sourceRev = config.c2paAttacks.sourceRev || config.c2paAttacks.rev || 'main';
  
  // Resolve paths and ensure repository exists
  const c2paAttacksDir = resolve(ROOT_DIR, config.c2paAttacksPath);
  
  if (!existsSync(c2paAttacksDir)) {
    console.log(`📥 c2pa-attacks directory not found. Cloning repository...\n`);
    try {
      const parentDir = dirname(c2paAttacksDir);
      await mkdir(parentDir, { recursive: true });
      
      await execAsync(`git clone --depth 1 --branch ${sourceRev} ${sourceRepo} "${c2paAttacksDir}"`, {
        cwd: parentDir,
        maxBuffer: 10 * 1024 * 1024,
        timeout: 60000
      });
      
      console.log(`✅ Successfully cloned c2pa-attacks repository\n`);
    } catch (error: any) {
      console.error(`❌ Failed to clone c2pa-attacks repository: ${error.message}`);
      console.error(`   Repository: ${sourceRepo}`);
      console.error(`   Branch: ${sourceRev}`);
      console.error(`   Target: ${c2paAttacksDir}`);
      console.error('\n   Ensure git is installed and you have network access.');
      process.exit(1);
    }
  }
  
  // Verify required directories exist
  const attacksDir = join(c2paAttacksDir, 'attacks');
  const sampleDir = join(c2paAttacksDir, 'sample');
  if (!existsSync(attacksDir) || !existsSync(sampleDir)) {
    console.error(`❌ c2pa-attacks directory is missing required subdirectories`);
    console.error(`   Expected: ${attacksDir} and ${sampleDir}`);
    console.error(`   Update c2paAttacksPath in attacks.config.json or re-clone the repository`);
    process.exit(1);
  }
  
  console.log(`📁 Using c2pa-attacks directory: ${c2paAttacksDir}\n`);
  
  const coreDir = join(ROOT_DIR, 'tests', 'fixtures', 'attacks', 'core');
  await mkdir(coreDir, { recursive: true });
  
  // Get core test cases only
  const coreCases = config.testCases.filter(tc => tc.core);
  console.log(`📦 Generating ${coreCases.length} core fixtures...\n`);
  
  const generated: string[] = [];
  const errors: Array<{ testCase: string; error: string }> = [];
  
  for (const testCase of coreCases) {
    const outputFile = join(coreDir, `${testCase.id}-0.${testCase.format}`);
    
    // Skip if already exists
    if (existsSync(outputFile)) {
      console.log(`⏭️  Skipping ${testCase.name} (already exists)`);
      continue;
    }
    
    console.log(`🔨 Generating: ${testCase.name}...`);
    try {
      const filePath = await generateFixture(config, testCase, coreDir, c2paAttacksDir);
      generated.push(filePath);
      console.log(`   ✅ Generated: ${filePath}\n`);
    } catch (error: any) {
      errors.push({ testCase: testCase.name, error: error.message });
      console.log(`   ❌ Failed: ${error.message}\n`);
    }
  }
  
  // Create manifest mapping file
  const manifestPath = join(coreDir, 'manifest.json');
  const manifest = {
    generated: new Date().toISOString(),
    c2paAttacksRev: config.c2paAttacks.rev,
    fixtures: coreCases.map(tc => ({
      id: tc.id,
      name: tc.name,
      file: `${tc.id}-0.${tc.format}`,
      attackType: tc.attackFile.split('/').pop()?.replace('.attack', ''),
      field: tc.field,
      expectedResult: tc.expectedResult
    }))
  };
  
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`📄 Created manifest: ${manifestPath}\n`);
  
  // Summary
  console.log('📊 Summary:');
  console.log(`   ✅ Generated: ${generated.length}`);
  console.log(`   ❌ Errors: ${errors.length}`);
  
  if (errors.length > 0) {
    console.log('\n❌ Errors:');
    errors.forEach(e => {
      console.log(`   - ${e.testCase}: ${e.error}`);
    });
    process.exit(1);
  }
  
  console.log('\n✅ Core fixtures generated successfully!');
  console.log('   Commit these files to the repository.');
  console.log(`   Directory: ${coreDir}\n`);
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

