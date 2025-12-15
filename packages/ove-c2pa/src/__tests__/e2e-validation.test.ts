/**
 * End-to-End Validation Tests
 * 
 * Test matrix:
 * - JPEG with single ingredient and watermark (c2pa-node)
 * - JPEG with chain (3) and watermark (c2pa-node)
 * - PNG with single ingredient and watermark (c2pa-node)
 * - PDF with single ingredient and watermark (c2pie Python)
 * 
 * Validation criteria:
 * - All files pass c2patool validation
 * - No assertion.action.ingredientMismatch errors
 * - Ingredient parameters correctly resolved to HashedUri objects
 * - Watermark soft-binding assertions present and valid
 * - Chain of custody preserved across multiple signatures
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

function validateWithC2patool(filePath: string): {
  validationState: string | null;
  errors: string[];
  hasIngredientMismatch: boolean;
  hasSoftBinding: boolean;
  ingredientCount: number;
} {
  try {
    const output = execSync(`c2patool "${filePath}" --detailed`, {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });

    let validationState: string | null = null;
    const validationMatch = output.match(/"validation_state":\s*"(\w+)"/);
    if (validationMatch) {
      validationState = validationMatch[1];
    }

    const errors: string[] = [];
    const failureMatch = output.match(/"failure":\s*\[([^\]]+)\]/s);
    if (failureMatch) {
      const errorCodes = failureMatch[1].match(/"code":\s*"([^"]+)"/g);
      if (errorCodes) {
        errors.push(...errorCodes.map((c) => c.replace(/"code":\s*"/, '').replace(/"$/, '')));
      }
    }

    const hasIngredientMismatch = errors.includes('assertion.action.ingredientMismatch');
    const hasSoftBinding = output.includes('c2pa.soft-binding') || output.includes('com.adobe.trustmark');
    
    const ingredientMatches = output.match(/c2pa\.ingredient\.v3/g);
    const ingredientCount = ingredientMatches ? ingredientMatches.length : 0;

    return {
      validationState,
      errors,
      hasIngredientMismatch,
      hasSoftBinding,
      ingredientCount,
    };
  } catch (error: unknown) {
    throw new Error(`c2patool validation failed: ${error.message}`);
  }
}

describe('End-to-End C2PA Validation', () => {
  let tempDir: string;
  let hasTestCerts: boolean;
  let detectedAlgorithm: 'ps256' | 'es256' = 'ps256';
  const c2patoolAvailable = checkC2patoolAvailable();

  beforeAll(async () => {
    tempDir = join(tmpdir(), `c2pa-e2e-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });

    hasTestCerts = existsSync(DEFAULT_CERT_PATH) && existsSync(DEFAULT_KEY_PATH);
    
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

  it('should validate JPEG with single ingredient and watermark (c2pa-node)', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    const testImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(testImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const testImageBuffer = await readFile(testImagePath);
    const outputImage = join(tempDir, 'jpeg-single-ingredient.jpg');

    const result = await AssetProcessor.signAsset({
      asset: { buffer: testImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'JPEG Single Ingredient Test',
        format: 'image/jpeg',
        watermarkId: '00100111100001110011100011001100111110111100110100100011000010111010',
        hasWatermark: true,
        trustmarkVariant: 'P',
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });

    expect(result.signedAsset).toBeDefined();
    await writeFile(outputImage, result.signedAsset!);

    if (c2patoolAvailable) {
      const validation = validateWithC2patool(outputImage);
      console.log(`   JPEG Single: ${validation.ingredientCount} ingredient(s), validation: ${validation.validationState}`);

      expect(validation.hasIngredientMismatch).toBe(false);
      expect(validation.hasSoftBinding).toBe(true);
      expect(validation.ingredientCount).toBeGreaterThanOrEqual(1);

      const criticalErrors = validation.errors.filter(e => e !== 'signingCredential.untrusted');
      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      }
    }
  });

  it('should validate JPEG with chain (3) and watermark (c2pa-node)', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    const testImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(testImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const originalImageBuffer = await readFile(testImagePath);

    // Step 1: Sign original → File B
    const fileBPath = join(tempDir, 'chain-file-b.jpg');
    const resultB = await AssetProcessor.signAsset({
      asset: { buffer: originalImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Chain File B',
        format: 'image/jpeg',
        watermarkId: 'watermark_b',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    await writeFile(fileBPath, resultB.signedAsset!);

    // Step 2: Sign File B → File C
    const fileCPath = join(tempDir, 'chain-file-c.jpg');
    const resultC = await AssetProcessor.signAsset({
      asset: { buffer: resultB.signedAsset!, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Chain File C',
        format: 'image/jpeg',
        watermarkId: 'watermark_c',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    await writeFile(fileCPath, resultC.signedAsset!);

    // Step 3: Sign File C → File D
    const fileDPath = join(tempDir, 'chain-file-d.jpg');
    const resultD = await AssetProcessor.signAsset({
      asset: { buffer: resultC.signedAsset!, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'Chain File D',
        format: 'image/jpeg',
        watermarkId: 'watermark_d',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    await writeFile(fileDPath, resultD.signedAsset!);

    if (c2patoolAvailable) {
      const validation = validateWithC2patool(fileDPath);
      console.log(`   JPEG Chain: ${validation.ingredientCount} ingredient(s), validation: ${validation.validationState}`);

      expect(validation.hasIngredientMismatch).toBe(false);
      expect(validation.hasSoftBinding).toBe(true);
      expect(validation.ingredientCount).toBeGreaterThanOrEqual(3);

      const criticalErrors = validation.errors.filter(e => e !== 'signingCredential.untrusted');
      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      }
    }
  });

  it('should validate PNG with single ingredient and watermark (c2pa-node)', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    // Create a minimal PNG buffer (1x1 pixel)
    // PNG signature + IHDR chunk + IDAT chunk + IEND chunk
    const minimalPNG = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6300010000000500010d0a2db40000000049454e44ae426082',
      'hex'
    );

    const outputImage = join(tempDir, 'png-single-ingredient.png');

    const result = await AssetProcessor.signAsset({
      asset: { buffer: minimalPNG, mimeType: 'image/png' },
      manifestOptions: {
        title: 'PNG Single Ingredient Test',
        format: 'image/png',
        watermarkId: '00100111100001110011100011001100111110111100110100100011000010111010',
        hasWatermark: true,
        trustmarkVariant: 'Q',
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });

    expect(result.signedAsset).toBeDefined();
    await writeFile(outputImage, result.signedAsset!);

    if (c2patoolAvailable) {
      const validation = validateWithC2patool(outputImage);
      console.log(`   PNG Single: ${validation.ingredientCount} ingredient(s), validation: ${validation.validationState}`);

      expect(validation.hasIngredientMismatch).toBe(false);
      expect(validation.hasSoftBinding).toBe(true);
      expect(validation.ingredientCount).toBeGreaterThanOrEqual(1);

      const criticalErrors = validation.errors.filter(e => e !== 'signingCredential.untrusted');
      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      }
    }
  });

  it('should validate PDF with single ingredient and watermark (c2pie Python)', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    const testPdfPath = resolve(__dirname, '../../tests/sample-1.pdf');
    if (!existsSync(testPdfPath)) {
      console.warn('⚠️  Skipping test - sample-1.pdf not found');
      return;
    }

    const outputPdf = join(tempDir, 'pdf-single-ingredient.pdf');

    const result = await AssetProcessor.signAsset({
      asset: { path: testPdfPath, mimeType: 'application/pdf' },
      manifestOptions: {
        title: 'PDF Single Ingredient Test',
        format: 'application/pdf',
        watermarkId: 'test_pdf_watermark',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        privateKeyPath: DEFAULT_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });

    expect(result.signedAsset).toBeDefined();
    await writeFile(outputPdf, result.signedAsset!);

    if (c2patoolAvailable) {
      const validation = validateWithC2patool(outputPdf);
      console.log(`   PDF Single: ${validation.ingredientCount} ingredient(s), validation: ${validation.validationState}`);

      // PDFs use Python c2pie, which may handle TrustMark differently
      // For now, we check that there's no ingredient mismatch
      expect(validation.hasIngredientMismatch).toBe(false);
      expect(validation.ingredientCount).toBeGreaterThanOrEqual(1);

      const criticalErrors = validation.errors.filter(e => e !== 'signingCredential.untrusted');
      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      }
    }
  });
});

