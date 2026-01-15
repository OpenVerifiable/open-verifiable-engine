import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { LogtoApiClient, getAccessToken, waitForLogto } from '../src/lib/logto-api.js';

function mockJsonResponse(
  body: any,
  opts?: { ok?: boolean; status?: number; contentType?: string }
): any {
  const ok = opts?.ok ?? true;
  const status = opts?.status ?? (ok ? 200 : 400);
  const contentType = opts?.contentType ?? 'application/json';
  return {
    ok,
    status,
    headers: {
      get: (k: string) => (k.toLowerCase() === 'content-type' ? contentType : null),
    },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

describe('logto-api helpers (unit)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('getAccessToken should POST client_credentials and return access_token', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      mockJsonResponse({ access_token: 'token-123' }, { ok: true, status: 200 })
    );
    global.fetch = mockFetch as any;

    const token = await getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001');
    expect(token).toBe('token-123');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:3001/oidc/token');
    expect(init.method).toBe('POST');
  });

  it('getAccessToken should throw on non-OK responses', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      mockJsonResponse({ error: 'invalid_client' }, { ok: false, status: 400 })
    );
    global.fetch = mockFetch as any;

    await expect(
      getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001')
    ).rejects.toThrow(/Failed to get access token: 400/);
  });

  it('waitForLogto should return once oidc discovery is reachable', async () => {
    const mockFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValueOnce(mockJsonResponse({ issuer: 'x' }, { ok: true, status: 200 }));
    global.fetch = mockFetch as any;

    await waitForLogto('http://localhost:3001', 2);
    expect(mockFetch).toHaveBeenCalled();
  });
});

describe('LogtoApiClient (unit)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('should call the management API with Authorization header', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      mockJsonResponse([{ id: 'r1' }], { ok: true, status: 200 })
    );
    global.fetch = mockFetch as any;

    const client = new LogtoApiClient('http://localhost:3001');
    client.setAccessToken('token-abc');
    const resources = await client.get('/resources');

    expect(Array.isArray(resources)).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:3001/api/resources');
    expect(init.headers.Authorization).toBe('Bearer token-abc');
  });
});

