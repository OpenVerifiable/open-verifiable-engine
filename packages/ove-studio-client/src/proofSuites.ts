/**
 * Proof suites for VP verification per REG-0006
 * Minimal Protocols & Proof Suites (MVP)
 */

export interface ProofSuite {
  // Verify VP and extract normalized payload for audit
  verifyVp: (vp: unknown, did: string) => Promise<boolean>;

  // Verify VC (if per-page credentials used)
  verifyVc: (vc: unknown) => Promise<boolean>;

  // Hash utilities
  sha256: (data: ArrayBuffer) => Promise<string>; // hex
}

/**
 * SHA-256 hash utility
 */
export async function sha256(data: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    // Browser environment
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = new Uint8Array(hashBuffer);
    return Array.from(hashArray)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } else if (typeof require !== 'undefined') {
    // Node.js environment
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(new Uint8Array(data)).digest('hex');
  } else {
    throw new Error('SHA-256 not available in this environment');
  }
}

/**
 * Basic VP structure validation
 */
export function isValidVpStructure(vp: unknown): boolean {
  if (!vp || typeof vp !== 'object') {
    return false;
  }

  const vpObj = vp as Record<string, unknown>;
  
  // Check required VP fields
  if (!Array.isArray(vpObj.type) || !vpObj.type.includes('VerifiablePresentation')) {
    return false;
  }

  if (!Array.isArray(vpObj.verifiableCredential)) {
    return false;
  }

  if (!vpObj.proof || typeof vpObj.proof !== 'object') {
    return false;
  }

  return true;
}

/**
 * Basic VC structure validation
 */
export function isValidVcStructure(vc: unknown): boolean {
  if (!vc || typeof vc !== 'object') {
    return false;
  }

  const vcObj = vc as Record<string, unknown>;
  
  // Check required VC fields
  if (!Array.isArray(vcObj.type) || !vcObj.type.includes('VerifiableCredential')) {
    return false;
  }

  if (!vcObj.credentialSubject || typeof vcObj.credentialSubject !== 'object') {
    return false;
  }

  if (!vcObj.issuer || typeof vcObj.issuer !== 'string') {
    return false;
  }

  return true;
}

/**
 * Mock proof suite for development/testing
 * In production, this would be replaced with actual cryptographic verification
 */
export class MockProofSuite implements ProofSuite {
  async verifyVp(vp: unknown, did: string): Promise<boolean> {
    // Basic structure validation
    if (!isValidVpStructure(vp)) {
      return false;
    }

    const vpObj = vp as Record<string, unknown>;
    const proof = vpObj.proof as Record<string, unknown>;

    // Mock verification: check if proof has required fields
    if (!proof.type || !proof.verificationMethod) {
      return false;
    }

    // Mock: verify that verificationMethod contains the expected DID
    const verificationMethod = proof.verificationMethod as string;
    if (!verificationMethod.includes(did)) {
      return false;
    }

    return true;
  }

  async verifyVc(vc: unknown): Promise<boolean> {
    return isValidVcStructure(vc);
  }

  async sha256(data: ArrayBuffer): Promise<string> {
    return sha256(data);
  }
}

/**
 * Ed25519Signature2020 proof suite (placeholder for future implementation)
 * This would integrate with a proper Data Integrity library
 */
export class Ed25519Signature2020ProofSuite implements ProofSuite {
  async verifyVp(vp: unknown, did: string): Promise<boolean> {
    // TODO: Implement actual Ed25519Signature2020 verification
    // This would use a library like @digitalbazaar/ed25519-signature-2020
    throw new Error('Ed25519Signature2020 verification not yet implemented');
  }

  async verifyVc(vc: unknown): Promise<boolean> {
    // TODO: Implement actual Ed25519Signature2020 verification
    throw new Error('Ed25519Signature2020 verification not yet implemented');
  }

  async sha256(data: ArrayBuffer): Promise<string> {
    return sha256(data);
  }
}

/**
 * JWS proof suite (placeholder for future implementation)
 * This would integrate with a proper JWS library
 */
export class JwsProofSuite implements ProofSuite {
  async verifyVp(vp: unknown, did: string): Promise<boolean> {
    // TODO: Implement actual JWS verification
    // This would use a library like jose or similar
    throw new Error('JWS verification not yet implemented');
  }

  async verifyVc(vc: unknown): Promise<boolean> {
    // TODO: Implement actual JWS verification
    throw new Error('JWS verification not yet implemented');
  }

  async sha256(data: ArrayBuffer): Promise<string> {
    return sha256(data);
  }
}

/**
 * Default proof suite factory
 * Returns MockProofSuite for development, will be replaced with Ed25519Signature2020 in production
 */
export function createDefaultProofSuite(): ProofSuite {
  return new MockProofSuite();
}

/**
 * Create proof suite by type
 */
export function createProofSuite(type: 'mock' | 'ed25519' | 'jws'): ProofSuite {
  switch (type) {
    case 'mock':
      return new MockProofSuite();
    case 'ed25519':
      return new Ed25519Signature2020ProofSuite();
    case 'jws':
      return new JwsProofSuite();
    default:
      throw new Error(`Unknown proof suite type: ${type}`);
  }
}
