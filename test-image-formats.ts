#!/usr/bin/env tsx
/**
 * Test Script: JPG and SVG Format Support
 * 
 * Tests whether the credentialing system can handle JPG and SVG files.
 * Uses the actual test files: TAY06399.jpg and logo-dark.svg
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { C2paReader } from './packages/ove-c2pa/dist/index.js';
import { getFormatSupport } from './packages/ove-c2pa/dist/format-support.js';

const examplesDir = join(process.cwd(), 'examples');
const jpgPath = join(examplesDir, 'TAY06399.jpg');
const svgPath = join(examplesDir, 'logo-dark.svg');

interface TestResult {
  format: string;
  mimeType: string;
  filePath: string;
  fileExists: boolean;
  formatSupported: boolean;
  canRead: boolean;
  readError?: string;
  fileSize?: number;
}

async function testFormat(
  format: string,
  mimeType: string,
  filePath: string
): Promise<TestResult> {
  const result: TestResult = {
    format,
    mimeType,
    filePath,
    fileExists: existsSync(filePath),
    formatSupported: false,
    canRead: false,
  };

  console.log(`\n📋 Testing ${format} (${mimeType})`);
  console.log(`   File: ${filePath}`);

  // Check if file exists
  if (!result.fileExists) {
    console.log(`   ❌ File not found`);
    return result;
  }

  // Get file size
  try {
    const stats = await import('node:fs/promises').then(m => m.stat(filePath));
    result.fileSize = stats.size;
    console.log(`   ✅ File exists (${result.fileSize} bytes)`);
  } catch (error) {
    console.log(`   ⚠️  Could not get file size: ${error}`);
  }

  // Check format support
  const formatSupport = getFormatSupport(mimeType);
  result.formatSupported = formatSupport.librarySupported;
  
  if (result.formatSupported) {
    console.log(`   ✅ Format is supported by library`);
  } else {
    console.log(`   ❌ Format is NOT supported by library`);
    console.log(`   Message: ${formatSupport.message || 'No message'}`);
  }

  // Try to read the file with C2PA reader
  if (result.formatSupported) {
    try {
      const fileBuffer = await readFile(filePath);
      const reader = new C2paReader();
      
      console.log(`   🔍 Attempting to read with C2PA reader...`);
      const readResult = await reader.read(fileBuffer, mimeType);
      
      result.canRead = true;
      console.log(`   ✅ Successfully read file`);
      console.log(`   Has manifest: ${readResult.hasManifest ? 'Yes' : 'No'}`);
      
      if (readResult.hasManifest) {
        console.log(`   Signer: ${readResult.signerInfo?.organization || 'Unknown'}`);
      }
    } catch (error) {
      result.canRead = false;
      result.readError = error instanceof Error ? error.message : String(error);
      console.log(`   ❌ Failed to read file: ${result.readError}`);
    }
  } else {
    console.log(`   ⏭️  Skipping read test (format not supported)`);
  }

  return result;
}

async function main() {
  console.log('🧪 Testing JPG and SVG Format Support');
  console.log('=====================================\n');

  const results: TestResult[] = [];

  // Test JPG
  results.push(await testFormat('JPEG', 'image/jpeg', jpgPath));

  // Test SVG
  results.push(await testFormat('SVG', 'image/svg+xml', svgPath));

  // Summary
  console.log('\n📊 Test Summary');
  console.log('================\n');

  results.forEach((result) => {
    console.log(`${result.format} (${result.mimeType}):`);
    console.log(`  File exists: ${result.fileExists ? '✅' : '❌'}`);
    console.log(`  Format supported: ${result.formatSupported ? '✅' : '❌'}`);
    console.log(`  Can read: ${result.canRead ? '✅' : '❌'}`);
    if (result.readError) {
      console.log(`  Error: ${result.readError}`);
    }
    console.log('');
  });

  // Overall status
  const allPassed = results.every(r => r.fileExists && r.formatSupported && r.canRead);
  const someSupported = results.some(r => r.formatSupported);
  
  if (allPassed) {
    console.log('✅ All tests passed! Both JPG and SVG are fully supported.');
    process.exit(0);
  } else if (someSupported) {
    console.log('⚠️  Some formats are supported, but not all tests passed.');
    console.log('   Check the summary above for details.');
    process.exit(1);
  } else {
    console.log('❌ No formats are currently supported.');
    console.log('   You may need to add SVG to the supported formats list.');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('❌ Test script failed:', error);
  process.exit(1);
});

