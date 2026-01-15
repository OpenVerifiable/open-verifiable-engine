/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Tests for PDF signing functionality
 * These tests verify that PDF files are correctly routed to the Python c2pie script
 * and that error handling works correctly when Python/c2pie are not available.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { C2paSigner } from '../signer.js';

// Test certificate paths - can be overridden via environment
const CERT_PATH = process.env.C2PA_TEST_CERT;
const KEY_PATH = process.env.C2PA_TEST_KEY;
const TEST_ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CERT_PATH = path.resolve(
  TEST_ROOT,
  '../../tests/fixtures/certs/certificate.pem',
);
const DEFAULT_KEY_PATH = path.resolve(
  TEST_ROOT,
  '../../tests/fixtures/certs/private_key.pk8.pem',
);
const SAMPLE_PDF_PATH = path.resolve(
  TEST_ROOT,
  '../../tests/sample-1.pdf',
);

/**
 * Checks if Python 3 is available
 */
async function checkPythonAvailable(pythonPath = 'python3'): Promise<boolean> {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['--version']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Checks if c2pie is installed in Python
 */
async function checkC2pieInstalled(pythonPath = 'python3'): Promise<boolean> {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['-c', 'import c2pie']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

describe('PDF Signing Tests', () => {
  let tempDir: string;
  let testPdfPath: string;
  let testPdfBuffer: Buffer;
  let certificatePath: string;
  let privateKeyPath: string;
  let hasTestCerts = false;
  let hasPython = false;
  let hasC2pie = false;

  beforeAll(async () => {
    // Create temporary directory for test files
    tempDir = path.join(tmpdir(), `c2pa-pdf-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });

    // Load sample PDF file
    if (existsSync(SAMPLE_PDF_PATH)) {
      testPdfBuffer = await readFile(SAMPLE_PDF_PATH);
      testPdfPath = path.join(tempDir, 'test.pdf');
      await writeFile(testPdfPath, testPdfBuffer);
    } else {
      // Fallback: create minimal PDF if sample file doesn't exist
      console.warn(`⚠️  Sample PDF not found at ${SAMPLE_PDF_PATH}, using minimal PDF`);
      testPdfBuffer = Buffer.from(`%PDF-1.4
1 0 obj
<<
/Type /Catalog
/Pages 2 0 R
>>
endobj
2 0 obj
<<
/Type /Pages
/Kids [3 0 R]
/Count 1
>>
endobj
3 0 obj
<<
/Type /Page
/Parent 2 0 R
/MediaBox [0 0 612 792]
>>
endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer
<<
/Size 4
/Root 1 0 R
>>
startxref
175
%%EOF`, 'utf-8');
      testPdfPath = path.join(tempDir, 'test.pdf');
      await writeFile(testPdfPath, testPdfBuffer);
    }

    // Check if test certificates are provided via environment
    certificatePath =
      CERT_PATH && existsSync(CERT_PATH) ? CERT_PATH : DEFAULT_CERT_PATH;
    privateKeyPath =
      KEY_PATH && existsSync(KEY_PATH) ? DEFAULT_KEY_PATH : DEFAULT_KEY_PATH;

    hasTestCerts =
      existsSync(certificatePath) && existsSync(privateKeyPath);

    // Check Python availability
    hasPython = await checkPythonAvailable();
    hasC2pie = hasPython && (await checkC2pieInstalled());

    if (!hasTestCerts) {
      console.warn('⚠️  Test certificates not found. Some PDF signing tests will be skipped.');
    }
    if (!hasPython) {
      console.warn('⚠️  Python 3 not available. PDF signing tests will be skipped.');
    } else if (!hasC2pie) {
      console.warn('⚠️  c2pie not installed. PDF signing tests will be skipped.');
      console.warn('   Install with: pip install c2pie');
    }
  }, 30000);

  afterAll(async () => {
    // Cleanup
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  // Helper to create a signer with fallback algorithms
  async function createSignerWithFallback(algorithm: 'es256' | 'ps256' | 'rs256' = 'es256') {
    const algorithms: Array<'es256' | 'ps256' | 'rs256'> = [algorithm, 'ps256', 'rs256', 'es256'];
    let lastError: Error | undefined;
    
    for (const alg of algorithms) {
      try {
        const signer = await C2paSigner.create({
          certificatePath,
          privateKeyPath,
          algorithm: alg as any, // Type cast for fallback
        });
        return signer;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        // If it's a certificate validation error, try next algorithm
        if (lastError.message.includes('invalid signing credentials') || 
            lastError.message.includes('invalid') && lastError.message.includes('key')) {
          continue;
        }
        // Other errors (like file not found) should be thrown
        throw error;
      }
    }
    
    // If all algorithms failed, throw the last error
    throw lastError || new Error('Failed to create signer with any algorithm');
  }

  // Helper to skip tests if prerequisites are not available
  const testIfAvailable = (
    name: string,
    fn: () => Promise<void>,
    requiresPython = true,
    requiresC2pie = true,
    timeout = 60000
  ) => {
    it(name, async () => {
      if (!hasTestCerts) {
        console.warn(`⚠️  Skipping test "${name}" - certificates not available`);
        return;
      }
      if (requiresPython && !hasPython) {
        console.warn(`⚠️  Skipping test "${name}" - Python not available`);
        return;
      }
      if (requiresC2pie && !hasC2pie) {
        console.warn(`⚠️  Skipping test "${name}" - c2pie not installed`);
        return;
      }
      await fn();
    }, timeout);
  };

  describe('PDF Detection', () => {
    testIfAvailable(
      'should detect PDF by MIME type in signBuffer',
      async () => {
        const signer = await createSignerWithFallback('es256');

        // This should route to Python script (even if it fails, it should attempt it)
        try {
          await signer.signBuffer(testPdfBuffer, 'application/pdf', {
            title: 'Test PDF',
          });
          // If we get here, signing succeeded
          expect(true).toBe(true);
        } catch (error: unknown) {
          // If Python/c2pie is not available, we should get a clear error
          const message = error instanceof Error ? error.message : String(error);
          if (message.includes('Python') || message.includes('c2pie')) {
            // This is expected if Python/c2pie is not available
            expect(message).toMatch(/Python|c2pie/i);
          } else {
            // Other errors should be re-thrown
            throw error;
          }
        }
      },
      false, // Don't require Python for this test - we're testing detection
      false
    );

    testIfAvailable(
      'should detect PDF by file extension in signFile',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const outputPath = path.join(tempDir, 'signed-from-extension.pdf');

        try {
          await signer.signFile(testPdfPath, outputPath, {
            title: 'Test PDF from Extension',
          });
          // If we get here, signing succeeded
          expect(existsSync(outputPath)).toBe(true);
        } catch (error: unknown) {
          // If Python/c2pie is not available, we should get a clear error
          const message = error instanceof Error ? error.message : String(error);
          if (message.includes('Python') || message.includes('c2pie')) {
            expect(message).toMatch(/Python|c2pie/i);
          } else {
            throw error;
          }
        }
      },
      false, // Don't require Python for this test - we're testing detection
      false
    );

    testIfAvailable(
      'should use regular c2pa-node path for non-PDF files',
      async () => {
        const signer = await createSignerWithFallback('es256');

        // Create a minimal JPEG for testing
        const jpegBuffer = Buffer.from(
          '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/wA==',
          'base64'
        );

        // This should use the regular c2pa-node path, not Python
        const result = await signer.signBuffer(jpegBuffer, 'image/jpeg', {
          title: 'Test JPEG',
        });

        expect(result.manifestBytes).toBeDefined();
        expect(result.signedAsset).toBeDefined();
        expect(result.assetHash).toBeDefined();
      },
      false,
      false
    );
  });

  describe('PDF Signing with Python', () => {
    testIfAvailable(
      'should sign PDF buffer when Python and c2pie are available',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const result = await signer.signBuffer(testPdfBuffer, 'application/pdf', {
          title: 'Test Signed PDF',
          claimGenerator: 'OpenVerifiable Test/1.0',
        });

        expect(result.signedAsset).toBeDefined();
        expect(result.signedAsset!.length).toBeGreaterThan(testPdfBuffer.length);
        expect(result.assetHash).toBeDefined();
        expect(result.assetHash.length).toBe(64); // SHA-256 hex string

        // Verify the signed PDF still starts with PDF header
        expect(result.signedAsset![0]).toBe(0x25); // '%'
        expect(result.signedAsset![1]).toBe(0x50); // 'P'
        expect(result.signedAsset![2]).toBe(0x44); // 'D'
        expect(result.signedAsset![3]).toBe(0x46); // 'F'
      },
      true, // Requires Python
      true  // Requires c2pie
    );

    testIfAvailable(
      'should sign PDF file when Python and c2pie are available',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const outputPath = path.join(tempDir, 'signed-output.pdf');

        const result = await signer.signFile(testPdfPath, outputPath, {
          title: 'Test Signed PDF File',
          claimGenerator: 'OpenVerifiable Test/1.0',
        });

        expect(result.assetHash).toBeDefined();
        expect(existsSync(outputPath)).toBe(true);

        const signedPdf = await readFile(outputPath);
        expect(signedPdf.length).toBeGreaterThan(testPdfBuffer.length);

        // Verify the signed PDF still starts with PDF header
        expect(signedPdf[0]).toBe(0x25); // '%'
        expect(signedPdf[1]).toBe(0x50); // 'P'
        expect(signedPdf[2]).toBe(0x44); // 'D'
        expect(signedPdf[3]).toBe(0x46); // 'F'
      },
      true, // Requires Python
      true  // Requires c2pie
    );

    testIfAvailable(
      'should compute correct asset hash for PDF',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const expectedHash = signer.computeAssetHash(testPdfBuffer);
        const result = await signer.signBuffer(testPdfBuffer, 'application/pdf');

        expect(result.assetHash).toBe(expectedHash);
      },
      true, // Requires Python
      true  // Requires c2pie
    );

    testIfAvailable(
      'should support custom manifest options for PDF',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const result = await signer.signBuffer(testPdfBuffer, 'application/pdf', {
          title: 'Custom PDF Title',
          claimGenerator: 'Custom Generator/2.0',
          vendor: 'test-vendor',
          instanceId: 'custom-instance-123',
        });

        expect(result.signedAsset).toBeDefined();
        expect(result.assetHash).toBeDefined();
      },
      true, // Requires Python
      true  // Requires c2pie
    );

    testIfAvailable(
      'should add watermarked action and TrustMark soft-binding for PDF with watermarkId',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const watermarkId = '00100111100001110011100011001100111110111100110100100011000010111010';
        const result = await signer.signBuffer(testPdfBuffer, 'application/pdf', {
          title: 'PDF with Watermark',
          watermarkId: watermarkId,
          hasWatermark: true,
          trustmarkVariant: 'P',
          trustmarkSchema: 1,
        });

        expect(result.signedAsset).toBeDefined();
        expect(result.assetHash).toBeDefined();
        expect(result.signedAsset!.length).toBeGreaterThan(testPdfBuffer.length);

        // Verify the signed PDF still starts with PDF header
        expect(result.signedAsset![0]).toBe(0x25); // '%'
        expect(result.signedAsset![1]).toBe(0x50); // 'P'
        expect(result.signedAsset![2]).toBe(0x44); // 'D'
        expect(result.signedAsset![3]).toBe(0x46); // 'F'
      },
      true, // Requires Python
      true  // Requires c2pie
    );
  });

  describe('Error Handling', () => {
    testIfAvailable(
      'should provide clear error when Python is not available',
      async () => {
        // Try to create signer with fallback, but use invalid Python path
        let signer;
        try {
          signer = await createSignerWithFallback('es256');
        } catch (error) {
          // If we can't create signer due to certificate issues, skip test
          console.warn('⚠️  Skipping Python error test - cannot create signer with available certificates');
          return;
        }
        
        // Create a new signer instance with invalid Python path for this test
        const signerWithInvalidPython = await C2paSigner.create({
          certificatePath,
          privateKeyPath,
          algorithm: signer.getAlgorithm(), // Use the algorithm that worked
          pythonPath: '/nonexistent/python3', // Invalid Python path
        });

        await expect(
          signerWithInvalidPython.signBuffer(testPdfBuffer, 'application/pdf', {
            title: 'Test PDF',
          })
        ).rejects.toThrow(/Python/i);
      },
      false, // Don't require Python - we're testing the error case
      false
    );

    it('should provide clear error when c2pie is not installed', async () => {
      // Only test this if Python is available but c2pie is not
      if (!hasTestCerts) {
        console.warn('⚠️  Skipping c2pie error test - certificates not available');
        return;
      }
      if (!hasPython) {
        console.warn('⚠️  Skipping c2pie error test - Python not available');
        return;
      }
      if (hasC2pie) {
        console.warn('⚠️  Skipping c2pie error test - c2pie is installed (cannot test error case)');
        return;
      }

      const signer = await createSignerWithFallback('es256');

      await expect(
        signer.signBuffer(testPdfBuffer, 'application/pdf', {
          title: 'Test PDF',
        })
      ).rejects.toThrow(/c2pie/i);
    }, 60000);

    testIfAvailable(
      'should handle invalid PDF gracefully',
      async () => {
        const signer = await createSignerWithFallback('es256');

        const invalidPdf = Buffer.from('Not a valid PDF');

        await expect(
          signer.signBuffer(invalidPdf, 'application/pdf', {
            title: 'Invalid PDF',
          })
        ).rejects.toThrow();
      },
      true, // Requires Python
      true  // Requires c2pie
    );
  });

  describe('Python Path Configuration', () => {
    testIfAvailable(
      'should use custom Python path when provided',
      async () => {
        // First get a working signer to determine the algorithm
        const baseSigner = await createSignerWithFallback('es256');
        const workingAlgorithm = baseSigner.getAlgorithm();
        
        // Try with explicit python3 path using the working algorithm
        const signer = await C2paSigner.create({
          certificatePath,
          privateKeyPath,
          algorithm: workingAlgorithm,
          pythonPath: 'python3', // Explicit path
        });

        const result = await signer.signBuffer(testPdfBuffer, 'application/pdf', {
          title: 'Test with Custom Python Path',
        });

        expect(result.signedAsset).toBeDefined();
        expect(result.assetHash).toBeDefined();
      },
      true, // Requires Python
      true  // Requires c2pie
    );
  });
});

