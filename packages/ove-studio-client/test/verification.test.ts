import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  verifyContentHash,
  verifyResourceIntegrity,
  verifySnapshotHashes,
  verifySnapshotProof,
  checkStatusListEntry,
  VerificationResult,
  sha256
} from '../src/index.js';
import { MockResolver } from '../../mock-registry/src/index.js';
import { MockProofSuite } from '../src/proofSuites.js';
import validSnapshot from './fixtures/valid-snapshot.json' with { type: 'json' };

// Mock fetch for SRI tests
global.fetch = vi.fn();

describe('Content Hash Verification', () => {
  it('should verify correct hash for string data', async () => {
    const data = 'test content';
    // Use a real hash for testing
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data).buffer;
    const actualHash = await sha256(dataBuffer);
    
    const isValid = await verifyContentHash(data, actualHash);
    expect(isValid).toBe(true);
  });

  it('should verify correct hash for ArrayBuffer data', async () => {
    const data = new TextEncoder().encode('test content').buffer;
    const actualHash = await sha256(data);
    
    const isValid = await verifyContentHash(data, actualHash);
    expect(isValid).toBe(true);
  });

  it('should reject incorrect hash', async () => {
    const data = 'test content';
    const expectedHash = 'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456';
    
    const isValid = await verifyContentHash(data, expectedHash);
    expect(isValid).toBe(false);
  });

  it('should handle case insensitive hash comparison', async () => {
    const data = 'test content';
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data).buffer;
    const actualHash = await sha256(dataBuffer);
    const expectedHash = actualHash.toUpperCase();
    
    const isValid = await verifyContentHash(data, expectedHash);
    expect(isValid).toBe(true);
  });
});

describe('Resource Integrity Verification', () => {
  it('should verify resource with hash', async () => {
    const data = 'test content';
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data).buffer;
    const actualHash = await sha256(dataBuffer);
    
    const resource = {
      id: 'test-resource',
      ref: 'did:test:resource',
      hash: actualHash
    };

    const result = await verifyResourceIntegrity(resource, data);
    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('should verify resource with SRI', async () => {
    const data = 'test content';
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data).buffer;
    const hash = await sha256(dataBuffer);
    const sriHash = btoa(
      hash.match(/.{2}/g)!
        .map(byte => String.fromCharCode(parseInt(byte, 16)))
        .join('')
    );
    
    const resource = {
      id: 'test-resource',
      ref: 'https://example.com/resource.js',
      sri: `sha256-${sriHash}`
    };

    // Mock fetch to return content
    (global.fetch as any).mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(dataBuffer)
    });

    const result = await verifyResourceIntegrity(resource, data, resource.ref);
    expect(result.success).toBe(true);
  });

  it('should reject resource without hash or SRI', async () => {
    const resource = {
      id: 'test-resource',
      ref: 'did:test:resource'
    };

    const result = await verifyResourceIntegrity(resource, 'test content');
    expect(result.success).toBe(false);
    expect(result.error).toContain('must have either hash or sri');
  });

  it('should reject resource with hash mismatch', async () => {
    const resource = {
      id: 'test-resource',
      ref: 'did:test:resource',
      hash: 'expected-hash'
    };

    const result = await verifyResourceIntegrity(resource, 'test content');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Hash mismatch');
  });
});

describe('Snapshot Hash Verification', () => {
  let mockResolver: MockResolver;

  beforeEach(() => {
    mockResolver = new MockResolver([
      { 
        uri: 'did:cheqd:test:site-001;resource=page-home', 
        data: 'home page content',
        contentType: 'text/plain'
      },
      { 
        uri: 'did:cheqd:test:site-001;resource=page-about', 
        data: 'about page content',
        contentType: 'text/plain'
      }
    ]);
  });

  it('should verify all snapshot hashes successfully', async () => {
    // Create a snapshot with correct hashes
    const homeContent = 'home page content';
    const aboutContent = 'about page content';
    
    const homeHash = await sha256(new TextEncoder().encode(homeContent).buffer);
    const aboutHash = await sha256(new TextEncoder().encode(aboutContent).buffer);
    
    const snapshot = {
      ...validSnapshot,
      resources: [
        {
          id: 'home-page',
          ref: 'did:cheqd:test:site-001;resource=page-home',
          hash: homeHash
        },
        {
          id: 'about-page',
          ref: 'did:cheqd:test:site-001;resource=page-about',
          hash: aboutHash
        }
      ]
    } as any;
    
    const results = await verifySnapshotHashes(snapshot, mockResolver);
    
    expect(results).toHaveLength(2);
    expect(results.every(r => r.success)).toBe(true);
  });

  it('should fail verification for hash mismatch', async () => {
    const snapshot = validSnapshot as any;
    const results = await verifySnapshotHashes(snapshot, mockResolver);
    
    expect(results.some(r => !r.success)).toBe(true);
  });

  it('should handle resolver errors', async () => {
    const failingResolver = new MockResolver([]); // Empty resolver will fail
    
    const snapshot = validSnapshot as any;
    const results = await verifySnapshotHashes(snapshot, failingResolver);
    
    expect(results.every(r => !r.success)).toBe(true);
    expect(results.every(r => r.error?.includes('Failed to resolve resource'))).toBe(true);
  });
});

describe('Snapshot Proof Verification', () => {
  let proofSuite: MockProofSuite;

  beforeEach(() => {
    proofSuite = new MockProofSuite();
  });

  it('should verify valid snapshot proof', async () => {
    const snapshot = validSnapshot as any;
    const result = await verifySnapshotProof(snapshot, snapshot.siteDid, proofSuite);
    
    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('should reject snapshot without proof', async () => {
    const snapshot = { ...validSnapshot, proof: undefined } as any;
    const result = await verifySnapshotProof(snapshot, snapshot.siteDid, proofSuite);
    
    expect(result.success).toBe(false);
    expect(result.error).toContain('Snapshot has no proof');
  });

  it('should reject snapshot with invalid proof', async () => {
    const snapshot = { 
      ...validSnapshot, 
      proof: { type: 'InvalidProof' } 
    } as any;
    const result = await verifySnapshotProof(snapshot, snapshot.siteDid, proofSuite);
    
    expect(result.success).toBe(false);
    expect(result.error).toContain('Proof verification failed');
  });

  it('should handle proof verification errors', async () => {
    const errorProofSuite = {
      verifyVp: vi.fn().mockRejectedValue(new Error('Verification error'))
    } as any;

    const snapshot = validSnapshot as any;
    const result = await verifySnapshotProof(snapshot, snapshot.siteDid, errorProofSuite);
    
    expect(result.success).toBe(false);
    expect(result.error).toContain('Proof verification error');
  });
});

describe('Status List Entry Check', () => {
  let mockResolver: MockResolver;

  beforeEach(() => {
    // Create a mock status list with encoded bit array
    const statusList = {
      credentialSubject: {
        encodedList: btoa('\x80\x00') // First bit set (index 0 = revoked)
      }
    };

    mockResolver = new MockResolver([
      { 
        uri: 'did:cheqd:test:site-001;resource=StatusList@v1', 
        data: statusList,
        contentType: 'application/json'
      }
    ]);
  });

  it('should return active for non-revoked entry', async () => {
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      '1', // Index 1 (not set in bit array)
      mockResolver
    );
    
    expect(status).toBe('active');
  });

  it('should return revoked for revoked entry', async () => {
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      '0', // Index 0 (set in bit array)
      mockResolver
    );
    
    expect(status).toBe('revoked');
  });

  it('should return active when no status list', async () => {
    const status = await checkStatusListEntry(undefined, '0', mockResolver);
    expect(status).toBe('active');
  });

  it('should return active for out-of-range index', async () => {
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      '100', // Index out of range
      mockResolver
    );
    
    expect(status).toBe('active');
  });

  it('should return active on resolver error', async () => {
    const failingResolver = new MockResolver([]);
    
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      '0',
      failingResolver
    );
    
    expect(status).toBe('active');
  });

  it('should handle invalid status list format', async () => {
    const invalidResolver = new MockResolver([
      { 
        uri: 'did:cheqd:test:site-001;resource=StatusList@v1', 
        data: { invalid: 'format' },
        contentType: 'application/json'
      }
    ]);
    
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      '0',
      invalidResolver
    );
    
    expect(status).toBe('active');
  });

  it('should handle invalid entry ID', async () => {
    const status = await checkStatusListEntry(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      'not-a-number',
      mockResolver
    );
    
    expect(status).toBe('active');
  });
});
