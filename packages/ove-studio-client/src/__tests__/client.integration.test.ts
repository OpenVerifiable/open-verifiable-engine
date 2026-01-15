import { describe, it, expect, beforeAll } from 'vitest';
import { CheqdStudioClient } from '../index.js';

/**
 * Integration tests with real cheqd-studio connected to cheqd-testnet
 * 
 * These tests require:
 * 1. cheqd-studio running (via docker-compose or standalone)
 * 2. Studio connected to cheqd-testnet
 * 3. Optional: TEST_ISSUER_DID env var for anchoring tests
 * 
 * Run with: npm run test:integration
 * Or set CHEQD_STUDIO_URL to point to your Studio instance
 */
describe('CheqdStudioClient (Integration Tests)', () => {
  const studioUrl = process.env.CHEQD_STUDIO_URL || 'http://localhost:3003';
  const client = new CheqdStudioClient({ baseUrl: studioUrl });
  let studioAvailable = false;

  // Check if Studio is available before running integration tests
  beforeAll(async () => {
    try {
      // Try to hit a health endpoint or swagger endpoint
      const response = await fetch(`${studioUrl}/wiki`, { 
        method: 'GET',
        signal: AbortSignal.timeout(3000) // 3 second timeout
      });
      studioAvailable = response.ok;
    } catch (error) {
      console.warn(`Studio not available at ${studioUrl}:`, error);
      studioAvailable = false;
    }
  }, 10000);

  it('connects to real cheqd-studio', { timeout: 10000 }, async () => {
    if (!studioAvailable) {
      console.warn(`⚠️  Skipping test - Studio not available at ${studioUrl}`);
      return;
    }
    
    console.log(`Testing connection to ${studioUrl}`);
    // Verify we can reach Studio
    const response = await fetch(`${studioUrl}/wiki`);
    expect(response.ok).toBe(true);
    
    const wiki = await response.json();
    expect(wiki).toHaveProperty('message');
    expect(wiki.message).toContain('Cheqd Studio API');
  });

  it('fetches trust list from real Studio', { timeout: 10000 }, async () => {
    if (!studioAvailable) {
      console.warn(`⚠️  Skipping test - Studio not available at ${studioUrl}`);
      return;
    }
    
    const result = await client.getTrustList('trusted-signers');
    
    // Should return an array (may be empty if no trust list exists yet)
    expect(Array.isArray(result)).toBe(true);
    
    // If trust list exists, verify structure
    if (result.length > 0) {
      // Each entry should be a string (DID or organization name)
      result.forEach(entry => {
        expect(typeof entry).toBe('string');
      });
    }
  });

  it('anchors proof to cheqd-testnet', { timeout: 30000 }, async () => {
    // This test requires a valid issuer DID and will actually submit to testnet
    // Skip if no test issuer DID is configured
    const testIssuerDid = process.env.TEST_ISSUER_DID;
    if (!testIssuerDid) {
      console.warn('Skipping anchor test: TEST_ISSUER_DID not set');
      return;
    }

    // Generate a unique test asset hash
    const testAssetHash = `sha256:${Buffer.from(`test-anchor-${Date.now()}-${Math.random()}`).toString('hex').substring(0, 64)}`;
    
    console.log(`Anchoring proof for asset: ${testAssetHash} with issuer: ${testIssuerDid}`);
    
    const result = await client.anchorProof({
      type: 'pou',
      assetHash: testAssetHash,
      issuerDid: testIssuerDid,
      network: 'cheqd-testnet'
    });

    // Verify response structure
    expect(result).toHaveProperty('dlrId');
    expect(result).toHaveProperty('txHash');
    expect(result.dlrId).toBeTruthy();
    expect(result.txHash).toBeTruthy();
    
    // DLR ID should be a valid DID or resource identifier
    expect(typeof result.dlrId).toBe('string');
    expect(result.dlrId.length).toBeGreaterThan(0);
    
    // Transaction hash should be a valid hex string
    expect(typeof result.txHash).toBe('string');
    expect(result.txHash.length).toBeGreaterThan(0);
    
    console.log(`✓ Successfully anchored: DLR=${result.dlrId}, TX=${result.txHash}`);
  }); // Longer timeout for blockchain operations

  it('handles missing trust list gracefully', { timeout: 10000 }, async () => {
    if (!studioAvailable) {
      console.warn(`⚠️  Skipping test - Studio not available at ${studioUrl}`);
      return;
    }
    
    // Try to fetch a non-existent trust list
    const result = await client.getTrustList('non-existent-list');
    
    // Should return empty array, not throw
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(0);
  });
});

