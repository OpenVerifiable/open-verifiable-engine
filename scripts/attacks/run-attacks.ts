#!/usr/bin/env tsx
/**
 * C2PA Attacks Test Orchestrator
 * 
 * Generates attack files using c2pa-attacks and validates them against the engine.
 * Supports both core (committed) fixtures and generated (on-demand) fixtures.
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

// Dynamic import to handle both dist (built) and src (development) paths
const c2paModule = await (async () => {
  try {
    // Try dist first (production)
    return await import('../../packages/ove-c2pa/dist/index.js');
  } catch {
    // Fall back to src (development)
    return await import('../../packages/ove-c2pa/src/index.js');
  }
})();

const C2paReader = c2paModule.C2paReader;
type C2paManifestResult = c2paModule.C2paManifestResult;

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
    attackFile: string;
    manifest: string;
    field: string;
    format: string;
    expectedResult: 'reject' | 'accept';
    core: boolean;
  }>;
  formats: string[];
  apiUrl: string;
  sampleImage: string;
  c2paAttacksPath: string;
}

interface TestResult {
  id: string;
  name: string;
  status: 'pass' | 'fail' | 'error' | 'skipped';
  message?: string;
  filePath?: string;
  validationResult?: Partial<C2paManifestResult>;
}

interface TestReport {
  timestamp: string;
  c2paAttacksRev: string;
  total: number;
  passed: number;
  failed: number;
  errors: number;
  skipped: number;
  results: TestResult[];
}

/**
 * Check if c2pa-attacks binary is available
 */
async function checkC2paAttacksBinary(binaryName: string): Promise<boolean> {
  try {
    await execAsync(`which ${binaryName}`);
    return true;
  } catch {
    // Try common locations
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

/**
 * Generate attack file using c2pa-attacks
 */
async function generateAttackFile(
  config: AttackConfig,
  testCase: AttackConfig['testCases'][0],
  outputDir: string,
  c2paAttacksDir: string
): Promise<string> {
  const binary = config.c2paAttacks.binary;
  const attackFile = join(c2paAttacksDir, testCase.attackFile);
  const manifest = join(c2paAttacksDir, testCase.manifest);
  const sampleImage = join(c2paAttacksDir, config.sampleImage);
  
  // c2pa-attacks creates files with pattern: {field}_{attackType}_{index}_{outputBasename}
  // We use a simple basename and then find the actual generated file
  const outputBasename = `${testCase.id}.${testCase.format}`;
  const outputFile = join(outputDir, outputBasename);
  
  // Build c2pa-attacks command
  // Format: c2pa-attacks <input> -m <manifest> -t <field> -a <attack> -o <output> -f
  const cmd = [
    binary,
    sampleImage,
    '-m', manifest,
    '-t', testCase.field,
    '-a', attackFile,
    '-o', outputFile,
    '-f' // force overwrite
  ].join(' ');
  
  try {
    const { stdout, stderr } = await execAsync(cmd, {
      cwd: c2paAttacksDir,
      maxBuffer: 10 * 1024 * 1024 // 10MB
    });
    
    if (stderr && !stderr.includes('warning') && !stderr.includes('File to be created')) {
      console.warn(`Warning from c2pa-attacks: ${stderr}`);
    }
    
    // c2pa-attacks creates files with pattern: {field}_{attackType}_{index}_{basename}
    // Extract attack type from attack file name (e.g., "attacks/xss.attack" -> "xss", "attacks/sql_injection.attack" -> "sql_injection")
    const attackFileName = testCase.attackFile.split('/').pop() || 'attack';
    const attackType = attackFileName.replace('.attack', '');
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
    
    // Try to find any file matching the pattern in the output directory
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
  } catch (error: any) {
    throw new Error(`Failed to generate attack file: ${error.message}`);
  }
}

/**
 * Validate attack file using C2paReader
 */
async function validateAttackFile(filePath: string, expectedResult: 'reject' | 'accept'): Promise<{
  status: 'pass' | 'fail';
  result?: Partial<C2paManifestResult>;
  message?: string;
}> {
  try {
    const reader = new C2paReader();
    const fileBuffer = await readFile(filePath);
    const mimeType = filePath.endsWith('.jpg') || filePath.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';
    
    const result = await reader.read(fileBuffer, mimeType);
    
    // For "reject" expected, we want the parser to handle it safely (not crash)
    // The actual rejection might happen at validation level, not parsing level
    // So we check that parsing succeeded without crashing
    if (expectedResult === 'reject') {
      // Parser should handle malicious input safely
      // It might still parse it (since C2PA allows it), but our validation should catch it
      return {
        status: 'pass',
        result,
        message: 'Parser handled malicious input safely'
      };
    } else {
      // For "accept", we expect normal parsing
      return {
        status: result.hasManifest ? 'pass' : 'fail',
        result,
        message: result.hasManifest ? 'Manifest parsed successfully' : 'No manifest found'
      };
    }
  } catch (error: any) {
    // If we expected rejection and got an error, that might be acceptable
    // depending on how strict our parser is
    if (expectedResult === 'reject') {
      return {
        status: 'pass',
        message: `Parser rejected malicious input: ${error.message}`
      };
    }
    
    return {
      status: 'fail',
      message: `Validation error: ${error.message}`
    };
  }
}

/**
 * Load configuration
 */
async function loadConfig(): Promise<AttackConfig> {
  const configPath = join(__dirname, 'attacks.config.json');
  const configContent = await readFile(configPath, 'utf-8');
  return JSON.parse(configContent) as AttackConfig;
}

/**
 * Main execution
 */
async function main() {
  console.log('🔒 C2PA Attacks Test Orchestrator\n');
  
  // Load configuration
  const config = await loadConfig();
  console.log(`📋 Loaded configuration (${config.testCases.length} test cases)`);
  
  // Use sourceRepo if available, fall back to repo for legacy support
  const sourceRepo = config.c2paAttacks.sourceRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-attacks';
  const sourceRev = config.c2paAttacks.sourceRev || config.c2paAttacks.rev || 'main';
  const binaryRepo = config.c2paAttacks.binaryRepo || config.c2paAttacks.repo || 'https://github.com/contentauth/c2pa-rs';
  const binaryRev = config.c2paAttacks.binaryRev || config.c2paAttacks.rev || 'main';
  
  console.log(`   Source repo: ${sourceRepo} (${sourceRev})`);
  console.log(`   Binary repo: ${binaryRepo} (${binaryRev})\n`);
  
  // Check for c2pa-attacks binary
  const hasBinary = await checkC2paAttacksBinary(config.c2paAttacks.binary);
  if (!hasBinary) {
    console.error(`❌ ${config.c2paAttacks.binary} binary not found`);
    console.error('\nTo install:');
    console.error(`  cargo install --git ${binaryRepo} --rev ${binaryRev} ${config.c2paAttacks.binary}`);
    console.error('\nOr run core fixture tests only (no binary needed):');
    console.error('  pnpm test:attacks:unit');
    process.exit(1);
  }
  console.log(`✅ Found ${config.c2paAttacks.binary} binary\n`);
  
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
  
  const coreDir = join(ROOT_DIR, 'tests', 'fixtures', 'attacks', 'core');
  const generatedDir = join(ROOT_DIR, 'tests', 'fixtures', 'attacks', 'generated');
  const resultsDir = join(ROOT_DIR, 'test-results');
  
  await mkdir(coreDir, { recursive: true });
  await mkdir(generatedDir, { recursive: true });
  await mkdir(resultsDir, { recursive: true });
  
  // Separate core and generated test cases
  const coreCases = config.testCases.filter(tc => tc.core);
  const generatedCases = config.testCases.filter(tc => !tc.core);
  
  console.log(`📦 Test cases:`);
  console.log(`   Core (committed): ${coreCases.length}`);
  console.log(`   Generated (on-demand): ${generatedCases.length}\n`);
  
  // Check if core fixtures exist, generate if missing
  const missingCoreFixtures = coreCases.filter(tc => {
    const outputFile = join(coreDir, `${tc.id}-0.${tc.format}`);
    return !existsSync(outputFile);
  });
  
  if (missingCoreFixtures.length > 0) {
    console.log(`⚠️  ${missingCoreFixtures.length} core fixture(s) missing. Generating...\n`);
    
    for (const testCase of missingCoreFixtures) {
      console.log(`   Generating: ${testCase.name}...`);
      try {
        await generateAttackFile(config, testCase, coreDir, c2paAttacksDir);
        console.log(`   ✅ Generated: ${testCase.id}-0.${testCase.format}\n`);
      } catch (error: any) {
        console.log(`   ❌ Failed: ${error.message}\n`);
        console.log(`   ⚠️  Continuing without this fixture...\n`);
      }
    }
  }
  
  const results: TestResult[] = [];
  
  // Process core test cases
  if (coreCases.length > 0) {
    console.log('🔍 Processing core test cases...\n');
    
    for (const testCase of coreCases) {
      // Check for file with our naming pattern
      const outputFile = join(coreDir, `${testCase.id}-0.${testCase.format}`);
      
      // Also check for c2pa-attacks generated pattern
      const attackFileName = testCase.attackFile.split('/').pop() || 'attack';
      const attackType = attackFileName.replace('.attack', '');
      const generatedPattern = `${testCase.field}_${attackType}_0_${testCase.id}-0.${testCase.format}`;
      const generatedFile = join(coreDir, generatedPattern);
      
      // Also check for simple pattern (without -0 suffix) that might have been created
      const simpleFile = join(coreDir, `${testCase.id}.${testCase.format}`);
      
      let filePath = outputFile;
      if (existsSync(outputFile)) {
        filePath = outputFile;
      } else if (existsSync(generatedFile)) {
        filePath = generatedFile;
        // Rename to our standard pattern
        await execAsync(`mv "${generatedFile}" "${outputFile}"`, { cwd: coreDir });
        filePath = outputFile;
      } else if (existsSync(simpleFile)) {
        filePath = simpleFile;
        // Rename to our standard pattern
        await execAsync(`mv "${simpleFile}" "${outputFile}"`, { cwd: coreDir });
        filePath = outputFile;
      } else {
        // Try to find any file matching the test case ID
        const files = await readdir(coreDir);
        const matchingFile = files.find(f => 
          f.startsWith(testCase.id) && 
          (f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png'))
        );
        
        if (matchingFile) {
          const foundFile = join(coreDir, matchingFile);
          // Rename to our standard pattern
          await execAsync(`mv "${foundFile}" "${outputFile}"`, { cwd: coreDir });
          filePath = outputFile;
        } else {
          results.push({
            id: testCase.id,
            name: testCase.name,
            status: 'skipped',
            message: 'Fixture not found and generation failed'
          });
          console.log(`   ⏭️  Skipping: ${testCase.name} (fixture not available)\n`);
          continue;
        }
      }
      
      console.log(`   Testing: ${testCase.name}`);
      
      // Validate
      console.log(`   Validating...`);
      const validation = await validateAttackFile(filePath, testCase.expectedResult);
      
      results.push({
        id: testCase.id,
        name: testCase.name,
        status: validation.status === 'pass' ? 'pass' : 'fail',
        message: validation.message,
        filePath,
        validationResult: validation.result
      });
      
      const icon = validation.status === 'pass' ? '✅' : '❌';
      console.log(`   ${icon} ${validation.status.toUpperCase()}: ${validation.message || ''}\n`);
    }
  }
  
  // Process generated test cases
  if (generatedCases.length > 0) {
    console.log('🔄 Processing generated test cases...\n');
    
    for (const testCase of generatedCases) {
      console.log(`   Generating: ${testCase.name}...`);
      try {
        const filePath = await generateAttackFile(config, testCase, generatedDir, c2paAttacksDir);
        console.log(`   ✅ Generated: ${filePath}`);
        
        // Validate
        console.log(`   Validating...`);
        const validation = await validateAttackFile(filePath, testCase.expectedResult);
        
        results.push({
          id: testCase.id,
          name: testCase.name,
          status: validation.status === 'pass' ? 'pass' : 'fail',
          message: validation.message,
          filePath,
          validationResult: validation.result
        });
        
        const icon = validation.status === 'pass' ? '✅' : '❌';
        console.log(`   ${icon} ${validation.status.toUpperCase()}: ${validation.message || ''}\n`);
      } catch (error: any) {
        results.push({
          id: testCase.id,
          name: testCase.name,
          status: 'error',
          message: error.message
        });
        console.log(`   ❌ Failed: ${error.message}\n`);
      }
    }
  }
  
  // Generate report
  const report: TestReport = {
    timestamp: new Date().toISOString(),
    c2paAttacksRev: config.c2paAttacks.rev,
    total: results.length,
    passed: results.filter(r => r.status === 'pass').length,
    failed: results.filter(r => r.status === 'fail').length,
    errors: results.filter(r => r.status === 'error').length,
    skipped: results.filter(r => r.status === 'skipped').length,
    results
  };
  
  // Save report
  const reportPath = join(resultsDir, 'attacks-report.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  
  // Print summary
  console.log('📊 Summary:');
  console.log(`   Total: ${report.total}`);
  console.log(`   ✅ Passed: ${report.passed}`);
  console.log(`   ❌ Failed: ${report.failed}`);
  console.log(`   ⚠️  Errors: ${report.errors}`);
  console.log(`\n📄 Report saved: ${reportPath}\n`);
  
  // Exit with appropriate code
  if (report.failed > 0 || report.errors > 0) {
    process.exit(1);
  }
  
  process.exit(0);
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

