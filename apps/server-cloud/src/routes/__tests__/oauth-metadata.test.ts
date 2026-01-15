// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerOAuthMetadataRoutes } from '../oauth-metadata.js';

// Mock the config module
vi.mock('../../config.js', () => ({
  getConfig: vi.fn(),
}));

// Mock the bluesky-key-service module
vi.mock('../../services/bluesky-key-service.js', () => ({
  getJWKS: vi.fn().mockResolvedValue({
    keys: [
      {
        kty: 'EC',
        kid: 'test-kid',
        use: 'sig',
        crv: 'P-256',
        x: 'test-x',
        y: 'test-y',
      },
    ],
  }),
}));

describe('OAuth Metadata Routes', () => {
  let app: FastifyInstance;
  let mockGetConfig: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    app = Fastify();
    
    // Register swagger (required by some routes)
    await app.register((await import('@fastify/swagger')).default, {
      openapi: {
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      },
    });

    // Setup environment
    process.env.OVE_PUBLIC_ENDPOINT = 'https://test.ngrok.app';
    process.env.NODE_ENV = 'test';

    // Get the mocked getConfig function
    const configModule = await import('../../config.js');
    mockGetConfig = vi.mocked(configModule.getConfig);

    // Default mock behavior
    mockGetConfig.mockImplementation(async (key: string) => {
      if (key === 'BLUESKY_SCOPE') return 'atproto transition:generic';
      if (key === 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') return 'private_key_jwt';
      if (key === 'BLUESKY_JWKS_URI') return 'https://test.ngrok.app/.well-known/jwks.json';
      return undefined;
    });

    await registerOAuthMetadataRoutes(app);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
    delete process.env.OVE_PUBLIC_ENDPOINT;
  });

  describe('GET /client-id', () => {
    it('should return client ID as plain text', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/client-id',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
      expect(response.body).toBe('https://test.ngrok.app/client-id');
    });

    it('should use BLUESKY_CLIENT_ID env var if set', async () => {
      mockGetConfig.mockImplementation(async (key: string) => {
        if (key === 'BLUESKY_CLIENT_ID') return 'https://custom.client.id';
        if (key === 'BLUESKY_SCOPE') return 'atproto transition:generic';
        if (key === 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') return 'private_key_jwt';
        if (key === 'BLUESKY_JWKS_URI') return 'https://test.ngrok.app/.well-known/jwks.json';
        return undefined;
      });

      // Re-register routes with new mock
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/client-id',
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toBe('https://custom.client.id');
    });

    it('should use BLUESKY_CLIENT_METADATA_URI as fallback', async () => {
      mockGetConfig.mockImplementation(async (key: string) => {
        if (key === 'BLUESKY_CLIENT_METADATA_URI') return 'https://metadata.uri';
        if (key === 'BLUESKY_SCOPE') return 'atproto transition:generic';
        if (key === 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') return 'private_key_jwt';
        if (key === 'BLUESKY_JWKS_URI') return 'https://test.ngrok.app/.well-known/jwks.json';
        return undefined;
      });

      // Re-register routes with new mock
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/client-id',
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toBe('https://metadata.uri');
    });

    it('should handle errors gracefully', async () => {
      mockGetConfig.mockRejectedValueOnce(new Error('Config error'));

      // Re-register routes with error mock
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/client-id',
      });

      expect(response.statusCode).toBe(500);
      expect(response.body).toBe('Internal Server Error');
    });
  });

  describe('GET /.well-known/oauth-client-metadata.json', () => {
    it('should return valid OAuth client metadata', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-client-metadata.json',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('client_id');
      expect(body).toHaveProperty('redirect_uris');
      expect(body).toHaveProperty('token_endpoint_auth_method', 'private_key_jwt');
      expect(body).toHaveProperty('jwks_uri');
      expect(body).toHaveProperty('token_endpoint_auth_signing_alg', 'ES256');
    });

    it('should include client_id in metadata', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-client-metadata.json',
      });

      const body = JSON.parse(response.body);
      expect(body.client_id).toBe('https://test.ngrok.app/client-id');
    });

    it('should return 500 when jwks_uri is missing for private_key_jwt', async () => {
      mockGetConfig.mockImplementation(async (key: string) => {
        if (key === 'BLUESKY_SCOPE') return 'atproto transition:generic';
        if (key === 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') return 'private_key_jwt';
        if (key === 'BLUESKY_CLIENT_ID') return 'https://test.ngrok.app/.well-known/oauth-client-metadata.json';
        if (key === 'BLUESKY_JWKS_URI') return null; // missing
        return undefined;
      });

      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-client-metadata.json',
      });

      expect(response.statusCode).toBe(500);
      expect(JSON.parse(response.body)).toMatchObject({
        error: 'JWKS URI required for private_key_jwt but not configured',
      });
    });

    it('should include jwks_uri from Vault when present', async () => {
      mockGetConfig.mockImplementation(async (key: string) => {
        if (key === 'BLUESKY_SCOPE') return 'atproto transition:generic';
        if (key === 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') return 'private_key_jwt';
        if (key === 'BLUESKY_CLIENT_ID')
          return 'https://test.ngrok.app/.well-known/oauth-client-metadata.json';
        if (key === 'BLUESKY_JWKS_URI')
          return 'https://custom.test/.well-known/jwks.json';
        return undefined;
      });

      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-client-metadata.json',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.jwks_uri).toBe('https://custom.test/.well-known/jwks.json');
      expect(body.token_endpoint_auth_method).toBe('private_key_jwt');
    });
  });

  describe('GET /.well-known/jwks.json', () => {
    it('should return JWKS with public keys', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/jwks.json',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('keys');
      expect(Array.isArray(body.keys)).toBe(true);
      expect(body.keys.length).toBeGreaterThan(0);
    });

    it('should return empty keys array if no keys available', async () => {
      // Mock getJWKS to return empty keys
      const blueskyKeyService = await import('../../services/bluesky-key-service.js');
      vi.mocked(blueskyKeyService.getJWKS).mockResolvedValueOnce({ keys: [] });

      // Re-register routes
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });
      await registerOAuthMetadataRoutes(app);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/jwks.json',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('keys');
      expect(Array.isArray(body.keys)).toBe(true);
      expect(body.keys.length).toBe(0);
    });
  });
});


