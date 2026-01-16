/**
 * Test to verify TrustMark soft-binding assertion for JPEG images:
 * 1. Sign JPEG with TrustMark watermarkId
 * 2. Verify soft-binding assertion is added correctly
 * 3. Validate with c2patool
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { writeFile, readFile, mkdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { AssetProcessor } from '../processor.js';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { createTestSigner } from './test-helpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const DEFAULT_CERT_PATH = resolve(__dirname, '../../tests/fixtures/certs/certificate.pem');
const DEFAULT_KEY_PATH = resolve(__dirname, '../../tests/fixtures/certs/private_key.pk8.pem');

function checkC2patoolAvailable(): boolean {
  try {
    execSync('c2patool --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function validateTrustMarkWithC2patool(imagePath: string): {
  hasSoftBinding: boolean;
  hasWatermarkedAction: boolean;
  validationState: string | null;
  errors: string[];
} {
  try {
    const output = execSync(`c2patool "${imagePath}" --detailed`, {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });

    const hasSoftBinding =
      output.includes('c2pa.soft-binding') ||
      output.includes('com.adobe.trustmark');

    const hasWatermarkedAction =
      output.includes('"action": "c2pa.watermarked"') ||
      output.includes('"action":"c2pa.watermarked"');

    let validationState: string | null = null;
    const validationMatch = output.match(/"validation_state":\s*"(\w+)"/);
    if (validationMatch) {
      validationState = validationMatch[1];
    }

    const errors: string[] = [];
    const failureMatch = output.match(/"failure":\s*\[([^\]]+)\]/s);
    if (failureMatch) {
      // Extract error codes
      const errorCodes = failureMatch[1].match(/"code":\s*"([^"]+)"/g);
      if (errorCodes) {
        errors.push(...errorCodes.map((c) => c.replace(/"code":\s*"/, '').replace(/"$/, '')));
      }
    }

    return {
      hasSoftBinding,
      hasWatermarkedAction,
      validationState,
      errors,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`c2patool validation failed: ${message}`);
  }
}

describe('TrustMark Soft-Binding for JPEG', () => {
  let tempDir: string;
  let hasTestCerts: boolean;
  let detectedAlgorithm: 'ps256' | 'es256' = 'ps256';
  const c2patoolAvailable = checkC2patoolAvailable();

  beforeAll(async () => {
    tempDir = join(tmpdir(), `c2pa-trustmark-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });

    hasTestCerts = existsSync(DEFAULT_CERT_PATH) && existsSync(DEFAULT_KEY_PATH);
    
    // Detect algorithm from certificate
    if (hasTestCerts) {
      try {
        const { execSync } = await import('child_process');
        const certInfo = execSync(
          `openssl x509 -in "${DEFAULT_CERT_PATH}" -noout -text`,
          { encoding: 'utf-8' }
        );
        const keyType = certInfo.includes('rsaEncryption') ? 'rsa' : 'ec';
        detectedAlgorithm = keyType === 'rsa' ? 'ps256' : 'es256';
      } catch {
        // Default to ps256 for RSA
        detectedAlgorithm = 'ps256';
      }
    }
  });

  afterAll(async () => {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it('should add TrustMark soft-binding assertion when watermarkId is provided', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    // Use TAY06399.jpg test file
    const testImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(testImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const testImageBuffer = await readFile(testImagePath);

    const outputImage = join(tempDir, 'signed-with-trustmark.jpg');

    // Sign with TrustMark watermarkId (as binary string)
    const watermarkId = '00100111100001110011100011001100111110111100110100100011000010111010';
    const signer = await createTestSigner({
      algorithm: detectedAlgorithm,
      allowPlaintextForTesting: true
    });
    const result = await AssetProcessor.signAsset({
      asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Test Image with TrustMark',
        format: 'image/jpeg',
        watermarkId: watermarkId,
        hasWatermark: true,
        trustmarkVariant: 'P',
        trustmarkSchema: 1, // BCH_5
      },
      signer,
    });

    expect(result.signedAsset).toBeDefined();
    expect(result.signedAsset!.length).toBeGreaterThan(testImageBuffer.length);

    // Write signed image
    await writeFile(outputImage, result.signedAsset!);

    // Validate with c2patool if available
    if (c2patoolAvailable) {
      const validation = validateTrustMarkWithC2patool(outputImage);

      // Check soft-binding assertion IS present
      expect(validation.hasSoftBinding).toBe(true);

      // Check watermarked action IS present
      expect(validation.hasWatermarkedAction).toBe(true);

      // Log validation state
      if (validation.validationState) {
        console.log(`   Validation state: ${validation.validationState}`);
      }

      // Filter out expected errors (untrusted cert is OK for tests)
      const criticalErrors = validation.errors.filter(
        (e) => e !== 'signingCredential.untrusted'
      );

      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical validation errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      } else if (validation.errors.length > 0) {
        console.log(`   ⚠️  Expected validation errors: ${validation.errors.join(', ')}`);
      }
    } else {
      console.warn('⚠️  c2patool not available - skipping manifest validation');
    }
  });

  it('should convert string watermarkId to binary format', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    // Use TAY06399.jpg test file
    const testImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(testImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const testImageBuffer = await readFile(testImagePath);

    const outputImage = join(tempDir, 'signed-with-string-watermark.jpg');

    // Sign with TrustMark watermarkId as a string (not binary)
    // The signer should convert it to binary
    const watermarkId = 'test_watermark_123';
    const signer = await createTestSigner({
      algorithm: detectedAlgorithm,
      allowPlaintextForTesting: true
    });
    const result = await AssetProcessor.signAsset({
      asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Test Image with String WatermarkId',
        format: 'image/jpeg',
        watermarkId: watermarkId,
        hasWatermark: true,
        trustmarkVariant: 'Q',
        trustmarkSchema: 2, // BCH_4
      },
      signer,
    });

    expect(result.signedAsset).toBeDefined();
    await writeFile(outputImage, result.signedAsset!);

    // Validate with c2patool if available
    if (c2patoolAvailable) {
      const validation = validateTrustMarkWithC2patool(outputImage);

      // Check soft-binding assertion IS present
      expect(validation.hasSoftBinding).toBe(true);

      // Check watermarked action IS present
      expect(validation.hasWatermarkedAction).toBe(true);
    } else {
      console.warn('⚠️  c2patool not available - skipping manifest validation');
    }
  });
});

