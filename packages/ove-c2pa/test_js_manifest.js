#!/usr/bin/env node
/**
 * Test script to verify JavaScript C2PA manifest changes:
 * 1. CreativeWork assertion is NOT added (we don't add it in JS)
 * 2. c2pa.watermarked action is added when watermark is present
 * 3. Manifest structure matches Adobe's format
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { execSync } from 'child_process';
import { AssetProcessor } from './src/processor.js';
import { C2paSigner } from './src/signer.js';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const DEFAULT_CERT_PATH = resolve(__dirname, 'tests/fixtures/certs/certificate.pem');
const DEFAULT_KEY_PATH = resolve(__dirname, 'tests/fixtures/certs/private_key.pk8.pem');

// Minimal 1x1 pixel JPEG
const MINIMAL_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/wA==',
  'base64'
);

async function testManifestStructure() {
  console.log('='.repeat(60));
  console.log('Testing JavaScript C2PA Manifest Structure');
  console.log('='.repeat(60));
  console.log();

  // Check certificates
  if (!existsSync(DEFAULT_CERT_PATH) || !existsSync(DEFAULT_KEY_PATH)) {
    console.log('❌ Test certificates not found');
    console.log(`   Cert: ${DEFAULT_CERT_PATH}`);
    console.log(`   Key: ${DEFAULT_KEY_PATH}`);
    return false;
  }

  console.log('✅ Test certificates found');

  // Create temp directory
  const tempDir = join(tmpdir(), `c2pa-js-test-${Date.now()}`);
  await mkdir(tempDir, { recursive: true });

  try {
    const inputImage = join(tempDir, 'input.jpg');
    const outputImage = join(tempDir, 'signed.jpg');

    // Write test image
    await writeFile(inputImage, MINIMAL_JPEG);
    console.log(`✅ Test image created: ${inputImage}`);

    // Sign with watermark options
    console.log('\n📝 Signing image with watermark options...');
    const result = await AssetProcessor.signAsset({
      asset: { buffer: MINIMAL_JPEG, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Test Image with Watermark',
        format: 'image/jpeg',
        watermarkId: 'test_watermark_123', // This should trigger watermarked action
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: 'es256',
      },
    });

    if (!result.signedAsset) {
      console.log('❌ Signed asset is null');
      return false;
    }

    // Write signed image
    await writeFile(outputImage, result.signedAsset);
    console.log(`✅ Image signed successfully`);
    console.log(`   Output: ${outputImage}`);
    console.log(`   Size: ${result.signedAsset.length} bytes`);

    // Validate with c2patool
    console.log('\n🔍 Validating manifest with c2patool...');
    try {
      const c2patoolOutput = execSync(`c2patool "${outputImage}" --detailed`, {
        encoding: 'utf-8',
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      });

      // Check for CreativeWork (should NOT be present)
      if (c2patoolOutput.includes('stds.schema-org.CreativeWork') || 
          c2patoolOutput.includes('CreativeWork')) {
        console.log('❌ CreativeWork assertion found (should not be present)');
        return false;
      } else {
        console.log('✅ CreativeWork assertion not found (correct)');
      }

      // Check for watermarked action (should be present)
      if (c2patoolOutput.includes('"action": "c2pa.watermarked"') ||
          c2patoolOutput.includes('"action":"c2pa.watermarked"')) {
        console.log('✅ c2pa.watermarked action found (correct)');
      } else {
        console.log('❌ c2pa.watermarked action not found');
        console.log('   Actions found:');
        const actionsMatch = c2patoolOutput.match(/"c2pa\.actions\.v2":\s*\{[^}]*"actions":\s*\[([^\]]+)\]/s);
        if (actionsMatch) {
          console.log(`   ${actionsMatch[1]}`);
        }
        return false;
      }

      // Check for actions assertion
      if (c2patoolOutput.includes('c2pa.actions.v2')) {
        console.log('✅ c2pa.actions.v2 assertion found');
      } else {
        console.log('❌ c2pa.actions.v2 assertion not found');
        return false;
      }

      // Check for ingredient parameters if present
      if (c2patoolOutput.includes('"ingredients"') && c2patoolOutput.includes('"hash"')) {
        console.log('✅ Ingredient parameters with hashes found');
      } else {
        console.log('ℹ️  No ingredients found (expected for new image)');
      }

      // Check validation status
      if (c2patoolOutput.includes('"validation_state": "Valid"')) {
        console.log('✅ Manifest validation: Valid');
      } else if (c2patoolOutput.includes('"validation_state": "Invalid"')) {
        console.log('⚠️  Manifest validation: Invalid');
        // Extract validation errors
        const errorMatch = c2patoolOutput.match(/"failure":\s*\[([^\]]+)\]/s);
        if (errorMatch) {
          console.log('   Validation errors:');
          console.log(`   ${errorMatch[1].substring(0, 200)}...`);
        }
      } else {
        console.log('ℹ️  Validation state not found in output');
      }

      console.log('\n✅ All manifest structure checks passed!');
      return true;

    } catch (error) {
      if (error.message.includes('c2patool')) {
        console.log('⚠️  c2patool not found or failed');
        console.log(`   Error: ${error.message}`);
        console.log('   Install c2patool to validate manifest structure');
        return false;
      }
      throw error;
    }

  } finally {
    // Cleanup would go here if needed
    // await rm(tempDir, { recursive: true, force: true });
    console.log(`\n📁 Test files in: ${tempDir}`);
  }
}

// Run test
testManifestStructure()
  .then((success) => {
    console.log();
    console.log('='.repeat(60));
    if (success) {
      console.log('✅ All tests passed!');
      process.exit(0);
    } else {
      console.log('❌ Some tests failed');
      process.exit(1);
    }
  })
  .catch((error) => {
    console.error('❌ Test failed with error:', error);
    process.exit(1);
  });

