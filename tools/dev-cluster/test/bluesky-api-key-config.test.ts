import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureBlueskyConnector } from '../src/lib/logto-connectors.js';
import { LogtoApiClient } from '../src/lib/logto-api.js';

describe('Bluesky Connector API Key Configuration', () => {
  let mockApiClient: LogtoApiClient;
  let mockVault: { get: (path: string, key?: string) => Promise<string | null> };
  let mockGet: ReturnType<typeof vi.fn>;
  let mockPatch: ReturnType<typeof vi.fn>;
  let mockPost: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Reset environment
    delete process.env.BLUESKY_ASSERTION_API_KEY;
    delete process.env.BLUESKY_CLIENT_METADATA_URI;
    delete process.env.BLUESKY_CLIENT_ID;
    delete process.env.BLUESKY_JWKS_URI;
    delete process.env.OVE_PUBLIC_ENDPOINT;

    // Setup mocks
    mockGet = vi.fn();
    mockPatch = vi.fn();
    mockPost = vi.fn();

    mockApiClient = {
      get: mockGet,
      patch: mockPatch,
      post: mockPost,
    } as unknown as LogtoApiClient;

    mockVault = {
      get: vi.fn(),
    };
  });

  it('should use SYSTEM_ADMIN_API_KEY when BLUESKY_ASSERTION_API_KEY not set', async () => {
    // Setup environment
    process.env.BLUESKY_CLIENT_METADATA_URI = 'https://example.com/metadata.json';
    process.env.BLUESKY_CLIENT_ID = 'https://example.com/client-id';
    process.env.BLUESKY_JWKS_URI = 'https://example.com/jwks.json';
    process.env.OVE_PUBLIC_ENDPOINT = 'https://example.com';

    // Mock Vault to return system admin API key
    const systemAdminKey = 'sys_admin_test_key_12345';
    (mockVault.get as ReturnType<typeof vi.fn>).mockResolvedValue(systemAdminKey);

    // Mock Logto API responses
    mockGet.mockResolvedValue([]); // No existing connector
    mockPost.mockResolvedValue({ id: 'connector-123' });

    await configureBlueskyConnector(mockApiClient, mockVault);

    // Verify Vault was called for SYSTEM_ADMIN_API_KEY
    expect(mockVault.get).toHaveBeenCalledWith('ove/config', 'SYSTEM_ADMIN_API_KEY');

    // Verify connector was created with assertion endpoint and API key
    expect(mockPost).toHaveBeenCalled();
    const createCall = mockPost.mock.calls[0];
    expect(createCall[0]).toBe('/connectors');
    const config = createCall[1].config;
    expect(config.assertionEndpoint).toBe('https://example.com/api/v1/bluesky/client-assertion');
    expect(config.assertionApiKey).toBe(systemAdminKey);
  });

  it('should prefer BLUESKY_ASSERTION_API_KEY over SYSTEM_ADMIN_API_KEY', async () => {
    // Setup environment with explicit API key
    process.env.BLUESKY_CLIENT_METADATA_URI = 'https://example.com/metadata.json';
    process.env.BLUESKY_CLIENT_ID = 'https://example.com/client-id';
    process.env.BLUESKY_JWKS_URI = 'https://example.com/jwks.json';
    process.env.OVE_PUBLIC_ENDPOINT = 'https://example.com';
    process.env.BLUESKY_ASSERTION_API_KEY = 'explicit_key_override';

    // Mock Vault (should not be called)
    const systemAdminKey = 'sys_admin_test_key_12345';
    (mockVault.get as ReturnType<typeof vi.fn>).mockResolvedValue(systemAdminKey);

    // Mock Logto API responses
    mockGet.mockResolvedValue([]);
    mockPost.mockResolvedValue({ id: 'connector-123' });

    await configureBlueskyConnector(mockApiClient, mockVault);

    // Verify Vault was NOT called (explicit key takes precedence)
    expect(mockVault.get).not.toHaveBeenCalled();

    // Verify connector was created with explicit API key
    expect(mockPost).toHaveBeenCalled();
    const createCall = mockPost.mock.calls[0];
    const config = createCall[1].config;
    expect(config.assertionApiKey).toBe('explicit_key_override');
  });

  it('should warn if no API key available', async () => {
    // Setup environment
    process.env.BLUESKY_CLIENT_METADATA_URI = 'https://example.com/metadata.json';
    process.env.BLUESKY_CLIENT_ID = 'https://example.com/client-id';
    process.env.BLUESKY_JWKS_URI = 'https://example.com/jwks.json';
    process.env.OVE_PUBLIC_ENDPOINT = 'https://example.com';

    // Mock Vault to return null (no key available)
    (mockVault.get as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    // Mock Logto API responses
    mockGet.mockResolvedValue([]);
    mockPost.mockResolvedValue({ id: 'connector-123' });

    // Capture console.error output
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await configureBlueskyConnector(mockApiClient, mockVault);

    // Verify warning was logged
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('No API key available for Bluesky assertion endpoint')
    );

    // Verify connector was still created (without assertion config)
    expect(mockPost).toHaveBeenCalled();
    const createCall = mockPost.mock.calls[0];
    const config = createCall[1].config;
    expect(config.assertionEndpoint).toBeUndefined();
    expect(config.assertionApiKey).toBeUndefined();

    consoleErrorSpy.mockRestore();
  });

  it('should work without vault if explicit API key is provided', async () => {
    // Setup environment with explicit API key
    process.env.BLUESKY_CLIENT_METADATA_URI = 'https://example.com/metadata.json';
    process.env.BLUESKY_CLIENT_ID = 'https://example.com/client-id';
    process.env.BLUESKY_JWKS_URI = 'https://example.com/jwks.json';
    process.env.OVE_PUBLIC_ENDPOINT = 'https://example.com';
    process.env.BLUESKY_ASSERTION_API_KEY = 'explicit_key';

    // Mock Logto API responses
    mockGet.mockResolvedValue([]);
    mockPost.mockResolvedValue({ id: 'connector-123' });

    // Call without vault (undefined)
    await configureBlueskyConnector(mockApiClient, undefined);

    // Verify connector was created with explicit API key
    expect(mockPost).toHaveBeenCalled();
    const createCall = mockPost.mock.calls[0];
    const config = createCall[1].config;
    expect(config.assertionApiKey).toBe('explicit_key');
  });

  it('should update existing connector with API key', async () => {
    // Setup environment
    process.env.BLUESKY_CLIENT_METADATA_URI = 'https://example.com/metadata.json';
    process.env.BLUESKY_CLIENT_ID = 'https://example.com/client-id';
    process.env.BLUESKY_JWKS_URI = 'https://example.com/jwks.json';
    process.env.OVE_PUBLIC_ENDPOINT = 'https://example.com';

    // Mock Vault to return system admin API key
    const systemAdminKey = 'sys_admin_test_key_12345';
    (mockVault.get as ReturnType<typeof vi.fn>).mockResolvedValue(systemAdminKey);

    // Mock existing connector
    mockGet.mockResolvedValue([
      { id: 'existing-123', connectorId: 'bluesky-web' },
    ]);
    mockPatch.mockResolvedValue({ id: 'existing-123' });

    await configureBlueskyConnector(mockApiClient, mockVault);

    // Verify connector was updated (not created)
    expect(mockPatch).toHaveBeenCalled();
    expect(mockPost).not.toHaveBeenCalled();

    // Verify update includes assertion config
    const updateCall = mockPatch.mock.calls[0];
    expect(updateCall[0]).toBe('/connectors/existing-123');
    const config = updateCall[1].config;
    expect(config.assertionEndpoint).toBe('https://example.com/api/v1/bluesky/client-assertion');
    expect(config.assertionApiKey).toBe(systemAdminKey);
  });
});



