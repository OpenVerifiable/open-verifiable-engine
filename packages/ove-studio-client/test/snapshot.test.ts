import { describe, it, expect, beforeEach } from 'vitest';
import { 
  parseSnapshot, 
  validateSnapshot, 
  isMonotonic,
  Snapshot,
  SnapshotValidator,
  createSnapshotValidator,
  sha256
} from '../src/index.js';
import { MockResolver } from '../../mock-registry/src/index.js';
import validSnapshot from './fixtures/valid-snapshot.json' with { type: 'json' };
import invalidSnapshot from './fixtures/invalid-snapshot.json' with { type: 'json' };

describe('Snapshot Parsing', () => {
  it('should parse valid snapshot', () => {
    const snapshot = parseSnapshot(validSnapshot);
    expect(snapshot.snapshotId).toBe('snapshot-001');
    expect(snapshot.snapshotNumber).toBe(1);
    expect(snapshot.siteDid).toBe('did:cheqd:test:site-001');
    expect(snapshot.resources).toHaveLength(2);
    expect(snapshot.routes).toHaveLength(2);
  });

  it('should reject invalid JSON', () => {
    expect(() => parseSnapshot(null)).toThrow('Snapshot must be an object');
    expect(() => parseSnapshot('invalid')).toThrow('Snapshot must be an object');
    expect(() => parseSnapshot([])).toThrow('Missing required field: snapshotId');
  });

  it('should reject missing required fields', () => {
    const incomplete = { snapshotId: 'test' };
    expect(() => parseSnapshot(incomplete)).toThrow('Missing required field: snapshotNumber');
  });

  it('should reject invalid field types', () => {
    const invalid = { ...validSnapshot, snapshotNumber: 'not-a-number' };
    expect(() => parseSnapshot(invalid)).toThrow('snapshotNumber must be an integer');
  });

  it('should validate resource structure', () => {
    const invalid = { ...validSnapshot, resources: [{ id: 'test' }] };
    expect(() => parseSnapshot(invalid)).toThrow("Resource at index 0 missing required 'ref' field");
  });

  it('should validate route structure', () => {
    const invalid = { ...validSnapshot, routes: [{ path: '/test' }] };
    expect(() => parseSnapshot(invalid)).toThrow("Route at index 0 missing required 'type' field");
  });
});

describe('Snapshot Validation', () => {
  it('should validate valid snapshot', async () => {
    const snapshot = parseSnapshot(validSnapshot);
    await expect(validateSnapshot(snapshot)).resolves.not.toThrow();
  });

  it('should reject invalid date format', async () => {
    const invalid = { ...validSnapshot, issued: 'not-a-date' };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow('Invalid RFC3339 date format');
  });

  it('should reject expires before issued', async () => {
    const invalid = { 
      ...validSnapshot, 
      issued: '2024-01-02T00:00:00Z',
      expires: '2024-01-01T00:00:00Z'
    };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow('expires must be after issued date');
  });

  it('should reject non-positive snapshot number', async () => {
    const invalid = { ...validSnapshot, snapshotNumber: 0 };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow('snapshotNumber must be positive');
  });

  it('should reject invalid DID format', async () => {
    const invalid = { ...validSnapshot, siteDid: 'not-a-did' };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow('siteDid must be a valid DID');
  });

  it('should reject route referencing non-existent resource', async () => {
    const invalid = { 
      ...validSnapshot, 
      routes: [{ path: '/test', type: 'PageContent', contentRef: 'non-existent' }]
    };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow("references non-existent resource 'non-existent'");
  });

  it('should reject route referencing non-existent schema', async () => {
    const invalid = { 
      ...validSnapshot, 
      routes: [{ path: '/test', type: 'NonExistentSchema', contentRef: 'home-page' }]
    };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow("references non-existent schema type 'NonExistentSchema'");
  });

  it('should reject plugins enabled for MVP', async () => {
    const invalid = { ...validSnapshot, plugins: { allowed: true } };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow('plugins.allowed must be false for MVP');
  });

  it('should reject resource without hash or sri', async () => {
    const invalid = { 
      ...validSnapshot, 
      resources: [{ id: 'test', ref: 'did:test:resource', mediaType: 'text/plain' }],
      routes: [{ path: '/test', type: 'PageContent', contentRef: 'test' }]
    };
    const snapshot = parseSnapshot(invalid);
    await expect(validateSnapshot(snapshot)).rejects.toThrow("Resource 'test' must have either hash or sri");
  });
});

describe('Monotonic Check', () => {
  it('should accept higher snapshot number', () => {
    expect(isMonotonic(2, 1)).toBe(true);
    expect(isMonotonic(10, 5)).toBe(true);
  });

  it('should reject lower or equal snapshot number', () => {
    expect(isMonotonic(1, 1)).toBe(false);
    expect(isMonotonic(1, 2)).toBe(false);
    expect(isMonotonic(0, 1)).toBe(false);
  });
});

describe('SnapshotValidator', () => {
  let validator: SnapshotValidator;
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
    validator = createSnapshotValidator({ resolver: mockResolver });
  });

  it('should validate complete snapshot successfully', async () => {
    const result = await validator.validateSnapshot(validSnapshot);
    
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.snapshot).toBeDefined();
    expect(result.details.parseSuccess).toBe(true);
    expect(result.details.validationSuccess).toBe(true);
    expect(result.details.monotonicCheckSuccess).toBe(true);
  });

  it('should fail validation for invalid snapshot', async () => {
    const result = await validator.validateSnapshot(invalidSnapshot);
    
    expect(result.success).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.snapshot).toBeUndefined();
    // The invalid snapshot can be parsed but fails validation
    expect(result.details.parseSuccess).toBe(true);
  });

  it('should detect rollback attempts', async () => {
    const result = await validator.validateSnapshot(validSnapshot, {
      lastSeenSnapshotNumber: 5
    });
    
    expect(result.success).toBe(false);
    expect(result.errors).toContain('Rollback detected: incoming 1 <= last seen 5');
    expect(result.details.monotonicCheckSuccess).toBe(false);
  });

  it('should verify proof successfully', async () => {
    const snapshot = parseSnapshot(validSnapshot);
    const isValid = await validator.verifyProof(snapshot, snapshot.siteDid);
    expect(isValid).toBe(true);
  });

  it('should fail proof verification for invalid proof', async () => {
    const invalidProofSnapshot = {
      ...validSnapshot,
      proof: { type: 'InvalidProof' }
    };
    const snapshot = parseSnapshot(invalidProofSnapshot);
    const isValid = await validator.verifyProof(snapshot, snapshot.siteDid);
    expect(isValid).toBe(false);
  });

  it('should verify hashes successfully', async () => {
    // Create a snapshot with correct hashes that match the mock resolver data
    const homeContent = 'home page content';
    const aboutContent = 'about page content';
    
    // Hash the actual string data that the mock resolver returns
    const homeHash = await sha256(new TextEncoder().encode(homeContent).buffer);
    const aboutHash = await sha256(new TextEncoder().encode(aboutContent).buffer);
    
    const snapshotWithCorrectHashes = {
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
    };
    
    const snapshot = parseSnapshot(snapshotWithCorrectHashes);
    const isValid = await validator.verifyHashes(snapshot);
    expect(isValid).toBe(true);
  });

  it('should check status list entry', async () => {
    const status = await validator.checkStatus(
      'did:cheqd:test:site-001;resource=StatusList@v1',
      'snapshot-001'
    );
    expect(['active', 'revoked']).toContain(status);
  });

  it('should return active when no status list', async () => {
    const status = await validator.checkStatus(undefined, 'snapshot-001');
    expect(status).toBe('active');
  });

  it('should perform quick validation', async () => {
    const isValid = await validator.quickValidate(validSnapshot);
    expect(isValid).toBe(true);

    const isInvalid = await validator.quickValidate(invalidSnapshot);
    expect(isInvalid).toBe(false);
  });
});

describe('SnapshotValidator Options', () => {
  let validator: SnapshotValidator;
  let mockResolver: MockResolver;

  beforeEach(() => {
    mockResolver = new MockResolver([]);
    validator = createSnapshotValidator({ resolver: mockResolver });
  });

  it('should skip hash verification when requested', async () => {
    const result = await validator.validateSnapshot(validSnapshot, {
      skipHashVerification: true
    });
    
    expect(result.details.hashVerificationSuccess).toBe(true);
  });

  it('should skip proof verification when requested', async () => {
    const result = await validator.validateSnapshot(validSnapshot, {
      skipProofVerification: true
    });
    
    expect(result.details.proofVerificationSuccess).toBe(true);
  });

  it('should skip status check when requested', async () => {
    const result = await validator.validateSnapshot(validSnapshot, {
      skipStatusCheck: true
    });
    
    expect(result.details.statusCheckSuccess).toBe(true);
  });
});
