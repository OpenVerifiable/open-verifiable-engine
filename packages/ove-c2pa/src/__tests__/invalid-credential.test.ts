import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Reader } from '@contentauth/c2pa-node';
import { C2paReader } from '../index.js';

interface ValidationResults {
  active_manifest?: {
    success?: Array<unknown>;
    failure?: Array<{ code?: string; message?: string }>;
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INVALID_CRED_FILE = path.resolve(__dirname, '../../tests/invalid-cred.jpg');

describe('Invalid Credential Test', () => {
  let invalidCredBuffer: Buffer | null = null;

  beforeAll(async () => {
    if (existsSync(INVALID_CRED_FILE)) {
      console.log(`📸 Loading invalid credential file: ${INVALID_CRED_FILE}`);
      invalidCredBuffer = await readFile(INVALID_CRED_FILE);
      console.log(`✅ Loaded ${invalidCredBuffer.length} bytes`);
    } else {
      console.warn(`⚠️  Invalid credential file not found: ${INVALID_CRED_FILE}`);
    }
  });

  it('should detect invalid credentials in the test file', async () => {
    if (!invalidCredBuffer) {
      console.warn('⚠️  Skipping test - invalid credential file not available');
      return;
    }

    // Test using c2pa-node Reader directly
    const reader = await Reader.fromAsset({
      buffer: invalidCredBuffer,
      mimeType: 'image/jpeg',
    });

    expect(reader).toBeDefined();
    if (!reader) {
      throw new Error('Failed to create reader');
    }

    // Get the JSON representation which contains validation info
    const manifestStore = reader.json();
    console.log(`📊 Manifest Store Keys:`, Object.keys(manifestStore));

    // Check for validation_status in the JSON
    const validationStatus = manifestStore.validation_status;
    console.log(`📋 Validation Status:`, validationStatus);

    // Check for validation_results in the JSON
    const validationResults = manifestStore.validation_results as ValidationResults | undefined;
    if (validationResults) {
      console.log(`📝 Validation Results:`, {
        activeManifest: {
          success: validationResults.active_manifest?.success?.length || 0,
          failure: validationResults.active_manifest?.failure?.length || 0,
        },
      });

      // Log failure details
      if (validationResults.active_manifest?.failure) {
        console.log('❌ Validation Failures:');
        validationResults.active_manifest.failure.forEach((failure: Record<string, unknown>) => {
          console.log(`   - ${failure.code || 'unknown'}: ${failure.message || 'No message'}`);
        });
      }
    }

    // Get active manifest to check format
    const activeManifest = reader.getActive();
    if (activeManifest) {
      const manifestData = activeManifest as Record<string, unknown>;
      console.log(`📄 Active Manifest Format:`, manifestData.format);
      console.log(`📄 Active Manifest Title:`, manifestData.title);
    }

    // The credential should be invalid if there are validation errors
    const validationResultsTyped = validationResults as ValidationResults | undefined;
    const isInvalid = 
      (validationStatus && Array.isArray(validationStatus) && validationStatus.length > 0) ||
      (validationResultsTyped?.active_manifest?.failure && validationResultsTyped.active_manifest.failure.length > 0);

    expect(isInvalid).toBe(true);

    // Log what makes it invalid
    if (validationStatus && Array.isArray(validationStatus) && validationStatus.length > 0) {
      console.log('\n🔍 Validation Errors Found:');
      validationStatus.forEach((status: Record<string, unknown>) => {
        console.log(`   Code: ${status.code || 'unknown'}`);
        console.log(`   URL: ${status.url || 'N/A'}`);
        console.log(`   Message: ${status.message || 'No message'}`);
      });
    }
    if (validationResultsTyped?.active_manifest?.failure) {
      console.log('\n🔍 Detailed Failure Information:');
      validationResultsTyped.active_manifest.failure.forEach((failure: Record<string, unknown>) => {
        console.log(`   Code: ${failure.code || 'unknown'}`);
        console.log(`   Message: ${failure.message || 'No message'}`);
      });
    }
  });

  it('should detect invalid credentials using C2paReader', async () => {
    if (!invalidCredBuffer) {
      console.warn('⚠️  Skipping test - invalid credential file not available');
      return;
    }

    const c2paReader = new C2paReader();
    const result = await c2paReader.read(invalidCredBuffer, 'image/jpeg');

    console.log(`📊 C2paReader Result:`, {
      hasManifest: result.hasManifest,
      c2paHash: result.c2paHash ? `${result.c2paHash.substring(0, 16)}...` : 'none',
      signerInfo: result.signerInfo,
    });

    // Even if the manifest exists, it should be invalid
    // The C2paReader may still read it, but validation should fail
    if (result.hasManifest) {
      console.log('⚠️  Manifest found but may be invalid');
      
      // Try to read with direct Reader to check validation
      const reader = await Reader.fromAsset({
        buffer: invalidCredBuffer,
        mimeType: 'image/jpeg',
      });
      if (!reader) {
        throw new Error('Failed to create reader');
      }
      
      const manifestStore = reader.json();
      const validationStatus = manifestStore.validation_status;
      const validationResults = manifestStore.validation_results as ValidationResults | undefined;
      
      console.log(`   Validation Status:`, validationStatus);
      console.log(`   Validation Results:`, validationResults ? 'Present' : 'None');
      
      // The manifest exists but should be invalid
      const validationResultsTyped = validationResults;
      const hasErrors = 
        (validationStatus && Array.isArray(validationStatus) && validationStatus.length > 0) ||
        (validationResultsTyped?.active_manifest?.failure && validationResultsTyped.active_manifest.failure.length > 0);
      
      expect(hasErrors).toBe(true);
    }
  });

  it('should identify the specific validation errors', async () => {
    if (!invalidCredBuffer) {
      console.warn('⚠️  Skipping test - invalid credential file not available');
      return;
    }

    const reader = await Reader.fromAsset({
      buffer: invalidCredBuffer,
      mimeType: 'image/jpeg',
    });
    if (!reader) {
      throw new Error('Failed to create reader');
    }

    const manifestStore = reader.json();
    const validationResults = manifestStore.validation_results as ValidationResults | undefined;
    const validationStatus = manifestStore.validation_status;

    // Collect all error codes
    const errorCodes: string[] = [];
    
    if (validationStatus && Array.isArray(validationStatus)) {
      validationStatus.forEach((status: Record<string, unknown>) => {
        if (status.code && typeof status.code === 'string') {
          errorCodes.push(status.code);
        }
      });
    }

    const validationResultsTyped = validationResults as ValidationResults | undefined;
    if (validationResultsTyped?.active_manifest?.failure) {
      validationResultsTyped.active_manifest.failure.forEach((failure: Record<string, unknown>) => {
        if (failure.code && typeof failure.code === 'string' && !errorCodes.includes(failure.code)) {
          errorCodes.push(failure.code);
        }
      });
    }

    console.log('\n📋 All Validation Error Codes:', errorCodes);

    // Common error codes that might indicate format/mimeType issues:
    // - claim.signature.validation_failed
    // - claim.signature.claim_malformed
    // - claim.signature.claim_parse_error
    // - claim.signature.claim_signature_mismatch
    
    expect(errorCodes.length).toBeGreaterThan(0);
    
    // Log the specific errors for debugging
    console.log('\n🔍 Detailed Error Analysis:');
    errorCodes.forEach((code) => {
      console.log(`   - ${code}`);
    });
  });
});

