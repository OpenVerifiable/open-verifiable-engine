/**
 * Integration tests for DID resolution with REAL resolver
 * 
 * Tests actual DID resolution via universal resolver.
 * Gracefully skips if resolver unavailable.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { DIDResolutionService } from '../services/did-resolution-service.js';
import { generateTestDidKey, generateAnonymousDidKey } from '../utils/did-key-generator.js';

const RESOLVER_URL = process.env.OVE_DID_RESOLVER_URL || 'https://resolver.originvault.box/1.0/identifiers/';

async function checkResolverAvailable(): Promise<boolean> {
  try {
    // Try to resolve a known DID (did:web:example.com)
    const response = await fetch(`${RESOLVER_URL}did:web:example.com`, {
      signal: AbortSignal.timeout(5000)
    });
    return response.ok || response.status === 404; // 404 is ok, means resolver is working
  } catch (error) {
    console.warn('⚠️ DID resolver not available, skipping integration tests');
    return false;
  }
}

describe('DID Resolution Integration Tests (Real Resolver)', () => {
  let resolver: DIDResolutionService;
  let resolverAvailable = false;

  beforeAll(async () => {
    resolverAvailable = await checkResolverAvailable();
    
    if (!resolverAvailable) {
      console.warn('⚠️ Skipping DID resolution integration tests - resolver not available');
      return;
    }

    resolver = new DIDResolutionService({
      resolverUrl: RESOLVER_URL
    });
  }, 10000);

  it('should resolve did:web DIDs when available', { timeout: 10000 }, async () => {
    if (!resolverAvailable) return;

    // Try to resolve a known did:web (may or may not exist)
    const result = await resolver.resolveDID('did:web:example.com');
    
    // Result should have structure (even if not found)
    expect(result).toBeDefined();
    expect(result.didDocument !== null || result.error !== null).toBe(true);
  });

  it('should handle invalid DID format', async () => {
    if (!resolverAvailable) return;

    const result = await resolver.resolveDID('not-a-did');
    
    expect(result.didDocument).toBeNull();
    expect(result.error).toBeDefined();
    expect(result.error).toContain('Invalid DID format');
  });

  it('should handle missing DID format', async () => {
    if (!resolverAvailable) return;

    const result = await resolver.resolveDID('');
    
    expect(result.didDocument).toBeNull();
    expect(result.error).toBeDefined();
  });

  it('should validate did:key format', async () => {
    // Test did:key generation (doesn't require resolver)
    const testKey = generateTestDidKey('test-seed');
    const anonymousKey = generateAnonymousDidKey();
    
    expect(testKey).toMatch(/^did:key:z/);
    expect(anonymousKey).toMatch(/^did:key:z/);
    expect(testKey.length).toBeGreaterThan(20);
    expect(anonymousKey.length).toBeGreaterThan(20);
  });

  it('should generate deterministic did:key from same seed', async () => {
    const key1 = generateTestDidKey('same-seed');
    const key2 = generateTestDidKey('same-seed');
    
    expect(key1).toBe(key2);
  });

  it('should generate different did:key from different seeds', async () => {
    const key1 = generateTestDidKey('seed-1');
    const key2 = generateTestDidKey('seed-2');
    
    expect(key1).not.toBe(key2);
  });

  it('should handle resolver network errors gracefully', { timeout: 10000 }, async () => {
    if (!resolverAvailable) return;

    // Use an invalid resolver URL to test error handling
    const badResolver = new DIDResolutionService({
      resolverUrl: 'https://invalid-resolver.example.com/1.0/identifiers/'
    });

    const result = await badResolver.resolveDID('did:web:example.com');
    
    // Should return error, not throw
    expect(result.didDocument).toBeNull();
    expect(result.error).toBeDefined();
  });
});


