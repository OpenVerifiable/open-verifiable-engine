import { describe, it, expect } from 'vitest';
import { createDefaultMockResolver } from '../src/index.js';

describe('Logo DLR Resolution', () => {
  it('should resolve the OpenVerifiable logo from DLR', async () => {
    const resolver = createDefaultMockResolver();
    
    const logoResource = await resolver.resolve('did:cheqd:testnet:asset-registry#openverifiable-logo');
    
    expect(logoResource).toBeDefined();
    expect(logoResource.contentType).toBe('image/png');
    expect(logoResource.data).toBeDefined();
    expect(typeof logoResource.data).toBe('string'); // Should be a URL string
  });

  it('should throw error for non-existent logo', async () => {
    const resolver = createDefaultMockResolver();
    
    await expect(
      resolver.resolve('did:cheqd:testnet:asset-registry#non-existent-logo')
    ).rejects.toThrow('MockResolver: not found');
  });
});
