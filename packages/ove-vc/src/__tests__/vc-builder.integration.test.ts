/**
 * Integration tests for VcBuilder
 * 
 * Tests:
 * - DID method conversion for Studio compatibility
 * - Issuer DID validation
 * - Subject DID handling (did:peer, did:key, did:cheqd, etc.)
 * - VC creation with various DID types
 * 
 * These tests verify that the VcBuilder correctly handles different DID methods
 * and converts them appropriately for Studio API compatibility.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { VcBuilder } from '../vc-builder.js';

describe('VcBuilder Integration Tests', () => {
  let vcBuilder: VcBuilder;

  beforeAll(() => {
    vcBuilder = new VcBuilder();
  });

  it('should convert did:peer to did:key for Studio compatibility', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidPeer = 'did:peer:2.Ez6LSqP1gN1UTBnb59Z8e2LwffKWnAW6kn7Ji7b6Q2QhL7mMi.Vz6MknSnB5XD9n6qsXmUPgtWbWma31cJwF9tRs1mHVosuK9TF';
    
    const vc = vcBuilder.createPoU(
      'a'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      10,                  // trustPoints
      undefined,           // evidenceRef
      [],                  // publicRiskFlags
      subjectDidPeer       // subjectDid
    );

    // Should convert did:peer to did:key
    expect(vc.credentialSubject.id).not.toBe(subjectDidPeer);
    expect(vc.credentialSubject.id).toMatch(/^did:key:z/);
    
    // Issuer should remain unchanged
    expect(vc.issuer).toBe(issuerDid);
  });

  it('should preserve did:key subjects without conversion', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidKey = 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK';
    
    const vc = vcBuilder.createPoU(
      'b'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidKey        // subjectDid
    );

    // Should preserve did:key as-is
    expect(vc.credentialSubject.id).toBe(subjectDidKey);
  });

  it('should preserve did:cheqd subjects without conversion', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidCheqd = 'did:cheqd:testnet:test-subject';
    
    const vc = vcBuilder.createPoU(
      'c'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidCheqd      // subjectDid
    );

    // Should preserve did:cheqd as-is
    expect(vc.credentialSubject.id).toBe(subjectDidCheqd);
  });

  it('should preserve did:web subjects without conversion', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidWeb = 'did:web:example.com';
    
    const vc = vcBuilder.createPoU(
      'd'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidWeb        // subjectDid
    );

    // Should preserve did:web as-is
    expect(vc.credentialSubject.id).toBe(subjectDidWeb);
  });

  it('should preserve did:ethr subjects without conversion', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidEthr = 'did:ethr:0x1234567890abcdef';
    
    const vc = vcBuilder.createPoU(
      'e'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidEthr       // subjectDid
    );

    // Should preserve did:ethr as-is
    expect(vc.credentialSubject.id).toBe(subjectDidEthr);
  });

  it('should generate did:key from non-DID subject strings', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectUserId = 'user-123';
    
    const vc = vcBuilder.createPoU(
      'f'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectUserId        // subjectDid
    );

    // Should generate did:key from userId
    expect(vc.credentialSubject.id).toMatch(/^did:key:z/);
    expect(vc.credentialSubject.id).not.toBe(subjectUserId);
  });

  it('should use anonymous did:key when no subjectDid provided', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    
    const vc = vcBuilder.createPoU(
      'g'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid            // issuerDid
      // No subjectDid provided
    );

    // Should generate anonymous did:key
    expect(vc.credentialSubject.id).toMatch(/^did:key:z/);
  });

  it('should generate deterministic did:key for same did:peer', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const subjectDidPeer = 'did:peer:2.Ez6LSqP1gN1UTBnb59Z8e2LwffKWnAW6kn7Ji7b6Q2QhL7mMi.Vz6MknSnB5XD9n6qsXmUPgtWbWma31cJwF9tRs1mHVosuK9TF';
    
    const vc1 = vcBuilder.createPoU(
      'h'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidPeer       // subjectDid
    );

    const vc2 = vcBuilder.createPoU(
      'i'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      subjectDidPeer       // subjectDid
    );

    // Should generate the same did:key for the same did:peer
    expect(vc1.credentialSubject.id).toBe(vc2.credentialSubject.id);
    expect(vc1.credentialSubject.id).toMatch(/^did:key:z/);
  });

  it('should include all required PoU fields in VC', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const assetHash = 'j'.repeat(64);
    
    const vc = vcBuilder.createPoU(
      assetHash,           // assetHash
      'image/png',         // mediaType
      2000,                // size
      issuerDid,           // issuerDid
      15,                  // trustPoints
      undefined,           // evidenceRef
      ['ai_generated'],    // publicRiskFlags
      'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK'  // subjectDid
    );

    // Verify VC structure
    expect(vc['@context']).toContain('https://www.w3.org/2018/credentials/v1');
    expect(vc.type).toContain('VerifiableCredential');
    expect(vc.type).toContain('PoUCredential');
    expect(vc.issuer).toBe(issuerDid);
    expect(vc.credentialSubject.id).toMatch(/^did:key:z/);
    expect(vc.credentialSubject.assetSha256).toBe(assetHash);
    expect(vc.credentialSubject.mediaType).toBe('image/png');
    expect(vc.credentialSubject.size).toBe(2000);
    expect(vc.credentialSubject.trustPoints).toBe(15);
    expect(vc.credentialSubject.riskFlags).toEqual(['ai_generated']);
    expect(vc.issuanceDate).toBeDefined();
    expect(vc.validFrom).toBeDefined();
    expect(vc.id).toMatch(/^urn:uuid:/);
  });

  it('should handle multiple different did:peer DIDs correctly', async () => {
    const issuerDid = 'did:cheqd:testnet:test-issuer';
    const peerDid1 = 'did:peer:2.Ez6LSqP1gN1UTBnb59Z8e2LwffKWnAW6kn7Ji7b6Q2QhL7mMi.Vz6MknSnB5XD9n6qsXmUPgtWbWma31cJwF9tRs1mHVosuK9TF';
    const peerDid2 = 'did:peer:2.Ez6LSqDekmjh8jpiNQrnea66MDotjGCPzXTFZmWNF6VBEMNxk.Vz6MkqsRt1J7GZ3a39DM1e3NA5K8LWJDNZiPNj8pEuu69RJL9';
    
    const vc1 = vcBuilder.createPoU(
      'k'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      peerDid1             // subjectDid
    );

    const vc2 = vcBuilder.createPoU(
      'l'.repeat(64),      // assetHash
      'image/png',         // mediaType
      1000,                // size
      issuerDid,           // issuerDid
      undefined,           // trustPoints
      undefined,           // evidenceRef
      undefined,           // publicRiskFlags
      peerDid2             // subjectDid
    );

    // Should generate different did:keys for different did:peer DIDs
    expect(vc1.credentialSubject.id).not.toBe(vc2.credentialSubject.id);
    expect(vc1.credentialSubject.id).toMatch(/^did:key:z/);
    expect(vc2.credentialSubject.id).toMatch(/^did:key:z/);
  });
});

