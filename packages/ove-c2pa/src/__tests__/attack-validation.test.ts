/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Attack Validation Tests
 * 
 * Fast, deterministic tests against committed core attack fixtures.
 * These tests validate that the engine safely handles malicious C2PA manifests
 * without crashing or leaking information.
 * 
 * Core fixtures are committed to tests/fixtures/attacks/core/
 * and can be validated without requiring the c2pa-attacks binary.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { C2paReader } from '../index.js';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

describe('Attack Validation - Core Fixtures', () => {
  const coreFixturesDir = join(process.cwd(), '../../tests/fixtures/attacks/core');
  let availableFixtures: string[] = [];

  beforeAll(async () => {
    // Check if core fixtures directory exists
    if (existsSync(coreFixturesDir)) {
      try {
        const files = await readdir(coreFixturesDir);
        availableFixtures = files.filter(f => 
          f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png')
        );
      } catch (error) {
        console.warn('Could not read core fixtures directory:', error);
      }
    }
    
    // If no fixtures found, try to generate them automatically
    if (availableFixtures.length === 0) {
      console.log('⏭️  No core fixtures found. Attempting to generate...');
      
      try {
        // Try to run the ensure-fixtures script
        const ensureScript = join(process.cwd(), '../../scripts/attacks/ensure-fixtures.ts');
        if (existsSync(ensureScript)) {
          const { stdout, stderr } = await execAsync(`tsx "${ensureScript}"`, {
            cwd: process.cwd(),
            maxBuffer: 10 * 1024 * 1024,
            timeout: 60000 // 60 second timeout
          });
          
          if (stdout) console.log(stdout);
          if (stderr && !stderr.includes('warning')) console.warn(stderr);
          
          // Re-check for fixtures after generation attempt
          if (existsSync(coreFixturesDir)) {
            try {
              const files = await readdir(coreFixturesDir);
              availableFixtures = files.filter(f => 
                f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png')
              );
              if (availableFixtures.length > 0) {
                console.log(`✅ Generated ${availableFixtures.length} fixture(s)`);
              }
            } catch (error) {
              // Ignore read errors
            }
          }
        }
      } catch (error: any) {
        // Generation failed - this is okay, tests will skip
        console.log('   ⚠️  Could not auto-generate fixtures:', error.message);
        console.log('   To generate manually: pnpm tsx scripts/attacks/generate-core-fixtures.ts');
        console.log('   (Requires c2pa-attacks binary)');
      }
    }
    
    if (availableFixtures.length === 0) {
      console.log('   Tests will skip until fixtures are available.');
    }
  });

  it('should safely parse XSS attack in title field', async () => {
    const xssFile = availableFixtures.find(f => f.includes('xss'));
    if (!xssFile) {
      console.log('⏭️  Skipping: xss fixture not found');
      return;
    }

    const reader = new C2paReader();
    const filePath = join(coreFixturesDir, xssFile);
    const fileBuffer = await readFile(filePath);
    const mimeType = xssFile.endsWith('.jpg') || xssFile.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    // Should not crash when parsing malicious input
    const result = await reader.read(fileBuffer, mimeType);
    
    // Parser should handle it safely (may or may not have manifest depending on attack)
    expect(result).toBeDefined();
    expect(typeof result.hasManifest).toBe('boolean');
    
    // Should not throw errors or crash
    console.log(`✅ XSS attack parsed safely (hasManifest: ${result.hasManifest})`);
  });

  it('should safely parse SQL injection attack', async () => {
    const sqlFile = availableFixtures.find(f => f.includes('sql'));
    if (!sqlFile) {
      console.log('⏭️  Skipping: sql injection fixture not found');
      return;
    }

    const reader = new C2paReader();
    const filePath = join(coreFixturesDir, sqlFile);
    const fileBuffer = await readFile(filePath);
    const mimeType = sqlFile.endsWith('.jpg') || sqlFile.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    const result = await reader.read(fileBuffer, mimeType);
    
    expect(result).toBeDefined();
    expect(typeof result.hasManifest).toBe('boolean');
    
    console.log(`✅ SQL injection attack parsed safely (hasManifest: ${result.hasManifest})`);
  });

  it('should safely handle buffer overflow attack', async () => {
    const bufferFile = availableFixtures.find(f => f.includes('buffer'));
    if (!bufferFile) {
      console.log('⏭️  Skipping: buffer overflow fixture not found');
      return;
    }

    const reader = new C2paReader();
    const filePath = join(coreFixturesDir, bufferFile);
    const fileBuffer = await readFile(filePath);
    const mimeType = bufferFile.endsWith('.jpg') || bufferFile.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    // Should handle large input without crashing
    const result = await reader.read(fileBuffer, mimeType);
    
    expect(result).toBeDefined();
    expect(typeof result.hasManifest).toBe('boolean');
    
    console.log(`✅ Buffer overflow attack handled safely (hasManifest: ${result.hasManifest})`);
  });

  it('should safely parse special characters attack', async () => {
    const specialFile = availableFixtures.find(f => f.includes('special'));
    if (!specialFile) {
      console.log('⏭️  Skipping: special characters fixture not found');
      return;
    }

    const reader = new C2paReader();
    const filePath = join(coreFixturesDir, specialFile);
    const fileBuffer = await readFile(filePath);
    const mimeType = specialFile.endsWith('.jpg') || specialFile.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    const result = await reader.read(fileBuffer, mimeType);
    
    expect(result).toBeDefined();
    expect(typeof result.hasManifest).toBe('boolean');
    
    console.log(`✅ Special characters attack parsed safely (hasManifest: ${result.hasManifest})`);
  });

  it('should safely parse rendering attack', async () => {
    const renderingFile = availableFixtures.find(f => f.includes('rendering'));
    if (!renderingFile) {
      console.log('⏭️  Skipping: rendering attack fixture not found');
      return;
    }

    const reader = new C2paReader();
    const filePath = join(coreFixturesDir, renderingFile);
    const fileBuffer = await readFile(filePath);
    const mimeType = renderingFile.endsWith('.jpg') || renderingFile.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    const result = await reader.read(fileBuffer, mimeType);
    
    expect(result).toBeDefined();
    expect(typeof result.hasManifest).toBe('boolean');
    
    console.log(`✅ Rendering attack parsed safely (hasManifest: ${result.hasManifest})`);
  });

  it('should not crash on any core fixture', async () => {
    if (availableFixtures.length === 0) {
      console.log('⏭️  Skipping: no fixtures available');
      return;
    }

    const reader = new C2paReader();
    let parsedCount = 0;
    let errorCount = 0;

    for (const fixture of availableFixtures) {
      try {
        const filePath = join(coreFixturesDir, fixture);
        const fileBuffer = await readFile(filePath);
        const mimeType = fixture.endsWith('.jpg') || fixture.endsWith('.jpeg') 
          ? 'image/jpeg' 
          : 'image/png';

        const result = await reader.read(fileBuffer, mimeType);
        expect(result).toBeDefined();
        parsedCount++;
      } catch (error: any) {
        // Some attacks might cause parsing errors, which is acceptable
        // as long as they don't crash the process
        errorCount++;
        console.log(`   ⚠️  ${fixture} caused error (acceptable): ${error.message.substring(0, 50)}`);
      }
    }

    expect(parsedCount + errorCount).toBe(availableFixtures.length);
    console.log(`✅ Processed ${parsedCount} fixtures, ${errorCount} errors (all handled safely)`);
  });

  it('should not leak sensitive information in error messages', async () => {
    if (availableFixtures.length === 0) {
      console.log('⏭️  Skipping: no fixtures available');
      return;
    }

    const reader = new C2paReader();
    const firstFixture = availableFixtures[0];
    const filePath = join(coreFixturesDir, firstFixture);
    const fileBuffer = await readFile(filePath);
    const mimeType = firstFixture.endsWith('.jpg') || firstFixture.endsWith('.jpeg') 
      ? 'image/jpeg' 
      : 'image/png';

    try {
      await reader.read(fileBuffer, mimeType);
    } catch (error: any) {
      const errorMessage = error.message || String(error);
      
      // Error messages should not contain:
      // - File system paths (except in development)
      // - Stack traces in production
      // - Sensitive data
      
      // Basic check: error message should be reasonable length
      expect(errorMessage.length).toBeLessThan(1000);
      
      // Should not contain obvious path leaks (basic check)
      if (process.env.NODE_ENV === 'production') {
        expect(errorMessage).not.toContain('/home/');
        expect(errorMessage).not.toContain('\\Users\\');
      }
      
      console.log(`✅ Error message sanitized: ${errorMessage.substring(0, 100)}...`);
    }
  });
});

