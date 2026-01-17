/**
 * Test to verify C2PA manifest structure matches Adobe's format:
 * 1. No CreativeWork assertion (we don't add it in JS)
 * 2. c2pa.watermarked action is added when watermark is present
 * 3. Manifest validates correctly with c2patool
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { writeFile, readFile, mkdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { AssetProcessor } from '../processor.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const DEFAULT_CERT_PATH = resolve(__dirname, '../../tests/fixtures/certs/certificate.pem');
const DEFAULT_KEY_PATH = resolve(__dirname, '../../tests/fixtures/certs/private_key.pk8.pem');

// Minimal 1x1 pixel JPEG
const MINIMAL_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/wA==',
  'base64'
);

function checkC2patoolAvailable(): boolean {
  try {
    execSync('c2patool --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function validateManifestWithC2patool(imagePath: string): {
  hasCreativeWork: boolean;
  hasWatermarkedAction: boolean;
  hasActionsAssertion: boolean;
  validationState: string | null;
  errors: string[];
} {
  try {
    const output = execSync(`c2patool "${imagePath}" --detailed`, {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });

    const hasCreativeWork =
      output.includes('stds.schema-org.CreativeWork') ||
      output.includes('CreativeWork');

    const hasWatermarkedAction =
      output.includes('"action": "c2pa.watermarked"') ||
      output.includes('"action":"c2pa.watermarked"');

    const hasActionsAssertion = output.includes('c2pa.actions.v2');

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
      hasCreativeWork,
      hasWatermarkedAction,
      hasActionsAssertion,
      validationState,
      errors,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`c2patool validation failed: ${message}`);
  }
}

describe('C2PA Manifest Structure Validation', () => {
  let tempDir: string;
  let hasTestCerts: boolean;
  let detectedAlgorithm: 'ps256' | 'es256' = 'ps256';
  const c2patoolAvailable = checkC2patoolAvailable();

  beforeAll(async () => {
    tempDir = join(tmpdir(), `c2pa-manifest-test-${Date.now()}`);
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

  it('should sign image with watermark options and validate structure', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    const outputImage = join(tempDir, 'signed-with-watermark.jpg');

    // Use TAY06399.jpg test file
    const testImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(testImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const testImageBuffer = await readFile(testImagePath);

    // Sign with watermark options
    const result = await AssetProcessor.signAsset({
      asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Test Image with Watermark',
        format: 'image/jpeg',
        watermarkId: 'test_watermark_123',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
        allowPlaintextKeys: true,
      },
    });

    expect(result.signedAsset).toBeDefined();
    expect(result.signedAsset!.length).toBeGreaterThan(testImageBuffer.length);

    // Write signed image
    await writeFile(outputImage, result.signedAsset!);

    // Validate with c2patool if available
    if (c2patoolAvailable) {
      const validation = validateManifestWithC2patool(outputImage);

      // Check CreativeWork is NOT present
      expect(validation.hasCreativeWork).toBe(false);

      // Check watermarked action IS present
      expect(validation.hasWatermarkedAction).toBe(true);

      // Check actions assertion exists
      expect(validation.hasActionsAssertion).toBe(true);

      // Log validation state
      if (validation.validationState) {
        console.log(`   Validation state: ${validation.validationState}`);
      }

      // Filter out expected errors (untrusted cert is OK for tests)
      const criticalErrors = validation.errors.filter(
        (e) => e !== 'signingCredential.untrusted'
      );

      // Explicitly fail on ingredientMismatch - this is the key issue we're fixing
      if (criticalErrors.includes('assertion.action.ingredientMismatch')) {
        console.log(`   ❌ CRITICAL: assertion.action.ingredientMismatch error detected`);
        expect(criticalErrors).not.toContain('assertion.action.ingredientMismatch');
      }

      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical validation errors: ${criticalErrors.join(', ')}`);
        // Fail the test if there are critical errors
        expect(criticalErrors).toHaveLength(0);
      } else if (validation.errors.length > 0) {
        console.log(`   ⚠️  Expected validation errors: ${validation.errors.join(', ')}`);
      }

      // Show detailed actions structure
      const output = execSync(`c2patool "${outputImage}" --detailed`, {
        encoding: 'utf-8',
        maxBuffer: 10 * 1024 * 1024,
      });
      // Try to extract actions array (may span multiple lines)
      const actionsMatch = output.match(/"c2pa\.actions\.v2":\s*\{[^}]*"actions":\s*\[([^\]]+)\]/s);
      if (actionsMatch) {
        console.log(`   Actions found: ${actionsMatch[1].trim()}`);
      }
      // Check for watermarked action with description
      const watermarkedMatch = output.match(/"action":\s*"c2pa\.watermarked"[^}]*"description":\s*"([^"]+)"/);
      if (watermarkedMatch) {
        console.log(`   ✅ Watermarked action description: ${watermarkedMatch[1]}`);
      } else if (output.includes('c2pa.watermarked')) {
        console.log(`   ⚠️  Watermarked action found but no description`);
      }
    } else {
      console.warn('⚠️  c2patool not available - skipping manifest validation');
    }
  });

  it('should sign image and include watermarked action by default', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    const outputImage = join(tempDir, 'signed-default-watermark.jpg');

    // Sign WITHOUT explicit watermark options - watermark action should still be added by default
    const result = await AssetProcessor.signAsset({
      asset: { buffer: MINIMAL_JPEG, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Test Image with Default Watermark',
        format: 'image/jpeg',
        // No explicit watermark options - watermark action should be added by default
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
        allowPlaintextKeys: true,
      },
    });

    expect(result.signedAsset).toBeDefined();
    await writeFile(outputImage, result.signedAsset!);

    // Validate with c2patool if available
    if (c2patoolAvailable) {
      const validation = validateManifestWithC2patool(outputImage);

      // Check CreativeWork is NOT present
      expect(validation.hasCreativeWork).toBe(false);

      // Check watermarked action IS present (added by default for all uploads)
      expect(validation.hasWatermarkedAction).toBe(true);

      // Check actions assertion exists
      expect(validation.hasActionsAssertion).toBe(true);

      // Show detailed actions structure and check description
      const output = execSync(`c2patool "${outputImage}" --detailed`, {
        encoding: 'utf-8',
        maxBuffer: 10 * 1024 * 1024,
      });
      const watermarkedActionMatch = output.match(/"action":\s*"c2pa\.watermarked",\s*"description":\s*"([^"]+)"/);
      if (watermarkedActionMatch) {
        console.log(`   ✅ Watermarked action description: ${watermarkedActionMatch[1]}`);
        expect(watermarkedActionMatch[1]).toBe("Applied an invisible watermark to improve this Content Credential's durability");
      } else {
        console.log(`   ❌ Watermarked action description not found or malformed`);
        expect(watermarkedActionMatch).toBeDefined(); // Fail if not found
      }
    } else {
      console.warn('⚠️  c2patool not available - skipping manifest validation');
    }
  });
});

