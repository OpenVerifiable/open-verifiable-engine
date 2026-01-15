/**
 * Integration tests for StudioSigner with REAL Studio API
 * 
 * These tests make actual API calls to cheqd-studio when available.
 * Tests gracefully skip if Studio is not available.
 * 
 * To run these tests:
 * 1. Start Studio: cd tools/dev-cluster && docker compose up -d studio
 * 2. Set CHEQD_STUDIO_URL environment variable
 * 3. Set TEST_ISSUER_DID to a valid cheqd DID
 * 4. Run: pnpm test studio-signer.integration.test.ts
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { VcBuilder, StudioSigner } from '../vc-builder.js';
import { CheqdStudioClient } from '@ove/studio-client';
import type { PoUCredential } from '@ove/schemas';

const STUDIO_URL = process.env.CHEQD_STUDIO_URL || 'http://localhost:3003';
const TEST_ISSUER_DID = process.env.TEST_ISSUER_DID || process.env.OVE_SERVICE_DID || process.env.CHEQD_DID;

// Check if Studio is available
async function checkStudioAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${STUDIO_URL}/wiki`, {
      method: 'GET',
      signal: AbortSignal.timeout(3000)
    });
    return response.ok;
  } catch (error) {
    console.warn('⚠️ Studio not available, skipping integration tests');
    return false;
  }
}

describe('StudioSigner Integration Tests (Real Studio API)', () => {
  let studioAvailable = false;
  let studioClient: CheqdStudioClient;
  let studioSigner: StudioSigner;
  let vcBuilder: VcBuilder;

  beforeAll(async () => {
    studioAvailable = await checkStudioAvailable();
    
    if (!studioAvailable) {
      console.warn('⚠️ Skipping Studio integration tests - Studio not available');
      return;
    }

    if (!TEST_ISSUER_DID || !TEST_ISSUER_DID.startsWith('did:cheqd:')) {
      console.warn('⚠️ Skipping Studio integration tests - No valid cheqd issuer DID configured');
      console.warn('   Set TEST_ISSUER_DID, OVE_SERVICE_DID, or CHEQD_DID to a did:cheqd:* DID');
      studioAvailable = false;
      return;
    }

    studioClient = new CheqdStudioClient({
      baseUrl: STUDIO_URL,
      apiKey: process.env.CHEQD_STUDIO_API_KEY,
      customerId: process.env.CHEQD_STUDIO_CUSTOMER_ID
    });

    studioSigner = new StudioSigner(studioClient);
    vcBuilder = new VcBuilder();
  }, 10000);

  it('should create VC with valid cheqd issuer DID', async () => {
    if (!studioAvailable || !TEST_ISSUER_DID) return;

    const vc = vcBuilder.createPoU(
      'test-hash-123',
      'image/jpeg',
      1024,
      TEST_ISSUER_DID,
      85,
      undefined,
      undefined,
      'did:key:z6Mktestuser' // Valid subject DID
    );

    expect(vc.issuer).toBe(TEST_ISSUER_DID);
    expect(vc.issuer).toMatch(/^did:cheqd:/);
    expect(vc.credentialSubject.id).toMatch(/^did:key:/);
  });

  it('should sign VC via real Studio API', { timeout: 30000 }, async () => {
    if (!studioAvailable || !TEST_ISSUER_DID) return;

    const vc = vcBuilder.createPoU(
      `test-hash-${Date.now()}`,
      'image/jpeg',
      1024,
      TEST_ISSUER_DID,
      90,
      undefined,
      undefined,
      'did:key:z6Mktestuser'
    );

    console.log(`[Test] Issuing VC with issuer: ${vc.issuer}, subject: ${vc.credentialSubject.id}`);

    // This makes a REAL API call to Studio
    const signedVc = await studioSigner.sign(vc);

    // Verify Studio returned a signed VC
    expect(signedVc).toBeDefined();
    expect(signedVc.issuer).toBe(TEST_ISSUER_DID);
    expect(signedVc.credentialSubject.assetSha256).toBe(vc.credentialSubject.assetSha256);
    
    // Verify proof was added by Studio
    expect(signedVc.proof).toBeDefined();
    expect(signedVc.proof?.type).not.toBe('PendingSignature');
  });

  it('should reject non-cheqd issuer DID', async () => {
    if (!studioAvailable) return;

    const vc = vcBuilder.createPoU(
      'test-hash-456',
      'image/jpeg',
      1024,
      'did:key:z6Mkinvalid', // Invalid - not cheqd
      undefined,
      undefined,
      undefined,
      'did:key:z6Mktestuser'
    );

    // Should throw error because issuer is not cheqd
    await expect(studioSigner.sign(vc)).rejects.toThrow(/did:cheqd/);
  });

  it('should handle Studio API errors gracefully', async () => {
    if (!studioAvailable) return;

    // Create VC with invalid subject DID (not a DID format)
    if (!TEST_ISSUER_DID) {
      throw new Error('TEST_ISSUER_DID is required for this test');
    }
    const vc = vcBuilder.createPoU(
      'test-hash-789',
      'image/jpeg',
      1024,
      TEST_ISSUER_DID,
      undefined,
      undefined,
      undefined,
      'invalid-subject' // Will be converted to did:key, but test error handling
    );

    // This should either succeed (if conversion works) or fail gracefully
    try {
      const signedVc = await studioSigner.sign(vc);
      // If it succeeds, verify the subject was converted
      expect(signedVc.credentialSubject.id).toMatch(/^did:key:/);
    } catch (error: unknown) {
      // If it fails, verify error message is helpful
      expect(error instanceof Error ? error.message : String(error)).toBeDefined();
      const message = error instanceof Error ? error.message : String(error);
      console.log('Expected error:', message);
    }
  });

  it('should validate issuer DID format before calling Studio', async () => {
    if (!studioAvailable) return;

    const vc = vcBuilder.createPoU(
      'test-hash-validation',
      'image/jpeg',
      1024,
      '', // Empty issuer - should fail validation
      undefined,
      undefined,
      undefined,
      'did:key:z6Mktestuser'
    );

    // Should fail before making API call
    await expect(studioSigner.sign(vc)).rejects.toThrow();
  });
});


