import { getSharedResolver, resetResolver } from '../resolver';
import { createDefaultMockResolver } from '@open-verifiable/mock-registry';

// Mock the mock registry
jest.mock('@open-verifiable/mock-registry', () => ({
  createDefaultMockResolver: jest.fn(),
}));

const mockCreateDefaultMockResolver = createDefaultMockResolver as jest.MockedFunction<typeof createDefaultMockResolver>;

describe('Shared Resolver', () => {
  const mockResolver = {
    resolve: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateDefaultMockResolver.mockReturnValue(mockResolver as any);
    resetResolver(); // Reset the singleton
  });

  it('should create a resolver instance on first call', () => {
    const resolver = getSharedResolver();
    
    expect(mockCreateDefaultMockResolver).toHaveBeenCalledTimes(1);
    expect(resolver).toBe(mockResolver);
  });

  it('should return the same resolver instance on subsequent calls', () => {
    const resolver1 = getSharedResolver();
    const resolver2 = getSharedResolver();
    
    expect(mockCreateDefaultMockResolver).toHaveBeenCalledTimes(1);
    expect(resolver1).toBe(resolver2);
  });

  it('should be able to resolve the logo from DLR', async () => {
    const mockLogoUrl = 'https://example.com/logo.png';
    mockResolver.resolve.mockResolvedValue({
      data: mockLogoUrl,
      contentType: 'image/png',
    });

    const resolver = getSharedResolver();
    const result = await resolver.resolve('did:cheqd:testnet:asset-registry#openverifiable-logo');
    
    expect(result.data).toBe(mockLogoUrl);
    expect(result.contentType).toBe('image/png');
  });

  it('should handle resolver errors gracefully', async () => {
    const errorMessage = 'Resource not found';
    mockResolver.resolve.mockRejectedValue(new Error(errorMessage));

    const resolver = getSharedResolver();
    
    await expect(
      resolver.resolve('did:cheqd:testnet:asset-registry#openverifiable-logo')
    ).rejects.toThrow(errorMessage);
  });
});
