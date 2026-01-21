/**
 * Test to verify C2PA ingredient chain validation:
 * 1. Sign original file (no manifest) → creates File B
 * 2. Sign File B (with manifest) → creates File C
 * 3. Sign File C (with manifest) → creates File D
 * 4. Verify File D contains all 3 ingredients in its manifest
 * 5. Verify each ingredient has proper HashedUri references
 * 6. Verify all actions have correct ingredient parameters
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
import { encryptKey, saveEncryptedKey } from '../security/key-storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Test certificate paths
const DEFAULT_CERT_PATH = resolve(__dirname, '../../tests/fixtures/certs/certificate.pem');
const DEFAULT_ENCRYPTED_KEY_PATH = resolve(__dirname, '../../tests/fixtures/certs/private_key.encrypted.json');

function checkC2patoolAvailable(): boolean {
  try {
    execSync('c2patool --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function validateManifestWithC2patool(imagePath: string): {
  ingredientCount: number;
  validationState: string | null;
  errors: string[];
  hasIngredientMismatch: boolean;
} {
  try {
    const output = execSync(`c2patool "${imagePath}" --detailed`, {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });

    // Count ingredient assertions
    const ingredientMatches = output.match(/c2pa\.ingredient\.v3/g);
    const ingredientCount = ingredientMatches ? ingredientMatches.length : 0;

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

    const hasIngredientMismatch = errors.includes('assertion.action.ingredientMismatch');

    return {
      ingredientCount,
      validationState,
      errors,
      hasIngredientMismatch,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`c2patool validation failed: ${message}`);
  }
}

describe('C2PA Ingredient Chain Validation', () => {
  let tempDir: string;
  let hasTestCerts: boolean;
  let detectedAlgorithm: 'ps256' | 'es256' = 'ps256';
  const c2patoolAvailable = checkC2patoolAvailable();

  beforeAll(async () => {
    tempDir = join(tmpdir(), `c2pa-ingredient-chain-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });

    hasTestCerts = existsSync(DEFAULT_CERT_PATH) && existsSync(DEFAULT_ENCRYPTED_KEY_PATH);
    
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

  it('should create and validate ingredient chain (3 levels)', async () => {
    if (!hasTestCerts) {
      console.warn('⚠️  Skipping test - test certificates not available');
      return;
    }

    // Use TAY06399.jpg as the original file
    const originalImagePath = resolve(__dirname, '../../tests/TAY06399.jpg');
    if (!existsSync(originalImagePath)) {
      console.warn('⚠️  Skipping test - TAY06399.jpg not found');
      return;
    }
    const originalImageBuffer = await readFile(originalImagePath);

    // Step 1: Sign original file (File A) with watermark → creates File B
    const fileBPath = join(tempDir, 'file-b.jpg');
    console.log('📝 Step 1: Signing original file (no manifest) → File B');
    const resultB = await AssetProcessor.signAsset({
      asset: { buffer: originalImageBuffer, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'File B - First Signature',
        format: 'image/jpeg',
        watermarkId: 'watermark_b',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        encryptedKeyPath: DEFAULT_ENCRYPTED_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    expect(resultB.signedAsset).toBeDefined();
    await writeFile(fileBPath, resultB.signedAsset!);

    // Validate File B
    if (c2patoolAvailable) {
      const validationB = validateManifestWithC2patool(fileBPath);
      console.log(`   File B: ${validationB.ingredientCount} ingredient(s), validation: ${validationB.validationState}`);
      expect(validationB.hasIngredientMismatch).toBe(false);
      expect(validationB.ingredientCount).toBeGreaterThanOrEqual(1); // Should have at least the original file as ingredient
    }

    // Step 2: Sign File B (with manifest) → creates File C
    const fileCPath = join(tempDir, 'file-c.jpg');
    console.log('📝 Step 2: Signing File B (with manifest) → File C');
    const resultC = await AssetProcessor.signAsset({
      asset: { buffer: resultB.signedAsset!, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'File C - Second Signature',
        format: 'image/jpeg',
        watermarkId: 'watermark_c',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        encryptedKeyPath: DEFAULT_ENCRYPTED_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    expect(resultC.signedAsset).toBeDefined();
    await writeFile(fileCPath, resultC.signedAsset!);

    // Validate File C
    if (c2patoolAvailable) {
      const validationC = validateManifestWithC2patool(fileCPath);
      console.log(`   File C: ${validationC.ingredientCount} ingredient(s), validation: ${validationC.validationState}`);
      expect(validationC.hasIngredientMismatch).toBe(false);
      expect(validationC.ingredientCount).toBeGreaterThanOrEqual(2); // Should have File B and original as ingredients
    }

    // Step 3: Sign File C (with manifest) → creates File D
    const fileDPath = join(tempDir, 'file-d.jpg');
    console.log('📝 Step 3: Signing File C (with manifest) → File D');
    const resultD = await AssetProcessor.signAsset({
      asset: { buffer: resultC.signedAsset!, mimeType: 'image/jpeg' },
      manifestOptions: {
        title: 'File D - Third Signature',
        format: 'image/jpeg',
        watermarkId: 'watermark_d',
        hasWatermark: true,
      },
      signerConfig: {
        certificatePath: DEFAULT_CERT_PATH,
        encryptedKeyPath: DEFAULT_ENCRYPTED_KEY_PATH,
        algorithm: detectedAlgorithm,
      },
    });
    expect(resultD.signedAsset).toBeDefined();
    await writeFile(fileDPath, resultD.signedAsset!);

    // Validate File D - should contain all 3 ingredients
    if (c2patoolAvailable) {
      const validationD = validateManifestWithC2patool(fileDPath);
      console.log(`   File D: ${validationD.ingredientCount} ingredient(s), validation: ${validationD.validationState}`);
      
      // Filter out expected errors (untrusted cert is OK for tests)
      const criticalErrors = validationD.errors.filter(
        (e) => e !== 'signingCredential.untrusted'
      );

      // Explicitly fail on ingredientMismatch
      if (validationD.hasIngredientMismatch) {
        console.log(`   ❌ CRITICAL: assertion.action.ingredientMismatch error detected in File D`);
        expect(validationD.hasIngredientMismatch).toBe(false);
      }

      expect(validationD.hasIngredientMismatch).toBe(false);
      expect(validationD.ingredientCount).toBeGreaterThanOrEqual(3); // Should have File C, File B, and original as ingredients

      if (criticalErrors.length > 0) {
        console.log(`   ❌ Critical validation errors: ${criticalErrors.join(', ')}`);
        expect(criticalErrors).toHaveLength(0);
      } else if (validationD.errors.length > 0) {
        console.log(`   ⚠️  Expected validation errors: ${validationD.errors.join(', ')}`);
      }
    } else {
      console.warn('⚠️  c2patool not available - skipping manifest validation');
    }
  });
});

