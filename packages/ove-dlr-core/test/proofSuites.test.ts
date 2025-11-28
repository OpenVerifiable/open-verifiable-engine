import { describe, it, expect, beforeEach } from 'vitest';
import { 
  MockProofSuite, 
  Ed25519Signature2020ProofSuite, 
  JwsProofSuite,
  createDefaultProofSuite,
  createProofSuite,
  sha256,
  isValidVpStructure,
  isValidVcStructure
} from '../src/index.js';

describe('SHA-256 Hash', () => {
  it('should hash string data', async () => {
    const data = new TextEncoder().encode('test data');
    const hash = await sha256(data.buffer);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('should produce consistent hashes', async () => {
    const data = new TextEncoder().encode('consistent test');
    const hash1 = await sha256(data.buffer);
    const hash2 = await sha256(data.buffer);
    expect(hash1).toBe(hash2);
  });

  it('should produce different hashes for different data', async () => {
    const data1 = new TextEncoder().encode('test 1');
    const data2 = new TextEncoder().encode('test 2');
    const hash1 = await sha256(data1.buffer);
    const hash2 = await sha256(data2.buffer);
    expect(hash1).not.toBe(hash2);
  });
});

describe('VP Structure Validation', () => {
  it('should validate correct VP structure', () => {
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [{ type: ['VerifiableCredential'] }],
      proof: { type: 'MockProof' }
    };
    expect(isValidVpStructure(vp)).toBe(true);
  });

  it('should reject invalid VP structure', () => {
    expect(isValidVpStructure(null)).toBe(false);
    expect(isValidVpStructure({})).toBe(false);
    expect(isValidVpStructure({ type: 'VerifiablePresentation' })).toBe(false);
    expect(isValidVpStructure({ type: ['VerifiablePresentation'] })).toBe(false);
  });

  it('should reject VP without proof', () => {
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [{ type: ['VerifiableCredential'] }]
    };
    expect(isValidVpStructure(vp)).toBe(false);
  });
});

describe('VC Structure Validation', () => {
  it('should validate correct VC structure', () => {
    const vc = {
      type: ['VerifiableCredential'],
      credentialSubject: { id: 'did:test:subject' },
      issuer: 'did:test:issuer'
    };
    expect(isValidVcStructure(vc)).toBe(true);
  });

  it('should reject invalid VC structure', () => {
    expect(isValidVcStructure(null)).toBe(false);
    expect(isValidVcStructure({})).toBe(false);
    expect(isValidVcStructure({ type: 'VerifiableCredential' })).toBe(false);
    expect(isValidVcStructure({ type: ['VerifiableCredential'] })).toBe(false);
  });

  it('should reject VC without required fields', () => {
    const vc = {
      type: ['VerifiableCredential'],
      credentialSubject: { id: 'did:test:subject' }
      // Missing issuer
    };
    expect(isValidVcStructure(vc)).toBe(false);
  });
});

describe('MockProofSuite', () => {
  let proofSuite: MockProofSuite;

  beforeEach(() => {
    proofSuite = new MockProofSuite();
  });

  it('should verify valid VP', async () => {
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [{ type: ['VerifiableCredential'] }],
      proof: {
        type: 'MockProof2024',
        verificationMethod: 'did:test:issuer#key-1'
      }
    };
    
    const isValid = await proofSuite.verifyVp(vp, 'did:test:issuer');
    expect(isValid).toBe(true);
  });

  it('should reject VP with invalid structure', async () => {
    const vp = { type: 'InvalidVP' };
    const isValid = await proofSuite.verifyVp(vp, 'did:test:issuer');
    expect(isValid).toBe(false);
  });

  it('should reject VP with missing proof fields', async () => {
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [{ type: ['VerifiableCredential'] }],
      proof: { type: 'MockProof2024' } // Missing verificationMethod
    };
    
    const isValid = await proofSuite.verifyVp(vp, 'did:test:issuer');
    expect(isValid).toBe(false);
  });

  it('should reject VP with mismatched DID', async () => {
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [{ type: ['VerifiableCredential'] }],
      proof: {
        type: 'MockProof2024',
        verificationMethod: 'did:test:issuer#key-1'
      }
    };
    
    const isValid = await proofSuite.verifyVp(vp, 'did:test:different');
    expect(isValid).toBe(false);
  });

  it('should verify valid VC', async () => {
    const vc = {
      type: ['VerifiableCredential'],
      credentialSubject: { id: 'did:test:subject' },
      issuer: 'did:test:issuer'
    };
    
    const isValid = await proofSuite.verifyVc(vc);
    expect(isValid).toBe(true);
  });

  it('should reject invalid VC', async () => {
    const vc = { type: 'InvalidVC' };
    const isValid = await proofSuite.verifyVc(vc);
    expect(isValid).toBe(false);
  });

  it('should hash data', async () => {
    const data = new TextEncoder().encode('test');
    const hash = await proofSuite.sha256(data.buffer);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('Ed25519Signature2020ProofSuite', () => {
  let proofSuite: Ed25519Signature2020ProofSuite;

  beforeEach(() => {
    proofSuite = new Ed25519Signature2020ProofSuite();
  });

  it('should throw error for VP verification (not implemented)', async () => {
    const vp = { type: ['VerifiablePresentation'] };
    await expect(proofSuite.verifyVp(vp, 'did:test:issuer'))
      .rejects.toThrow('Ed25519Signature2020 verification not yet implemented');
  });

  it('should throw error for VC verification (not implemented)', async () => {
    const vc = { type: ['VerifiableCredential'] };
    await expect(proofSuite.verifyVc(vc))
      .rejects.toThrow('Ed25519Signature2020 verification not yet implemented');
  });

  it('should hash data', async () => {
    const data = new TextEncoder().encode('test');
    const hash = await proofSuite.sha256(data.buffer);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('JwsProofSuite', () => {
  let proofSuite: JwsProofSuite;

  beforeEach(() => {
    proofSuite = new JwsProofSuite();
  });

  it('should throw error for VP verification (not implemented)', async () => {
    const vp = { type: ['VerifiablePresentation'] };
    await expect(proofSuite.verifyVp(vp, 'did:test:issuer'))
      .rejects.toThrow('JWS verification not yet implemented');
  });

  it('should throw error for VC verification (not implemented)', async () => {
    const vc = { type: ['VerifiableCredential'] };
    await expect(proofSuite.verifyVc(vc))
      .rejects.toThrow('JWS verification not yet implemented');
  });

  it('should hash data', async () => {
    const data = new TextEncoder().encode('test');
    const hash = await proofSuite.sha256(data.buffer);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('Proof Suite Factory', () => {
  it('should create default proof suite', () => {
    const suite = createDefaultProofSuite();
    expect(suite).toBeInstanceOf(MockProofSuite);
  });

  it('should create proof suite by type', () => {
    const mockSuite = createProofSuite('mock');
    expect(mockSuite).toBeInstanceOf(MockProofSuite);

    const ed25519Suite = createProofSuite('ed25519');
    expect(ed25519Suite).toBeInstanceOf(Ed25519Signature2020ProofSuite);

    const jwsSuite = createProofSuite('jws');
    expect(jwsSuite).toBeInstanceOf(JwsProofSuite);
  });

  it('should throw error for unknown proof suite type', () => {
    expect(() => createProofSuite('unknown' as any))
      .toThrow('Unknown proof suite type: unknown');
  });
});
