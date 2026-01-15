// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { registerIdentityRoutes } from '../identity.js';
import type { PostgresAdapter } from '@ove/storage';

// Mock the unifiedAuth middleware
vi.mock('../../middleware/unified-auth.js', () => ({
  unifiedAuth: vi.fn(),
}));

// Mock fetch globally
global.fetch = vi.fn();

describe('Identity Routes', () => {
  let app: FastifyInstance;
  let mockDbAdapter: Partial<PostgresAdapter>;
  const logtoIssuer = 'http://localhost:3001';

  beforeEach(async () => {
    app = Fastify();
    
    // Register swagger
    await app.register((await import('@fastify/swagger')).default, {
      openapi: {
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      },
    });

    // Mock database adapter
    mockDbAdapter = {
      getAPIKeyService: vi.fn().mockReturnValue({
        // Mock API key service methods if needed
      }),
    };

    // Set up environment variables
    process.env.LOGTO_ENDPOINT = 'http://localhost:3001';
    process.env.LOGTO_M2M_TOKEN = 'test-m2m-token';

    // Routes will be registered in each test after mock setup
  });

  afterEach(async () => {
    await app.close();
    const { unifiedAuth } = await import('../../middleware/unified-auth.js');
    vi.mocked(unifiedAuth).mockReset();
    vi.clearAllMocks();
    delete process.env.LOGTO_ENDPOINT;
    delete process.env.LOGTO_M2M_TOKEN;
  });

  describe('GET /api/v1/identity/verified-identities', () => {
    it('should return 401 when not authenticated', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (reply as any).code(401).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
        return null;
      });
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Authentication required');
    });

    it('should return 401 when auth type is not jwt', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async () => ({
        userId: 'user-123',
        type: 'api-key', // Not JWT
      } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>));
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should return 503 when LOGTO_M2M_TOKEN is not configured', async () => {
      delete process.env.LOGTO_M2M_TOKEN;
      delete process.env.LOGTO_ADMIN_SECRET;

      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(503);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Identity service not configured');
    });

    it('should fetch and transform user identities from Logto', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });

      // Mock Logto API response
      const mockLogtoUser = {
        id: 'user-123',
        identities: {
          google: {
            details: {
              name: 'John Doe',
              email: 'john@example.com',
              rawData: {
                username: 'johndoe',
                address: 'john@example.com',
              },
            },
          },
          github: {
            details: {
              name: 'John Doe',
              rawData: {
                username: 'johndoe',
              },
            },
          },
        },
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockLogtoUser,
      } as Response);
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('verifiedIdentities');
      expect(Array.isArray(body.verifiedIdentities)).toBe(true);
      expect(body.verifiedIdentities.length).toBe(2);

      // Check first identity (Google)
      const googleIdentity = body.verifiedIdentities.find((id: Record<string, unknown> & { provider?: { id?: string } }) => id.provider?.id === 'google');
      expect(googleIdentity).toBeDefined();
      expect(googleIdentity.type).toBe('cawg.social_media');
      expect(googleIdentity.name).toBe('John Doe');
      expect(googleIdentity.address).toBe('john@example.com');
      expect(googleIdentity.provider.id).toBe('google');
      expect(googleIdentity.provider.name).toBe('Google');
      expect(googleIdentity.provider.type).toBe('OAuthProvider');
      expect(googleIdentity.username).toBe('johndoe');
      expect(googleIdentity.method).toBe('OAuth');
      expect(googleIdentity.verifiedAt).toBeDefined();

      // Check second identity (GitHub)
      const githubIdentity = body.verifiedIdentities.find((id: Record<string, unknown> & { provider?: { id?: string } }) => id.provider?.id === 'github');
      expect(githubIdentity).toBeDefined();
      expect(githubIdentity.provider.id).toBe('github');
      expect(githubIdentity.provider.name).toBe('Github');
    });

    it('should handle Logto API errors gracefully', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });

      // Mock Logto API error response
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      } as Response);
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error');
      expect(body.error).toContain('Failed to fetch user from Logto');
    });

    it('should handle fetch errors gracefully', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });

      // Mock fetch to throw an error
      vi.mocked(global.fetch).mockRejectedValueOnce(new Error('Network error'));
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error');
      expect(body.error).toContain('Failed to fetch verified identities');
    });

    it('should handle users with no identities', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });

      // Mock Logto API response with no identities
      const mockLogtoUser = {
        id: 'user-123',
        identities: {},
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockLogtoUser,
      } as Response);
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.verifiedIdentities).toEqual([]);
    });

    it('should use email as address fallback when rawData.address is not available', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        // Set auth on request
        (req as any).auth = {
          userId: 'user-123',
          type: 'jwt',
        };
        return {
          userId: 'user-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string } }>;
      });

      const mockLogtoUser = {
        id: 'user-123',
        identities: {
          google: {
            details: {
              name: 'Jane Doe',
              email: 'jane@example.com',
              // No rawData.address
            },
          },
        },
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockLogtoUser,
      } as Response);
      await registerIdentityRoutes(app, mockDbAdapter as PostgresAdapter, logtoIssuer);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/identity/verified-identities',
        headers: {
          authorization: 'Bearer test-jwt-token',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.verifiedIdentities[0].address).toBe('jane@example.com');
    });
  });
});



