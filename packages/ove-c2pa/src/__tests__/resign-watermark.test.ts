/**
 * Test script to re-sign TAY06399.jpg with watermark options
 * and verify the watermark action is added correctly
 */

import { describe, it } from 'vitest';
import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { AssetProcessor } from '../processor.js';
import { createTestSigner } from './test-helpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const DEFAULT_CERT_PATH = resolve(__dirname, '../../tests/fixtures/certs/certificate.pem');
const DEFAULT_KEY_PATH = resolve(__dirname, '../../tests/fixtures/certs/private_key.pk8.pem');

// Detect algorithm from certificate
function detectAlgorithm(certPath: string): 'ps256' | 'es256' {
  try {
    const cert = execSync(`openssl x509 -in "${certPath}" -noout -text`, {
      encoding: 'utf-8',
    });
    if (cert.includes('Public Key Algorithm: id-ecPublicKey')) {
      return 'es256';
    } else if (cert.includes('Public Key Algorithm: rsaEncryption')) {
      return 'ps256';
    }
  } catch (error) {
    console.warn('⚠️  Could not detect algorithm from certificate, defaulting to ps256');
  }
  return 'ps256';
}

function checkC2patoolAvailable(): boolean {
  try {
    execSync('c2patool --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function validateManifest(imagePath: string) {
  try {
    const output = execSync(`c2patool "${imagePath}" --detailed`, {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });

    const hasWatermarkedAction =
      output.includes('"action": "c2pa.watermarked"') ||
      output.includes('"action":"c2pa.watermarked"');

    const hasSoftBinding = output.includes('c2pa.soft-binding');

    let validationState: string | null = null;
    const validationMatch = output.match(/"validation_state":\s*"(\w+)"/);
    if (validationMatch) {
      validationState = validationMatch[1];
    }

    // Extract watermark action description if present
    const watermarkedActionMatch = output.match(
      /"action":\s*"c2pa\.watermarked",\s*"description":\s*"([^"]+)"/
    );
    const description = watermarkedActionMatch ? watermarkedActionMatch[1] : null;

    // Extract actions
    const actionsMatch = output.match(/"actions":\s*\[([^\]]+)\]/s);
    const actions = actionsMatch ? actionsMatch[1] : null;

    return {
      hasWatermarkedAction,
      hasSoftBinding,
      validationState,
      description,
      actions: actions ? actions.substring(0, 200) + '...' : null,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`c2patool validation failed: ${message}`);
  }
}

describe('Re-sign TAY06399.jpg with watermark', () => {
  it('should re-sign image with watermark options and verify watermark action', async () => {
    console.log('🔧 Re-signing TAY06399.jpg with watermark options...\n');

    // Check for test certificates
    let hasTestCerts = false;
    try {
      await readFile(DEFAULT_CERT_PATH);
      await readFile(DEFAULT_KEY_PATH);
      hasTestCerts = true;
    } catch (error) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    if (!hasTestCerts) {
      return;
    }

    // Load original image - try multiple possible locations
    const possiblePaths = [
      resolve(__dirname, '../../tests/TAY06399.jpg'),
      resolve(__dirname, '../../../examples/TAY06399.jpg'),
    ];
    
    let originalImagePath: string | null = null;
    for (const testPath of possiblePaths) {
      try {
        await readFile(testPath);
        originalImagePath = testPath;
        break;
      } catch {
        // Try next path
      }
    }
    
    if (!originalImagePath) {
      console.warn(`⚠️  Skipping test - TAY06399.jpg not found in any of: ${possiblePaths.join(', ')}`);
      return;
    }
    
    let originalImageBuffer: Buffer;
    try {
      originalImageBuffer = await readFile(originalImagePath);
      console.log(`✅ Loaded original image: ${originalImagePath}`);
      console.log(`   Size: ${originalImageBuffer.length} bytes\n`);
    } catch (error: unknown) {
      console.error(`❌ Failed to load original image: ${originalImagePath}`);
      const message = error instanceof Error ? error.message : String(error);
      console.error(`   Error: ${message}`);
      throw error;
    }

    // Detect algorithm
    const algorithm = detectAlgorithm(DEFAULT_CERT_PATH);
    console.log(`📝 Using signing algorithm: ${algorithm}\n`);

    // Sign with watermark options
    console.log('📝 Signing image with watermark options...');
    const watermarkId = '00100111100001110011100011001100111110111100110100100011000010111010';
    
    const result = await AssetProcessor.signAsset({
      asset: { buffer: originalImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'TAY06399 - Re-signed with Watermark',
        format: 'image/jpeg',
        watermarkId: watermarkId,
        hasWatermark: true,
        trustmarkVariant: 'P',
        trustmarkSchema: 1, // BCH_5
      } as Record<string, unknown>, // Type assertion to allow watermarkId
      signer: await createTestSigner({
      }),
    });

    console.log('✅ Image signed successfully!');
    console.log(`   Signed asset size: ${result.signedAsset.length} bytes`);
    console.log(`   Manifest bytes: ${result.manifestBytes.length} bytes\n`);

    // Save signed image
    const outputPath = resolve(__dirname, '../../tests/TAY06399(9).jpg');
    await writeFile(outputPath, result.signedAsset);
    console.log(`💾 Saved signed image: ${outputPath}\n`);

    // Validate with c2patool if available
    const c2patoolAvailable = checkC2patoolAvailable();
    if (c2patoolAvailable) {
      console.log('🔍 Validating manifest with c2patool...\n');
      const validation = validateManifest(outputPath);

      console.log('📊 Validation Results:');
      console.log(`   Validation State: ${validation.validationState || 'Unknown'}`);
      console.log(`   Has Watermarked Action: ${validation.hasWatermarkedAction ? '✅ YES' : '❌ NO'}`);
      console.log(`   Has Soft-Binding Assertion: ${validation.hasSoftBinding ? '✅ YES' : '❌ NO'}`);
      
      if (validation.description) {
        console.log(`   Watermarked Action Description: "${validation.description}"`);
      }

      if (validation.actions) {
        console.log(`   Actions: ${validation.actions}`);
      }

      // Assert that watermark action is present
      if (!validation.hasWatermarkedAction) {
        throw new Error('❌ Missing: c2pa.watermarked action');
      }
      if (!validation.hasSoftBinding) {
        throw new Error('❌ Missing: c2pa.soft-binding assertion');
      }

      console.log('\n✅ SUCCESS: Watermark action and soft-binding assertion are present!');
    } else {
      console.log('⚠️  c2patool not available - skipping validation');
      console.log('   Install c2patool to validate the manifest');
    }

    console.log(`\n✅ Done! Signed image saved to: ${outputPath}`);
    console.log('   You can now upload this to Adobe\'s verifier to check the watermark action.');
  }, 60000); // 60 second timeout
});





